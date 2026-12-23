#!/usr/bin/env python3
"""Unit tests for portable P20 tv_transfer.py using realistic fake adb only.

Zero real adb calls, zero physical devices, zero lab paths or absolute paths.
"""

from __future__ import annotations

import hashlib
import json
import os
from pathlib import Path
import stat
import subprocess
import sys
import tempfile
import unittest

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import tv_transfer  # noqa: E402


FAKE_ADB_SCRIPT = """#!/usr/bin/env python3
import json
import os
from pathlib import Path
import subprocess
import sys

state_dir = Path(os.environ["FAKE_ADB_STATE"])
log_file = state_dir / "adb.log"
shell_cwd = state_dir / "shell_cwd"
app_dir = state_dir / "app_data"
bin_dir = state_dir / "device_bin"
shell_cwd.mkdir(parents=True, exist_ok=True)
app_dir.mkdir(parents=True, exist_ok=True)

args = sys.argv[1:]
with log_file.open("a", encoding="utf-8") as handle:
    handle.write(json.dumps(args) + "\\n")

if len(args) < 4 or args[0] != "-s" or args[2] != "shell":
    sys.stderr.write("fake adb: bad args\\n")
    sys.exit(2)

# Mirror real adb shell: concatenate argv with spaces and run via /bin/sh -c
joined = " ".join(args[3:])
for forbidden in ("/sdcard", "/storage", "/data/local/tmp"):
    if forbidden in joined:
        sys.stderr.write(f"fake adb: forbidden shared path {forbidden}\\n")
        sys.exit(99)

env = os.environ.copy()
env["PATH"] = f"{bin_dir}:{env.get('PATH', '/usr/bin:/bin')}"
proc = subprocess.run(
    ["/bin/sh", "-c", joined],
    cwd=shell_cwd,
    env=env,
    stdin=sys.stdin.buffer,
    stdout=sys.stdout.buffer,
    stderr=sys.stderr.buffer,
    check=False,
)
sys.exit(proc.returncode)
"""

FAKE_PM_SHIM = """#!/usr/bin/env python3
import os, sys
if sys.argv[1:2] == ["path"] and len(sys.argv) == 3:
    if os.environ.get("FAKE_ADB_MISSING_APP") == "1":
        sys.exit(1)
    print(f"package:/data/app/{sys.argv[2]}/base.apk")
    sys.exit(0)
sys.exit(2)
"""

FAKE_AM_SHIM = """#!/usr/bin/env python3
import os, sys
from pathlib import Path
if sys.argv[1:2] == ["force-stop"] and len(sys.argv) == 3:
    (Path(os.environ["FAKE_ADB_STATE"]) / "stopped").write_text(sys.argv[2], encoding="utf-8")
    sys.exit(0)
sys.exit(2)
"""

FAKE_RUNAS_SHIM = """#!/usr/bin/env python3
import os, subprocess, sys
from pathlib import Path
if len(sys.argv) < 3:
    sys.exit(2)
pkg = sys.argv[1]
if pkg != "com.hantekllc.iptvrs.slotlab":
    sys.stderr.write("run-as: wrong package\\n")
    sys.exit(3)
if os.environ.get("FAKE_ADB_NO_RUN_AS") == "1":
    sys.stderr.write("run-as: package not debuggable\\n")
    sys.exit(1)
app_dir = Path(os.environ["FAKE_ADB_STATE"]) / "app_data"
app_dir.mkdir(parents=True, exist_ok=True)
sub = sys.argv[2:]
if os.environ.get("FAKE_ADB_CORRUPT_STAGE") == "1" and sub[:2] == ["sh", "-c"] and "sha256sum" in sub[2]:
    stage_js = app_dir / "files/plugins/.stage/Plugin.js"
    if stage_js.is_file():
        stage_js.write_bytes(b"// corrupted during staging\\n")
proc = subprocess.run(
    sub,
    cwd=app_dir,
    stdin=sys.stdin.buffer,
    stdout=sys.stdout.buffer,
    stderr=sys.stderr.buffer,
    check=False,
)
sys.exit(proc.returncode)
"""


