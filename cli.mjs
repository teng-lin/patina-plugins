#!/usr/bin/env node
// Checks, packages, tests and previews one Sports layout. Nothing here needs Patina or the network.
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { parseGeometry } from "./tools/host.ts";
import { helpers, previewPage } from "./tools/preview.mjs";

const root = dirname(fileURLToPath(import.meta.url));
const usage = "usage: node cli.mjs check|build|test|preview|all [plugin folder, default src]";
class Problem extends Error {}
const stop = text => { throw new Problem(text); };

function run(file, args, cwd, failed) {
  const done = spawnSync(file, args, { cwd, encoding: "utf8", timeout: 60_000, maxBuffer: 16 << 20 });
  if (done.error?.code === "ENOENT") stop(`${file} was not found. Put the NSH command line on PATH as nsh, or set NSH_CLI to its path.`);
  if (done.error || done.status !== 0) stop(`${failed}\n${(done.stdout + done.stderr).replace(/^✓.*\n/gm, "").trim() || done.error?.message}`);
  return done.stdout + done.stderr;
}

function load(folder) {
  const source = resolve(folder);
  if (!(source + sep).startsWith(root + sep)) stop("the plugin folder must be inside this starter");
  if (!existsSync(join(source, "Plugin.tsx"))) stop(`no Plugin.tsx in ${folder}`);
  let info;
  try { info = JSON.parse(readFileSync(join(source, "plugin.json"), "utf8")); } catch (e) { stop(`plugin.json: ${e.message}`); }
  if (!info || typeof info !== "object" || Object.keys(info).sort().join() !== "geometry,id") stop('plugin.json must have exactly "id" and "geometry"');
  const { id, geometry } = info;
  if (typeof id !== "string" || !/^[a-z0-9][a-z0-9._-]{0,63}$/.test(id) || id.includes("..")) stop("plugin.json id must be 1 to 64 characters: a-z, 0-9, dot, dash or underscore, starting with a letter or digit");
  let plan;
  try { plan = parseGeometry(geometry); } catch (e) { stop(`plugin.json ${e.message}`); }
  return { source, id, geometry, base: plan.base, work: join(root, ".build", id), dist: join(root, "dist", id) };
}

function compile(p) {
  const nsh = process.env.NSH_CLI ?? "nsh";
  const from = relative(p.work, p.source).replaceAll(sep, "/");
  rmSync(p.work, { recursive: true, force: true });
  mkdirSync(p.work, { recursive: true });
  writeFileSync(join(p.work, "App.tsx"), `import("${from}/Plugin").then(plugin => console.log(plugin.api, plugin.geometry, plugin.render));\n`);
  run(nsh, ["build", "--split", "App.tsx", "-o", "out"], p.work, "nsh build failed");
  // NSH writes its types on the first build. The copy is for your editor.
  if (!existsSync(join(root, ".nsh"))) for (const part of ["types", "tsconfig.json"]) cpSync(join(p.work, ".nsh", part), join(root, ".nsh", part), { recursive: true });
  const tsc = join(root, "node_modules/typescript/bin/tsc");
  if (!existsSync(tsc)) stop("TypeScript is missing. Run npm ci once.");
  writeFileSync(join(p.work, "contract.ts"), `import type { View } from "nsh";
import type { Screen } from "../../src/sdk";
import * as plugin from "${from}/Plugin";
export const contract: { api: 2; geometry: "${p.base}"; render: (screen: Screen) => ReturnType<typeof View> } = plugin;
`);
  writeFileSync(join(p.work, "tsconfig.json"), JSON.stringify({ extends: "./.nsh/tsconfig.json", compilerOptions: { noUnusedLocals: true, noUncheckedIndexedAccess: true, allowImportingTsExtensions: true }, files: [".nsh/types/nsh/globals.d.ts", "contract.ts"] }));
  run(process.execPath, [tsc, "-p", "."], p.work, "Type check failed (contract.ts compares your exports with plugin.json)");
  console.log(`types ok: ${p.id}, ${p.geometry}`);
}

