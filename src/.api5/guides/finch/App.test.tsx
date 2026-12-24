import { expect, open, test } from "nsh/test";

const live = "id:live >> id:trial-guide >> ";
const first = live + "id:trial-row-0 >> ";
const second = live + "id:trial-row-1 >> ";

test("snapshot still selects independently", async () => {
  const app = await open("./App.tsx");
  await app.waitFor("text:API 5");
  await app.press("id:legacy >> role:button[Garden · Morning]");
  expect(app.texts()).toContain("Selected Garden");
});

test("clock, adjacent programmes and focus on a missing listing", async () => {
  const app = await open("./App.tsx");
  expect(app.count(live + "id:clock")).toBe(1);
  expect(app.texts()).toContain("09:00");
  expect(app.count(first + "id:track-0-current")).toBe(1);
  expect(app.count(first + "id:track-0-next")).toBe(1);
  expect(app.count(first + "id:trial-focus >> text:River")).toBe(1);
  await app.press("id:advance");
  expect(app.count(first + "id:trial-focus")).toBe(0);
  expect(app.count(second + "id:trial-focus >> text:Mist")).toBe(1);
  expect(app.count(second + "text:No listing")).toBe(1);
  expect(app.count(second + "text:MI")).toBe(1);
  await app.press(second + "role:button[Options for Mist]");
  expect(app.texts()).toContain("Options Mist");
});

test("independent menu and selection follow replacement, cover and recovery", async () => {
  const app = await open("./App.tsx");
  expect(app.layout(first + "id:menu-0")?.width).toBe(56);
  expect(app.layout(first + "id:menu-0")?.height).toBe(58);
  await app.press(first + "id:menu-0");
  expect(app.texts()).toContain("Options River");
  await app.press(first + "id:select-0");
  expect(app.texts()).toContain("Selected River");
  await app.press("id:advance");
  await app.press("id:advance");
  expect(app.count(first + "text:River mark")).toBe(0);
  expect(app.count(first + "text:Hill mark")).toBe(1);
  await app.press(first + "id:menu-0");
  expect(app.texts()).toContain("Options Hill");
  await app.press(first + "id:select-0");
  expect(app.texts()).toContain("Selected Hill");
  await app.press("id:advance");
  expect(app.count(live + "id:trial-row-0")).toBe(0);
  expect(app.count(live + "id:trial-focus")).toBe(0);
  expect(app.count(live + "id:menu-1")).toBe(0);
  expect(app.count(live + "id:clock")).toBe(0);
  await app.press("id:advance");
  expect(app.texts()).toContain("No scheduled channels");
  expect(app.count(live + "id:trial-row-0")).toBe(0);
  await app.press("id:advance");
  await app.press(first + "id:select-0");
  expect(app.texts()).toContain("Selected River");
});
