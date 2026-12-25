// How the UHF pages move and go back, over a long synthetic lineup.
// Run with python3 -B src/guides.py build uhf <new folder>.
import { expect, open, test } from "nsh/test";

const desktop = { width: 1280, height: 720, platform: "linux" } as const;
const phone = { width: 390, height: 844, platform: "ios" } as const;
type App = Awaited<ReturnType<typeof open>>;
// The clock on the wall, which starts where the guide does.
const at = (hour: number, minute: number) => new Date(2026, 0, 15, hour, minute).getTime();
const start = (size: { width: number; height: number; platform?: string }, time = at(19, 10)) =>
  open("./App.tsx", { ...size, clock: { time } } as any);
const journal = (app: App) => (app.texts().find((t) => t.startsWith("journal:")) ?? "journal:").slice(8).split("|").filter(Boolean);
const place = (app: App) => app.texts().find((t) => t.startsWith("focus:"))!;
const looksOnly = (app: App) => {
  const bad = journal(app).filter((entry) => !/^(rows|time) -?\d+$/.test(entry));
  expect(bad.join()).toBe("");
};

for (const [name, size] of [["desktop", desktop], ["phone", phone]] as const) {
  test(name + ": the schedule is a timeline without step buttons", async () => {
    const app = await start(size);
    expect(app.count("id:uhf-ruler")).toBe(1);
    expect(app.texts().includes("Up next")).toBe(false);
    for (const id of ["uhf-guide-earlier", "uhf-guide-later", "uhf-guide-rows-up", "uhf-guide-rows-down", "uhf-page-up", "uhf-page-down"])
      expect(app.count("id:" + id)).toBe(0);
    await app.press("id:set-home");
    for (const id of ["uhf-home-prev", "uhf-home-next"]) expect(app.count("id:" + id)).toBe(0);
  });

  test(name + ": the picture corner is clear and inside the page", async () => {
    const app = await start(size);
    const video = app.layout("id:video")!, hole = app.layout("id:uhf-picture")!;
    expect(JSON.stringify(hole)).toBe(JSON.stringify(video));
    expect(video.width < size.width && video.height < size.height * 0.4).toBe(true);
    expect(Math.abs(video.width / video.height - 16 / 9) < 0.03).toBe(true);
    const rows = app.layout("id:uhf-rows")!;
    expect(rows.y >= video.y + video.height).toBe(true);
  });

  test(name + ": one Back button in one place", async () => {
    const app = await start(size);
    const at = (id: string) => { const b = app.layout("id:" + id)!; return [b.x, b.y, b.width, b.height].join(); };
    const guide = at("uhf-home-open");
    for (const [scene, id] of [["movies", "uhf-movies-close"], ["movie", "uhf-movies-close"], ["recordings", "uhf-recordings-close"]]) {
      await app.press("id:set-" + scene);
      expect(scene + " " + at(id!)).toBe(scene + " " + guide);
      expect(app.count("text:Close")).toBe(0);
    }
  });
}

test("phone: a drag moves channels continuously and never tunes", async () => {
  const app = await start(phone);
  const row = () => app.layout("text:/^Islet 18$/")!.y;
  const before = row();
  await app.dragAndHold("id:uhf-rows", { x: 0, y: -90 });
  // The channel follows the finger, less the distance that starts a drag,
  // although the host has moved its window meanwhile.
  const held = row();
  expect(journal(app).length > 0 && before - held >= 65 && before - held <= 90).toBe(true);
  await app.wait(200);
  await app.drop();
  expect(row()).toBe(held); // No row snaps, and nothing coasts from rest.
  for (let i = 0; i < 4; i++) await app.drag("id:uhf-rows", { x: 0, y: -260 });
  expect(Number(/focus:(\d+)/.exec(place(app))![1]) > 28).toBe(true);
  looksOnly(app);
});

test("phone: a sideways drag moves time and never tunes", async () => {
  const app = await start(phone);
  await app.drag("id:uhf-rows", { x: -110, y: 0 });
  expect(place(app)).toBe("focus:20 at 19:40");
  await app.drag("id:uhf-rows", { x: 110, y: 0 });
  expect(place(app)).toBe("focus:20 at 19:10");
  looksOnly(app);
});

