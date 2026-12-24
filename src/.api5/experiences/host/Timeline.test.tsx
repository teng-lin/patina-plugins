import { expect, open, test } from "nsh/test";

const design: string = "DESIGN";
const desktop = () => open("./App.tsx", { width: 1280, height: 720, platform: "linux" });

test("shrinking and reordering keeps visual slots and replaces row offers", async () => {
  const app = await desktop();
  if (design === "cinema") {
    await app.press("id:short");
    await app.press("id:DESIGN-guide-0-menu");
    expect(app.texts()).toContain("menu short 8");
    await app.press("id:last");
    await app.press("id:DESIGN-guide-8-menu");
    expect(app.texts()).toContain("menu last 8");
    return;
  }
  await app.press("id:count");
  expect(app.texts()).toContain("mounts 10"); // Summary and nine rows.
  await app.press("id:short");
  const target = app.accessibility("id:DESIGN-guide-0");
  expect(target?.children.some(node => node.disabled && node.name.startsWith("Station 8,"))).toBe(true);
  await app.press("id:DESIGN-guide-0-menu");
  expect(app.texts()).toContain("menu short 8");
  await app.press("role:button[/^Station 7,/]");
  expect(app.texts()).toContain("select short 7");
  await app.press("id:count");
  expect(app.texts()).toContain("mounts 10");
  await app.press("id:last");
  await app.press("id:DESIGN-guide-8-menu");
  expect(app.texts()).toContain("menu last 8");
  await app.press("id:count");
  expect(app.texts()).toContain("mounts 11");
});

test("desktop follows keyless movement", async () => {
  const app = await desktop();
  expect(app.layout("id:DESIGN-guide-0")?.clipped).toBe(false);
  await app.press("id:last");
  expect(app.layout("id:DESIGN-guide-8")?.clipped).toBe(false);
});

test("native offset survives repaint until keys resume on the same station", async () => {
  const app = await open("./App.tsx", { width: 390, height: 720, platform: "ios" });
  await app.scroll("id:DESIGN-guide-0", 230);
  expect(app.layout("id:DESIGN-guide-0")?.clipped).toBe(true);
  await app.press("id:repaint");
  expect(app.layout("id:DESIGN-guide-0")?.clipped).toBe(true);
  await app.press("id:keys");
  expect(app.layout("id:DESIGN-guide-0")?.clipped).toBe(false);
});