def make_fake_adb(root: Path, state_dir: Path) -> Path:
    def _write_exec(path: Path, text: str) -> Path:
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(text, encoding="utf-8")
        path.chmod(path.stat().st_mode | stat.S_IXUSR)
        return path

    bin_dir = state_dir / "device_bin"
    _write_exec(bin_dir / "pm", FAKE_PM_SHIM)
    _write_exec(bin_dir / "am", FAKE_AM_SHIM)
    _write_exec(bin_dir / "run-as", FAKE_RUNAS_SHIM)
    return _write_exec(root / "fake_adb.py", FAKE_ADB_SCRIPT)


def make_pkg(
    root: Path,
    *,
    pkg_id: str = "synth.cards",
    api: object = 2,
    geometry: object = "cards",
    plugin_bytes: bytes = b"export const api = 2; export function render() { return null; }\n",
    manifest_sha_override: str | None = None,
    extra_manifest: dict[str, object] | None = None,
) -> tuple[Path, str]:
    root.mkdir(parents=True, exist_ok=True)
    actual_sha = hashlib.sha256(plugin_bytes).hexdigest()
    manifest: dict[str, object] = {
        "id": pkg_id,
        "api": api,
        "geometry": geometry,
        "sha256": manifest_sha_override if manifest_sha_override is not None else actual_sha,
    }
    if extra_manifest:
        manifest.update(extra_manifest)
    (root / "manifest.json").write_text(json.dumps(manifest), encoding="utf-8")
    (root / "Plugin.js").write_bytes(plugin_bytes)
    return root, actual_sha


class FakeAdbEnv:
    def __init__(self, state_dir: Path, **extra_env: str) -> None:
        self.state_dir = state_dir
        self.extra = extra_env
        self._saved: dict[str, str | None] = {}

    def __enter__(self) -> None:
        updates = {"FAKE_ADB_STATE": str(self.state_dir), **self.extra}
        for key in ("FAKE_ADB_STATE", "FAKE_ADB_MISSING_APP", "FAKE_ADB_NO_RUN_AS", "FAKE_ADB_CORRUPT_STAGE"):
            self._saved[key] = os.environ.get(key)
            if key in updates:
                os.environ[key] = updates[key]
            else:
                os.environ.pop(key, None)

    def __exit__(self, *args: object) -> None:
        for key, val in self._saved.items():
            if val is None:
                os.environ.pop(key, None)
            else:
                os.environ[key] = val


