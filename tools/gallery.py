"""Build or retrieve a pinned experimental release. Never execute a downloaded layout."""
import argparse
import hashlib
import json
from pathlib import Path
import re
import subprocess
import tempfile

ROOT = Path(__file__).resolve().parents[1]
REPO = "teng-lin/patina-plugins"
PIN = ROOT / "catalog" / "index.json"
LEGACY = {"spotlight", "matchday", "timeline", "desk", "centre"}


def digest(data):
    return hashlib.sha256(data).hexdigest()


def read_release():
    return json.loads(PIN.read_text(encoding="utf-8"))


def assemble(tag, refresh=False):
    if not re.fullmatch(r"v[0-9][0-9a-z.-]*", tag):
        raise ValueError("invalid release tag")
    layouts = json.loads((ROOT / "catalog/layouts.json").read_text(encoding="utf-8"))
    data = {"schema": 1, "tag": tag, "layouts": {}}
    assets = {}
    for key, name in layouts.items():
        if not re.fullmatch("[a-z][a-z0-9_-]{0,63}", key) or key == "classic":
            raise ValueError(key)
        base = ROOT / ("legacy/dist" if key in LEGACY else "dist") / key
        manifest = json.loads((base / "manifest.json").read_text(encoding="utf-8"))
        code = (base / "Plugin.js").read_bytes()
        if manifest["sha256"] != digest(code) or not 0 < len(code) <= 5 * 1024**2:
            raise ValueError(f"invalid build for {key}")
        data["layouts"][key] = {"name": name, "bytes": len(code), "manifest": manifest}
        assets[key + ".js"] = code
    if refresh:
        PIN.write_text(json.dumps(data, indent=2) + "\n", encoding="utf-8")
    if data != read_release():
        raise ValueError("release differs from approved index")
    out = ROOT / "release" / tag
    out.mkdir(parents=True, exist_ok=True)
    for asset, content in assets.items():
        (out / asset).write_bytes(content)
    (out / "index.json").write_bytes(PIN.read_bytes())
    print(out)


def fetch(dest, keys, download):
    index = read_release()
    selected = keys or list(index["layouts"])
    if not set(selected) <= index["layouts"].keys():
        raise ValueError("unknown layout")
    dest = dest.absolute()
    if dest.exists():
        raise ValueError("choose a new destination to preserve existing installs")
    with tempfile.TemporaryDirectory(dir=dest.parent) as tmp:
        stage = Path(tmp)
        if download(index["tag"], "index.json") != PIN.read_bytes():
            raise ValueError("remote catalog differs from this checkout")
        rows = []
        for key in selected:
            item = index["layouts"][key]
            manifest = item["manifest"]
            code = download(index["tag"], key + ".js")
            if len(code) != item["bytes"] or digest(code) != manifest["sha256"]:
                raise ValueError(f"rejected package {key}")
            folder = stage / key
            folder.mkdir()
            (folder / "Plugin.js").write_bytes(code)
            (folder / "manifest.json").write_text(json.dumps(manifest) + "\n", encoding="utf-8")
            rows.append(key + "\t" + item["name"] + "\n")
        (stage / "layouts.tsv").write_text("".join(rows), encoding="utf-8")
        stage.rename(dest)
    print(f"Verified {len(selected)} layouts in {dest}")


def github(tag, asset):
    return subprocess.check_output(["gh", "release", "download", tag, "-R", REPO,
                                    "--pattern", asset, "--output", "-"], timeout=90)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    cmds = parser.add_subparsers(dest="command", required=True)
    build = cmds.add_parser("assemble")
    build.add_argument("tag")
    build.add_argument("--refresh", action="store_true", help="rewrite pins for review")
    get = cmds.add_parser("fetch")
    get.add_argument("dest", type=Path)
    get.add_argument("keys", nargs="*")
    args = parser.parse_args()
    if args.command == "assemble":
        assemble(args.tag, args.refresh)
    else:
        fetch(args.dest, args.keys, github)
