// The TV pages under a remote. guides.py builds this copy with the TV pages
// forced on, because the test driver cannot report a TV. Patina's own journey
// tests cover which key does what.
import { expect, open, test } from "nsh/test";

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