class PortableTvTransferTests(unittest.TestCase):
    def test_fake_adb_catches_unquoted_redirection(self) -> None:
        with tempfile.TemporaryDirectory(prefix="p20-quote-") as tmp:
            base = Path(tmp)
            state_dir = base / "state"
            fake_adb = make_fake_adb(base, state_dir)
            with FakeAdbEnv(state_dir):
                proc = subprocess.run(
                    [str(fake_adb), "-s", "emulator-5584", "shell", "run-as", "com.hantekllc.iptvrs.slotlab", "sh", "-c", "cat > files/plugins/leak.txt"],
                    input=b"data\n",
                    stdout=subprocess.PIPE,
                    stderr=subprocess.PIPE,
                    check=False,
                )
                self.assertNotEqual(proc.returncode, 0)
                self.assertFalse((state_dir / "app_data/files/plugins/leak.txt").exists())

    def test_dry_run_default_makes_zero_adb_calls(self) -> None:
        with tempfile.TemporaryDirectory(prefix="p20-dry-") as tmp:
            base = Path(tmp)
            state_dir = base / "state"
            fake_adb = make_fake_adb(base, state_dir)
            pkg, sha = make_pkg(base / "pkg", pkg_id="synth.cards", geometry="cards")
            with FakeAdbEnv(state_dir):
                out = tv_transfer.transfer_package(pkg, sha, "emulator-5584", apply=False, adb_bin=str(fake_adb))
                self.assertEqual(out["status"], "dry_run")
                self.assertEqual(out["target_package"], "com.hantekllc.iptvrs.slotlab")
                self.assertEqual(out["geometry"], "cards")
                self.assertEqual(out["sha256"], sha)
                self.assertFalse((state_dir / "adb.log").exists())

    def test_apply_stages_verifies_switches_and_rollback_restores(self) -> None:
        with tempfile.TemporaryDirectory(prefix="p20-apply-") as tmp:
            base = Path(tmp)
            state_dir = base / "state"
            fake_adb = make_fake_adb(base, state_dir)
            pkg_cards, sha_cards = make_pkg(base / "cards", pkg_id="synth.cards", geometry="cards", plugin_bytes=b"// cards v1\n")
            pkg_list, sha_list = make_pkg(base / "list", pkg_id="synth.list", geometry="list", plugin_bytes=b"// list v1\n")

            with FakeAdbEnv(state_dir):
                r1 = tv_transfer.transfer_package(pkg_cards, sha_cards, "192.0.2.10:5555", apply=True, adb_bin=str(fake_adb))
                self.assertEqual(r1["status"], "transferred")
                active_js = state_dir / "app_data/files/plugins/Plugin.js"
                active_geom = state_dir / "app_data/files/plugins/geometry.txt"
                self.assertEqual(hashlib.sha256(active_js.read_bytes()).hexdigest(), sha_cards)
                self.assertEqual(active_geom.read_text(encoding="utf-8").strip(), "cards")
                self.assertEqual(list((state_dir / "shell_cwd").iterdir()), [])
                self.assertEqual((state_dir / "stopped").read_text(encoding="utf-8"), "com.hantekllc.iptvrs.slotlab")

                r2 = tv_transfer.transfer_package(pkg_list, sha_list, "192.0.2.10:5555", apply=True, adb_bin=str(fake_adb))
                self.assertEqual(r2["status"], "transferred")
                self.assertEqual(hashlib.sha256(active_js.read_bytes()).hexdigest(), sha_list)
                self.assertEqual(active_geom.read_text(encoding="utf-8").strip(), "list")
                prev_js = state_dir / "app_data/files/plugins/.prev/Plugin.js"
                self.assertEqual(hashlib.sha256(prev_js.read_bytes()).hexdigest(), sha_cards)

                rb = tv_transfer.rollback_package("192.0.2.10:5555", apply=True, adb_bin=str(fake_adb))
                self.assertEqual(rb["status"], "rolled_back")
                self.assertEqual(rb["restored_sha256"], sha_cards)
                self.assertEqual(hashlib.sha256(active_js.read_bytes()).hexdigest(), sha_cards)
                self.assertEqual(active_geom.read_text(encoding="utf-8").strip(), "cards")

    def test_validation_rejects_bad_sha_manifest_geometry_symlinks_and_serial(self) -> None:
        with tempfile.TemporaryDirectory(prefix="p20-val-") as tmp:
            base = Path(tmp)
            pkg, sha = make_pkg(base / "good")

            # Wrong --sha256
            with self.assertRaises(tv_transfer.TransferError):
                tv_transfer.transfer_package(pkg, "0" * 64, "emulator-5584")
            with self.assertRaises(tv_transfer.TransferError):
                tv_transfer.transfer_package(pkg, "not-hex", "emulator-5584")

            # Unsupported geometries
            for bad_geom in ("rail", "grid", "lanes", "rows:0|0,1"):
                p_bad, s_bad = make_pkg(base / f"g-{bad_geom.replace(':', '_').replace('|', '_')}", geometry=bad_geom)
                with self.assertRaises(tv_transfer.TransferError) as ctx:
                    tv_transfer.transfer_package(p_bad, s_bad, "emulator-5584")
                self.assertIn("unsupported geometry", str(ctx.exception))

            # Extra manifest key, bad id, bad api
            p_extra, s_extra = make_pkg(base / "extra", extra_manifest={"evil": 1})
            with self.assertRaises(tv_transfer.TransferError):
                tv_transfer.transfer_package(p_extra, s_extra, "emulator-5584")

            p_id, s_id = make_pkg(base / "badid", pkg_id="../escape")
            with self.assertRaises(tv_transfer.TransferError):
                tv_transfer.transfer_package(p_id, s_id, "emulator-5584")

            p_api, s_api = make_pkg(base / "badapi", api=3)
            with self.assertRaises(tv_transfer.TransferError):
                tv_transfer.transfer_package(p_api, s_api, "emulator-5584")

            # Symlinked Plugin.js
            outside = base / "outside.js"
            outside.write_bytes(b"// outside\n")
            p_sym, s_sym = make_pkg(base / "sym", plugin_bytes=b"// outside\n")
            (p_sym / "Plugin.js").unlink()
            os.symlink(outside, p_sym / "Plugin.js")
            with self.assertRaises(tv_transfer.TransferError):
                tv_transfer.transfer_package(p_sym, s_sym, "emulator-5584")

            # Bad serial
            for bad_serial in ("", "-s", "bad serial", "emu;id"):
                with self.assertRaises(tv_transfer.TransferError):
                    tv_transfer.transfer_package(pkg, sha, bad_serial)

    def test_refuses_missing_app_missing_run_as_and_corrupt_stage(self) -> None:
        with tempfile.TemporaryDirectory(prefix="p20-err-") as tmp:
            base = Path(tmp)
            state_dir = base / "state"
            fake_adb = make_fake_adb(base, state_dir)
            pkg1, sha1 = make_pkg(base / "p1", pkg_id="synth.one", geometry="cards", plugin_bytes=b"// one\n")
            pkg2, sha2 = make_pkg(base / "p2", pkg_id="synth.two", geometry="list", plugin_bytes=b"// two\n")

            with FakeAdbEnv(state_dir, FAKE_ADB_MISSING_APP="1"):
                with self.assertRaises(tv_transfer.TransferError) as ctx:
                    tv_transfer.transfer_package(pkg1, sha1, "emulator-5584", apply=True, adb_bin=str(fake_adb))
                self.assertIn("not installed", str(ctx.exception))

            with FakeAdbEnv(state_dir, FAKE_ADB_NO_RUN_AS="1"):
                with self.assertRaises(tv_transfer.TransferError) as ctx:
                    tv_transfer.transfer_package(pkg1, sha1, "emulator-5584", apply=True, adb_bin=str(fake_adb))
                self.assertIn("run-as unavailable", str(ctx.exception))

            with FakeAdbEnv(state_dir):
                tv_transfer.transfer_package(pkg1, sha1, "emulator-5584", apply=True, adb_bin=str(fake_adb))

            with FakeAdbEnv(state_dir, FAKE_ADB_CORRUPT_STAGE="1"):
                with self.assertRaises(tv_transfer.TransferError) as ctx:
                    tv_transfer.transfer_package(pkg2, sha2, "emulator-5584", apply=True, adb_bin=str(fake_adb))
                self.assertIn("verification failed before switch", str(ctx.exception))

            active_js = state_dir / "app_data/files/plugins/Plugin.js"
            self.assertEqual(hashlib.sha256(active_js.read_bytes()).hexdigest(), sha1)
            self.assertFalse((state_dir / "app_data/files/plugins/.stage").exists())

    def test_cli_dry_run_and_missing_required_flags(self) -> None:
        with tempfile.TemporaryDirectory(prefix="p20-cli-") as tmp:
            pkg, sha = make_pkg(Path(tmp) / "p", pkg_id="synth.cli", geometry="list")
            proc = subprocess.run(
                [sys.executable, str(HERE / "tv_transfer.py"), "--serial", "emulator-5584", "--package-dir", str(pkg), "--sha256", sha],
                capture_output=True,
                text=True,
                check=False,
            )
            self.assertEqual(proc.returncode, 0, proc.stdout + proc.stderr)
            out = json.loads(proc.stdout)
            self.assertEqual(out["status"], "dry_run")
            self.assertEqual(out["sha256"], sha)

            # Missing --sha256 must fail closed (exit 2)
            proc_bad = subprocess.run(
                [sys.executable, str(HERE / "tv_transfer.py"), "--serial", "emulator-5584", "--package-dir", str(pkg)],
                capture_output=True,
                text=True,
                check=False,
            )
            self.assertEqual(proc_bad.returncode, 2)


if __name__ == "__main__":
    unittest.main(verbosity=2)
