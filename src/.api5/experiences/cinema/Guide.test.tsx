import { expect, open, test } from "nsh/test";

type App = Awaited<ReturnType<typeof open>>;
const time = new Date(2026, 0, 15, 19, 15);
const desktop = () => open("./App.tsx", { width: 1280, height: 720, platform: "linux", clock: { time } });
const phone = () => open("./App.tsx", { width: 390, height: 720, platform: "ios", clock: { time } });
const box = (app: App, id: string) => app.layout("id:" + id)!;
const place = (app: App) => Number(app.texts().find((t) => t.startsWith("at "))!.slice(3));
const log = (app: App) => app.texts().find((t) => t.startsWith("log:"))!.slice(4);
const near = (got: number, want: number, by = 2) => {
  if (Math.abs(got - want) > by) throw new Error(`${got} is not ${want}`);
};
// Browsing may move the place and nothing else.
const silent = (app: App) => expect(/TUNE|menu|STALE/.test(log(app))).toBe(false);

test("cells are as wide as their programmes on one ruler", async () => {
  const app = await desktop();
  const ruler = box(app, "cinema-ruler"), minute = ruler.width / 90;
  for (const i of [0, 1, 2]) near(box(app, `cinema-track-${i}-current`).x, ruler.x);
  near(box(app, "cinema-track-0-current").width, 60 * minute);
  near(box(app, "cinema-track-1-current").width, 30 * minute);
  near(box(app, "cinema-track-1-next").x, ruler.x + 30 * minute);
  near(box(app, "cinema-track-1-next").width, 60 * minute);
  for (const label of ["19:00", "19:30", "20:00"]) expect(app.texts()).toContain(label);
  expect(app.texts().includes("Up next")).toBe(false);
});

test("the now line stays on the clock while the guide moves in time", async () => {
  const app = await desktop();
  const ruler = box(app, "cinema-ruler"), minute = ruler.width / 90;
  near(box(app, "cinema-now").x, ruler.x + 15 * minute);
  await app.press("id:do-later");
  expect(app.texts()).toContain("19:30");
  expect(app.layout("id:cinema-now")).toBe(null);
  // The guide's own time is not drawn as a second now.
  for (const id of ["cinema-ruler-cursor", "cinema-track-1-cursor"])
    expect(app.viewStyle("id:" + id)?.backgroundColor).toBe(undefined);
  near(box(app, "cinema-track-1-current").x, ruler.x);
  silent(app);
});

test("no button pages through the guide", async () => {
  for (const app of [await desktop(), await phone()]) {
    for (const page of ["guide", "home"]) {
      if (page === "home") await app.press("id:do-home");
      const words = app.texts().filter((t) => /previous|next|earlier|later/i.test(t));
      expect(words).toEqual([]);
    }
  }
});

test("a finger scrolls down the whole list and back to its start", async () => {
  const app = await phone();
  const seen = new Set<string>();
  const collect = () => app.texts().forEach((t) => /^Station \d+$/.test(t) && seen.add(t));
  collect();
  for (let i = 0; i < 24; i++) { await app.drag("id:cinema-channel-scroll", { y: -300 }); collect(); }
  expect(seen.size).toBe(60);
  expect(app.layout("id:cinema-guide-8")?.clipped).toBe(false);
  for (let i = 0; i < 24; i++) await app.drag("id:cinema-channel-scroll", { y: 300 });
  near(box(app, "cinema-guide-0").y, box(app, "cinema-channel-scroll").y);
  expect(app.texts()).toContain("Station 0");
  silent(app);
});

test("a list opened at its end scrolls up to its start", async () => {
  const app = await phone();
  await app.press("id:do-end");
  await app.wait(50);
  expect(app.layout("text:Station 55")?.clipped).toBe(false);
  let last = 59;
  for (let i = 0; i < 24; i++) {
    await app.drag("id:cinema-channel-scroll", { y: 300 });
    expect(place(app) <= last).toBe(true);
    last = place(app);
  }
  near(box(app, "cinema-guide-0").y, box(app, "cinema-channel-scroll").y);
  expect(app.texts()).toContain("Station 0");
  silent(app);
});

test("a station stays under the finger when the rows around it change", async () => {
  const app = await phone();
  await app.drag("id:cinema-channel-scroll", { y: -200 });
  const y = () => app.layout("text:Station 5")!.y;
  const from = y(), at = place(app);
  await app.drag("id:cinema-channel-scroll", { y: -100 });
  near(y(), from - 100, 12);
  expect(place(app) > at).toBe(true);
  silent(app);
});

