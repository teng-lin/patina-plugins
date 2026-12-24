"""Stage a versioned copy of verified guide assets locally. Never upload."""

import argparse
import hashlib
import json
from pathlib import Path
import re
import shutil
import tempfile
import zipfile

from guides import PIN
from verify_guide import unique, verify

NUMBER = r"(?:0|[1-9][0-9]*)"
IDENTIFIER = rf"(?:{NUMBER}|[0-9]*[a-z][0-9a-z]*)"
TAG = re.compile(rf"guides-v({NUMBER}\.{NUMBER}\.{NUMBER}(?:-{IDENTIFIER}(?:\.{IDENTIFIER})*)?)")


def stage(reviewed, assets, output, tag, commit):
    match = TAG.fullmatch(tag)
    if not match or not re.fullmatch("[0-9a-f]{40}", commit):
        raise ValueError("Expected guides-vX.Y.Z[-prerelease] and a full source commit")
    if output.exists() or output.is_symlink():
        raise ValueError("Choose a new release directory")
    raw = reviewed.read_bytes()
    if (assets / "guides.json").read_bytes() != raw:
        raise ValueError("Assembly differs from the reviewed catalog")
    catalog = json.loads(raw, object_pairs_hook=unique)
    entries = catalog["plugins"]
    if catalog["sdk"] != PIN or not entries:
        raise ValueError("Expected reviewed API 5 packages")
    files = {entry["file"] for entry in entries}
    if (len(files) != len(entries) or any(not re.fullmatch(r"[a-z0-9][a-z0-9-]*\.zip", f) for f in files)
            or {p.name for p in assets.iterdir()} != files | {"guides.json"}
            or any(p.is_symlink() or not p.is_file() for p in assets.iterdir())):
        raise ValueError("Expected exactly the reviewed assets")
    catalog["release"] = tag
    catalog["provenance"] = {
        "repository": "teng-lin/patina-plugins",
        "commit": commit,
        "catalogSha256": hashlib.sha256(raw).hexdigest(),
    }
    for entry in entries:
        entry["version"] = match.group(1)
    data = (json.dumps(catalog, sort_keys=True, indent=2, allow_nan=False) + "\n").encode()
    if len(data) > 65536:
        raise ValueError("Release catalog exceeds 64 KiB")

    with tempfile.TemporaryDirectory(dir=output.parent) as tmp:
        work = Path(tmp)
        release = work / "release"
        release.mkdir()
        index = release / "guides.json"
        index.write_bytes(data)
        for name in sorted(files):
            archive = release / name
            shutil.copyfile(assets / name, archive)
            verify(index, archive.stem, archive, work / archive.stem)
        if output.exists() or output.is_symlink():
            raise ValueError("Release directory appeared during verification")
        release.rename(output)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("assets", type=Path)
    parser.add_argument("output", type=Path)
    parser.add_argument("tag")
    parser.add_argument("commit")
    args = parser.parse_args()
    try:
        stage(Path(__file__).with_name("guides.json"), args.assets, args.output, args.tag, args.commit)
    except (ValueError, OSError, KeyError, TypeError, zipfile.BadZipFile) as error:
        parser.error(str(error))
