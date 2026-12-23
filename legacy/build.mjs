import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { copyFileSync, cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import expected from "./expected.json" with { type: "json" };

const root = import.meta.dirname;
const cli = process.env.NSH_CLI ?? "nsh";
const tsc = join(root, "../node_modules/typescript/bin/tsc");
const verify = process.argv.includes("--verify");
const version = execFileSync(cli, ["--version"], { encoding: "utf8" }).trim();
if (version !== "nsh 0.9.0 (24aaed6)") throw new Error("Run bash tools/install-nsh.sh");
console.log(version);
const dist = join(root, "dist");
mkdirSync(dist, { recursive: true });

for (const [id, pin] of Object.entries(expected)) {
  // Keep paths relative to the entry identical for every split chunk.
  const tmp = mkdtempSync(join(dist, ".build-"));
  try {
    const cwd = join(tmp, "entry");
    mkdirSync(cwd);
    cpSync(join(root, "common"), join(tmp, "common"), { recursive: true });
    copyFileSync(join(root, "App.tsx"), join(cwd, "App.tsx"));
    copyFileSync(join(root, id, "Plugin.tsx"), join(cwd, "Plugin.tsx"));
    const options = { cwd, stdio: "inherit" };
    execFileSync(cli, ["build", "--split", "App.tsx", "-o", "out"], options);
    writeFileSync(join(cwd, "tsconfig.json"), JSON.stringify({
      extends: "./.nsh/tsconfig.json",
      include: ["./*.tsx", "../common/*.ts", "../common/*.tsx"],
      compilerOptions: { noUnusedLocals: true, skipLibCheck: false },
    }));
    execFileSync(process.execPath, [tsc, "--noEmit"], options);
    const data = readFileSync(join(cwd, "out/Plugin.js"));
    const sha256 = createHash("sha256").update(data).digest("hex");
    console.log(id, pin.geometry, data.length, sha256);
    if (verify && sha256 !== pin.sha256) {
      console.error(id, "expected", pin.sha256);
      process.exitCode = 1;
      continue;
    }
    const target = join(dist, id);
    mkdirSync(target, { recursive: true });
    writeFileSync(join(target, "Plugin.js"), data);
    writeFileSync(join(target, "manifest.json"), JSON.stringify({ ...pin, sha256 }, null, 2) + "\n");
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
}
