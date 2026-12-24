// The preview SDK and four contributors, unchanged. Runs in Node (V8) and in NSH (QuickJS): plain language features only,
// no timers, no console, no Node or browser objects.
import { MAX_CARDS } from "../sdk/limits.ts";
import { definePlugin, mount } from "../sdk/index.ts";
import type { Broker, Card, Grant, Intent, Page, Request } from "../sdk/index.ts";
import { plugin as cinema } from "../samples/fresh-cinema/index.ts";
import { plugin as guide } from "../samples/fresh-guide/index.ts";
import { plugin as watch } from "../samples/fresh-watch/index.ts";
import { plugin as pin } from "../samples/fresh-widget/index.ts";

export type Result = Readonly<{ name: string; ok: boolean; detail: string }>;
type Mount = typeof mount;
const plugins = { cinema, guide, watch, pin };
type Name = keyof typeof plugins;
const names = Object.keys(plugins) as Name[];

/** Which engine this is, from its own wording of a type error, so a run can't claim the wrong one. */
export function engine(): string {
  try { (null as any).x; } catch (e) {
    const text = String((e as Error).message);
    if (text.startsWith("cannot read property 'x'")) return "quickjs";
    if (text.startsWith("Cannot read properties of null")) return "v8";
    return "unknown: " + text;
  }
  return "unknown";
}

function same(got: unknown, want: unknown, what: string) {
  const a = JSON.stringify(got), b = JSON.stringify(want);
  if (a !== b) throw Error(`${what}: got ${a}, expected ${b}`);
}
/** How a call ended, as text. Covers a throw, a rejection and a normal finish. */
async function end(run: () => unknown): Promise<string> {
  try { await run(); return "finished"; } catch (e) { return String((e as Error).message); }
}
/** Open every gate before waiting on a page, so a broken SDK fails a case instead of hanging the run. */
function gate() {
  let open = () => {};
  const wait = new Promise<void>((done) => { open = done; });
  return { wait, open };
}

const feeds: Record<"library.read" | "sports.read" | "guide.read", readonly Card[]> = {
  "library.read": [{ id: "film", title: "Salt Meridian", subtitle: "42 min left", action: "play:film" }, { id: "show", title: "Harbour Lights", action: "play:show" }],
  "sports.read": [{ id: "g1", title: "Tidewater v Copperhill", subtitle: "Final", action: "game:g1" }],
  "guide.read": [{ id: "news", title: "Meridian News", subtitle: "Evening bulletin", action: "guide:news" }, { id: "kids", title: "Paper Boats" }, { id: "music", title: "Lowland Music", subtitle: "", action: "guide:music" }],
};
/** A host that records reads and effects and says yes to every request, so only the SDK and plugins can hold one back. */
function host(change: Partial<Broker> = {}, cards = feeds) {
  const effects: string[] = [], reads: string[] = [];
  const broker: Broker = {
    async read(grant) { reads.push(grant); return { title: "Host", cards: cards[grant] }; },
    async fetch() { throw Error("No network"); },
    async request(verb, ref) { effects.push(verb + " " + ref); return true; },
    ...change,
  };
  return { broker, effects, reads };
}
const q = (item?: string): Request => (item === undefined ? { query: "" } : { query: "", item });
const press = (verb: Intent["verb"], ref: string): Intent => ({ verb, ref });

