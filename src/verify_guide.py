"""Check a local gallery ZIP against a trusted guides.json and copy it without running it."""

import argparse
import hashlib
import io
import json
from pathlib import Path
import re
import stat
import struct
import zipfile


def unique(pairs):
    obj = dict(pairs)
    if len(obj) != len(pairs):
        raise ValueError("Duplicate JSON key")
    return obj


def lookup(index, name):
    catalog = json.loads(index.read_text(encoding="utf-8"), object_pairs_hook=unique)
    if type(catalog["schema"]) is not int or catalog["schema"] != 1:
        raise ValueError("Expected gallery schema 1")
    slug = name.lower()
    if not re.fullmatch(r"[a-z0-9][a-z0-9-]*", slug):
        raise ValueError("Invalid guide name")
    matches = [p for p in catalog["plugins"] if p["id"] == "lab." + slug]
    if len(matches) != 1:
        raise ValueError("Expected one matching guide")
    entry = matches[0]
    if (entry["file"] != slug + ".zip" or entry["name"].lower() != slug
            or type(entry["api"]) is not int or entry["api"] != 5
            or type(entry["bytes"]) is not int or not 0 < entry["bytes"] <= 6 * 1024 * 1024):
        raise ValueError("Invalid API 5 gallery entry")
    return entry


def check_manifest(raw, code, entry):
    if len(raw) > 64 * 1024 or len(code) > 5 * 1024 * 1024:
        raise ValueError("Package exceeds the desktop loader limits")
    code.decode("utf-8")
    manifest = json.loads(raw.decode("utf-8"), object_pairs_hook=unique)
    expected = {key: entry[key] for key in ("id", "api", "sha256")}
    if manifest != expected or type(manifest["api"]) is not int:
        raise ValueError(f"Manifest mismatch for {entry['id']}")
    if hashlib.sha256(code).hexdigest() != expected["sha256"]:
        raise ValueError("Plugin.js SHA-256 mismatch")


def verify(index, name, archive, output):
    entry = lookup(index, name)
    # Parse the same bounded snapshot we hashed, even if the path changes.
    with archive.open("rb") as source:
        data = source.read(entry["bytes"] + 1)
    if len(data) != entry["bytes"] or hashlib.sha256(data).hexdigest() != entry["archiveSha256"]:
        raise ValueError("Archive size or SHA-256 mismatch")

    with zipfile.ZipFile(io.BytesIO(data)) as bundle:
        items = bundle.infolist()
        if len(items) != 2 or {i.orig_filename for i in items} != {"manifest.json", "Plugin.js"}:
            raise ValueError("Expected exactly manifest.json and Plugin.js")
        # guides.py emits stored files. Reject compressed or special entries.
        for item in items:
            if (item.compress_type != zipfile.ZIP_STORED or item.flag_bits & 1
                    or item.file_size != item.compress_size or item.external_attr & 0x10
                    or stat.S_IFMT(item.external_attr >> 16) not in (0, stat.S_IFREG)):
                raise ValueError("Expected regular, uncompressed files")
        raw = bundle.read("manifest.json")
        code = bundle.read("Plugin.js")

    check_manifest(raw, code, entry)
    output.mkdir(mode=0o700)
    created = []
    try:
        for filename, payload in (("Plugin.js", code), ("manifest.json", raw)):
            path = output / filename
            with path.open("xb") as dest:
                created.append(path)
                dest.write(payload)
    except OSError:
        for path in created:
            path.unlink(missing_ok=True)
        output.rmdir()
        raise
    return entry["sha256"]


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("index", type=Path, help="trusted guides.json")
    parser.add_argument("name", help="gallery name, e.g. harbor")
    parser.add_argument("archive", type=Path)
    parser.add_argument("output", type=Path, help="new directory")
    args = parser.parse_args()
    try:
        print(verify(args.index, args.name, args.archive, args.output))
    except (OSError, ValueError, KeyError, TypeError, AttributeError, OverflowError,
            struct.error, zipfile.BadZipFile, RuntimeError) as error:
        parser.error(str(error))


if __name__ == "__main__":
    main()
