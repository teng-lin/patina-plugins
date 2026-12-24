// The TV pages under a remote. guides.py builds this copy with the TV pages
// forced on, because the test driver cannot report a TV. Patina's own journey
// tests cover which key does what.
import { expect, open, test } from "nsh/test";
import { tvFocusMap, tvMove, type TvFacts, type TvKey, type TvPlace } from "./focus";
import { sinceGuideTime } from "../clock";

type App = Awaited<ReturnType<typeof open>>;
const start = async (...scenes: string[]) => {
  const app = await open("./App.tsx", { width: 960, height: 540, platform: "linux" } as any);
  for (const scene of scenes) await app.press("id:set-" + scene);
  return app;
};
const nodes = (node: any): any[] => node ? [node, ...node.children.flatMap(nodes)] : [];
const controls = (app: App) => nodes(app.accessibility("id:uhf-guide")).filter((node) => node.role === "button" || node.role === "tab");
const MARKS = ["uhf-tv-focus", "uhf-tv-name-focus", "uhf-tv-rail-focus"];
const marks = (app: App) => MARKS.flatMap((id) => Array.from({ length: app.count("id:" + id) }, () => id)).join();
const box = (app: App, id: string) => app.layout("id:" + id)!;

const PLACES: [string, string[], string][] = [
  ["a programme", [], "uhf-tv-focus"], ["a channel name", ["name"], "uhf-tv-name-focus"], ["the guide's menu", ["rail"], "uhf-tv-rail-focus"],
  ["a Home card", ["home"], "uhf-tv-focus"], ["a card's options", ["home", "name"], "uhf-tv-name-focus"],
  ["a title", ["titles"], "uhf-tv-focus"], ["the category", ["category"], "uhf-tv-focus"], ["an episode", ["show"], "uhf-tv-focus"],
  ["a recording", ["captures"], "uhf-tv-focus"], ["a recording's options", ["sheet"], "uhf-tv-focus"],
  ["Home's menu", ["home", "rail"], "uhf-tv-rail-focus"], ["the menu, with a name kept", ["home", "name", "rail"], "uhf-tv-rail-focus"],
];
for (const [where, scenes, mark] of PLACES) {
  test("one thing looks focused: " + where, async () => {
    const app = await start(...scenes);
    expect(marks(app)).toBe(mark);
    const at = box(app, mark);
    expect(at.x >= 48 && at.y >= 27 && at.x + at.width <= 912 && at.y + at.height <= 513).toBe(true);
  });
}

test("the focus stays whole and safe from the first channel to the last", async () => {
  for (const page of ["guide", "home"]) for (const place of ["first", "last"]) {
    const app = await start(page, place);
    expect(marks(app)).toBe("uhf-tv-focus");
    const at = box(app, "uhf-tv-focus");
    expect(page + place + (at.x >= 48 && at.x + at.width <= 912 && at.y + at.height <= 513)).toBe(page + place + "true");
  }
});

// Every control on a page, by the way a remote reaches it. A control added to
// a page without a way there fails here.
test("each control on a page is one the remote reaches", async () => {
  for (const [page, more] of [["guide", []], ["home", ["Favorites", "Add playlist", "Channel options"]]] as const) {
    const app = await start(page);
    const all = controls(app).map((node) => node.name as string);
    const menu = ["Search", "Live TV", "Sports hub", "Continue watching", "Recently added", "Movies", "Shows", "Recordings", "Settings", ...more];
    expect(menu.filter((name) => !all.includes(name)).join()).toBe("");
    const rest = all.filter((name) => !menu.includes(name) && !/^(Amber|Birch|Cobalt|Dune|Ember|Fjord|Grove|Haven|Islet|Juniper) \d+, /.test(name));
    expect(rest.join()).toBe("");
  }
});

// Patina has no stop for these, so a TV page must not draw them.
test("library pages draw no control the remote cannot reach", async () => {
  for (const [page, root] of [["titles", "uhf-movies"], ["show", "uhf-shows-detail"], ["captures", "uhf-recordings"], ["sheet", "uhf-recordings"]]) {
    const app = await start(page);
    const names = nodes(app.accessibility("id:" + root)).filter((node) => node.role === "button").map((node) => node.name as string);
    expect(page + (names.length > 0)).toBe(page + "true");
    expect(names.filter((name) => /^(‹|›|Close|Back|Load more|Previous|Next ›|Return to player|Movies|Shows|Options)/.test(name)).join()).toBe("");
  }
});

test("the menu lists every place, in full words, while it has the focus", async () => {
  for (const [page, last] of [["guide", "Settings"], ["home", "Add playlist"]]) {
    const app = await start(page, "rail");
    const texts = app.texts();
    for (const label of ["Search", "Continue watching", "Recently added", "Recordings", last]) expect(texts.includes(label)).toBe(true);
    const rail = box(app, "uhf-tv-rail");
    expect(rail.y + rail.height <= 540).toBe(true);
  }
});

