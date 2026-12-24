"""Join a layout's source files into the one Plugin.tsx that the SDK kit packs.

The kit takes a single entry file. Each layout may still be written as any
number of modules beside its Plugin.tsx or in `.api5/shared`. A module comes
before the files that import it, so its constants exist when they are read.
"""
import os
from pathlib import Path
import re

IMPORT = re.compile(r'^import (type )?\{([^}]*)\} from "([^"]+)";\n', re.M)
NAME = re.compile(r"^(?:export )?(?:async )?(?:function|const|let|class|type|interface) (\w+)", re.M)


def join(entry):
    entry = Path(entry).resolve()
    root = Path(os.path.commonpath([entry.parent, entry.parents[2] / "shared"]))
    packages, bodies, owners, done = {}, [], {}, set()

    def add(path, trail):
        if path in trail:
            raise ValueError("Import cycle: " + " > ".join(p.name for p in (*trail, path)))
        if path in done:
            return
        if not path.is_relative_to(root) or path.is_symlink():
            raise ValueError(f"{path} is outside {root}")
        source = path.read_text(encoding="utf-8")
        for kind, names, module in IMPORT.findall(source):
            names = [name.strip() for name in names.split(",") if name.strip()]
            if not module.startswith("."):
                for name in names:
                    packages.setdefault(module, {}).setdefault(
                        name.removeprefix("type "), bool(kind) or name.startswith("type "))
                    if not kind and not name.startswith("type "):
                        packages[module][name] = False
                continue
            if bad := [name for name in names if " as " in name]:
                raise ValueError(f"{path.name} renames {bad[0]}. Joined files share one scope.")
            target = Path(os.path.normpath(path.parent / (module + ".tsx")))
            add(target, (*trail, path))
            exported = set(re.findall(r"^export (?:async )?(?:function|const|let|class|type|interface) (\w+)",
                                      target.read_text(encoding="utf-8"), re.M))
            if missing := {name.removeprefix("type ") for name in names} - exported:
                raise ValueError(f"{target.name} does not export {sorted(missing)}")
        body = IMPORT.sub("", source)
        if re.search(r"^(import|export (\*|\{|default))\b", body, re.M):
            raise ValueError(f"{path.name}: use `import {{ names }} from` and named exports")
        for name in NAME.findall(body):
            if name in owners:
                raise ValueError(f"{name} is declared in {owners[name].name} and {path.name}")
            owners[name] = path
        if path != entry:
            body = re.sub(r"^export ", "", body, flags=re.M)
        done.add(path)
        bodies.append(body.strip("\n") + "\n")

    add(entry, ())
    head = []
    for module, names in packages.items():
        for kind, word in ((False, "import"), (True, "import type")):
            if chosen := [name for name, is_type in names.items() if is_type is kind]:
                head.append(f'{word} {{ {", ".join(chosen)} }} from "{module}";\n')
    return "".join(head) + "\n" + "\n".join(bodies)
