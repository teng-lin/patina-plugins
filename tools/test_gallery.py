import tempfile
import unittest
from pathlib import Path
import gallery


class GalleryTests(unittest.TestCase):
    def test_fetch_is_all_or_nothing(self):
        gallery.assemble(gallery.read_release()["tag"])
        def local(tag, file):
            return (gallery.ROOT / "release" / tag / file).read_bytes()
        with tempfile.TemporaryDirectory() as root:
            dest = Path(root) / "packages"
            for bad in ["index.json", "tickets.js"]:
                with self.assertRaises(ValueError):
                    gallery.fetch(dest, ["departures", "tickets"],
                                  lambda t, f: local(t, f) + (b"x" if f == bad else b""))
                self.assertFalse(dest.exists())
            gallery.fetch(dest, [], local)
            self.assertEqual(len(list(dest.glob("*/Plugin.js"))), len(gallery.read_release()["layouts"]))
            with self.assertRaises(ValueError):
                gallery.fetch(dest, [], local)