test("a finger moves through time both ways", async () => {
  const app = await phone();
  const half = box(app, "cinema-ruler").width / 2;
  await app.drag("id:cinema-guide-1", { x: -(half * 2 + 20) });
  expect(app.texts()).toContain("20:00");
  await app.drag("id:cinema-guide-1", { x: half + 20 });
  expect(app.texts()).toContain("19:30");
  silent(app);
  expect(place(app)).toBe(0);
});

test("keys keep the focused station in view past the ninth", async () => {
  const app = await desktop();
  await app.press("id:do-keys");
  for (let i = 0; i < 20; i++) {
    await app.press("id:do-down");
    expect(app.layout(`text:Station ${place(app)}`)?.clipped).toBe(false);
  }
  expect(place(app)).toBe(20);
  silent(app);
});

test("a finger on Home reaches later stations and then the top again", async () => {
  const app = await phone();
  await app.press("id:do-home");
  for (let i = 0; i < 12; i++) await app.drag("id:cinema-home-scroll", { y: -300 });
  expect(place(app) > 12).toBe(true);
  for (let i = 0; i < 30; i++) await app.drag("id:cinema-home-scroll", { y: 300 });
  expect(app.layout("id:cinema-live-home")?.clipped).toBe(false);
  silent(app);
});

test("a press on a row opens that station once", async () => {
  for (const page of ["guide", "home"]) {
    const app = await desktop();
    if (page === "home") await app.press("id:do-home");
    const before = log(app);
    await app.press("id:cinema-guide-1 >> role:button");
    expect(log(app).slice(before.length).replace("|", "")).toBe("TUNE 1");
  }
});

// Every shape Home takes beside a computer's: a television, a tablet and phones both ways up.
const windows = [
  ["android", 960, 540], ["ios", 1024, 768],
  ["ios", 390, 844], ["ios", 390, 720], ["ios", 375, 667], ["android", 844, 390], ["android", 640, 360], ["ios", 568, 320],
] as const;
const PINNED = ["cinema-top-navigation", "cinema-guide-now", "cinema-ruler", "cinema-home-scroll"];
const shape = (app: App) => PINNED.map((id) => Math.round(app.layout("id:" + id)?.y ?? -1));
const inView = (app: App, station: number) => {
  const page = box(app, "cinema-home-scroll"), name = app.layout("id:cinema-rows >> text:Station " + station)!;
  return name.y >= page.y - 1 && name.y + name.height <= page.y + page.height + 1;
};

for (const [platform, width, height] of windows) {
  const home = async () => {
    const app = await open("./App.tsx", { width, height, platform, clock: { time } });
    await app.press("id:do-home");
    return app;
  };
  test(`${width}x${height}: only the rows move under keys and a finger`, async () => {
    const app = await home();
    const top = shape(app), page = box(app, "cinema-home-scroll");
    expect(top[2]! < top[3]!).toBe(true);
    // The rows end with the window, and at least two of them show in full.
    near(page.y + page.height, height);
    const pitch = box(app, "cinema-guide-1").y - box(app, "cinema-guide-0").y;
    expect(page.height >= (height < 345 ? 2 : height < 480 ? 2.2 : 2.4) * pitch).toBe(true);
    for (let i = 0; i < 8; i++) await app.drag("id:cinema-home-scroll", { y: -100 });
    expect(place(app) > 3).toBe(true);
    expect(shape(app)).toEqual(top);
    await app.press("id:do-keys");
    for (let i = 0; i < 20; i++) {
      await app.press("id:do-down");
      expect(inView(app, place(app))).toBe(true);
    }
    expect(shape(app)).toEqual(top);
    for (let i = 0; i < 40; i++) await app.press("id:do-up");
    expect(place(app)).toBe(0);
    expect(inView(app, 0)).toBe(true);
    expect(shape(app)).toEqual(top);
    silent(app);
  });
}

test("a phone turned on its side makes room for its rows again", async () => {
  const app = await phone();
  await app.press("id:do-home");
  expect(app.count("id:cinema-live-home")).toBe(1);
  await app.setViewport(720, 390);
  expect(app.count("id:cinema-live-home")).toBe(0);
  const page = box(app, "cinema-home-scroll");
  near(page.y + page.height, 390);
  expect(page.height > 160).toBe(true);
  await app.setViewport(390, 720);
  expect(app.count("id:cinema-live-home")).toBe(1);
  silent(app);
});

