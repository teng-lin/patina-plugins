#!/usr/bin/env python3
"""Portable developer transfer CLI for Patina Android TV debug slotlab.

Target: `com.hantekllc.iptvrs.slotlab` (debuggable APK only).
Default mode is dry-run; pass `--apply` to execute adb commands.

Validates a local reviewed package directory (`manifest.json` + `Plugin.js`)
against an explicit `--sha256` trusted digest, restricts geometry to `cards`
or `list`, stops the target process, preserves previous active files for
rollback (`files/plugins/.prev/`), streams into app-private staging via
`adb -s <serial> shell "run-as ... sh -c <shlex-quoted>"`, verifies the
staged SHA-256 and geometry on-device, and switches files with two separate renames.
"""

from __future__ import annotations

import argparse
import base64
import hashlib
import hmac
import json
import os
from pathlib import Path
import re
import shlex
import stat
import subprocess
import sys
from typing import Any

TARGET_PACKAGE = "com.hantekllc.iptvrs.slotlab"
ALLOWED_APIS = (1, 2)
ALLOWED_GEOMETRIES = frozenset({"cards", "list"})
ALLOWED_MANIFEST_KEYS = frozenset({"id", "api", "geometry", "sha256"})
ID_RE = re.compile(r"^[a-z0-9][a-z0-9._-]{0,63}$")
SERIAL_RE = re.compile(r"^[A-Za-z0-9._:@-]{1,128}$")
SHA256_RE = re.compile(r"^[0-9a-fA-F]{64}$")
MAX_MANIFEST_BYTES = 64 * 1024  # 64 KiB
MAX_PLUGIN_BYTES = 5 * 1024 * 1024  # 5 MiB (matches NshView readDebugPluginChunk)


class TransferError(Exception):
    """Fail-closed validation or transport error."""


def validate_serial(serial: str) -> str:
    if not serial or serial.startswith("-") or not SERIAL_RE.fullmatch(serial):
        raise TransferError(f"invalid or missing adb serial: {serial!r}")
    return serial


def validate_sha256(digest: str, label: str = "trusted --sha256") -> str:
    if not isinstance(digest, str) or not SHA256_RE.fullmatch(digest):
        raise TransferError(f"invalid {label} (must be 64 hex characters)")
    return digest.lower()


def _read_regular_nofollow(path: Path, max_bytes: int, label: str) -> bytes:
    if path.is_symlink():
        raise TransferError(f"{label} must not be a symlink")
    flags = os.O_RDONLY | getattr(os, "O_NOFOLLOW", 0) | getattr(os, "O_NONBLOCK", 0)
    try:
        fd = os.open(path, flags)
    except OSError as exc:
        raise TransferError(f"cannot open {label}: {exc}") from exc
    try:
        st = os.fstat(fd)
        if not stat.S_ISREG(st.st_mode):
            raise TransferError(f"{label} must be a regular file")
        if st.st_size <= 0 or st.st_size > max_bytes:
            raise TransferError(f"{label} size must be 1..{max_bytes} bytes (got {st.st_size})")
        chunks: list[bytes] = []
        total = 0
        with os.fdopen(fd, "rb", closefd=False) as handle:
            while True:
                chunk = handle.read(65536)
                if not chunk:
                    break
                total += len(chunk)
                if total > max_bytes:
                    raise TransferError(f"{label} exceeds maximum size of {max_bytes} bytes")
                chunks.append(chunk)
        data = b"".join(chunks)
    finally:
        os.close(fd)
    if not data:
        raise TransferError(f"{label} must not be empty")
    return data


def _check_package_dir(package_dir: Path) -> Path:
    if package_dir.is_symlink():
        raise TransferError("package directory must not be a symlink")
    if not package_dir.is_dir():
        raise TransferError("package path is not a directory")
    root_real = package_dir.resolve(strict=True)
    for entry in package_dir.iterdir():
        if entry.is_symlink():
            raise TransferError(f"symlinks are forbidden in package directory: {entry.name}")
        resolved = entry.resolve(strict=True)
        try:
            resolved.relative_to(root_real)
        except ValueError as exc:
            raise TransferError(f"entry escapes package directory: {entry.name}") from exc
    return root_real


