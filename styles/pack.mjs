// Trusted packager: node pack.mjs style.json outdir
// Refuses the style before anything is built, and writes only the canonical result.
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { closeSync, constants, copyFileSync, cpSync, fstatSync, mkdirSync, mkdtempSync, openSync, readFileSync, readSync, renameSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { MAX_BYTES, parseStyle } from "./src/config.ts";

const here = dirname(fileURLToPath(import.meta.url)), [input, output] = process.argv.slice(2);
const stop = message => { console.error("refused: " + message); process.exit(2); };
if (!input || !output) stop("usage: node pack.mjs style.json outdir");
let text;
try {
  const fd = openSync(input, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
  if (!fstatSync(fd).isFile()) stop("the style must be a regular file");
  const bytes = Buffer.alloc(MAX_BYTES + 1), size = readSync(fd, bytes, 0, bytes.length, 0);
  closeSync(fd);
  if (size > MAX_BYTES) stop(`larger than ${MAX_BYTES} bytes`);
  text = new TextDecoder("utf-8", { fatal: true }).decode(bytes.subarray(0, size));
} catch { stop("the style can't be read as a UTF-8 file"); }
const result = parseStyle(text);
if (!result.ok) stop(result.error);

mkdirSync(join(here, "build"), { recursive: true });
const work = mkdtempSync(join(here, "build", "pack-"));
cpSync(join(here, "src"), work, { recursive: true });
writeFileSync(join(work, "style.generated.ts"), `export const packed: unknown = ${JSON.stringify({ version: 1, ...result.style })};\n`);
const cli = process.env.NSH_CLI ?? "nsh";
const built = spawnSync(cli, ["build", "--split", "--release", join(work, "App.tsx"), "-o", join(work, "out")], { encoding: "utf8", cwd: work });
if (built.status !== 0) { console.error(built.stdout + built.stderr); process.exit(1); }
const code = readFileSync(join(work, "out", "Plugin.js"));
const out = resolve(output);
mkdirSync(out, { recursive: true });
const put = (name, data) => { writeFileSync(join(out, name + ".new"), data); renameSync(join(out, name + ".new"), join(out, name)); };
put("Plugin.js", code);
put("manifest.json", JSON.stringify({ id: "patina.safe-list", api: 1, geometry: "list", sha256: createHash("sha256").update(code).digest("hex") }) + "\n");
console.log(JSON.stringify({ plugin: join(out, "Plugin.js"), bytes: code.length, style: result.style }));