test("a pan that Android ends with a press neither tunes nor opens a menu", async () => {
  // The harness cancels a pressed row that pans. Android does not, so its press
  // and long press are sent here on their own, after the finger has panned.
  for (const page of ["guide", "home"]) {
    const app = await open("./App.tsx", { width: 390, height: 844, platform: "android", clock: { time } });
    if (page === "home") await app.press("id:do-home");
    const row = "id:cinema-guide-1 >> role:button", pill = "id:cinema-guide-1-menu";
    const before = log(app);
    await app.drag("id:cinema-guide-1", { x: -40, y: 2 });
    await app.press("id:do-late");
    await app.press(row);
    await app.longPress(row);
    await app.press(pill);
    await app.press("id:do-late");
    expect(log(app)).toBe(before);
    // Home's cards and buttons stand in no vertical scroll that would take the finger.
    if (page === "home") for (const at of ["cinema-channel-1", "cinema-home-play", "cinema-home-options"]) {
      await app.drag("id:" + at, { x: 2, y: -40 });
      await app.press("id:do-late");
      await app.press("id:" + at);
      await app.longPress("id:" + at);
      await app.press("id:do-late");
      expect(log(app)).toBe(before);
    }
    // The next finger is a choice again.
    await app.press(row);
    expect(log(app).slice(before.length).replace("|", "")).toBe("TUNE 1");
    await app.longPress(row);
    expect(log(app)).toContain("menu 1");
  }
});

test("a pan on the landscape phone's buttons is no choice", async () => {
  const app = await open("./App.tsx", { width: 844, height: 390, platform: "android", clock: { time } });
  await app.press("id:do-home");
  await app.drag("id:cinema-home-play", { x: 2, y: -30 });
  await app.press("id:do-late");
  await app.press("id:cinema-home-play");
  await app.press("id:cinema-home-options");
  await app.press("id:do-late");
  expect(log(app)).toBe("");
  await app.press("id:cinema-home-play");
  expect(log(app)).toBe("TUNE 0");
});

test("Home's button leaves the rows at their station", async () => {
  const app = await open("./App.tsx", { width: 390, height: 844, platform: "ios", clock: { time } });
  await app.press("id:do-end");
  await app.press("id:do-home");
  const station = place(app);
  await app.press("role:button[Home]");
  await app.wait(100);
  expect(log(app)).toBe("now");
  expect(place(app)).toBe(station);
});

test("rows stay where they are when a menu opens and closes", async () => {
  for (const platform of ["linux", "ios"] as const) {
    const app = await open("./App.tsx", platform === "ios"
      ? { width: 390, height: 844, platform, clock: { time } } : { width: 1280, height: 720, platform, clock: { time } });
    await app.press("id:do-home");
    if (platform === "ios") for (let i = 0; i < 5; i++) await app.drag("id:cinema-home-scroll", { y: -100 });
    else for (let i = 0; i < 8; i++) await app.press("id:do-wheel");
    const station = place(app), y = () => Math.round(app.layout("id:guide-row >> text:Station " + station)!.y);
    const pinned = platform === "ios" ? "cinema-ruler" : "cinema-home-list";
    const before = y(), ruler = box(app, pinned).y;
    for (let i = 0; i < 2; i++) {
      await app.press("id:do-cover");
      near(y(), before);
      near(box(app, pinned).y, ruler);
    }
    expect(place(app)).toBe(station);
    silent(app);
  }
});

// The programme Home names comes before the cards.
const chosen = (app: App) => {
  const station = app.texts().find((t) => /^Show \d+ at/.test(t))!;
  return Number(/Show (\d+)/.exec(station)![1]);
};
// The cards of a computer's Home, in order, the chosen one among them.
const strip = (app: App, when = "") => {
  const page = box(app, "cinema-home-scroll");
  const cards = Array.from({ length: 9 }, (_, i) => app.layout("id:cinema-guide-" + i)).filter((card) => card).map((card) => card!);
  const names = cards.map((_, i) => Number(/Station (\d+)/.exec(JSON.stringify(app.accessibility("id:cinema-guide-" + i)))![1]));
  if (!cards.length) throw new Error(when + ": no cards");
  near(cards[0]!.x, page.x);
  near(cards.at(-1)!.x + cards.at(-1)!.width, page.x + page.width);
  cards.slice(1).forEach((card, i) => near(card.x - cards[i]!.x - cards[i]!.width, 12));
  for (const card of cards) near(card.y, page.y);
  if (!names.includes(chosen(app))) throw new Error(`${when}: ${chosen(app)} is not among ${names}`);
  return names;
};