def validate_local_package(package_dir: Path, trusted_sha256: str) -> tuple[dict[str, Any], bytes]:
    """Validate local reviewed package dir against explicit trusted --sha256."""
    expected_sha = validate_sha256(trusted_sha256, "trusted --sha256")
    root = _check_package_dir(package_dir)

    manifest_path = root / "manifest.json"
    plugin_path = root / "Plugin.js"
    if not manifest_path.exists():
        raise TransferError("missing manifest.json")
    if not plugin_path.exists():
        raise TransferError("missing Plugin.js")

    manifest_bytes = _read_regular_nofollow(manifest_path, MAX_MANIFEST_BYTES, "manifest.json")
    try:
        raw = json.loads(manifest_bytes.decode("utf-8"))
    except (UnicodeDecodeError, json.JSONDecodeError) as exc:
        raise TransferError(f"invalid manifest.json: {exc}") from exc

    if not isinstance(raw, dict):
        raise TransferError("manifest.json must be a JSON object")

    unknown = set(raw.keys()) - ALLOWED_MANIFEST_KEYS
    if unknown:
        raise TransferError(f"unexpected manifest keys: {sorted(unknown)}")
    missing = ALLOWED_MANIFEST_KEYS - set(raw.keys())
    if missing:
        raise TransferError(f"missing manifest keys: {sorted(missing)}")

    pkg_id = raw["id"]
    if not isinstance(pkg_id, str) or not ID_RE.fullmatch(pkg_id) or ".." in pkg_id:
        raise TransferError("invalid manifest id (must match ^[a-z0-9][a-z0-9._-]{0,63}$ without '..')")

    api = raw["api"]
    if isinstance(api, bool) or not isinstance(api, int) or api not in ALLOWED_APIS:
        raise TransferError(f"unsupported manifest api version: {api!r} (expected {ALLOWED_APIS})")

    geometry = raw["geometry"]
    if not isinstance(geometry, str) or geometry not in ALLOWED_GEOMETRIES:
        raise TransferError(
            f"unsupported geometry {geometry!r} for TV slotlab transfer (allowed: {sorted(ALLOWED_GEOMETRIES)})"
        )

    manifest_sha = validate_sha256(raw["sha256"], "manifest sha256")
    if not hmac.compare_digest(manifest_sha, expected_sha):
        raise TransferError(
            f"manifest sha256 does not match trusted --sha256 (manifest={manifest_sha}, trusted={expected_sha})"
        )

    plugin_bytes = _read_regular_nofollow(plugin_path, MAX_PLUGIN_BYTES, "Plugin.js")
    actual_sha = hashlib.sha256(plugin_bytes).hexdigest()
    if not hmac.compare_digest(actual_sha, expected_sha):
        raise TransferError(
            f"Plugin.js sha256 mismatch (expected {expected_sha}, got {actual_sha})"
        )

    record = {
        "id": pkg_id,
        "api": api,
        "geometry": geometry,
        "sha256": actual_sha,
    }
    return record, plugin_bytes


def _run_adb(
    adb_bin: str,
    serial: str,
    args: list[str],
    *,
    stdin_bytes: bytes | None = None,
    timeout_s: float = 15.0,
) -> subprocess.CompletedProcess[bytes]:
    cmd = [adb_bin, "-s", serial, *args]
    try:
        return subprocess.run(
            cmd,
            input=stdin_bytes,
            stdout=subprocess.PIPE,
            stderr=subprocess.PIPE,
            timeout=timeout_s,
            check=False,
        )
    except (OSError, subprocess.TimeoutExpired) as exc:
        raise TransferError(f"adb command failed ({' '.join(args[:2])}): {exc}") from exc


def _run_as_shell(
    adb_bin: str,
    serial: str,
    payload: str,
    *,
    stdin_bytes: bytes | None = None,
    timeout_s: float = 15.0,
) -> subprocess.CompletedProcess[bytes]:
    """Run a shell payload inside `run-as <pkg> sh -c <shlex-quoted>`.

    `adb shell` concatenates argv with spaces and executes the joined string
    under the outer `shell` UID. Quoting `payload` with `shlex.quote` keeps
    redirections, pipes, and compound operators inside `run-as` (app UID).
    """
    remote_cmd = f"run-as {TARGET_PACKAGE} sh -c {shlex.quote(payload)}"
    return _run_adb(adb_bin, serial, ["shell", remote_cmd], stdin_bytes=stdin_bytes, timeout_s=timeout_s)


def _check_target_app_and_run_as(adb_bin: str, serial: str) -> None:
    p_path = _run_adb(adb_bin, serial, ["shell", f"pm path {TARGET_PACKAGE}"])
    out_path = p_path.stdout.decode("utf-8", errors="replace").strip()
    if p_path.returncode != 0 or not any(line.startswith("package:") for line in out_path.splitlines()):
        raise TransferError(f"target debug app {TARGET_PACKAGE} is not installed on {serial}")

    p_runas = _run_adb(adb_bin, serial, ["shell", f"run-as {TARGET_PACKAGE} true"])
    if p_runas.returncode != 0:
        err = (
            p_runas.stderr.decode("utf-8", errors="replace").strip()
            or p_runas.stdout.decode("utf-8", errors="replace").strip()
        )
        raise TransferError(
            f"run-as unavailable for {TARGET_PACKAGE} on {serial} (non-debuggable or blocked): {err}"
        )