for (const scene of ["guide", "home"]) {
  test(`phone: a press that ends a pan on ${scene} is ignored until the next touch`, async () => {
    const app = await start(phone);
    if (scene === "home") await app.press("id:set-home");
    const row = scene === "home" ? "id:uhf-guide-8" : "role:button[/^Juniper 19/]";
    const chosen = () => journal(app).filter((entry) => /^(select|menu)/.test(entry)).join();
    await app.touch([{ id: 1, actions: [{ type: "down", target: row, position: { x: 100, y: 20 } },
      { type: "move", position: { x: 85, y: 20 } }, { type: "up" }] }]);
    await app.press("id:set-late");
    await app.press(row);
    await app.press("id:set-late");
    await app.longPress(row);
    expect(chosen()).toBe("");
    await app.press(row);
    expect(chosen()).toMatch(/^select \d+$/);
  });
}

test("phone: keys take over from a finger and show the focused channel", async () => {
  const app = await start(phone);
  await app.drag("id:uhf-rows", { x: 0, y: -260 });
  await app.press("id:set-down");
  const rows = app.layout("id:uhf-rows")!, focus = app.layout("id:uhf-guide-focus")!;
  expect(focus.y >= rows.y - 1 && focus.y + focus.height <= rows.y + rows.height + 1).toBe(true);
});

test("phone: a drag resting on half a step does not flip time back and forth", async () => {
  // Half a step is 60 points at this width. The test driver moves in quarters
  // of 80 and the first starts the drag, so the timeline moves exactly 60.
  const app = await open("./App.tsx", { ...phone, width: 398 });
  expect(app.layout("id:uhf-time")!.width).toBe(240);
  await app.dragAndHold("id:uhf-rows", { x: -80 });
  await app.wait(100);
  expect(journal(app).length < 2 ? "" : journal(app).slice(0, 4).join()).toBe("");
  await app.wait(200);
  await app.drop();
  expect(app.layout("id:uhf-time")!.x).toBe(98); // The timeline settles.
});

for (const [width, height] of [[820, 1180], [844, 390], [1024, 600], [960, 540], [1280, 720], [390, 844]] as const) {
  test(`${width}x${height}: the controls are clear of the picture and the rows`, async () => {
    const app = await open("./App.tsx", { width, height, platform: "ios" });
    const now = app.layout("id:uhf-guide-now")!, time = app.layout("id:uhf-time")!, video = app.layout("id:video")!;
    expect(now.y + now.height <= time.y).toBe(true);
    expect(now.x >= video.x + video.width || now.y >= video.y + video.height).toBe(true);
    expect(app.layout("id:uhf-rows")!.height > 60).toBe(true);
  });
}

test("phone: a jump that is not a drag keeps the focused channel in view", async () => {
  for (const scene of ["first", "last", "back", "ahead"]) {
    const app = await start(phone);
    if (scene === "back") await app.press("id:set-twelve");
    await app.press("id:set-" + scene);
    const rows = app.layout("id:uhf-rows")!, focus = app.layout("id:uhf-guide-focus");
    expect(focus && focus.y >= rows.y - 1 && focus.y + focus.height <= rows.y + rows.height + 1 ? "" : scene + " lost focus").toBe("");
  }
});

test("phone: a page that covers the guide mid-drag stops it", async () => {
  const app = await start(phone);
  await app.dragAndHold("id:uhf-rows", { y: -90 });
  await app.press("id:set-cover");
  const before = journal(app).length;
  await app.drop();
  await app.wait(300);
  expect(journal(app).length).toBe(before);
  looksOnly(app);
});

test("an older host with a full-window picture keeps the same layout", async () => {
  const app = await start(desktop);
  const slot = JSON.stringify(app.layout("id:uhf-picture"));
  await app.press("id:set-full");
  expect(app.layout("id:video")!.width).toBe(1280);
  expect(JSON.stringify(app.layout("id:uhf-picture"))).toBe(slot);
  expect(app.count("id:uhf-ruler")).toBe(1);
});

