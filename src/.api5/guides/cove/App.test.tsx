import { expect, open, test } from "nsh/test";

test("focus moves the channel marker and feature together", async () => {
  const app = await open("./App.tsx");
  await app.waitFor("id:live >> id:trial-guide");
  expect(app.count("id:live >> id:trial-row-0 >> id:trial-focus >> text:River")).toBe(1);
  expect(app.count("id:live >> id:feature >> text:River Lights")).toBe(1);
  await app.press("id:advance");
  expect(app.count("id:live >> id:trial-focus")).toBe(1);
  expect(app.count("id:live >> id:trial-row-1 >> id:trial-focus >> text:Dune")).toBe(1);
  expect(app.count("id:live >> id:feature >> text:High Sand")).toBe(1);
  expect(app.texts()).toContain("Up next   ·   21:30   ·   Dune Nights");
});

test("replacement updates logo, programme and offer in position zero", async () => {
  const app = await open("./App.tsx");
  await app.press("id:live >> id:tune-0");
  expect(app.texts()).toContain("Selected River");
  await app.press("id:advance");
  await app.press("id:advance");
  expect(app.texts()).toContain("Hill mark");
  expect(app.count("text:River mark")).toBe(0);
  expect(app.count("id:live >> id:trial-row-0 >> text:Hill Nights")).toBe(1);
  await app.press("id:live >> role:button[Hill · Hill Lights · Next Hill Nights]");
  expect(app.texts()).toContain("Selected Hill");
});

test("cover removes feature and offers, empty and restored frames recover", async () => {
  const app = await open("./App.tsx");
  for (let i = 0; i < 3; i++) await app.press("id:advance");
  expect(app.count("id:live >> id:feature")).toBe(0);
  expect(app.count("id:live >> id:trial-focus")).toBe(0);
  expect(app.count("id:live >> id:tune-0")).toBe(0);
  expect(app.count("id:live >> id:trial-row-1")).toBe(0);
  await app.press("id:advance");
  expect(app.texts()).toContain("No scheduled channels");
  expect(app.count("id:live >> id:trial-row-0")).toBe(0);
  await app.press("id:advance");
  await app.press("id:live >> id:tune-0");
  expect(app.texts()).toContain("Selected River");
});

test("snapshot uses row logo and original command", async () => {
  const app = await open("./App.tsx");
  expect(app.texts()).toContain("Garden badge");
  await app.press("id:legacy >> id:tune-0");
  expect(app.texts()).toContain("Selected Garden");
});