test("six channels show in full, long names included", async () => {
  const app = await start("messy");
  const shown = controls(app).filter((node) => node.role === "button").length;
  expect(shown >= 6).toBe(true);
  expect(app.texts().some((text) => text.startsWith("XX| BIRCH World Report HD+"))).toBe(true);
  const rows = box(app, "uhf-rows");
  expect(rows.y + 6 * 46 <= 513).toBe(true);
});

test("Down moves the mark one channel, and time stays", async () => {
  const app = await start();
  const before = box(app, "uhf-tv-focus");
  await app.press("id:set-down");
  expect(app.texts().find((text) => text.startsWith("focus:"))).toBe("focus:21 at 19:10");
  // The list scrolls under a mark that keeps its row.
  expect(box(app, "uhf-tv-focus").y).toBe(before.y);
});

test("the keys named on the page follow the focus", async () => {
  const hint = (app: App) => app.texts().find((text) => text.startsWith("OK "))!;
  const app = await start();
  expect(hint(app).startsWith("OK full screen")).toBe(true);
  await app.press("id:set-down");
  expect(hint(app).startsWith("OK play here")).toBe(true);
  await app.press("id:set-name");
  expect(hint(app).startsWith("OK channel options")).toBe(true);
});

// The map itself, as data. Every combination of the facts a move depends on.
const FACTS: TvFacts[] = (["live", "past", "upcoming", "none"] as const).flatMap((airing) =>
  Array.from({ length: 512 }, (_, bits) => ({ airing, playing: !!(bits & 1), earlier: !!(bits & 2), later: !!(bits & 4),
    before: !!(bits & 8), after: !!(bits & 16), above: !!(bits & 32), below: !!(bits & 64),
    seasons: !!(bits & 128), episodes: !!(bits & 256) })));
const PAGES = Object.keys(tvFocusMap) as (keyof typeof tvFocusMap)[];
const places = (page: keyof typeof tvFocusMap) => Object.keys(tvFocusMap[page]) as TvPlace[];
const ARROWS: TvKey[] = ["up", "down", "left", "right"];
// Every move a key can make from a place, whatever the facts.
const possible = (page: keyof typeof tvFocusMap, at: TvPlace, key: TvKey) => {
  const moves = tvFocusMap[page][at]![key], always = moves.findIndex((move) => !move.when);
  return always < 0 ? moves : moves.slice(0, always + 1);
};
// The places some press from `at` can lead to, itself included, within `presses`.
const within = (page: keyof typeof tvFocusMap, at: TvPlace, presses: number, keys: TvKey[]) => {
  const seen = new Set<TvPlace>([at]);
  for (let n = 0; n < presses; n++) for (const from of [...seen]) for (const key of keys)
    for (const { to } of possible(page, from, key)) if (to) seen.add(to);
  return seen;
};

test("arrows lead from each place on a page to all the others, and back", () => {
  for (const page of PAGES) for (const at of places(page)) {
    expect(page + at + [...within(page, at, 9, ARROWS)].sort().join()).toBe(page + at + places(page).sort().join());
    // Three at most: Groups has a stop for a group's options on the way out.
    for (const next of within(page, at, 1, ARROWS)) expect(page + at + next + within(page, next, 3, ARROWS).has(at)).toBe(page + at + next + "true");
  }
});

test("OK and Back always do something, and no list wraps", () => {
  for (const page of PAGES) for (const at of places(page)) for (const facts of FACTS) {
    for (const key of ["ok", "back"] as const) expect(page + at + key + !!tvMove(page, at, key, facts)).toBe(page + at + key + "true");
    for (const key of ARROWS) {
      const move = tvMove(page, at, key, facts);
      if (move?.step) expect(move.step < 0 ? facts.before : facts.after).toBe(true);
      if (move?.row) expect(move.row < 0 ? facts.above : facts.below).toBe(true);
      if (move?.time) expect(move.time < 0 ? facts.earlier : facts.later).toBe(true);
    }
  }
});

test("whatever the Menu key opens, the arrows and OK open on the same page", () => {
  for (const page of PAGES) {
    const acts = (key: TvKey) => places(page).flatMap((at) => possible(page, at, key).map((move) => move.act)).filter(Boolean);
    expect(page + acts("menu").filter((act) => !(["ok", ...ARROWS] as TvKey[]).some((key) => acts(key).includes(act))).join()).toBe(page);
  }
});

test("an earlier programme is a stop only while it can still be played", () => {
  const facts = { airing: "live", playing: false, later: true, before: true, after: true, above: true, below: true, seasons: false, episodes: false } as const;
  expect(tvMove("guide", "programme", "left", { ...facts, earlier: true })?.time).toBe(-1);
  expect(tvMove("guide", "programme", "left", { ...facts, earlier: false })?.to).toBe("name");
});

test("the red line marks the real minute, not the focused programme", () => {
  const now = new Date(2030, 0, 5, 22, 46);
  expect([sinceGuideTime("10:46 PM", now), sinceGuideTime("22:55", now), sinceGuideTime("9:55 PM", now)].join()).toBe("0,-9,51");
  // The host names another day in front of the time.
  expect(sinceGuideTime("Sun 6 · 10:46 PM", now) === undefined && sinceGuideTime("", now) === undefined).toBe(true);
});