test("Home offers the next channels to a screen reader", async () => {
  const app = await start(phone);
  await app.press("id:set-home");
  const all = (node: any): any[] => node ? [node, ...node.children.flatMap(all)] : [];
  expect(all(app.accessibility("id:design")).filter((node) => node.role === "adjustable").map((node) => node.name).join()).toBe("Channels");
});

const SECTIONS = ["Search", "Live TV", "Sports hub", "Continue watching", "Recently added", "Movies", "Shows", "Recordings", "Settings"];
const nodes = (node: any): any[] => node ? [node, ...node.children.flatMap(nodes)] : [];
const inside = (app: any, id: string, height: number) => {
  const box = app.layout("id:" + id);
  return !!box && box.y >= 0 && box.y + box.height <= height;
};

for (const [width, height] of [[1280, 720], [1366, 768], [1920, 1080]]) {
  test(`${width}x${height}: Home has no picture and its whole menu fits`, async () => {
    const app = await start({ width, height });
    await app.press("id:set-home");
    expect(app.count("id:uhf-picture")).toBe(0);
    const entries = ["uhf-home-reset", "uhf-home-favorites", ...SECTIONS.map((_, n) => "uhf-home-nav-" + n), "uhf-home-logo"];
    expect(entries.filter((id) => !inside(app, id, height)).join()).toBe("");
    expect(app.count("id:uhf-add-playlist")).toBe(0);
    expect(app.texts().includes("PATINA")).toBe(false);
    // Settings stands at the foot, apart from the rest.
    const box = (n: number) => app.layout("id:uhf-home-nav-" + n)!, last = box(SECTIONS.length - 1), before = box(SECTIONS.length - 2);
    expect(height - last.y - last.height < 40).toBe(true);
    if (height > 800) expect(last.y - before.y - before.height > 40).toBe(true);
    // The player is still one press away, and playing changes nothing here.
    expect(app.count("id:uhf-guide-preview")).toBe(1);
    const menu = app.layout("id:uhf-home-reset")!.y;
    await app.press("id:set-idle");
    expect(app.layout("id:uhf-home-reset")!.y).toBe(menu);
  });

  test(`${width}x${height}: the page has no side panel until a key goes there, and then every section`, async () => {
    const app = await start({ width, height });
    expect(app.count("id:uhf-rail")).toBe(0);
    expect(app.layout("id:uhf-guide-focus")!.x < 260).toBe(true);
    await app.press("id:set-rail");
    const tabs = nodes(app.accessibility("id:uhf-rail")).filter((node) => node.role === "tab");
    expect(tabs.map((node) => node.name).join()).toBe(SECTIONS.join());
    expect(SECTIONS.filter((_, n) => !inside(app, "uhf-schedule-nav-" + n, height)).join()).toBe("");
    expect(app.layout("id:uhf-rail")!.width).toBe(76);
    await app.press("id:uhf-schedule-nav-5");
    expect(journal(app).at(-1)).toBe("open Movies");
  });
}

test("the remote's focus is visible on the slim rail and leaves it", async () => {
  const app = await start(desktop);
  expect(app.count("id:uhf-rail-focus")).toBe(0);
  const y = (n: number) => app.layout("id:uhf-schedule-nav-" + n)!.y;
  await app.press("id:set-rail");
  expect(app.layout("id:uhf-rail-focus")!.y).toBe(y(0));
  await app.press("id:set-railDown");
  expect(app.layout("id:uhf-rail-focus")!.y).toBe(y(1));
  await app.press("id:set-railUp");
  expect(app.count("id:uhf-rail-focus")).toBe(0);
});

test("a narrow page shows the rail while it has the focus", async () => {
  const app = await start({ width: 700, height: 900 });
  expect(app.count("id:uhf-rail")).toBe(0);
  await app.press("id:set-rail");
  expect(app.count("id:uhf-rail-focus")).toBe(1);
});

test("Sports gets the same rail", async () => {
  const app = await start(desktop);
  await app.press("id:set-hub");
  const tabs = nodes(app.accessibility("id:hub-rail")).filter((node) => node.role === "tab");
  expect(tabs.map((node) => node.name).join()).toBe(SECTIONS.join());
  await app.press("id:set-rail");
  expect(app.count("id:hub-rail >> id:uhf-rail-focus")).toBe(1);
  await app.press("id:uhf-rail-1");
  expect(journal(app).at(-1)).toBe("hub Live TV");
});

