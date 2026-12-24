"""Synthetic release rehearsal, without GitHub, NSH or a player."""

import hashlib
import json
from pathlib import Path
import tempfile
import unittest

import guides
from guide_release import stage
from test_guides import fixture
from verify_guide import verify

TAG = "guides-v0.1.0-alpha.1"
COMMIT = "abcdef12" * 5


class Release(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.root = Path(temp.name)
        self.assets = self.root / "assets"
        self.assets.mkdir()
        self.reviewed = self.root / "reviewed.json"
        self.output = self.root / "release"
        self.entries = []
        for name in ("cinema", "uhf"):
            fixture(None, name, self.root / name)
            self.entries.append(guides.archive(self.root / name, self.assets))
        self.pin()

    def pin(self):
        data = {"schema": 1, "sdk": guides.PIN, "plugins": self.entries}
        self.reviewed.write_text(json.dumps(data))
        (self.assets / "guides.json").write_bytes(self.reviewed.read_bytes())

    def stage(self, tag=TAG, commit=COMMIT):
        stage(self.reviewed, self.assets, self.output, tag, commit)

    def test_reproduce_and_verify(self):
        self.stage()
        first = {p.name: p.read_bytes() for p in self.output.iterdir()}
        self.output = self.root / "second"
        self.stage()
        self.assertEqual(first, {p.name: p.read_bytes() for p in self.output.iterdir()})
        self.assertEqual(set(first), {"guides.json", "cinema.zip", "uhf.zip"})
        catalog = json.loads(first["guides.json"])
        self.assertEqual(catalog["release"], TAG)
        self.assertEqual(catalog["provenance"], {
            "repository": "teng-lin/patina-plugins", "commit": COMMIT,
            "catalogSha256": hashlib.sha256(self.reviewed.read_bytes()).hexdigest(),
        })
        self.assertEqual(catalog["plugins"], [dict(e, version="0.1.0-alpha.1") for e in self.entries])
        for entry in self.entries:
            path = self.output / entry["file"]
            self.assertEqual(path.read_bytes(), (self.assets / path.name).read_bytes())
            verify(self.output / "guides.json", path.stem, path, self.root / ("check-" + path.stem))
        with self.assertRaises(ValueError):
            self.stage("guides-v1.0.0")
        self.assertEqual(first, {p.name: p.read_bytes() for p in self.output.iterdir()})

    def test_invalid_identity(self):
        for tag in ("latest", "guides-v1", "guides-v01.0.0", "guides-v1.2.3-../bad",
                    "guides-v1.2.3-rc.01", "guides-v1.2.3\n", "guides-v1.2.3+build", "guides-v1.2.3-RC"):
            with self.subTest(tag=tag), self.assertRaises(ValueError):
                self.stage(tag)
        with self.assertRaises(ValueError):
            self.stage(commit="main")
        self.assertFalse(self.output.exists())
        self.stage("guides-v1.2.3")

    def test_fail_closed(self):
        for name in ("guides.json", "uhf.zip"):
            path = self.assets / name
            raw = path.read_bytes()
            path.write_bytes(raw + b" ")
            with self.assertRaises(ValueError):
                self.stage()
            self.assertFalse(self.output.exists())
            path.write_bytes(raw)
        extra = self.assets / "extra.zip"
        extra.touch()
        with self.assertRaises(ValueError):
            self.stage()
        extra.unlink()
        (self.assets / "cinema.zip").unlink()
        with self.assertRaises(ValueError):
            self.stage()
        self.assertFalse(self.output.exists())

    def test_size_limit_and_duplicate_entries(self):
        self.entries[0]["screens"] = ["x" * 65536]
        self.pin()
        with self.assertRaises(ValueError):
            self.stage()
        self.entries[0]["screens"] = ["guide"]
        self.entries.append(self.entries[0])
        self.pin()
        with self.assertRaises(ValueError):
            self.stage()
        self.assertFalse(self.output.exists())