def plan_transfer_steps(serial: str, geometry: str) -> list[str]:
    pkg = TARGET_PACKAGE
    return [
        f"adb -s {serial} shell 'pm path {pkg}'",
        f"adb -s {serial} shell 'run-as {pkg} true'",
        f"adb -s {serial} shell 'am force-stop {pkg}'",
        f"adb -s {serial} shell \"run-as {pkg} sh -c '<shlex-quoted prepare files/plugins/.stage and backup active files to files/plugins/.prev>'\"",
        f"adb -s {serial} shell \"run-as {pkg} sh -c {shlex.quote('base64 -d > files/plugins/.stage/Plugin.js')}\" < <base64(Plugin.js)>",
        f"adb -s {serial} shell \"run-as {pkg} sh -c {shlex.quote('cat > files/plugins/.stage/geometry.txt')}\" <<< '{geometry}'",
        f"adb -s {serial} shell \"run-as {pkg} sh -c {shlex.quote('sha256sum files/plugins/.stage/Plugin.js && cat files/plugins/.stage/geometry.txt')}\"",
        f"adb -s {serial} shell \"run-as {pkg} sh -c {shlex.quote('mv files/plugins/.stage/Plugin.js files/plugins/Plugin.js && mv files/plugins/.stage/geometry.txt files/plugins/geometry.txt && rmdir files/plugins/.stage')}\"",
    ]


def transfer_package(
    package_dir: Path,
    trusted_sha256: str,
    serial: str,
    *,
    apply: bool = False,
    adb_bin: str = "adb",
) -> dict[str, Any]:
    clean_serial = validate_serial(serial)
    record, plugin_bytes = validate_local_package(package_dir, trusted_sha256)
    geometry = str(record["geometry"])
    expected_sha = str(record["sha256"])
    steps = plan_transfer_steps(clean_serial, geometry)

    if not apply:
        return {
            "status": "dry_run",
            "target_package": TARGET_PACKAGE,
            "serial": clean_serial,
            "id": record["id"],
            "api": record["api"],
            "geometry": geometry,
            "sha256": expected_sha,
            "size_bytes": len(plugin_bytes),
            "planned_steps": steps,
        }

    _check_target_app_and_run_as(adb_bin, clean_serial)

    p_stop = _run_adb(adb_bin, clean_serial, ["shell", f"am force-stop {TARGET_PACKAGE}"])
    if p_stop.returncode != 0:
        raise TransferError(f"failed to stop {TARGET_PACKAGE} before transfer")

    prep_cmd = (
        "mkdir -p files/plugins files/plugins/.stage && "
        "rm -rf files/plugins/.stage/* && "
        "if [ -f files/plugins/Plugin.js ]; then "
        "rm -rf files/plugins/.prev && mkdir -p files/plugins/.prev && "
        "cp files/plugins/Plugin.js files/plugins/.prev/Plugin.js && "
        "( [ -f files/plugins/geometry.txt ] && cp files/plugins/geometry.txt files/plugins/.prev/geometry.txt || true ); "
        "fi"
    )
    p_prep = _run_as_shell(adb_bin, clean_serial, prep_cmd)
    if p_prep.returncode != 0:
        raise TransferError("failed to prepare app-private staging/backup directory")

    b64_plugin = base64.b64encode(plugin_bytes) + b"\n"
    p_stage_js = _run_as_shell(
        adb_bin,
        clean_serial,
        "base64 -d > files/plugins/.stage/Plugin.js",
        stdin_bytes=b64_plugin,
    )
    if p_stage_js.returncode != 0:
        _run_as_shell(adb_bin, clean_serial, "rm -rf files/plugins/.stage")
        raise TransferError("failed to stage Plugin.js into app-private storage")

    p_stage_geom = _run_as_shell(
        adb_bin,
        clean_serial,
        "cat > files/plugins/.stage/geometry.txt",
        stdin_bytes=(geometry + "\n").encode("utf-8"),
    )
    if p_stage_geom.returncode != 0:
        _run_as_shell(adb_bin, clean_serial, "rm -rf files/plugins/.stage")
        raise TransferError("failed to stage geometry.txt into app-private storage")

    p_verify = _run_as_shell(
        adb_bin,
        clean_serial,
        "sha256sum files/plugins/.stage/Plugin.js && cat files/plugins/.stage/geometry.txt",
    )
    verify_lines = [
        line.strip()
        for line in p_verify.stdout.decode("utf-8", errors="replace").splitlines()
        if line.strip()
    ]
    remote_sha = verify_lines[0].split()[0].lower() if len(verify_lines) >= 2 else ""
    remote_geom = verify_lines[1] if len(verify_lines) >= 2 else ""
    if (
        p_verify.returncode != 0
        or not SHA256_RE.fullmatch(remote_sha)
        or not hmac.compare_digest(remote_sha, expected_sha)
        or remote_geom != geometry
    ):
        _run_as_shell(adb_bin, clean_serial, "rm -rf files/plugins/.stage")
        raise TransferError(
            f"staged digest/geometry verification failed before switch "
            f"(expected {expected_sha}/{geometry}, got {remote_sha}/{remote_geom})"
        )

    switch_cmd = (
        "mv files/plugins/.stage/Plugin.js files/plugins/Plugin.js && "
        "mv files/plugins/.stage/geometry.txt files/plugins/geometry.txt && "
        "rmdir files/plugins/.stage"
    )
    p_switch = _run_as_shell(adb_bin, clean_serial, switch_cmd)
    if p_switch.returncode != 0:
        raise TransferError("failed to switch staged files into active app-private path")

    return {
        "status": "transferred",
        "target_package": TARGET_PACKAGE,
        "serial": clean_serial,
        "id": record["id"],
        "api": record["api"],
        "geometry": geometry,
        "sha256": expected_sha,
        "size_bytes": len(plugin_bytes),
        "remote_plugin": "files/plugins/Plugin.js",
        "remote_geometry": "files/plugins/geometry.txt",
        "backup_preserved": "files/plugins/.prev",
    }