const shownRows = (app: App) => Array.from({ length: 32 }, (_, n) => "id:uhf-guide-" + n)
  .filter((id) => app.count(id)).map((id) => app.layout(id)!);

for (const [width, height, platform] of [[1517, 1678, "linux"], [1280, 720, "linux"], [1928, 1325, "linux"], [834, 1194, "ios"]] as const) {
  test(`${width}x${height}: channels reach the bottom of the page`, async () => {
    const app = await start({ width, height, platform });
    const filled = () => {
      const page = app.layout("id:uhf-rows")!, boxes = shownRows(app);
      return Math.max(...boxes.map((b) => b.y + b.height)) >= page.y + page.height - 14;
    };
    expect(filled()).toBe(true);
    await app.press("id:set-home");
    expect(app.count("id:uhf-home-dot")).toBe(9);
  });
}

for (const [name, size] of [["desktop", desktop], ["phone", phone]] as const)
  test(name + ": the now line shows the real time, also while the guide looks ahead", async () => {
    const app = await start(size, at(19, 20));
    const x = () => app.layout("id:uhf-now-line")?.x;
    const minute = app.layout("id:uhf-ruler")!.width / (name === "desktop" ? 90 : 60), begin = app.layout("id:uhf-ruler")!.x;
    const shows = (at: number) => expect(Math.abs(x()! - begin - at * minute) < 2).toBe(true);
    shows(20);
    // It moves on by itself.
    await app.wait(5 * 60000);
    shows(25);
    // Half an hour ahead the page starts after it.
    await app.press("id:set-ahead30");
    expect(app.count("id:uhf-now-line") + app.count("id:uhf-ruler-now")).toBe(0);
    await app.press("id:set-behind30");
    shows(55);
  });

// 1542x1060 is a 1928x1325 window on a display scaled to 125%.
for (const [width, height] of [[1280, 720], [1464, 900], [1542, 1060], [1928, 1325]]) {
  test(`${width}x${height}: one line marks the present through every row, above the cells`, async () => {
    const app = await start({ width, height, platform: "linux" });
    const boxes = shownRows(app);
    const line = app.layout("id:uhf-now-line")!;
    expect(line.y <= Math.min(...boxes.map((b) => b.y))).toBe(true);
    expect(line.y + line.height >= Math.max(...boxes.map((b) => b.y + b.height))).toBe(true);
    const dot = app.layout("id:uhf-ruler-now")!;
    expect(Math.abs(dot.x + dot.width / 2 - line.x - line.width / 2) <= 1).toBe(true);
    // The ruler, the lines and the cells share one scale.
    for (const offset of [30, 60])
      expect(app.layout("id:uhf-line-" + offset)!.x).toBe(app.layout("id:uhf-ruler-tick-" + offset / 30)!.x);
  });

  test(`${width}x${height}: no half-hour line doubles the time line`, async () => {
    const app = await start({ width, height, platform: "linux" }, at(19, 29));
    await app.press("id:set-near");
    await app.wait(15000);
    const now = app.layout("id:uhf-now-line")!.x;
    expect(app.count("id:uhf-line-30")).toBe(0);
    expect(app.layout("id:uhf-line-60")!.x - now > 40).toBe(true);
  });

  test(`${width}x${height}: Home's shelf always starts with a whole card, clear of a narrow menu`, async () => {
    const app = await start({ width, height, platform: "linux" });
    await app.press("id:set-home");
    const menu = app.layout("id:uhf-home-reset")!;
    for (const scene of ["first", "twelve", "last"]) {
      await app.press("id:set-" + scene);
      const shelf = app.layout("id:uhf-shelf")!;
      expect(shelf.x > menu.x + menu.width).toBe(true);
      const cut = shownRows(app).filter((c) => c.x < shelf.x - 0.5 && c.x + c.width > shelf.x + 0.5);
      expect(scene + " cut " + cut.length).toBe(scene + " cut 0");
      const focus = app.layout("id:uhf-home-focus")!;
      expect(focus.x >= shelf.x && focus.x + focus.width <= shelf.x + shelf.width + 0.5).toBe(true);
    }
    expect(menu.x + menu.width <= 280).toBe(true);
  });
}