// Nothing but rows between the ruler and the window's end: no blank band above
// them, and under nine rows no more than a strip too thin for one each.
const solid = (app: App, when: string, full = true) => {
  // A computer's Home has a strip of cards, which fill it from side to side.
  if (app.count("id:cinema-home-list")) return void strip(app, when);
  const page = app.layout("id:cinema-channel-scroll") ?? box(app, "cinema-home-scroll");
  const rows = Array.from({ length: 9 }, (_, i) => app.layout("id:cinema-guide-" + i))
    .filter((row) => row && row.y + row.height > page.y && row.y < page.y + page.height).map((row) => row!);
  const above = rows.length ? rows[0]!.y - page.y : page.height;
  const last = rows[rows.length - 1];
  const below = last ? page.y + page.height - last.y - last.height : page.height;
  // The page may begin in the gap between two rows.
  if (above > 8 || (full && below > 24)) throw new Error(`${when}: ${Math.round(above)} blank above the rows, ${Math.round(below)} below`);
};

// The reported window at both scales a 2100x1530 one can have, then smaller ones.
for (const [width, height] of [[2100, 1530], [1400, 1020], [1050, 765], [960, 540]] as const) {
  for (const page of ["guide", "home"]) {
    test(`${width}x${height} ${page}: no blank band beside the rows`, async () => {
      const app = await open("./App.tsx", { width, height, platform: "linux", clock: { time } });
      if (page === "home") await app.press("id:do-home");
      solid(app, "opened");
      for (let i = 0; i < 20; i++) await app.press("id:do-wheel");
      await app.press("id:do-later");
      await app.press("id:do-later");
      solid(app, "scrolled");
      await app.press("id:do-cover");
      await app.press("id:do-cover");
      solid(app, "after a menu");
      // A narrow window mounts the guide's other shape, and the wide one again.
      await app.setViewport(600, height);
      solid(app, "narrow");
      await app.setViewport(width, height - 100);
      solid(app, "resized");
      await app.setViewport(width, height);
      await app.press("id:do-keys");
      for (let i = 0; i < 25; i++) {
        await app.press("id:do-up");
        solid(app, "up " + i);
      }
      await app.press("id:do-end");
      solid(app, "at the end");
      await app.press("id:do-cover");
      await app.press("id:do-cover");
      solid(app, "after a menu at the end");
      await app.press("id:do-few");
      solid(app, "filtered", false);
      await app.press("id:do-few");
      solid(app, "unfiltered");
      silent(app);
    });
  }
}

test("the guide opened from Home mid-list has no blank band", async () => {
  const app = await open("./App.tsx", { width: 1400, height: 1020, platform: "linux", clock: { time } });
  await app.press("id:do-home");
  for (let i = 0; i < 20; i++) await app.press("id:do-wheel");
  await app.press("id:cinema-home-guide");
  expect(app.layout("id:cinema-channel-scroll") !== null).toBe(true);
  solid(app, "opened mid-list");
});

test("a finger's rows stay on the page through a resize and a filter", async () => {
  for (const page of ["guide", "home"]) {
    const app = await open("./App.tsx", { width: 1024, height: 1100, platform: "ios", clock: { time } });
    if (page === "home") await app.press("id:do-home");
    const scroll = page === "home" ? "id:cinema-home-scroll" : "id:cinema-channel-scroll";
    for (let i = 0; i < 12; i++) await app.drag(scroll, { y: -200 });
    expect(place(app) > 9).toBe(true);
    solid(app, "dragged");
    for (const height of [1366, 800, 1100]) {
      const station = place(app);
      await app.setViewport(1024, height);
      await app.wait(50);
      solid(app, page + " at " + height);
      // The top row stays. The place follows the page's middle, which moves.
      expect(Math.abs(place(app) - station) <= 2).toBe(true);
    }
    await app.press("id:do-few");
    await app.wait(50);
    solid(app, page + " filtered", false);
    silent(app);
  }
});

test("a fast wheel from mid-list to both ends leaves no blank band", async () => {
  for (const page of ["guide", "home"]) {
    const app = await open("./App.tsx", { width: 1400, height: 1020, platform: "linux", clock: { time } });
    if (page === "home") await app.press("id:do-home");
    for (let i = 0; i < 20; i++) await app.press("id:do-wheel");
    await app.press("id:do-cover");
    await app.press("id:do-cover");
    // Nine rows is the most one wheel event moves.
    for (const [way, end] of [["fast", 59], ["back", 0], ["fast", 59]] as const) {
      for (let i = 0; i < 8; i++) {
        await app.press("id:do-" + way);
        solid(app, `${page} ${way} ${i}`);
      }
      expect(place(app)).toBe(end);
    }
    silent(app);
  }
});

