"""Offline controls for the API 5 gallery reader."""

import hashlib
import json
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch
import warnings
import zipfile

from verify_guide import verify


class Gallery(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        root = Path(tmp.name)
        self.index, self.archive, self.out = root / "guides.json", root / "local.zip", root / "new"
        self.code = b'throw Error("never run");'
        self.manifest = dict(id="lab.bay", api=5, sha256=hashlib.sha256(self.code).hexdigest())
        self.raw = json.dumps(self.manifest).encode()
        self.files = [("manifest.json", self.raw), ("Plugin.js", self.code)]
        self.pack(self.files)

    def pack(self, files):
        # Refresh the outer pin so malformed members reach the inner checks.
        with zipfile.ZipFile(self.archive, "w") as bundle:
            for name, payload in files:
                bundle.writestr(name, payload)
        self.pin_archive()

    def pin_archive(self):
        data = self.archive.read_bytes()
        self.entry = dict(self.manifest, name="Bay", file="bay.zip", bytes=len(data),
                          archiveSha256=hashlib.sha256(data).hexdigest())
        self.catalog([self.entry])

    def catalog(self, entries):
        self.index.write_text(json.dumps(dict(schema=1, plugins=entries)))

    def check(self):
        return verify(self.index, "bay", self.archive, self.out)

    def reject(self):
        with self.assertRaises((ValueError, zipfile.BadZipFile)):
            self.check()
        self.assertFalse(self.out.exists())

    def test_exact_bytes_and_no_overwrite(self):
        self.assertEqual(self.check(), self.manifest["sha256"])
        self.assertEqual({p.name: p.read_bytes() for p in self.out.iterdir()}, dict(self.files))
        (self.out / "Plugin.js").write_bytes(b"keep")
        with self.assertRaises(FileExistsError):
            self.check()
        self.assertEqual((self.out / "Plugin.js").read_bytes(), b"keep")

    def test_dangling_output_symlink(self):
        target = self.out.with_name("absent")
        self.out.symlink_to(target)
        with self.assertRaises(FileExistsError):
            self.check()
        self.assertFalse(target.exists())

    def test_catalog_binding(self):
        for entries in ([], [self.entry] * 2, [dict(self.entry, api=5.0)],
                        [dict(self.entry, file="../bay.zip")], [dict(self.entry, bytes=1)]):
            self.catalog(entries)
            self.reject()

    def test_tamper(self):
        data = self.archive.read_bytes()
        for bad in (data[:-1], data + b"x", b"x" + data[1:]):
            self.archive.write_bytes(bad)
            self.reject()

    def test_invalid_zip_and_crc_with_matching_archive_pin(self):
        data = self.archive.read_bytes()
        for bad in (b"invalid", data.replace(self.code, b"x" * len(self.code))):
            self.archive.write_bytes(bad)
            self.pin_archive()
            self.reject()

    def test_member_names_and_types(self):
        link = zipfile.ZipInfo("Plugin.js")
        link.external_attr = 0o120777 << 16
        with warnings.catch_warnings():
            warnings.filterwarnings("ignore", "Duplicate name")
            for files in (self.files[:1], self.files + [("other", b"")], self.files[:1] * 2,
                          self.files[:1] + [("../escape", b"x")], self.files[:1] + [(link, b"x")]):
                self.pack(files)
                self.reject()
        self.assertFalse(self.out.with_name("escape").exists())

    def test_manifest_and_inner_digest(self):
        for override in (dict(id="lab.cove"), dict(api=4), dict(api=5.0), dict(extra=True),
                         dict(sha256="0" * 64)):
            self.pack([("manifest.json", json.dumps(self.manifest | override)), self.files[1]])
            self.reject()
        self.pack([("manifest.json", b'{"api":5,' + self.raw[1:]), self.files[1]])
        self.reject()
        self.pack([self.files[0], ("Plugin.js", b"changed")])
        self.reject()

    def test_second_write_failure_rolls_back(self):
        original = Path.open

        def fail_manifest(path, mode="r", **kwargs):
            if path == self.out / "manifest.json":
                raise OSError("disk full")
            return original(path, mode, **kwargs)

        with patch.object(Path, "open", fail_manifest), self.assertRaisesRegex(OSError, "disk full"):
            self.check()
        self.assertFalse(self.out.exists())


if __name__ == "__main__":
    unittest.main()
