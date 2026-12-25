"""Verify and build experimental Patina API 5 examples with a local, trusted kit."""

import argparse
from concurrent.futures import ThreadPoolExecutor
import hashlib
import json
import os
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile
import zipfile

from compose import BASES, compose
from verify_guide import check_manifest

ROOT = Path(__file__).resolve().parent / ".api5"
PIN = "sha256:63bf042f70e84e02ad4c5e0a263f3861087f7b799d1cae9c77af0b26edc92ccc"
EXAMPLES = {
    **{name: ROOT / "experiences" / name for name in ("cinema", "uhf")},
    **{name: ROOT / "guides" / name for name in ("harbor", "dusk", "afterlight", "cove", "finch", "pressroom")},
}


def verify_live(kit, name, live, project):
    """Run each file of live tests in a folder of its own, at the same time."""
    def one(test):
        folder = project / test.name.split(".")[0].lower()
        folder.mkdir()
        shutil.copyfile(project / "Plugin.tsx", folder / "Plugin.tsx")
        shutil.copytree(kit / "patina-sdk", folder / "patina-sdk", symlinks=True)
        shutil.copyfile(live / "App.tsx", folder / "App.tsx")
        shutil.copyfile(test, folder / "App.test.tsx")
        subprocess.run([sys.executable, "-B", kit / "verify.py", folder, "lab." + name, folder / "view"], check=True)

    with ThreadPoolExecutor(max_workers=4) as pool:
        list(pool.map(one, sorted(live.glob("*.test.tsx"))))


def verify(kit, name, output):
    source = EXAMPLES[name]
    tests = source.parent / "host" if source.parent.name == "experiences" else source
    with tempfile.TemporaryDirectory() as tmp:
        project = Path(tmp)
        shutil.copyfile(source / "Plugin.tsx", project / "Plugin.tsx")
        shutil.copytree(kit / "patina-sdk", project / "patina-sdk", symlinks=True)
        if tests != source:
            shutil.copyfile(tests / "Timeline.tsx", project / "App.tsx")
            timeline = (tests / "Timeline.test.tsx").read_text().replace("DESIGN", name)
            (project / "App.test.tsx").write_text(timeline)
            subprocess.run([sys.executable, "-B", kit / "verify.py", project, "lab." + name,
                            project / "timeline-view"], check=True)
            live = source / "live"
            if live.is_dir():
                verify_live(kit, name, live, project)
        # An experience can bring journeys of its own beside its plugin.
        if (source / "Guide.tsx").is_file():
            shutil.copyfile(source / "Guide.tsx", project / "App.tsx")
            shutil.copyfile(source / "Guide.test.tsx", project / "App.test.tsx")
            subprocess.run([sys.executable, "-B", kit / "verify.py", project, "lab." + name,
                            project / "guide-view"], check=True)
        for file in ("App.tsx", "App.test.tsx"):
            shutil.copyfile(tests / file, project / file)
        subprocess.run([sys.executable, "-B", kit / "verify.py", project, "lab." + name, output],
                       check=True)


def archive(package, destination):
    """Use a fixed order, permissions and timestamp for reproducible release assets."""
    code = (package / "Plugin.js").read_bytes()
    digest = hashlib.sha256(code).hexdigest()
    manifest = (package / "manifest.json").read_bytes()
    entry = {"id": "lab." + package.name, "api": 5, "sha256": digest}
    check_manifest(manifest, code, entry)
    path = destination / f"{package.name}.zip"
    with zipfile.ZipFile(path, "x") as bundle:
        for name, data in (("manifest.json", manifest), ("Plugin.js", code)):
            item = zipfile.ZipInfo(name)
            item.create_system = 3
            item.external_attr = 0o100644 << 16
            bundle.writestr(item, data)
    payload = path.read_bytes()
    base = package.name.removesuffix("-news")
    screens = [] if base == "default" else ["guide"]
    if base in ("cinema", "uhf"):
        screens.extend(["movies", "shows", "recordings"])
    title = "UHF" if base == "uhf" else base.title()
    if package.name.endswith("-news"):
        screens.append("news")
        title += "-News"
    return {**entry, "name": title, "screens": screens, "file": path.name, "bytes": len(payload),
            "archiveSha256": hashlib.sha256(payload).hexdigest()}


def assemble(kit, output):
    # Keep partial builds private. Publish the complete set together.
    if output.exists() or output.is_symlink():
        raise ValueError(f"Choose a new directory. {output} already exists.")
    with tempfile.TemporaryDirectory(dir=output.parent) as work:
        stage = Path(work) / "assets"
        stage.mkdir()
        entries = []
        for name in EXAMPLES:
            package = Path(work) / name
            verify(kit, name, package)
            entries.append(archive(package, stage))
        for base in BASES:
            entries.append(archive(compose(kit, Path(work), base), stage))
        index = {"schema": 1, "sdk": PIN, "plugins": entries}
        (stage / "guides.json").write_text(json.dumps(index, indent=2) + "\n", encoding="utf-8")
        # A caller may have created an empty destination during verification.
        if output.exists() or output.is_symlink():
            raise ValueError(f"Choose a new directory. {output} already exists.")
        stage.rename(output)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    commands = parser.add_subparsers(dest="command", required=True)
    commands.add_parser("list")
    check = commands.add_parser("check")
    check.add_argument("name", choices=EXAMPLES, nargs="?")
    build = commands.add_parser("build")
    build.add_argument("name", choices=EXAMPLES)
    build.add_argument("output", type=Path)
    commands.add_parser("assemble").add_argument("output", type=Path)
    args = parser.parse_args()
    if args.command == "list":
        for name, source in EXAMPLES.items():
            print(name, source.relative_to(ROOT.parent.parent))
        return
    if not os.environ.get("PATINA_KIT"):
        parser.error("Set PATINA_KIT to the screen SDK kit directory. See src/README.md.")
    kit = Path(os.environ["PATINA_KIT"]).resolve()
    if (kit / "sdk.pin").read_text().strip() != PIN:
        parser.error(f"Expected SDK {PIN}. See src/README.md.")
    if args.command == "assemble":
        assemble(kit, args.output.absolute())
    elif args.command == "build":
        verify(kit, args.name, args.output.absolute())
    else:
        with tempfile.TemporaryDirectory() as tmp:
            for name in ([args.name] if args.name else EXAMPLES):
                print(f"Checking {name}", file=sys.stderr, flush=True)
                verify(kit, name, Path(tmp) / name)


if __name__ == "__main__":
    try:
        main()
    except (OSError, ValueError, subprocess.CalledProcessError) as error:
        raise SystemExit(str(error))