test("half-hour programmes fill the row to the end of the ruler", async () => {
  for (const app of [await desktop(), await phone()]) {
    const wide = app.count("id:cinema-ruler-tick-2") === 1;
    const ruler = box(app, "cinema-ruler"), minute = ruler.width / (wide ? 90 : 60);
    near(box(app, "cinema-track-3-current").x, ruler.x);
    near(box(app, "cinema-track-3-next").x, ruler.x + 30 * minute);
    if (!wide) continue;
    const third = box(app, "cinema-track-3-airing-0");
    near(third.x, ruler.x + 60 * minute);
    near(third.width, 30 * minute);
    // One further on: the row before the cursor's is there too, and no gap.
    expect(app.count("id:cinema-track-3-airing-1")).toBe(0);
    // A host without them draws what it sent.
    expect(app.count("id:cinema-track-1-airing-0")).toBe(0);
  }
});

test("the menu lights only the section the keys are on", async () => {
  const app = await desktop();
  const LABELS = ["Search", "Live TV", "Settings"];
  const lit = () => LABELS.filter((_, n) => /68EFCB/i.test(String(app.viewStyle(`id:cinema-nav-${n}-face`)?.backgroundColor))).join();
  const at = lit();
  expect(at).toBe("Live TV");
  for (const label of LABELS) {
    await app.press("id:do-menu");
    expect(lit()).toBe(label);
  }
  await app.press("id:do-menu");
  expect(lit()).toBe(at);
  silent(app);
});

// With Patina's whole list TV Guide's rows scroll by themselves, on a computer.
const mac = async (width = 1280, height = 850) => {
  const app = await open("./App.tsx", { width, height, platform: "macos", clock: { time } });
  await app.press("id:do-list");
  await app.wait(50);
  return app;
};
const body = (app: App) => box(app, "cinema-rows");
const shown = (app: App) => {
  const page = body(app);
  return Array.from({ length: 60 }, (_, n) => n).filter((n) => {
    const row = app.layout("id:cinema-guide-" + n);
    // A programme starts 3 points into its row.
    return !!row && row.y + row.height > page.y + 4 && row.y < page.y + page.height - 4;
  });
};
const run = (from: number, to: number) => Array.from({ length: to - from + 1 }, (_, n) => from + n).join();
// Every row on the page is there, in order, named, with no gap at either end.
const whole = (app: App, when: string, count = 60) => {
  const on = shown(app), page = body(app);
  expect(on.join()).toBe(run(on[0]!, on.at(-1)!));
  for (const n of on) if (app.count(`id:cinema-track-${n}-current`) !== 1) throw new Error(`${when}: row ${n} is blank`);
  const above = box(app, "cinema-guide-" + on[0]).y - page.y;
  const end = box(app, "cinema-guide-" + on.at(-1)), below = page.y + page.height - end.y - end.height;
  // The gap between two rows and the cut edge that counts as no row.
  if (above > 12.5 || (below > 12.5 && on.at(-1) !== count - 1)) throw new Error(`${when}: ${above} blank above, ${below} below`);
  return on;
};
const full = (app: App, n: number) => {
  const row = app.layout("id:cinema-guide-" + n), page = body(app);
  return !!row && row.y >= page.y - 1 && row.y + row.height <= page.y + page.height + 1;
};
const besidesShow = (app: App) => log(app).split("|").filter((line) => line && !line.startsWith("show ")).join();

for (const [width, height] of [[1280, 850], [1728, 1080], [600, 850]] as const)
  test(`${width}x${height}: the list scrolls through every station and moves nothing else`, async () => {
    const app = await mac(width, height);
    expect(app.count("id:cinema-channel-scroll")).toBe(0);
    const chrome = ["cinema-top-navigation", "cinema-guide-now", "cinema-ruler", "cinema-focus"].map((id) => box(app, id).y);
    const seen = new Set(whole(app, "opened"));
    for (let i = 0; i < 30 && !seen.has(59); i++) {
      await app.scroll("id:cinema-rows", 300);
      await app.wait(50);
      whole(app, "down " + i).forEach((n) => seen.add(n));
    }
    expect(seen.size).toBe(60);
    expect(full(app, 59)).toBe(true);
    expect(["cinema-top-navigation", "cinema-guide-now", "cinema-ruler", "cinema-focus"].map((id) => box(app, id).y)).toEqual(chrome);
    expect(app.texts().some((t) => t.startsWith("Station 0  ·"))).toBe(true);
    for (let i = 0; i < 30 && box(app, "cinema-guide-" + shown(app)[0]).y < body(app).y - 1 || shown(app)[0]; i++) {
      await app.scroll("id:cinema-rows", -300);
      await app.wait(50);
    }
    await app.wait(50);
    expect(whole(app, "back")[0]).toBe(0);
    expect(place(app)).toBe(0);
    expect(besidesShow(app)).toBe("");
  });

