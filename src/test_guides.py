"""Release packaging checks. The guide tests run separately via guides.py check."""

import hashlib
import json
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch
import zipfile

import guides


def fixture(kit, name, output):
    output.mkdir()
    code = f"// synthetic {name}".encode()
    (output / "Plugin.js").write_bytes(code)
    data = {"id": "lab." + name, "api": 5, "sha256": hashlib.sha256(code).hexdigest()}
    (output / "manifest.json").write_text(json.dumps(data))
    (output / "App.test.tsx").write_text("must stay private")


class Packages(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.root = Path(temp.name)

    @patch.object(guides, "verify", fixture)
    @patch.object(guides, "BASES", ())
    def test_reproducible_catalog_and_contents(self):
        a, b = self.root / "first", self.root / "second"
        for folder in (a, b):
            guides.assemble(None, folder)
        self.assertEqual({p.name: p.read_bytes() for p in a.iterdir()},
                         {p.name: p.read_bytes() for p in b.iterdir()})
        index = json.loads((a / "guides.json").read_text())
        self.assertEqual(index["sdk"], guides.PIN)
        self.assertEqual({entry["id"] for entry in index["plugins"]},
                         {"lab." + name for name in guides.EXAMPLES})
        for entry in index["plugins"]:
            path = a / entry["file"]
            self.assertEqual(path.stat().st_size, entry["bytes"])
            self.assertEqual(hashlib.sha256(path.read_bytes()).hexdigest(), entry["archiveSha256"])
            with zipfile.ZipFile(path) as package:
                self.assertEqual(package.namelist(), ["manifest.json", "Plugin.js"])
                self.assertEqual(json.loads(package.read("manifest.json")),
                                 {key: entry[key] for key in ("id", "api", "sha256")})
                self.assertEqual(hashlib.sha256(package.read("Plugin.js")).hexdigest(), entry["sha256"])

    @patch.object(guides, "verify", fixture)
    def test_news_preserves_the_base_screen_set(self):
        def combine(kit, work, base):
            self.assertTrue((work / "pressroom/Plugin.js").is_file())
            if base != "default":
                self.assertTrue((work / base / "Plugin.js").is_file())
            path = work / (base + "-news")
            fixture(kit, path.name, path)
            return path

        output = self.root / "assets"
        with patch.object(guides, "compose", combine):
            guides.assemble(None, output)
        items = json.loads((output / "guides.json").read_text())["plugins"]
        screens = {item["id"]: item["screens"] for item in items}
        self.assertEqual(len(screens), 11)
        self.assertEqual(screens["lab.default-news"], ["news"])
        self.assertEqual(screens["lab.pressroom"], ["guide"])
        for key in ("lab.cinema", "lab.uhf"):
            self.assertNotIn("news", screens[key])
            self.assertEqual(screens[key + "-news"], screens[key] + ["news"])

    def test_mismatched_module_aborts_without_publishing(self):
        def corrupt(kit, name, output):
            fixture(kit, name, output)
            if name == "uhf":
                (output / "Plugin.js").write_bytes(b"changed")

        with patch.object(guides, "verify", corrupt), self.assertRaisesRegex(ValueError, "uhf"):
            guides.assemble(None, self.root / "assets")
        self.assertEqual(list(self.root.iterdir()), [])

    def test_ambiguous_or_oversized_manifests_fail(self):
        package = self.root / "cove"
        fixture(None, "cove", package)
        path = package / "manifest.json"
        raw = path.read_bytes()
        for bad in (b'{"api":4,' + raw[1:], raw.replace(b': 5,', b': 5.0,'),
                    b"\xef\xbb\xbf" + raw, raw + b" " * 65536):
            path.write_bytes(bad)
            with self.subTest(length=len(bad)), self.assertRaises(ValueError):
                guides.archive(package, self.root)
            self.assertFalse((self.root / "cove.zip").exists())

    @patch.object(guides, "BASES", ())
    def test_destination_created_while_building_is_preserved(self):
        target = self.root / "assets"

        def concurrent(kit, name, output):
            fixture(kit, name, output)
            if name == "uhf":
                target.mkdir()

        with patch.object(guides, "verify", concurrent), self.assertRaises(ValueError):
            guides.assemble(None, target)
        self.assertEqual(list(target.iterdir()), [])

    def test_existing_output_is_preserved(self):
        with patch.object(guides, "verify") as verify, self.assertRaises(ValueError):
            guides.assemble(None, self.root)
        verify.assert_not_called()


if __name__ == "__main__":
    unittest.main()
