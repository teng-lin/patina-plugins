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

// Every shape Home takes: a desk, a television, a tablet and phones both ways up.
const windows = [
  ["linux", 1280, 720], ["linux", 1280, 800], ["linux", 1920, 1080], ["android", 960, 540], ["ios", 1024, 768],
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
  test(`${width}x${height}: only the rows move under keys and ${platform === "linux" ? "a wheel" : "a finger"}`, async () => {
    const touch = platform !== "linux";
    const app = await home();
    const top = shape(app), page = box(app, "cinema-home-scroll");
    expect(top[2]! < top[3]!).toBe(true);
    // The rows end with the window, and at least two of them show in full.
    near(page.y + page.height, height);
    const pitch = box(app, "cinema-guide-1").y - box(app, "cinema-guide-0").y;
    expect(page.height >= (height < 345 ? 2 : height < 480 ? 2.2 : 2.4) * pitch).toBe(true);
    if (touch) {
      for (let i = 0; i < 8; i++) await app.drag("id:cinema-home-scroll", { y: -100 });
      expect(place(app) > 3).toBe(true);
    } else {
      for (let i = 0; i < 8; i++) await app.press("id:do-wheel");
      expect(place(app) > 3).toBe(true);
      expect(inView(app, place(app))).toBe(true);
    }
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
    const before = y(), ruler = box(app, "cinema-ruler").y;
    for (let i = 0; i < 2; i++) {
      await app.press("id:do-cover");
      near(y(), before);
      near(box(app, "cinema-ruler").y, ruler);
    }
    expect(place(app)).toBe(station);
    silent(app);
  }
});

// Nothing but rows between the ruler and the window's end: no blank band above
// them, and under nine rows no more than a strip too thin for one each.
const solid = (app: App, when: string, full = true) => {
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

// A television. The harness has no such idiom, so its host offers the remote's
// keys here as the player does there.
const television = async (page: string, playing = true) => {
  const app = await open("./App.tsx", { width: 960, height: 540, platform: "linux", clock: { time } });
  await app.press("id:do-tv");
  if (playing) await app.press("id:do-play");
  if (page === "home") await app.press("id:do-home");
  return app;
};
const WHITE = /^#?FFFFFF(FF)?$/i;
const key = (app: App, name: string) => app.press("id:do-k" + name);
// Some buttons lie on a face that carries their fill.
const FACES = ["home-open", "nav-0", "nav-1", "nav-2", "guide-groups", "guide-now", "guide-preview", "schedule-all",
  "home-favorites", "guide-options", "guide-menu"].map((id) => "id:cinema-" + id + "-face");
const corner = (b: { x: number; y: number }) => Math.round(b.x) + "," + Math.round(b.y);
type Button = { at: string; box: NonNullable<ReturnType<App["layout"]>> };
const buttons = (app: App): Button[] => Array.from({ length: app.count("role:button") }, (_, i) => {
  const box = app.layout("role:button >> nth=" + i)!;
  return { at: corner(box), box };
});
// Where the remote is, as a viewer sees it: the white buttons.
const marked = (app: App) => [
  ...Array.from({ length: app.count("role:button") }, (_, i) => "role:button >> nth=" + i), ...FACES,
].filter((id) => app.count(id) && WHITE.test(String(app.viewStyle(id)?.backgroundColor))).map((id) => corner(app.layout(id)!));
const onButtons = (app: App) => marked(app).length > 0;

for (const page of ["guide", "home"]) for (const playing of [true, false]) {
  test(`television ${page}${playing ? " with a player" : ""}: the arrows reach every button on the screen`, async () => {
    const app = await television(page, playing);
    const all = buttons(app), reached = new Set<string>();
    const look = () => {
      const now = marked(app);
      if (now.length > 1) throw new Error("focus in two places: " + now.join(" "));
      now.forEach((at) => reached.add(at));
      if (now.length) return;
      // Among the rows, OK opens the station the keys are on.
      const name = app.layout("id:cinema-rows >> text:Station " + place(app))!;
      all.filter(({ box }) => box.width > 400 && box.y <= name.y && name.y < box.y + box.height)
        .forEach(({ at }) => reached.add(at));
    };
    look();
    await key(app, "u");
    for (let row = 0; row < 5; row++) {
      for (const way of ["l", "r"]) for (let i = 0; i < 10; i++) { await key(app, way); look(); }
      await key(app, "u");
      look();
    }
    for (let i = 0; i < 6 && onButtons(app); i++) await key(app, "d");
    expect(onButtons(app)).toBe(false);
    expect(place(app)).toBe(0);
    // Down goes on through the rows from where the remote left them.
    for (let i = 0; i < 4; i++) { look(); await key(app, "d"); }
    const window = box(app, "cinema-rows"), page_ = app.layout("id:cinema-channel-scroll") ?? box(app, "cinema-home-scroll");
    const missed = all.filter(({ at, box: b }) => !reached.has(at) && b.x < 960 &&
      !(b.width > 400 && b.y >= window.y - 1 && b.y + b.height > page_.y + 4 * b.height));
    if (missed.length) throw new Error("no arrow reaches the button at " + missed.map(({ at }) => at).join(" and "));
    silent(app);
  });
}

test("television: Left then Right, and Up then Down, return to the button they left", async () => {
  for (const page of ["guide", "home"]) {
    const app = await television(page);
    await key(app, "u");
    expect(marked(app).length).toBe(1);
    let moves = 0;
    for (const [out, back] of [["r", "l"], ["r", "l"], ["u", "d"], ["l", "r"]] as const) {
      const before = marked(app).join();
      await key(app, out);
      const moved = marked(app).join();
      if (moved === before) continue;
      moves++;
      await key(app, back);
      expect(marked(app).join()).toBe(before);
      await key(app, out);
    }
    expect(moves >= 3).toBe(true);
  }
});

test("television: OK does what the button says, and the lineup's buttons lead back to the rows", async () => {
  const app = await television("guide");
  await key(app, "u");
  await key(app, "o");
  expect(log(app)).toBe("groups");
  expect(onButtons(app)).toBe(true);
  for (const name of ["now", "player", "all"]) {
    await key(app, "r");
    await key(app, "o");
    await app.wait(20);
    expect(log(app)).toContain(name);
    // The remote comes back to the button it used.
    if (!onButtons(app)) await key(app, "u");
    expect(onButtons(app)).toBe(true);
  }
  expect(log(app).split("|").filter((entry) => entry !== "leave").join()).toBe("groups,now,player,all");
});

test("television: TV Guide and Home change the page and leave the remote on its rows", async () => {
  const app = await television("home");
  await key(app, "u");
  for (let i = 0; i < 4 && app.count("id:cinema-home-guide"); i++) {
    if (WHITE.test(String(app.viewStyle("id:cinema-home-guide")?.backgroundColor))) await key(app, "o");
    else await key(app, i ? "r" : "u");
    await app.wait(20);
  }
  expect(app.count("id:cinema-channel-scroll")).toBe(1);
  expect(onButtons(app)).toBe(false);
});

test("a remote's marks and buttons are drawn only where the host offers its keys", async () => {
  const app = await desktop();
  await app.press("id:do-keys");
  for (let i = 0; i < 3; i++) await key(app, "u");
  expect(marked(app)).toEqual([]);
  expect(app.count("id:cinema-guide-options")).toBe(0);
  expect(app.count("id:cinema-guide-0-menu")).toBe(1);
});