test("after scrolling a press acts on the station under it", async () => {
  const app = await mac();
  for (const by of [700, 700, 900, -400]) {
    await app.scroll("id:cinema-rows", by);
    await app.wait(50);
    for (const n of whole(app, "scrolled").filter((n) => full(app, n))) {
      await app.press(`id:cinema-guide-${n} >> role:button`);
      expect(log(app).split("|").at(-1)).toBe("TUNE " + n);
      await app.press(`id:cinema-guide-${n}-menu`);
      expect(log(app).split("|").at(-1)).toBe("menu " + n);
    }
  }
  expect(/STALE/.test(log(app))).toBe(false);
  expect(place(app)).toBe(0);
});

test("an arrow key brings the selected station back in sight, both ways", async () => {
  const app = await mac();
  await app.press("id:do-keys");
  await app.scroll("id:cinema-rows", 2500);
  await app.wait(50);
  expect(full(app, 0)).toBe(false);
  await app.press("id:do-down");
  await app.wait(50);
  expect(full(app, 1)).toBe(true);
  whole(app, "after down");
  await app.press("id:do-middle");
  await app.wait(50);
  expect(full(app, 30)).toBe(true);
  await app.scroll("id:cinema-rows", -4000);
  await app.wait(50);
  expect(full(app, 30)).toBe(false);
  // A key that moves the time goes to its row as well.
  await app.press("id:do-later");
  await app.wait(50);
  expect(full(app, 30)).toBe(true);
  for (let i = 0; i < 29; i++) {
    await app.press("id:do-down");
    expect(full(app, place(app))).toBe(true);
  }
  expect(place(app)).toBe(59);
  whole(app, "at the end");
  expect(/TUNE|menu|STALE/.test(log(app))).toBe(false);
});

test("a new frame leaves the scrolled rows where they are", async () => {
  const app = await mac();
  await app.scroll("id:cinema-rows", 900);
  await app.wait(50);
  const on = shown(app).join(), y = box(app, "cinema-guide-" + shown(app)[2]).y, n = shown(app)[2];
  // Without the keys the time moves by a pointer, which looks where it is.
  await app.press("id:do-later");
  await app.wait(50);
  expect(shown(app).join()).toBe(on);
  near(box(app, "cinema-guide-" + n).y, y, 0.5);
  expect(app.texts()).toContain("19:30");
});

test("the list opens at a selection near its end", async () => {
  const app = await open("./App.tsx", { width: 1280, height: 850, platform: "macos", clock: { time } });
  await app.press("id:do-end");
  await app.press("id:do-list");
  await app.wait(50);
  expect(full(app, 59)).toBe(true);
  whole(app, "opened at the end");
});

test("the now line starts with the list, ends with its last row and takes no press", async () => {
  const app = await mac();
  const at = () => {
    const page = body(app), line = box(app, "cinema-now"), ruler = box(app, "cinema-ruler");
    near(line.x, ruler.x + 15 * ruler.width / 90);
    near(line.y, page.y);
    return { page, end: line.y + line.height };
  };
  let { page, end } = at();
  near(end, page.y + page.height);
  await app.scroll("id:cinema-rows", 9000);
  await app.wait(50);
  ({ page, end } = at());
  const last = box(app, "cinema-guide-59");
  near(end, last.y + last.height);
  // A filter that leaves fewer rows than the page has room for.
  await app.press("id:do-few");
  await app.wait(50);
  expect(shown(app).join()).toBe("0,1,2,3,4,5");
  ({ page, end } = at());
  near(end, box(app, "cinema-guide-5").y + box(app, "cinema-guide-5").height);
});

test("the list keeps its rows and hushes them behind a drawer and under a menu", async () => {
  for (const over of ["drawer", "cover"]) {
    const app = await mac();
    await app.scroll("id:cinema-rows", 1500);
    await app.wait(50);
    const on = whole(app, "before"), n = on[3]!, y = box(app, "cinema-guide-" + n).y, before = log(app);
    await app.press("id:do-" + over);
    await app.wait(50);
    expect(whole(app, over).join()).toBe(on.join());
    near(box(app, "cinema-guide-" + n).y, y, 0.5);
    if (over === "drawer") {
      await app.press(`id:cinema-guide-${n}-menu`);
      expect(log(app)).toBe(before);
    } else expect(app.texts().some((t) => t.startsWith("Station 0  ·"))).toBe(false);
    await app.press("id:do-" + over);
    await app.wait(50);
    expect(whole(app, "after").join()).toBe(on.join());
    near(box(app, "cinema-guide-" + n).y, y, 0.5);
    await app.press(`id:cinema-guide-${n}-menu`);
    expect(log(app).split("|").at(-1)).toBe("menu " + n);
  }
});

