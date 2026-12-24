import { expect, open, test, type App } from "nsh/test";

const start = (width = 1280, height = 720) => open("./App.tsx", { width, height, platform: "linux" });
const inside = (app: App, id: string, text: string) => app.count(`id:${id} >> text:${text}`);
function within(app: App, id: string, outer: string) {
  const a = app.layout("id:" + id)!, b = app.layout("id:" + outer)!;
  expect(a.y).toBeGreaterThanOrEqual(b.y);
  expect(a.y + a.height).toBeLessThanOrEqual(b.y + b.height);
  expect(a.height).toBeGreaterThan(0);
}

test("five positions fit whole at 1280x720, also with navigation shown", async () => {
  const app = await start();
  for (const key of ["first", "nav"]) {
    await app.press("id:to-" + key);
    for (let i = 0; i < 5; i++) {
      within(app, "trial-row-" + i, "trial-list");
      expect(app.layout("id:trial-row-" + i)!.clipped).toBe(false);
    }
  }
  expect(inside(app, "trial-focus", "River")).toBe(1);
  expect(inside(app, "trial-row-1", "Hill")).toBe(1);
  expect(inside(app, "trial-row-1", "Slow Climb")).toBe(1);
  await app.press("id:trial-place-1");
  expect(app.texts()).toContain("Go Movies");
});

test("the focused position is revealed whole at several sizes", async () => {
  const app = await start();
  for (const [w, h] of [[1280, 720], [1920, 1080], [960, 540], [640, 480]]) {
    await app.setViewport(w, h);
    for (const [key, id] of [["last", "trial-row-8"], ["first", "trial-row-0"], ["long", "trial-row-4"]]) {
      await app.press("id:to-" + key);
      await app.wait(50);
      within(app, id, "trial-list");
    }
  }
});

test("a resize keeps the focused position revealed", async () => {
  const app = await start();
  await app.press("id:to-last");
  await app.setViewport(960, 540);
  await app.wait(50);
  within(app, "trial-row-8", "trial-list");
});

test("availability, gaps, overlaps and missing times are told apart", async () => {
  const app = await start();
  const says = (i: number, text: string) => expect(inside(app, "trial-row-" + i, text)).toBe(1);
  says(0, "Straight after");
  says(1, "15 min gap");
  says(2, "Next not listed");
  says(2, "Nothing listed");
  says(3, "No current listing");
  says(3, "Then");
  says(4, "Times overlap");
  says(5, "Then");
  await app.press("id:to-unlisted");
  expect(inside(app, "trial-focus", "Nothing listed")).toBe(1);
  expect(inside(app, "trial-focus", "21:00–22:00")).toBe(0);
  await app.press("id:to-later");
  expect(app.texts()).toContain("At the guide time");
  expect(app.texts()).not.toContain("On now");
});

test("the panel never mixes the selection with another focused row", async () => {
  const app = await start();
  await app.press("id:to-mismatch");
  for (const text of ["Elsewhere", "Off the List", "Return Trip", "Then"]) expect(inside(app, "trial-focus", text)).toBe(1);
  expect(inside(app, "trial-focus", "Night Ferry")).toBe(0);
});

test("select, options and menu run only the current offers", async () => {
  const app = await start();
  await app.press("id:trial-select-1");
  expect(app.texts()).toContain("Selected Hill");
  await app.press("id:trial-options-1");
  expect(app.texts()).toContain("Options Hill");
  await app.press("id:trial-menu");
  expect(app.texts()).toContain("Menu");
  expect(app.count("id:trial-now")).toBe(0);
  await app.press("id:to-withdrawn");
  expect(app.enabled("id:trial-select-0")).toBe(false);
  expect(app.count("id:trial-options-0")).toBe(0);
});

test("repeated labels take the new action, and a held press does not move to it", async () => {
  const app = await start();
  await app.press("id:to-echoA");
  await app.press("id:trial-select-0");
  expect(app.texts()).toContain("Selected Echo A");
  expect(app.count("id:trial-options-0")).toBe(0);
  await app.press("id:to-echoB");
  await app.press("id:trial-select-0");
  expect(app.texts()).toContain("Selected Echo B");
  await app.press("id:trial-options-0");
  expect(app.texts()).toContain("Options Echo B");
  // Finger down on B. A replaces it with the same words before the finger lifts.
  await app.press("id:swap-soon");
  expect(app.count("id:trial-options-0")).toBe(1);
  await app.touch([{ id: 1, actions: [{ type: "down", target: "id:trial-select-0" }] }]);
  await app.wait(250);
  expect(app.count("id:trial-options-0")).toBe(0);
  await app.touch([{ id: 1, actions: [{ type: "up" }] }]);
  expect(app.texts()).toContain("Options Echo B");
});

