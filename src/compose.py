"""Link already verified gallery modules for hosts with one API 5 entry point."""

import os
from pathlib import Path
import runpy
import shutil
import subprocess
import tempfile

BASES = ("default", "cinema", "uhf")


def entry(base):
    """Keep the host's guide for default. Never install News as a guide override."""
    header = 'import { newsDestination } from "./News";\nexport const api = 5;\n'
    if base == "default":
        return header + """export const views = {};
export const channelDestinations = {news: newsDestination()};
"""
    extra = {"cinema": "sports", "uhf": "guideNavigation, guidePreview, sectionRail"}[base]
    return header + """import * as base from "./Base";
export const views = {...base.views};
export const channelDestinations = {news: newsDestination(base.extensionTheme)};
""" + f'export {{ mountedGuide, guideLayout, guideReturn, {extra} }} from "./Base";\n'


def compose(kit, packages, base):
    """Use only the packages just built in the private assembly directory."""
    packer = runpy.run_path(str(kit / "package_view.py"))
    cli = runpy.run_path(str(kit / "offline.py"))["executable"]()
    with tempfile.TemporaryDirectory() as tmp:
        stage = Path(tmp)
        shutil.copyfile(packages / "pressroom/Plugin.js", stage / "News.js")
        if base != "default":
            shutil.copyfile(packages / base / "Plugin.js", stage / "Base.js")
        (stage / "Plugin.tsx").write_text(entry(base))
        (stage / "App.tsx").write_text('import("./Plugin").then(m => console.log(m.api, m));')
        subprocess.run([cli, "build", "--split", "App.tsx", "-o", "out"], cwd=stage,
                       env=dict(os.environ, HOME=tmp, NSH_HOME=str(stage / ".nsh-home")),
                       timeout=120, check=True)
        target = packages / (base + "-news")
        try:
            packer["pack"](stage / "out/Plugin.js", "lab." + target.name, target)
        except packer["Refused"] as error:
            raise ValueError(str(error)) from error
        return target