test("a resized window keeps the scrolled rows on the page", async () => {
  const app = await mac(1728, 1080);
  await app.scroll("id:cinema-rows", 1800);
  await app.wait(50);
  const first = whole(app, "scrolled")[0]!;
  for (const height of [850, 1400, 700, 1080]) {
    await app.setViewport(1728, height);
    await app.wait(100);
    const on = whole(app, "at " + height);
    expect(Math.abs(on[0]! - first) <= 1).toBe(true);
    // The list's own offset agrees with its rows, or it would ask for others.
    await app.scroll("id:cinema-rows", 600);
    await app.wait(50);
    whole(app, "scrolled at " + height);
    await app.scroll("id:cinema-rows", -600);
    await app.wait(50);
    expect(whole(app, "and back")[0]).toBe(on[0]);
  }
  expect(place(app)).toBe(0);
  silent(app);
});

test("phones, tablets, televisions and Home keep today's rows with a list on offer", async () => {
  for (const [platform, width, height] of [["ios", 390, 844], ["ios", 1024, 768], ["android", 960, 540]] as const) {
    const app = await open("./App.tsx", { width, height, platform, clock: { time } });
    await app.press("id:do-list");
    expect(app.count("id:cinema-channel-scroll")).toBe(1);
    expect(log(app)).toBe("");
  }
  const app = await mac();
  await app.press("id:cinema-home-open");
  expect(app.count("id:cinema-home-scroll")).toBe(1);
  expect(app.count("id:cinema-guide-9")).toBe(0);
});

// A computer's Home: the picture that plays, the chosen programme and a strip.
const picture = async (width = 1280, height = 850) => {
  const app = await open("./App.tsx", { width, height, platform: "macos", clock: { time } });
  await app.press("id:do-home");
  return app;
};
const last = (app: App) => log(app).split("|").at(-1);
const ground = (app: App) => String(app.viewStyle("id:cinema-guide")?.backgroundColor);

for (const [width, height, cards] of [[1920, 1080, 7], [1728, 1080, 7], [1280, 850, 5], [1280, 720, 5], [1000, 560, 4], [760, 480, 3], [600, 850, 2]] as const)
  test(`${width}x${height}: Home holds its programme, its buttons and ${cards} cards`, async () => {
    const app = await picture(width, height);
    for (const playing of [false, true]) {
      if (playing) await app.press("id:do-play");
      expect(strip(app).length).toBe(cards);
      const hero = box(app, "cinema-live-home"), title = box(app, "cinema-home-title");
      const main = box(app, playing ? "cinema-guide-preview" : "cinema-home-play"), row = box(app, "cinema-home-scroll");
      expect(title.y >= hero.y && title.y + title.height <= main.y).toBe(true);
      expect(app.count("id:cinema-home-about")).toBe(height < 600 ? 0 : 1);
      expect(main.y + main.height <= hero.y + hero.height + 1).toBe(true);
      expect(hero.y + hero.height <= box(app, "cinema-home-list").y).toBe(true);
      expect(row.y + row.height <= height && row.y + row.height >= height - 34).toBe(true);
      expect(app.layout("id:cinema-guide-now")!.clipped).toBe(false);
    }
    const before = ["cinema-home-list", "cinema-home-scroll", "cinema-home-options"].map((id) => Math.round(box(app, id).y));
    for (let i = 0; i < 14; i++) await app.press("id:do-wheel");
    expect(strip(app)).toEqual(Array.from({ length: cards }, (_, i) => 14 - (cards >> 1) + i));
    expect(["cinema-home-list", "cinema-home-scroll", "cinema-home-options"].map((id) => Math.round(box(app, id).y))).toEqual(before);
    silent(app);
  });

test("Home lets the picture through only while one plays, and moves on without tuning", async () => {
  const app = await picture();
  const opaque = ground(app);
  expect(app.count("id:cinema-home-ground")).toBe(1);
  await app.press("id:do-play");
  expect(app.count("id:cinema-home-ground")).toBe(0);
  expect(ground(app) !== opaque).toBe(true);
  expect(app.count("text:Watch full screen")).toBe(1);
  expect(app.count("id:cinema-home-play")).toBe(0);
  await app.press("id:cinema-guide-preview");
  expect(last(app)).toBe("player");
  // Another channel is chosen: the picture stays, and Home says whose it is.
  await app.press("id:do-down");
  expect(app.texts()).toContain("Picture from Station 0");
  expect(app.count("id:cinema-home-play")).toBe(1);
  await app.press("id:cinema-guide-preview");
  expect(last(app)).toBe("player");
  for (let i = 0; i < 20; i++) await app.press("id:do-wheel");
  expect(app.texts()).toContain("Picture from another channel");
  silent(app);
});