test("half-hour programmes fill the row to the end of the ruler", async () => {
  const app = await start(desktop);
  // Synthetic channels repeat every four: half an hour, 45, 60 and 90 minutes.
  for (let row = 0; row < 4; row++) {
    const track = app.layout("id:uhf-airtime-" + row)!;
    const ids = ["current", "next", ...Array.from({ length: 12 }, (_, i) => "airing-" + i)];
    const cells = ids.map((id) => app.layout(`id:uhf-airtime-${row}-${id}`)).filter((b) => !!b).sort((a, b) => a!.x - b!.x);
    let end = track.x;
    for (const cell of cells) {
      expect(Math.abs(cell!.x - end) < 2).toBe(true);
      end = cell!.x + cell!.width;
    }
    expect(Math.abs(end - track.x - track.width) < 2).toBe(true);
  }
});

// With Patina's whole list the rows scroll by themselves, on a computer.
const ids = (app: App) => Array.from({ length: 60 }, (_, n) => n).filter((n) => {
  const box = app.count("id:uhf-guide-" + n) ? app.layout("id:uhf-guide-" + n) : undefined, page = app.layout("id:uhf-rows")!;
  return !!box && box.y + box.height > page.y + 1 && box.y < page.y + page.height - 1;
});
const named = (app: App) => ids(app).filter((n) => app.count("id:uhf-airtime-" + n + "-current") === 1);

for (const [width, height] of [[1280, 850], [1728, 1080]] as const)
  test(`${width}x${height}: scrolling the list shows every channel and moves no selection`, async () => {
    const app = await start({ width, height, platform: "macos" });
    await app.press("id:set-list");
    expect(ids(app).includes(20)).toBe(true);
    expect(named(app).join()).toBe(ids(app).join());
    const from = journal(app).length;
    let last = -1;
    for (let i = 0; i < 12 && last !== 59; i++) {
      await app.scroll("id:uhf-rows", 400);
      await app.wait(50);
      expect(named(app).join()).toBe(ids(app).join());
      last = ids(app).at(-1)!;
    }
    expect(last).toBe(59);
    expect(journal(app).slice(from).filter((line: string) => !line.startsWith("show ")).join()).toBe("");
    // A press acts on the channel under it, and a key brings the selection back.
    await app.press("id:uhf-guide-58 >> role:button");
    expect(journal(app).at(-1)).toBe("select 58");
    await app.press("id:set-down");
    await app.wait(50);
    expect(app.count("id:uhf-guide-focus")).toBe(1);
    expect(ids(app).includes(21)).toBe(true);
  });

test("the list opens at a selection near its end and the lines stop with its rows", async () => {
  const app = await start({ width: 1280, height: 850, platform: "macos" });
  await app.press("id:set-last");
  await app.press("id:set-list");
  await app.wait(50);
  expect(ids(app).at(-1)).toBe(59);
  const page = app.layout("id:uhf-rows")!, lines = app.layout("id:uhf-lines")!, row = app.layout("id:uhf-guide-59")!;
  expect(Math.abs(lines.y + lines.height - Math.min(page.y + page.height, row.y + row.height)) < 2).toBe(true);
});

for (const [name, width, height, most] of [["upright", 390, 844, 0.25], ["sideways", 844, 390, 0.44]] as const)
  test("a phone " + name + ": the channels start near the top, clear of the picture", async () => {
    const app = await start({ width, height, platform: "ios" });
    const rows = app.layout("id:uhf-rows")!, video = app.layout("id:video")!, text = app.layout("id:uhf-summary")!;
    expect(rows.y <= height * most).toBe(true);
    expect(text.x >= video.x + video.width && text.x + text.width <= width).toBe(true);
    for (const id of ["uhf-guide-groups", "uhf-guide-preview", "uhf-guide-now", "uhf-guide-menu"]) {
      const pill = app.layout("id:" + id)!;
      expect(pill.y >= text.y + text.height && pill.y + pill.height <= rows.y).toBe(true);
    }
  });
