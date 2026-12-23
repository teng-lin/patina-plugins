import { open, test } from "nsh/test";
import { fixtures, windows } from "../../tools/fixtures.ts";
import { cellsFor, columnsFor, parseGeometry, step } from "../../tools/host.ts";
import { geometry } from "./case";

const plan = parseGeometry(geometry);
const event = (i: number) => "id:sports-event-0-" + i;
const page = { list: "sports-centre", cards: "sports-desk", rows: "sports-mosaic" }[plan.base];
const marker = "id:sports-focused-event";
const must = (ok: unknown, problem: string) => { if (!ok) throw new Error(problem); };
// All of it, or for one too tall to fit, enough to fill half the window.
const inView = (box: { y: number; height: number; clipped: boolean }, height: number) => box.height <= height / 2
  ? !box.clipped && box.y >= -0.5 && box.y + box.height <= height + 0.5
  : Math.min(box.y + box.height, height) - Math.max(box.y, 0) >= height / 2;
const start = async (fixture: string, [width, height]: [number, number], active: number) => {
  const app = await open("./App.tsx", { width, height: height + 40, storage: { case: JSON.stringify({ fixture, active, width, height }) } });
  await app.waitFor("id:host-area");
  return app;
};

for (const [name, facts] of Object.entries(fixtures)) for (const [size, window] of Object.entries(windows)) {
  const [width, height] = window;
  const columns = columnsFor(plan, width), cells = cellsFor(plan, facts.length, columns);
  // The last game too, so a long page has to scroll to it.
  for (const active of facts.length > 1 ? [0, facts.length - 1] : [0]) test(`${name}, ${size}${active ? ", last game active" : ""}`, async () => {
    const app = await start(name, window, active);
    must(app.shows(`text:host api 2 ${plan.base}`), "api or geometry is not what the manifest says");
    must(app.count("id:" + page) === 1, `the outermost view needs testID ${page}`);
    const back = app.layout("id:sports-corner-back");
    must(app.count("id:sports-corner-back") === 1 && back, "there must be one Back button with testID sports-corner-back");
    must(back!.width >= 44 && back!.height >= 44, "Back is smaller than 44 by 44 points");
    must(back!.x >= 0 && back!.y >= 0 && back!.x + back!.width <= width && back!.y + back!.height <= height, "Back is outside the window");
    must(app.count(marker) === (facts.length ? 1 : 0), "testID sports-focused-event must be on the active game only");
    const boxes = facts.map((fact, i) => {
      must(app.count(event(i)) === 1, `game ${i + 1} must be drawn once, with testID={game.id}`);
      must(app.count(`${event(i)} >> text:${fact.title}`) > 0, `game ${i + 1} doesn't show its title word for word`);
      const box = app.layout(event(i))!;
      must(box.width >= 44 && box.height >= 44, `game ${i + 1} is smaller than 44 by 44 points`);
      must(box.x >= 0 && box.x + box.width <= width + 0.5, `game ${i + 1} runs past the side of the window`);
      return box;
    });
    // Where games are drawn has to match where the arrows go.
    boxes.forEach((a, i) => boxes.slice(i + 1).forEach((b, n) => {
      const j = i + 1 + n, below = b.y >= a.y + a.height - 0.5, after = b.x >= a.x + a.width - 0.5;
      const sameRow = cells[i]![0] === cells[j]![0];
      if (sameRow) must(after && b.y < a.y + a.height && a.y < b.y + b.height, `games ${i + 1} and ${j + 1} share slotRow ${cells[i]![0]} but aren't side by side`);
      else must(below, `game ${j + 1} is in a later slotRow than game ${i + 1} but isn't below it`);
    }));
    if (facts.length) {
      must(app.count(`${event(active)} >> ${marker}`) === 1, "sports-focused-event must be inside the active game");
      must(app.count(`${marker} >> text:${facts[active]!.title}`) > 0, "sports-focused-event must contain the active game's title");
      must(inView(app.layout(event(active))!, height), "the active game is off screen: reveal it when it becomes active");
    }
  });
}

test("presses", async () => {
  const app = await start("evening", windows.desktop!, 0);
  let calls = "host calls ";
  const heard = (what: string, how: string) => { calls += what + ";"; must(app.texts().includes(calls), `${how}: expected "${calls}", got "${app.texts().find(t => t.startsWith("host calls"))}"`); };
  await app.press("id:sports-corner-back"); heard("back", "pressing Back");
  for (const i of [0, 1, 3]) { await app.press(event(i)); heard("watch " + i, `pressing game ${i + 1}`); }
  await app.longPress(event(1)); heard("details 1", "holding game 2");
}, 15000);

test("arrows", async () => {
  const facts = fixtures.many!, [width, height] = windows.desktop!, app = await start("many", [width, height], 0);
  const cells = cellsFor(plan, facts.length, columnsFor(plan, width));
  let at = 0;
  for (const arrow of ["Down", "Right", "Down", "Down", "Right", "Down", "Down", "Down", "Down", "Left", "Down", "Up", "Up", "Up"] as const) {
    at = step(cells, at, arrow) ?? at;
    await app.press("id:host-" + arrow);
    must(app.count(`${event(at)} >> ${marker}`) === 1 && app.count(marker) === 1, `after ${arrow}, game ${at + 1} should be the marked one`);
    must(inView(app.layout(event(at))!, height), `after ${arrow}, game ${at + 1} is off screen: reveal it when it becomes active`);
  }
}, 15000);