test("each press on Home acts on its own station", async () => {
  const app = await picture();
  await app.press("id:do-keys");
  for (let i = 0; i < 12; i++) await app.press("id:do-down");
  // Patina's own journeys look for the chosen channel here.
  expect(app.count("id:cinema-home-focus >> text:Station 12")).toBe(1);
  await app.press("id:cinema-home-play");
  expect(last(app)).toBe("TUNE 12");
  await app.press("id:cinema-home-options");
  expect(last(app)).toBe("menu 12");
  const names = strip(app);
  for (let i = 0; i < names.length; i++) {
    await app.press(`id:cinema-guide-${i} >> role:button`);
    expect(last(app)).toBe("TUNE " + names[i]);
  }
  await app.press("id:cinema-home-guide");
  expect(app.count("id:cinema-live-home")).toBe(0);
  expect(/STALE/.test(log(app))).toBe(false);
});

test("Home says On now only while it is, and measures by the clock", async () => {
  const app = await picture();
  expect(app.texts()).toContain("On now");
  expect(app.count("id:cinema-aired-0")).toBe(1);
  await app.press("id:do-later");
  await app.press("id:do-later");
  expect(app.texts()).toContain("At 20:15");
  expect(app.texts().includes("On now")).toBe(false);
  expect(app.count("id:cinema-aired-0") + app.count("id:cinema-home-aired")).toBe(0);
  expect(app.texts().includes("LIVE")).toBe(false);
});

test("Home under a menu keeps its strip and picture, and a drawer hushes it", async () => {
  const app = await picture();
  await app.press("id:do-play");
  for (let i = 0; i < 20; i++) await app.press("id:do-wheel");
  const names = strip(app), at = box(app, "cinema-guide-2"), clear = ground(app);
  await app.press("id:do-cover");
  expect(box(app, "cinema-guide-2")).toEqual(at);
  expect(ground(app)).toBe(clear);
  expect(app.count("id:cinema-home-title") + app.count("id:cinema-home-play") + app.count("id:cinema-guide-preview")).toBe(0);
  await app.press("id:do-cover");
  expect(strip(app)).toEqual(names);
  await app.press("id:do-drawer");
  const before = log(app);
  await app.press("id:cinema-home-options");
  await app.press("id:cinema-guide-preview");
  expect(log(app)).toBe(before);
  expect(box(app, "cinema-guide-2")).toEqual(at);
});

test("Home without channels says so and comes back", async () => {
  const app = await picture();
  await app.press("id:do-none");
  expect(app.texts()).toContain("No channels here");
  expect(app.count("id:cinema-guide-0") + app.count("id:cinema-home-play")).toBe(0);
  await app.press("id:do-none");
  expect(app.count("id:cinema-guide-0")).toBe(1);
});

test("Home's words across the top open their sections and show the keys", async () => {
  const app = await picture();
  const lit = () => [0, 1, 2].filter((n) => /68EFCB/i.test(String(app.viewStyle("id:cinema-nav-" + n)?.backgroundColor))).join();
  expect(lit()).toBe("");
  for (const n of [0, 1, 2]) {
    await app.press("id:do-menu");
    expect(lit()).toBe(String(n));
  }
  await app.press("id:cinema-nav-0");
  expect(last(app)).toBe("open Search");
  await app.press("id:cinema-nav-1");
  expect(app.count("id:cinema-live-home")).toBe(0);
});

test("only a computer has the picture Home, at any width", async () => {
  for (const [platform, width, height] of [["ios", 1024, 768], ["ios", 390, 844], ["android", 960, 540]] as const) {
    const app = await open("./App.tsx", { width, height, platform, clock: { time } });
    await app.press("id:do-home");
    expect(app.count("id:cinema-home-list")).toBe(0);
    expect(app.count("id:cinema-ruler")).toBe(1);
  }
  const app = await picture();
  for (const width of [600, 1280]) {
    await app.setViewport(width, 850);
    expect(app.count("id:cinema-home-list")).toBe(1);
    strip(app);
  }
});

test("only a computer asks for Left and Right along Home's strip", async () => {
  for (const [platform, want] of [["macos", "shelf"], ["linux", "shelf"], ["ios", "rows"], ["android", "rows"]] as const) {
    const app = await open("./App.tsx", { width: 1024, height: 768, platform, clock: { time } });
    expect(app.count("text:" + want)).toBe(1);
  }
});
