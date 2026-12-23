import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { defaults, options, palettes, parseStyle, readStyle } from "../src/config.ts";
const root = new URL("..", import.meta.url).pathname;

test("every allowed value is accepted; omitted ones use defaults", () => {
  assert.deepEqual(parseStyle('{"version":1}'), { ok: true, style: { ...defaults } });
  for (const [key, names] of Object.entries(options)) for (const name of names)
    assert.equal(parseStyle(JSON.stringify({ version: 1, [key]: name })).style?.[key], name);
});
const refused = {
  "not JSON": "render()", "JS object": "{version:1}", "trailing code": '{"version":1};send(1)', empty: "", array: "[]", null: "null", string: '"slate"', number: "1",
  "no version": "{}", "wrong version": '{"version":2}', "version as text": '{"version":"1"}',
  "raw color": '{"version":1,"palette":"#ff0000"}', "url": '{"version":1,"palette":"https://example.invalid/x.png"}', "wrong case": '{"version":1,"palette":"Slate"}',
  "array value": '{"version":1,"palette":["slate"]}', "object value": '{"version":1,"palette":{"toString":"slate"}}', "number value": '{"version":1,"density":3}', "null value": '{"version":1,"text":null}',
  "inherited name": '{"version":1,"palette":"constructor"}', "prototype value": '{"version":1,"corners":"__proto__"}',
  "__proto__ key": '{"version":1,"__proto__":{"palette":"slate"}}', "constructor key": '{"version":1,"constructor":{"prototype":{}}}',
  "raw action": '{"version":1,"action":7}', "event handler": '{"version":1,"onPress":"send(1)"}', "back control": '{"version":1,"back":0}', "hide controls": '{"version":1,"controls":[]}',
  "game title": '{"version":1,"title":"Other game"}', "game id": '{"version":1,"id":"sports-event-0-1"}', "score setting": '{"version":1,"scoresVisible":true}', "test id": '{"version":1,"testID":"x"}', "class name": '{"version":1,"class":"hidden"}',
  "repeated option": '{"version":1,"palette":"slate","palette":"pine"}', "escaped repeat": '{"version":1,"palette":"slate","\\u0070alette":"pine"}',
  oversized: '{"version":1' + " ".repeat(2000) + "}", "deep nesting": '{"version":1,"palette":' + "[".repeat(400) + "]".repeat(400) + "}",
};
for (const [name, text] of Object.entries(refused)) test("refuses " + name, () => {
  const r = parseStyle(text); assert.equal(r.ok, false); assert.ok(!("style" in r)); assert.ok(r.error.length < 80);
});
test("errors never repeat the author's text", () => { for (const t of ['{"version":1,"SECRET_KEY":1}', '{"version":1,"text":"SECRET_VALUE"}', "SECRET"]) assert.doesNotMatch(parseStyle(t).error, /SECRET/); });
test("objects with another prototype are refused", () => { assert.equal(readStyle(Object.create({ version: 1 })).ok, false); assert.equal(readStyle(new Map([["version", 1]])).ok, false); });
test("the result is frozen and new, and nothing global changes", () => {
  const input = { version: 1, palette: "slate" }, r = readStyle(input);
  assert.ok(Object.isFrozen(r.style)); assert.notEqual(r.style, input); parseStyle(refused["__proto__ key"]); assert.equal({}.palette, undefined);
});
test("built-in palettes keep text readable", () => {
  const lum = hex => { const [r, g, b] = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255).map(c => c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
  const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
  for (const [name, p] of Object.entries(palettes)) for (const bg of [p.page, p.row, p.chosen, p.control]) for (const fg of ["#FFFFFF", p.accent, p.muted]) assert.ok(ratio(fg, bg) >= 4.5, `${name} ${fg} on ${bg}: ${ratio(fg, bg).toFixed(2)}`);
});
test("the packager writes nothing for a refused, linked or non-UTF-8 style", () => {
  const dir = mkdtempSync(join(tmpdir(), "safe-list-")), pack = f => spawnSync(process.execPath, [join(root, "pack.mjs"), join(dir, f), join(dir, "out")], { encoding: "utf8" });
  writeFileSync(join(dir, "bad.json"), refused["event handler"]); writeFileSync(join(dir, "good.json"), '{"version":1}'); symlinkSync(join(dir, "good.json"), join(dir, "link.json"));
  writeFileSync(join(dir, "bytes.json"), Buffer.from([0x7b, 0xff, 0x7d])); writeFileSync(join(dir, "big.json"), '{"version":1' + " ".repeat(5000) + "}");
  for (const f of ["bad.json", "link.json", "bytes.json", "big.json", "missing.json", "."]) { const r = pack(f); assert.equal(r.status, 2, f + r.stderr); assert.match(r.stderr, /^refused: /); }
  assert.ok(!existsSync(join(dir, "out")));
});
test("the shipped Plugin.js imports only NSH and has no dynamic code or native access", () => {
  const code = readFileSync(join(root, "../dist/compact/Plugin.js"), "utf8");
  const imports = [...code.matchAll(/(?:\bfrom|\bimport)\s*["']([^"']+)["']/g)].map(m => m[1]);
  assert.ok(imports.length); for (const i of imports) assert.match(i, /^nsh(:rt|\/rt)?$/);
  assert.doesNotMatch(code, /\beval\b|\bFunction\s*\(|nativeModule|__nsh_import|\bimport\s*\(|\bfetch\b|XMLHttpRequest|WebSocket/);
});