/** The only outside code a package may use is NSH's renderer. This catches mistakes; it is not a sandbox. */
function inspect(p) {
  const chunks = readdirSync(join(p.work, "out")).filter(name => name.endsWith(".js"));
  if (chunks.sort().join() !== "Plugin.js,bundle.js") stop(`a plugin must be one file, but the build made ${chunks.join(", ")}. Remove import() calls.`);
  const code = readFileSync(join(p.work, "out/Plugin.js"));
  const text = code.toString();
  if (code.length > 1 << 20) stop("Plugin.js is over 1 MiB");
  for (const [, names, from] of text.matchAll(/^import\s+(.*?)\s*from\s*"([^"]+)";?$/gm)) {
    if (from !== "nsh:rt") stop(`Plugin.js imports ${names} from "${from}". Use only View, Text and Scroll from "nsh".`);
    const other = names.replace(/[{}\s]/g, "").split(",").filter(name => name && !helpers.includes(name));
    if (other.length) stop(`Plugin.js uses ${other.join(", ")} from NSH's renderer, which this starter doesn't cover. Use View, Text, Scroll and plain expressions such as games.map().`);
  }
  const bare = /^import\s*"([^"]+)"/m.exec(text);
  if (bare) stop(`Plugin.js imports "${bare[1]}". Use only View, Text and Scroll from "nsh".`);
  if (/\bnativeModule\b/.test(text)) stop("Plugin.js asks for a native module");
  return code;
}

function build(p) {
  compile(p);
  const code = inspect(p);
  const manifest = { id: p.id, api: 2, geometry: p.geometry, sha256: createHash("sha256").update(code).digest("hex") };
  rmSync(p.dist, { recursive: true, force: true });
  mkdirSync(p.dist, { recursive: true });
  writeFileSync(join(p.dist, "Plugin.js"), code);
  writeFileSync(join(p.dist, "manifest.json"), JSON.stringify(manifest, null, 2) + "\n");
  console.log(`built ${relative(root, p.dist)}: Plugin.js (${code.length} bytes) and manifest.json`);
}

/** The package as it would be handed over, not the source. */
function packaged(p) {
  if (!existsSync(join(p.dist, "manifest.json"))) stop(`${p.id} isn't built yet. Run node cli.mjs build first.`);
  const code = readFileSync(join(p.dist, "Plugin.js"));
  const manifest = JSON.parse(readFileSync(join(p.dist, "manifest.json"), "utf8"));
  if (manifest.sha256 !== createHash("sha256").update(code).digest("hex")) stop("Plugin.js doesn't match its manifest. Build it again.");
  if (manifest.geometry !== p.geometry) stop("plugin.json changed since the last build. Build it again.");
  return { code, manifest };
}

function smoke(p) {
  const { code, manifest } = packaged(p);
  const work = join(root, ".build", p.id + ".smoke");
  rmSync(work, { recursive: true, force: true });
  mkdirSync(work, { recursive: true });
  writeFileSync(join(work, "Plugin.js"), code);
  cpSync(join(root, "tools/smoke/Harness.tsx"), join(work, "App.tsx"));
  cpSync(join(root, "tools/smoke/smoke.test.tsx"), join(work, "smoke.test.tsx"));
  writeFileSync(join(work, "case.ts"), `export const geometry = ${JSON.stringify(manifest.geometry)};\n`);
  const out = run(process.env.NSH_CLI ?? "nsh", ["test", "smoke.test.tsx"], work, "Smoke test failed");
  const total = /(\d+) tests?: (\d+) passed, 0 failed/.exec(out);
  if (!total || total[1] !== total[2] || total[1] === "0") stop("The smoke test ran no tests\n" + out);
  console.log(`smoke test ok: ${total[1]} cases`);
}

function preview(p) {
  const { code, manifest } = packaged(p);
  const file = p.dist + ".preview.html";
  writeFileSync(file, previewPage(root, manifest, code.toString()));
  console.log(`preview: ${file}`);
}

const steps = { check: [p => { compile(p); inspect(p); }], build: [build], test: [smoke], preview: [preview], all: [build, smoke, preview] };
try {
  const [command, folder = join(root, "src"), ...rest] = process.argv.slice(2);
  if (!Object.hasOwn(steps, command ?? "") || rest.length) stop(usage);
  const plugin = load(folder);
  for (const step of steps[command]) step(plugin);
} catch (e) {
  if (!(e instanceof Problem)) throw e;
  console.error(e.message);
  process.exitCode = 1;
}