export async function runCases(use: Mount = mount): Promise<Result[]> {
  const open = (name: Name, h = host(), grants: readonly Grant[] = plugins[name].permissions) => use(plugins[name], plugins[name].contributions[0]!.id, grants, h.broker);
  const cases: Record<string, () => Promise<void>> = {
    "opening shows each page and causes no effect": async () => {
      const seen: string[] = [];
      for (const name of names) {
        const h = host(), page = await open(name, h).show(q());
        seen.push(`${page.title}: ${page.cards.map((c) => c.id)}`); same([h.effects, h.reads.length], [[], 1], name);
      }
      same(seen, ["Continue Watching Movies and Shows: film,show", "Channels missing guide data: kids", "Sports favorites: g1", "Pin reminders: news,music"], "pages");
    },
    "an item without a press does nothing": async () => {
      for (const [name, item] of [["cinema", "play:film"], ["pin", "guide:news"]] as const) { const h = host(); await open(name, h).show(q(item)); same(h.effects, [], name); }
    },
    "one press acts once and a new press acts again": async () => {
      const h = host(), s = open("cinema", h), one = press("playback.request", "play:film");
      await s.show(q("play:film"), one); await s.show(q("play:film"), one); await open("cinema", h).show(q("play:film"), one);
      same(h.effects, ["playback.request play:film"], "one press");
      await s.show(q("play:film"), press("playback.request", "play:film")); same(h.effects.length, 2, "new press");
    },
    "a press for another item, another verb or an unlisted item does nothing": async () => {
      const h = host(), s = open("cinema", h);
      await s.show(q("play:show"), press("playback.request", "play:film")); await s.show(q("play:film"), press("layout.write", "play:film")); await s.show(q("play:gone"), press("playback.request", "play:gone"));
      same(h.effects, [], "effects");
    },
    "pinning reports what happened": async () => {
      const h = host(), s = open("pin", h), one = press("layout.write", "guide:news");
      const done = await s.show(q("guide:news"), one); same([done.title, done.cards[0]!.subtitle], ["Pinned: Meridian News", "Pinned - Evening bulletin"], "pressed");
      same((await s.show(q("guide:news"), one)).title, "Pin declined: Meridian News", "same press"); same((await s.show(q("guide:gone"))).title, "Reminder unavailable", "unlisted");
      same(h.effects, ["layout.write guide:news"], "effects");
    },
    "long text is cut without splitting an emoji": async () => {
      const title = "a".repeat(238) + "\u{1F3C0}".repeat(9), cards = { ...feeds, "guide.read": [{ id: "x", title, action: "guide:x" }] };
      const page = await open("pin", host({}, cards)).show(q("guide:x"), press("layout.write", "guide:x"));
      same(page.title, "Pinned: " + "a".repeat(238) + "\u{1F3C0}".repeat(3) + "...", "title");
    },
    "sports shows only what the host sent": async () => {
      same((await open("watch").show(q())).cards, feeds["sports.read"], "cards");
      const none = host({}, { ...feeds, "sports.read": [] });
      same([(await open("watch", none).show(q())).title, (await open("watch", none).show({ query: "tide" })).title], ["No sports favorites to show.", "No sports favorites match your search."], "empty");
    },
    "a missing grant stops the page before any read": async () => {
      for (const name of names) for (const left of plugins[name].permissions) {
        const h = host(); same([await end(() => open(name, h, plugins[name].permissions.filter((g) => g !== left))), h.reads], ["Not approved", []], name + " without " + left);
      }
    },
    "closing mid-read ends the page and drops the press": async () => {
      const g = gate(), h = host({ async read() { await g.wait; return { title: "Host", cards: feeds["library.read"] }; } }), s = open("cinema", h);
      const ended = end(() => s.show(q("play:film"), press("playback.request", "play:film")));
      s.dispose(); g.open(); same(await ended, "Expired", "open page"); for (let i = 0; i < 20; i++) await null; // let the abandoned read run on
      same([h.effects, await end(() => s.show(q()))], [[], "Expired"], "after closing");
    },
    "a newer page replaces an older one": async () => {
      const g = gate(); let n = 0;
      const s = open("cinema", host({ async read() { if (!n++) await g.wait; return { title: "Host", cards: feeds["library.read"] }; } }));
      const old = end(() => s.show(q())), page = await s.show(q()); g.open(); same([await old, page.cards.length], ["Expired", 2], "pages");
    },
    "closing during an effect doesn't repeat or undo it": async () => {
      const g = gate(), begun = gate(), effects: string[] = [];
      const s = open("cinema", host({ async request(_, ref) { effects.push(ref); begun.open(); await g.wait; return true; } })), one = press("playback.request", "play:film");
      const ended = end(() => s.show(q("play:film"), one)); await Promise.race([begun.wait, ended]); s.dispose(); g.open(); same(await ended, "Expired", "page");
      await open("cinema", host({ async request(_, ref) { effects.push(ref); return true; } })).show(q("play:film"), one); same(effects, ["play:film"], "effects");
    },
    "bad requests and host data are refused": async () => {
      const h = host(), s = open("cinema", h), bad = "Invalid plugin data";
      for (const r of [null, { query: "a\u0000" }, { query: "a".repeat(257) }, { query: "", item: " " }]) same(await end(() => s.show(r as Request)), bad, JSON.stringify(r));
      same(h.reads, [], "reads");
      for (const page of [null, { title: "", cards: [] }, { title: "x", cards: [null] }, { title: "x", cards: [{ id: "a", title: "a" }, { id: "a", title: "b" }] }]) same(await end(() => open("cinema", host({ read: async () => page as unknown as Page })).show(q())), bad, JSON.stringify(page));
    },
    "a full page fits and one more card doesn't": async () => {
      const list = (n: number) => host({}, { ...feeds, "library.read": Array.from({ length: n }, (_, i) => ({ id: "c" + i, title: "Film " + i })) });
      same((await open("cinema", list(MAX_CARDS)).show(q())).cards.length, MAX_CARDS, "full"); same(await end(() => open("cinema", list(MAX_CARDS + 1)).show(q())), "Invalid plugin data", "over");
    },
    "manifest rules hold": async () => {
      const make = (change: object) => end(() => definePlugin({ ...cinema, ...change } as typeof cinema));
      same([await make({}), await make({ version: "1.0.0-rc.1+b2" }), await make({ version: "1.0" }), await make({ id: "Nope" }), await make({ permissions: ["all"] }), await make({ api: 2 })],
        ["finished", "finished", "Invalid manifest semver", "Invalid manifest plugin id", "Invalid manifest enum", "Invalid manifest api"], "manifests");
    },
  };
  const results: Result[] = [];
  for (const [name, run] of Object.entries(cases)) {
    const detail = await end(run);
    results.push({ name, ok: detail === "finished", detail: detail === "finished" ? "" : detail });
  }
  return results;
}

/** Broken session wrappers, each with a case that must notice. Without this a run could pass by checking nothing. */
export async function runFaults(): Promise<Result[]> {
  const faults: Record<string, readonly [Mount, string]> = {
    "a press can be used twice": [(p, id, g, b) => { const s = mount(p, id, g, b); return { ...s, show: (r, i) => s.show(r, i && { ...i }) }; }, "one press acts once and a new press acts again"],
    "any item counts as pressed": [(p, id, g, b) => { const s = mount(p, id, g, b); return { ...s, show: (r) => s.show(r, r?.item === undefined ? undefined : { verb: p.permissions[1] as Intent["verb"], ref: r.item }) }; }, "an item without a press does nothing"],
    "missing grants are ignored": [(p, id, _, b) => mount(p, id, p.permissions, b), "a missing grant stops the page before any read"],
    "closing does nothing": [(p, id, g, b) => ({ ...mount(p, id, g, b), dispose() {} }), "closing during an effect doesn't repeat or undo it"],
  };
  const results: Result[] = [];
  for (const [name, [broken, notice]] of Object.entries(faults)) {
    const failed = (await runCases(broken)).filter((r) => !r.ok).map((r) => r.name);
    results.push({ name, ok: failed.includes(notice), detail: failed.join("; ") || "no case noticed" });
  }
  return results;
}
