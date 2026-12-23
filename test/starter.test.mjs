// Tests the starter itself: the host copy, the refusals, and that the smoke test catches broken plugins.
import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { appendFileSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { describe, test } from "node:test";
import { fileURLToPath } from "node:url";
import { createHash } from "node:crypto";
import { cellsFor, columnsFor, parseGeometry, step } from "../tools/host.ts";

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const cli = (command, folder) => new Promise(done => execFile(process.execPath, [join(root, "cli.mjs"), command, folder], { cwd: root }, (error, out, err) => done({ code: error ? error.code : 0, text: out + err })));
const source = readFileSync(join(root, "test/fixtures/mosaic.tsx"), "utf8").replace('"./sdk"', '"../../../src/sdk"');

/** The example with one change, as its own plugin. */
function variant(name, change = text => text, info = {}) {
  const text = change(source);
  if (change.toString() !== "text => text") assert.notEqual(text, source, "the change must apply");
  const folder = join(root, ".build/variants", name);
  rmSync(folder, { recursive: true, force: true });
  mkdirSync(folder, { recursive: true });
  writeFileSync(join(folder, "Plugin.tsx"), text);
  writeFileSync(join(folder, "plugin.json"), typeof info === "string" ? info : JSON.stringify({ id: "variant-" + name, geometry: "rows:0|0,2|0,1,2", ...info }));
  return folder;
}
const swap = (from, to) => text => { assert.equal(text.split(from).length, 2, `"${from}" must occur once`); return text.replace(from, to); };

describe("host copy", () => {
  // These examples come from the host's own tests.
  const plan = parseGeometry("rows:0|0,2|0,1,2"), nine = [[0, 0], [1, 0], [1, 2], [2, 0], [2, 1], [2, 2], [3, 0], [4, 0], [4, 2]];
  test("a pattern repeats, and fewer games leave the last row short", () => {
    for (let n = 0; n <= 9; n++) assert.deepEqual(cellsFor(plan, n, 3), nine.slice(0, n));
    assert.equal(columnsFor(parseGeometry("rows:0|5"), 600), 6);
    assert.equal(columnsFor(parseGeometry("rows:0,7"), 600), 8);
  });
  test("a pattern folds into one column below 600 wide", () => {
    assert.deepEqual([390, 599, 599.9, 600, 1920].map(w => columnsFor(plan, w)), [1, 1, 1, 3, 3]);
    const cells = cellsFor(plan, 9, columnsFor(plan, 599));
    assert.deepEqual(cells, nine.map((_, i) => [i, 0]));
    assert.deepEqual(["Up", "Down", "Left", "Right"].map(arrow => step(cells, 4, arrow)), [3, 5, undefined, undefined]);
  });
  test("arrows go to the nearest game", () => {
    const cells = cellsFor(plan, 8, 3);
    for (const [from, arrow, to] of [[1, "Right", 2], [2, "Left", 1], [2, "Right"], [0, "Left"], [0, "Right"], [2, "Down", 5], [4, "Up", 1], [5, "Down", 6], [7, "Down"], [0, "Up"]]) assert.equal(step(cells, from, arrow), to, `${from} ${arrow}`);
  });
  test("list and cards", () => {
    assert.equal(columnsFor(parseGeometry("list"), 1920), 1);
    assert.deepEqual([619, 620, 1029, 1030].map(w => columnsFor(parseGeometry("cards"), w)), [1, 2, 2, 3]);
  });
  test("only the exact written form is accepted", () => {
    for (const good of ["rows:0", "rows:1,3|0", "rows:0,1,2,3,4,5,6,7", "rows:0|0|0|0|0|0|0|0"]) parseGeometry(good);
    for (const bad of ["rows", "rows:", "rows:|0", "rows:0|", "rows:0||0", "rows:0,", "rows:,0", "rows:0,8", "rows:00", "rows:-1,0", "rows:+0", "rows:0, 1", "rows: 0", "rows:0,0", "rows:0,2,1", "rows:1|2,3", "rows:0|0|0|0|0|0|0|0|0", "rows:0;1", "rows:\u0660", "ROWS:0", "rows:0\n", "grid", "", null, 3])
      assert.throws(() => parseGeometry(bad), undefined, JSON.stringify(bad));
  });
});

const refused = [
  ["wrong-api", swap("api = 2", "api = 1"), {}, /Type check failed/],
  ["geometry-mismatch", undefined, { geometry: "cards" }, /Type check failed/],
  ["type-error", swap("game.feedCount > 1", 'game.feedCount > "1"'), {}, /Type check failed/],
  ["no-render", swap("export function render", "export function draw"), {}, /Type check failed/],
  ["storage", text => 'import { Storage } from "nsh";\n' + text + "\nvoid Storage.getItem;\n", {}, /imports .*Storage.* from "nsh"/],
  ["desktop", text => 'import { Window } from "nsh/desktop";\n' + text + "\nexport const extra = Window;\n", {}, /nsh\/desktop/],
  ["dynamic-import", text => text + '\nexport const extra = import("./more");\n', {}, /one file/],
  ["image", text => text.replace("import { Scroll,", "import { Scroll, List,") + "\nexport const extra = () => <List items={[1]}>{() => <Text>x</Text>}</List>;\n", {}, /Use View, Text, Scroll|Type check failed/],
  ["bad-pattern", undefined, { geometry: "rows:0,2,1" }, /left to right/],
  ["bad-id", undefined, { id: "../escape" }, /plugin\.json id/],
  ["extra-key", undefined, { permissions: ["net"] }, /exactly "id" and "geometry"/],
  ["not-json", undefined, "{", /plugin\.json/],
];
describe("the package check refuses", { concurrency: 4 }, () => {
  for (const [name, change, info, why] of refused) test(name, async () => {
    const folder = variant(name, change, info);
    if (name === "dynamic-import") writeFileSync(join(folder, "more.ts"), "export const x = 1;\n");
    const { code, text } = await cli("build", folder);
    assert.equal(code, 1, text);
    assert.match(text, why);
  });
  test("a folder outside the starter", async () => assert.match((await cli("build", "/tmp")).text, /inside this starter/));
});

const broken = [
  ["no-page-id", swap('testID="sports-mosaic" ', ""), /needs testID sports-mosaic/],
  ["watch-is-details", swap("onPress={game.watch}", "onPress={game.details}"), /pressing game 1/],
  ["no-hold", swap("onLongPress={game.details}", ""), /holding game 2/],
  ["dead-back", swap("onPress={screen.back}", ""), /no pressable view matches `id:sports-corner-back`/],
  ["short-title", swap("{game.title}</Text>", "{game.title.slice(0, 30)}</Text>"), /title word for word/],
  ["no-reveal", swap('ref={game.active ? node => node.reveal({ vertical: "nearest", animated: false }) : undefined}', ""), /off screen/],
  ["marks-first", swap("testID={game.active ?", "testID={game.slotRow === 0 ?"), /must be inside the active game|active game only/],
  ["reversed", swap("rows.map(line)", "[...rows].reverse().map(line)"), /isn't below it/],
  ["one-column", swap('flexDirection: "row", gap: 12 }', 'flexDirection: "column", gap: 12 }'), /aren't side by side/],
  ["drops-games", swap("of games)", "of games.slice(0, 5))"), /must be drawn once/],
  ["ignores-the-fold", text => swap("(row[i + 1]?.slotCol ?? columns) - game.slotCol", "1")(swap("(rows[game.slotRow] ??= [])", "(rows[Math.floor(game.slotRow / 2)] ??= [])")(text)), /isn't below it/],
  ["too-wide", swap("width, height, backgroundColor", "width: width + 200, height, backgroundColor"), /side of the window/],
  ["throws-when-empty", swap("const phone", "games[0]!.title.trim(); const phone"), /empty, phone/],
];
describe("the smoke test catches", { concurrency: 4 }, () => {
  for (const [name, change, why] of broken) test(name, async () => {
    const folder = variant(name, change);
    const built = await cli("build", folder);
    assert.equal(built.code, 0, built.text);
    const { code, text } = await cli("test", folder);
    assert.equal(code, 1, "a broken plugin passed");
    assert.match(text, why);
  });
});

describe("a good package", { concurrency: 3 }, () => {
  for (const [name, geometry] of [["ragged", "rows:0,3|1,2|0"], ["widest", "rows:0,1,2,3,4,5,6,7|0"], ["single", "rows:0"]]) test("passes with " + geometry, async () => {
    const { code, text } = await cli("all", variant(name, undefined, { geometry }));
    assert.equal(code, 0, text);
  });
  test("is reproducible, has only its four manifest fields, and is refused once changed", async () => {
    const folder = variant("tamper"), dist = join(root, "dist/variant-tamper");
    assert.equal((await cli("build", folder)).code, 0);
    const code = readFileSync(join(dist, "Plugin.js")), manifest = JSON.parse(readFileSync(join(dist, "manifest.json"), "utf8"));
    assert.deepEqual(manifest, { id: "variant-tamper", api: 2, geometry: "rows:0|0,2|0,1,2", sha256: createHash("sha256").update(code).digest("hex") });
    assert.equal((await cli("build", folder)).code, 0);
    assert.deepEqual(readFileSync(join(dist, "Plugin.js")), code);
    appendFileSync(join(dist, "Plugin.js"), "\n");
    assert.match((await cli("test", folder)).text, /doesn't match its manifest/);
  });
});
