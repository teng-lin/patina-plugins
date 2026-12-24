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
  expect(app.texts()).toContain("mounts 9"); // One logo for each row.
  await app.press("id:short");
  const target = app.accessibility("id:DESIGN-guide-0");
  expect(target?.children.some(node => node.disabled && node.name.startsWith("Station 8,"))).toBe(true);
  await app.press("id:DESIGN-guide-0-menu");
  expect(app.texts()).toContain("menu short 8");
  await app.press("role:button[/^Station 7,/]");
  expect(app.texts()).toContain("select short 7");
  await app.press("id:count");
  expect(app.texts()).toContain("mounts 9");
  await app.press("id:last");
  await app.press("id:DESIGN-guide-8-menu");
  expect(app.texts()).toContain("menu last 8");
  await app.press("id:count");
  expect(app.texts()).toContain("mounts 10");
});

test("desktop follows keyless movement", async () => {
  const app = await desktop();
  expect(app.layout("id:DESIGN-guide-0")?.clipped).toBe(false);
  await app.press("id:last");
  expect(app.layout("id:DESIGN-guide-8")?.clipped).toBe(false);
});

test("native offset survives repaint until keys resume on the same station", async () => {
  const app = await open("./App.tsx", { width: 390, height: 720, platform: "ios" });
  if (design === "uhf") {
    await app.dragAndHold("id:uhf-rows", { y: -60 });
    await app.wait(200); // Lift a resting finger: no coast.
    await app.drop();
  }
  else await app.scroll("id:DESIGN-guide-0", 230);
  expect(app.layout("id:DESIGN-guide-0")?.clipped).toBe(true);
  await app.press("id:repaint");
  expect(app.layout("id:DESIGN-guide-0")?.clipped).toBe(true);
  await app.press("id:keys");
  expect(app.layout("id:DESIGN-guide-0")?.clipped).toBe(false);
});

if (design === "uhf") {
  test("Home keeps a vertical touch offset on repaint until keys resume", async () => {
    const app = await open("./App.tsx", { width: 390, height: 390, platform: "ios" });
    await app.press("id:home");
    const y = () => app.layout("id:uhf-home-guide")!.y;
    const start = y();
    await app.dragAndHold("id:uhf-home-guide", { y: 70 });
    await app.drop();
    const moved = y();
    expect(moved > start).toBe(true);
    await app.press("id:homePaint");
    expect(app.texts()).toContain("19:01");
    expect(y()).toBe(moved);
    await app.press("id:homeKeys");
    expect(y()).toBe(start);
    expect(app.texts().includes("route")).toBe(false);
  });

  test("Home keeps a horizontal touch offset and refreshes card offers", async () => {
    const app = await open("./App.tsx", { width: 390, height: 720, platform: "ios" });
    await app.press("id:home");
    const x = () => app.layout("id:uhf-guide-0")!.x;
    const start = x();
    await app.dragAndHold("id:uhf-guide-1", { x: -60 });
    await app.wait(200);
    await app.drop();
    const moved = x();
    expect(moved < start).toBe(true);
    expect(app.texts().includes("select home 1")).toBe(false);
    await app.press("id:homePaint");
    expect(x()).toBe(moved);
    await app.press("id:uhf-guide-1");
    expect(app.texts()).toContain("select homePaint 1");
    await app.press("id:homeKeys");
    expect(x()).toBe(start);
  });
}
