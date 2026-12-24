#!/usr/bin/env node
// Finds every samples/fresh-* package, mounts each contribution with invented data and reports what really happened.
// node matrix.mjs [samples folder] [--json]    Exits 1 if anything fails, nothing is found, or a plugin ends the run early.
import { readdir } from "node:fs/promises";
import { join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { isDeepStrictEqual } from "node:util";

const HERE = fileURLToPath(new URL(".", import.meta.url));
const READS = ["guide.read", "sports.read", "library.read"], VERBS = ["playback.request", "layout.write", "progress.write"];
const need = (ok, why) => { if (!ok) throw new Error(why); };
const say = value => JSON.stringify(value);

/** Four cards covering each mix of subtitle and action, and a second page. */
function data(seed, { cursor } = {}) {
  const tag = cursor ? `${seed}-more` : seed;
  return { title: `Synthetic ${tag}`, cards: [
    { id: `${tag}-1`, title: `${tag} one`, subtitle: "With details", action: `ref:${tag}-1` },
    { id: `${tag}-2`, title: `${tag} two`, action: `ref:${tag}-2` },
    { id: `${tag}-3`, title: `${tag} three`, subtitle: "" },
    { id: `${tag}-4`, title: `${tag} four` },
  ], ...(!cursor && { next: `cursor:${seed}` }) };
}
const EMPTY = { title: "Synthetic empty", cards: [] };

/** Passes calls through and writes down each one, including refusals the plugin hides. */
function watch(plugin, calls) {
  const spy = (op, call) => async (a, b) => {
    const entry = { op, grant: op === "fetch" ? "network" : a, value: op === "fetch" ? a : b, result: "pending" };
    calls.push(entry);
    try { const out = await call(a, b); entry.result = op === "request" ? out : "ok"; return out; } catch (error) { entry.result = error.message; throw error; }
  };
  return { ...plugin, contributions: plugin.contributions.map(c => ({ kind: c.kind, id: c.id, run: (ctx, q) => c.run(Object.freeze({ cancelled: ctx.cancelled, read: spy("read", ctx.read), fetch: spy("fetch", ctx.fetch), request: spy("request", ctx.request) }), q) })) };
}

export async function runMatrix({ samples = join(HERE, "../samples"), timeout = 2000 } = {}) {
  const root = resolve(samples), { mount, definePlugin } = await import(pathToFileURL(join(root, "../sdk/index.ts")).href);
  const packages = (await readdir(root)).filter(name => name.startsWith("fresh-")).sort(), results = [], notes = [], owners = new Map();
  const settle = async promise => {
    let timer; const late = new Promise((_, reject) => { timer = setTimeout(() => reject(new Error(`no answer in ${timeout} ms`)), timeout); });
    try { return await Promise.race([promise, late]); } finally { clearTimeout(timer); }
  };
  /** `run` returns its evidence, or throws. Undefined evidence is a failure: a check must say what it saw. */
  async function check(where, name, run) {
    try { const evidence = await run(); need(typeof evidence === "string" && evidence, "check gave no evidence"); results.push({ where, name, ok: true, evidence }); }
    catch (error) { results.push({ where, name, ok: false, evidence: String(error?.message ?? error) }); }
  }

  for (const name of packages) {
    let plugin;
    await check(name, "loads", async () => {
      const module = await settle(import(pathToFileURL(join(root, name, "index.ts")).href));
      need(module.plugin, "index.ts does not export plugin");
      plugin = definePlugin(module.plugin);
      return `${plugin.id} ${plugin.version}, ${plugin.contributions.length} contribution(s), needs ${plugin.permissions.join(", ") || "nothing"}`;
    });
    if (!plugin) continue;
    await check(name, "has its own plugin id", () => { const other = owners.get(plugin.id); owners.set(plugin.id, name); need(!other, `${plugin.id} is also used by ${other}`); return plugin.id; });

    const all = [], reads = plugin.permissions.filter(g => READS.includes(g)), verbs = plugin.permissions.filter(g => VERBS.includes(g));
    for (const { id, kind } of plugin.contributions) {
      const where = `${name}/${id}`;
      const session = ({ read = (_, q) => data("alpha", q), accept = true, approved = plugin.permissions } = {}) => {
        const seen = [], effects = [];
        const mounted = mount(watch(plugin, { push: c => { seen.push(c); all.push(c); } }), id, approved, { read: async (g, q) => read(g, q), fetch: async path => { throw new Error(`matrix has no data for ${path}`); }, request: async (verb, ref) => { effects.push(`${verb} ${ref}`); return accept; } });
        return { seen, effects, dispose: mounted.dispose, show: (q = {}, intent) => settle(mounted.show({ query: "", ...q }, intent)) };
      };

      let shown;
      await check(where, "shows data", async () => {
        const s = session(); shown = await s.show();
        const failed = s.seen.filter(c => c.op !== "request" && c.result !== "ok"); need(!failed.length, `hid a failed call: ${say(failed)}`);
        need(!reads.length || s.seen.some(c => c.op === "read"), "declares a read permission but read nothing");
        if (reads.length) need(!isDeepStrictEqual(shown, await session({ read: (_, q) => data("beta", q) }).show()), "shows the same page whatever the data");
        if (reads.length) need(shown.cards.length, "had four cards to use and showed none");
        return `${kind} ${say(shown.title)}, ${shown.cards.length} card(s): ${shown.cards.map(c => c.id).join(" ")}`;
      });
      await check(where, "is repeatable", async () => { const [a, b] = [await session().show(), await session().show()]; need(isDeepStrictEqual(a, b), "same data gave two different pages"); return "two mounts, same page"; });
      await check(where, "does nothing just by being shown", async () => { const s = session(); await s.show(); const tried = s.seen.filter(c => c.op === "request"); need(!tried.length && !s.effects.length, `asked to act with nothing selected: ${say(tried)}`); return "0 action requests"; });
      await check(where, "follows its next page", async () => {
        const s = session(), first = await s.show(); if (!first.next) { if (s.seen.some(c => c.op === "read")) notes.push({ where, text: "the host has another page, but this one doesn't offer it" }); return "offers no next page"; }
        await s.show({ cursor: first.next }); need(s.seen.some(c => c.op === "read" && c.value?.cursor === first.next), `offers ${say(first.next)} but never passes it on`); return `passed on ${say(first.next)}`;
      });
      if (reads.length) {
        let empty;
        await check(where, "copes with no data", async () => { empty = await session({ read: () => EMPTY }).show(); need(!/\b(alpha|beta)\b/.test(say(empty)), `still shows earlier data: ${say(empty)}`); return `${say(empty.title)}, ${empty.cards.length} card(s)`; });
        await check(where, "doesn't hide a failed read", async () => {
          let page; try { page = await session({ read: () => { throw new Error("synthetic outage"); } }).show(); } catch (error) { need(error.message === "synthetic outage", `failed for another reason: ${error.message}`); return "rejected with the host's error"; }
          need(!isDeepStrictEqual(page, empty), `an outage looks the same as no data: ${say(page.title)}`); return `says ${say(page.title)}`;
        });
        await check(where, "stops when closed", async () => {
          let release, reached; const waiting = new Promise(r => { reached = r; }), s = session({ read: () => new Promise(r => { release = r; reached(); }) });
          const show = s.show().then(() => "resolved", error => error.message); await settle(Promise.race([waiting, show])); s.dispose();
          const end = await show; need(end === "Expired", `expected Expired, got ${end}`); const before = s.seen.length; release(data("late")); await new Promise(r => setImmediate(r));
          need(s.seen.length === before, `carried on after closing: ${say(s.seen.slice(before))}`); need(await s.show().then(() => false, e => e.message === "Expired"), "opened again after closing"); return "Expired, no calls after late data";
        });
      }
      const denied = plugin.permissions.length ? [[], ...(plugin.permissions.length > 1 ? plugin.permissions.map(g => plugin.permissions.filter(x => x !== g)) : [])] : [];
      if (denied.length) await check(where, "won't open without every permission", () => {
        for (const approved of denied) { let error, s; try { s = session({ approved }); } catch (e) { error = e.message; } need(!s && error === "Not approved", `opened with only ${say(approved)}: ${error ?? "no error"}`); }
        return `refused ${denied.length} set(s): ${denied.map(a => `[${a}]`).join(" ")}`;
      });
      for (const verb of verbs) {
        const ref = shown?.cards.find(c => c.action)?.action;
        await check(where, `${verb} needs a selection, once`, async () => {
          need(ref, "shows no card with an action to select");
          const s = session(), intent = { verb, ref }; await s.show({ item: ref }); need(!s.effects.length, "acted without the host's approval");
          await s.show({ item: ref }, { verb, ref: "ref:other" }); need(!s.effects.length, "acted on an approval for something else");
          const yes = await s.show({ item: ref }, intent); await s.show({ item: ref }, intent);
          need(s.effects.length <= 1 && s.effects.every(e => e === `${verb} ${ref}`), `sent ${say(s.effects)}`);
          if (!s.effects.length) return "not used by this contribution";
          const no = session({ accept: false }), page = await no.show({ item: ref }, { verb, ref }); need(no.effects.length === 1, `declined request sent ${no.effects.length} times`);
          if (isDeepStrictEqual(page, yes)) notes.push({ where, text: `${verb}: the page is identical whether the host accepts or declines` });
          return `sent once: ${s.effects[0]}`;
        });
      }
    }
    await check(name, "asks only for what it declares", () => { const extra = [...new Set(all.map(c => c.grant).filter(g => !plugin.permissions.includes(g)))]; need(!extra.length, `also tried ${extra.join(", ")}`); return `${all.length} calls, all declared`; });
    if (plugin.permissions.length) await check(name, "uses every permission it declares", () => { const idle = plugin.permissions.filter(g => !all.some(c => c.grant === g && (c.result === "ok" || c.result === true))); need(!idle.length, `never succeeded with ${idle.join(", ")}`); return plugin.permissions.join(", "); });
  }
  const failed = results.filter(r => !r.ok).length;
  return { packages, checks: results.length, failed, ok: packages.length > 0 && results.length > 0 && failed === 0, results, notes };
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  let finished = false; // A plugin that exits the process, or never settles, must not look like a pass.
  process.on("exit", () => { if (!finished) { console.error("FAIL the run ended before the matrix finished"); process.exitCode = 1; } });
  const args = process.argv.slice(2), folder = args.find(a => !a.startsWith("--")), report = await runMatrix(folder ? { samples: folder } : {});
  if (args.includes("--json")) console.log(JSON.stringify(report, null, 2));
  else {
    for (const r of report.results) console.log(`${r.ok ? "ok  " : "FAIL"} ${r.where}: ${r.name} (${r.evidence})`);
    for (const n of report.notes) console.log(`note ${n.where}: ${n.text}`);
    console.log(`${report.packages.length} packages, ${report.checks} checks, ${report.failed} failed`);
    if (!report.packages.length) console.log("FAIL no fresh-* packages found");
  }
  finished = true; process.exitCode = report.ok ? 0 : 1;
}
