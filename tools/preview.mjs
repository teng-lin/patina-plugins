// Writes one self-contained page that draws a packaged plugin with browser CSS.
// It is close to NSH, not the same: fonts, wrapping and native effects differ.
import { readFileSync } from "node:fs";
import * as nodeModule from "node:module";
import { join } from "node:path";

/** NSH renderer functions that both the preview and the package check allow. */
export const helpers = ["element", "text", "append", "insert", "prop", "bindProp", "component", "spread"];

function browser(manifest, plugin, host, fixtures) {
  const $ = id => document.getElementById(id);
  const plan = host.parseGeometry(manifest.geometry);
  const unitless = new Set(["flex", "flexGrow", "flexShrink", "opacity", "fontWeight", "zIndex", "aspectRatio", "order"]);
  const pairs = { Horizontal: ["Left", "Right"], Vertical: ["Top", "Bottom"] };
  const ignored = new Set();
  function paint(el, style) {
    if (Array.isArray(style)) return style.forEach(part => paint(el, part));
    if (!style) return;
    for (const [key, value] of Object.entries(style)) {
      if (value == null) continue;
      const both = /^(padding|margin)(Horizontal|Vertical)$/.exec(key);
      const css = key === "fontVariant" ? "fontVariantNumeric" : key;
      const text = key === "flex" && typeof value === "number" ? (value > 0 ? `${value} 1 0%` : "0 0 auto") : key === "fontVariant" ? value.join(" ") : typeof value === "number" && !unitless.has(key) ? value + "px" : String(value);
      if (both) for (const side of pairs[both[2]]) el.style[both[1] + side] = text;
      else if (css in el.style && typeof value !== "object" || key === "fontVariant") el.style[css] = text;
      else ignored.add("style " + key);
    }
  }
  const revealed = [];
  const setters = {
    testID: (el, v) => { if (v) el.dataset.testid = v; }, role: (el, v) => el.setAttribute("role", v === "header" ? "heading" : v),
    accessibilityLabel: (el, v) => el.setAttribute("aria-label", v), style: paint,
    contentStyle: (el, v) => paint(el.content, v),
    onPress: (el, v) => { el.style.cursor = "pointer"; el.addEventListener("click", e => { e.stopPropagation(); if (!el.held) v?.(); }); },
    onLongPress: (el, v) => { let timer; el.addEventListener("pointerdown", () => { el.held = false; timer = setTimeout(() => { el.held = true; v?.(); }, 500); }); for (const end of ["pointerup", "pointerleave", "pointercancel"]) el.addEventListener(end, () => clearTimeout(timer)); },
    ref: (el, v) => { if (typeof v === "function") revealed.push(() => v({ reveal: (to = {}) => el.scrollIntoView({ block: to.vertical ?? "start", inline: "nearest" }) })); },
  };
  const rt = {
    element(tag) {
      const el = document.createElement("div");
      if (!["view", "text", "scroll"].includes(tag)) ignored.add("<" + tag + ">");
      el.className = "n-" + tag;
      if (tag === "scroll") { el.content = document.createElement("div"); el.content.className = "n-view"; el.append(el.content); }
      return el;
    },
    text: value => document.createTextNode(value),
    append: (el, child) => void (el.content ?? el).append(child),
    prop(el, name, value) { if (value === undefined) return; (setters[name] ?? (() => ignored.add(name)))(el, value); },
    bindProp: (el, name, get) => rt.prop(el, name, get()),
    spread: (el, get) => { for (const [name, value] of Object.entries(typeof get === "function" ? get() : get)) rt.prop(el, name, value); },
    component: (make, props) => make(props),
    insert(el, value, before = null) {
      if (typeof value === "function") value = value();
      if (Array.isArray(value)) return value.forEach(item => rt.insert(el, item, before));
      if (value == null || typeof value === "boolean") return;
      (el.content ?? el).insertBefore(value instanceof Node ? value : document.createTextNode(value), before);
    },
  };
  const { render } = plugin(rt);

  const at = new URLSearchParams(location.hash.slice(1));
  const fill = (select, names, first) => { select.replaceChildren(...names.map(name => new Option(name))); select.value = names.includes(first) ? first : names[0]; };
  fill($("games"), Object.keys(fixtures.fixtures), at.get("games") ?? "evening");
  fill($("size"), Object.keys(fixtures.windows), at.get("size") ?? "desktop");
  let active = 0;
  function draw() {
    const facts = fixtures.fixtures[$("games").value], [width, height] = fixtures.windows[$("size").value];
    const stage = $("stage"), scale = Math.min(1, (innerWidth - 32) / width, Math.max(0.3, (innerHeight - 150) / height));
    Object.assign(stage.style, { width: width + "px", height: height + "px", zoom: scale });
    revealed.length = 0;
    stage.replaceChildren();
    try { rt.insert(stage, render(host.screenFor(plan, facts, active, width, height, what => { $("log").textContent = "Host heard: " + what; }))); }
    catch (e) { stage.textContent = "render() failed: " + e; }
    revealed.forEach(run => run());
    $("notes").textContent = ignored.size ? "Not shown here: " + [...ignored].join(", ") : "";
  }
  const restart = () => { active = 0; draw(); };
  $("games").onchange = $("size").onchange = restart;
  addEventListener("resize", draw);
  addEventListener("keydown", e => {
    if (!e.key.startsWith("Arrow") || e.target instanceof HTMLSelectElement) return;
    e.preventDefault();
    const facts = fixtures.fixtures[$("games").value], [width] = fixtures.windows[$("size").value];
    if (!facts.length) return;
    const next = host.step(host.cellsFor(plan, facts.length, host.columnsFor(plan, width)), active, e.key.slice(5));
    $("log").textContent = next === undefined ? "No game that way" : "Game " + (next + 1);
    if (next !== undefined) { active = next; draw(); }
  });
  restart();
}

