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