test("cover removes every target and text, and the page returns", async () => {
  const app = await start();
  await app.press("id:to-covered");
  expect(app.count("id:trial-guide")).toBe(1);
  for (const id of ["trial-focus", "trial-row-0", "trial-select-0", "trial-menu"]) expect(app.count("id:" + id)).toBe(0);
  expect(app.count("text:River")).toBe(0);
  await app.press("id:to-last");
  await app.wait(50);
  within(app, "trial-row-8", "trial-list");
});

test("empty shows the host's message and action, not a schedule", async () => {
  const app = await start();
  await app.press("id:to-empty");
  expect(app.texts()).toContain("No channels in this group");
  expect(app.count("id:trial-focus")).toBe(0);
  await app.press("id:trial-empty-action");
  expect(app.texts()).toContain("All channels");
});

test("long titles stay inside their row, and open columns are cleared", async () => {
  const app = await start();
  const row = app.layout("id:trial-row-4")!;
  expect(row.height).toBe(104);
  expect(row.x + row.width).toBeLessThanOrEqual(1280);
  await app.press("id:to-long");
  within(app, "trial-focus-next", "trial-focus");
  await app.press("id:to-columns");
  expect(app.layout("id:trial-focus")!.x).toBeGreaterThanOrEqual(240);
});

test("the one-frame API 5 fallback paints and dispatches the same page", async () => {
  const app = await start();
  await app.press("id:legacy");
  expect(inside(app, "trial-focus", "River")).toBe(1);
  await app.press("id:to-gap");
  expect(inside(app, "trial-focus", "Hill")).toBe(1);
  await app.press("id:trial-select-0");
  expect(app.texts()).toContain("Selected River");
});

// W39. Whole on both axes, inside its scroller and the screen, and cut by nothing.
async function whole(app: App, id: string, width: number, height: number) {
  const cut = () => {
    const a = app.layout("id:" + id);
    if (!a) return id + " is not on screen";
    return a.clipped || a.x < 0 || a.y < 0 || a.x + a.width > width || a.y + a.height > height
      ? `${id} cut at ${width}x${height}: ${JSON.stringify(a)}` : "";
  };
  // Focus is revealed on a following frame. Report the final position if it never is.
  await app.waitUntil(() => !cut(), { timeout: 1000 }).catch(() => {});
  expect(cut()).toBe("");
}
const SMALL = [[640, 360], [960, 540], [1280, 720]];

test("W39 a focused row is whole on a small screen with everything offered", async () => {
  for (const [w, h] of SMALL) {
    const app = await start(w, h);
    for (const [key, row] of [["busyRow", 4], ["busyLast", 8], ["busyMenu", 0]] as const) {
      await app.press("id:to-" + key);
      await whole(app, "trial-row-" + row, w, h);
      await whole(app, "trial-focus", w, h);
      await whole(app, "trial-focus-next", w, h);
      await whole(app, "trial-focus-handover", w, h);
    }
  }
});

test("W39 a focused control is whole and pressable on a small screen", async () => {
  for (const [w, h] of SMALL) {
    const app = await start(w, h);
    for (const [key, id, said] of [["busyMenu", "trial-menu", "Opened menu"], ["busyPlace", "trial-place-5", "Go Settings"]]) {
      await app.press("id:to-" + key);
      await whole(app, id, w, h);
      await app.press("id:" + id);
      expect(app.texts()).toContain(said);
    }
  }
});

test("W39 the empty page keeps its focused action whole", async () => {
  for (const [w, h] of SMALL) {
    const app = await start(w, h);
    await app.press("id:to-busyEmpty");
    await whole(app, "trial-add-playlist", w, h);
  }
});

test("W39 focus stays whole when navigation takes room from the list", async () => {
  const app = await start(640, 360);
  await app.press("id:to-plainRow");
  await whole(app, "trial-row-4", 640, 360);
  await app.press("id:to-busyRow");
  await whole(app, "trial-row-4", 640, 360);
});