/** Removes types. Node marks this experimental and would print a warning on every run. */
function untyped(source) {
  const warn = process.emitWarning;
  process.emitWarning = () => {};
  try { return nodeModule.stripTypeScriptTypes(source); } finally { process.emitWarning = warn; }
}

/** An ES module's source as a function body that returns its exports. */
function body(source) {
  const names = [];
  const code = source.replace(/^import\s*(\{[^}]*\})\s*from\s*"nsh:rt";?$/gm, (_, list) => `const ${list.replaceAll(" as ", ": ")} = rt;`)
    .replace(/^export\s*\{([^}]*)\};?$/gm, (_, list) => { for (const item of list.split(",").map(s => s.trim()).filter(Boolean)) { const [local, as = local] = item.split(/\s+as\s+/); names.push(`${as}: ${local}`); } return ""; })
    .replace(/^export (?=(?:const|function) (\w+))/gm, (_, name) => { names.push(name); return ""; });
  return `"use strict";\n${code}\nreturn { ${names.join(", ")} };`;
}

export function previewPage(root, manifest, plugin) {
  const typed = name => body(untyped(readFileSync(join(root, "tools", name), "utf8")).replace(/^import type.*$|^\s*import\s*\{[^}]*\}\s*from "\.\/host\.ts";?$/gm, ""));
  const script = `(${browser})(${JSON.stringify(manifest)}, rt => {${body(plugin)}}, (() => {${typed("host.ts")}})(), (() => {${typed("fixtures.ts")}})());`.replaceAll("</", "<\\/").replaceAll("<!--", "<\\!--");
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'">
<title>${manifest.id} preview</title>
<style>
body { margin: 16px; font: 15px system-ui, sans-serif; background: #e8ecee; color: #18262e; }
header { display: flex; flex-wrap: wrap; gap: 8px 20px; align-items: center; margin-bottom: 12px; }
h1 { font-size: 18px; margin: 0; } select { font: inherit; padding: 4px 8px; } p { margin: 10px 0 0; }
#stage { overflow: hidden; background: #000; position: relative; user-select: none; line-height: normal; }
#stage * { box-sizing: border-box; min-width: auto; }
.n-view, .n-scroll { display: flex; flex-direction: column; flex-shrink: 0; position: relative; border: 0 solid; }
.n-text { flex-shrink: 0; white-space: pre-wrap; overflow-wrap: break-word; font-size: 14px; }
.n-scroll { overflow: auto; scrollbar-width: none; } .n-scroll > .n-view { flex-shrink: 0; }
</style></head><body>
<header><h1>${manifest.id}</h1><label>Games <select id="games"></select></label><label>Window <select id="size"></select></label><span>Arrow keys move. Click to watch, hold for details.</span></header>
<div id="stage"></div>
<p id="log" role="status">&nbsp;</p><p id="notes"></p>
<p>Drawn with browser CSS from made-up games. Fonts and wrapping can differ in the app.</p>
<script>${script}</script></body></html>
`;
}