def rollback_package(serial: str, *, apply: bool = False, adb_bin: str = "adb") -> dict[str, Any]:
    clean_serial = validate_serial(serial)
    if not apply:
        return {
            "status": "dry_run_rollback",
            "target_package": TARGET_PACKAGE,
            "serial": clean_serial,
            "planned_steps": [
                f"adb -s {clean_serial} shell 'pm path {TARGET_PACKAGE}'",
                f"adb -s {clean_serial} shell 'run-as {TARGET_PACKAGE} true'",
                f"adb -s {clean_serial} shell 'am force-stop {TARGET_PACKAGE}'",
                f"adb -s {clean_serial} shell \"run-as {TARGET_PACKAGE} sh -c '<shlex-quoted restore files/plugins/.prev/* -> files/plugins/*>'\"",
            ],
        }

    _check_target_app_and_run_as(adb_bin, clean_serial)
    p_stop = _run_adb(adb_bin, clean_serial, ["shell", f"am force-stop {TARGET_PACKAGE}"])
    if p_stop.returncode != 0:
        raise TransferError(f"failed to stop {TARGET_PACKAGE} before rollback")

    rb_cmd = (
        "[ -f files/plugins/.prev/Plugin.js ] && "
        "mv files/plugins/.prev/Plugin.js files/plugins/Plugin.js && "
        "( [ -f files/plugins/.prev/geometry.txt ] && mv files/plugins/.prev/geometry.txt files/plugins/geometry.txt || rm -f files/plugins/geometry.txt ) && "
        "rmdir files/plugins/.prev && "
        "sha256sum files/plugins/Plugin.js"
    )
    p_rb = _run_as_shell(adb_bin, clean_serial, rb_cmd)
    if p_rb.returncode != 0:
        raise TransferError("rollback failed (no previous backup in files/plugins/.prev)")
    out = p_rb.stdout.decode("utf-8", errors="replace").strip()
    restored_sha = out.split()[0].lower() if out else ""
    return {
        "status": "rolled_back",
        "target_package": TARGET_PACKAGE,
        "serial": clean_serial,
        "restored_sha256": restored_sha,
    }


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--serial", required=True, help="Explicit adb target serial (required)")
    parser.add_argument("--apply", action="store_true", help="Execute adb transfer (default is dry-run)")
    parser.add_argument("--package-dir", type=Path, help="Local reviewed package directory (manifest.json + Plugin.js)")
    parser.add_argument("--sha256", help="Explicit trusted 64-hex SHA-256 digest of Plugin.js (required with --package-dir)")
    parser.add_argument("--rollback", action="store_true", help="Restore files/plugins/.prev on device")
    return parser


def main(argv: list[str] | None = None) -> int:
    parser = build_parser()
    args = parser.parse_args(argv)
    try:
        if args.rollback:
            if args.package_dir is not None or args.sha256 is not None:
                raise TransferError("--rollback cannot be combined with --package-dir or --sha256")
            result = rollback_package(args.serial, apply=args.apply)
        else:
            if args.package_dir is None or args.sha256 is None:
                raise TransferError("--package-dir and --sha256 are required unless --rollback is set")
            result = transfer_package(args.package_dir, args.sha256, args.serial, apply=args.apply)
        print(json.dumps(result, indent=2, sort_keys=True))
        return 0
    except TransferError as exc:
        print(json.dumps({"status": "error", "error": str(exc)}, sort_keys=True))
        return 2


if __name__ == "__main__":
    raise SystemExit(main())
