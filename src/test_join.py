"""Check that a layout written as several files packs as one."""
from pathlib import Path
import tempfile
import unittest

from join import join


class Join(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root = Path(tmp.name).resolve()
        (self.root / "experiences/uhf").mkdir(parents=True)
        (self.root / "shared").mkdir()

    def write(self, name, text):
        path = self.root / name
        path.write_text(text)
        return path

    def test_puts_a_module_before_its_users_once(self):
        self.write("shared/theme.tsx", 'export const ink = "#000";\n')
        self.write("experiences/uhf/tile.tsx",
                   'import { Text, type ViewRef } from "nsh";\n'
                   'import { ink } from "../../shared/theme";\n\nexport function tile() { return ink; }\n')
        entry = self.write("experiences/uhf/Plugin.tsx",
                           'import { View, Text } from "nsh";\nimport { ink } from "../../shared/theme";\n'
                           'import { tile } from "./tile";\nexport const api = 5;\nexport const views = [tile, ink];\n')
        self.assertEqual(join(entry),
                         'import { View, Text } from "nsh";\nimport type { ViewRef } from "nsh";\n\n'
                         'const ink = "#000";\n\nfunction tile() { return ink; }\n\n'
                         "export const api = 5;\nexport const views = [tile, ink];\n")

    def test_refuses_what_one_scope_cannot_hold(self):
        cases = {
            "is declared in": 'export const ink = 1;\nexport const api = 2;\n',
            "does not export": "const ink = 1;\n",
            "named exports": "export const ink = 1;\nexport default ink;\n",
        }
        entry = self.write("experiences/uhf/Plugin.tsx",
                           'import { ink } from "./a";\nexport const api = ink;\n')
        for reason, module in cases.items():
            with self.subTest(reason):
                self.write("experiences/uhf/a.tsx", module)
                with self.assertRaisesRegex(ValueError, reason):
                    join(entry)
        self.write("experiences/uhf/a.tsx", 'import { api } from "./Plugin";\nexport const ink = api;\n')
        with self.assertRaisesRegex(ValueError, "Import cycle"):
            join(entry)
        self.write("experiences/uhf/Plugin.tsx", 'import { ink as api } from "./a";\n')
        with self.assertRaisesRegex(ValueError, "renames"):
            join(entry)

    def test_stays_inside_the_layouts(self):
        entry = self.write("experiences/uhf/Plugin.tsx", 'import { key } from "../../../secret";\n')
        with self.assertRaisesRegex(ValueError, "is outside"):
            join(entry)


if __name__ == "__main__":
    unittest.main()
