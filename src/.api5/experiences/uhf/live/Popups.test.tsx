// The lists that open over the UHF guide: channel groups and the "•••" menu.
import { expect, open, test } from "nsh/test";

type App = Awaited<ReturnType<typeof open>>;
const start = (width = 1280, height = 850) => open("./App.tsx", { width, height } as any);
const journal = (app: App) => (app.texts().find((t) => t.startsWith("journal:")) ?? "journal:").slice(8).split("|").filter(Boolean).pop();
const beside = (app: App, target: string, x: number, y: number) =>
  app.press("id:" + target, { position: { x, y } });
const inside = (app: App, id: string, width: number, height: number) => {
  const card = app.layout("id:" + id)!;
  expect(card.x >= 0 && card.y >= 0 && card.x + card.width <= width && card.y + card.height <= height).toBe(true);
  return card;
};

for (const [width, height] of [[1280, 850], [820, 600], [390, 844], [844, 390]] as const) {
  test(`${width}x${height}: the groups open under their button and inside the window`, async () => {
    const app = await start(width, height);
    const button = app.layout("id:uhf-guide-groups")!;
    await app.press("id:set-expand");
    await app.press("id:set-groups");
    const card = inside(app, "uhf-groups", width, height);
    expect(card.height > 150).toBe(true);
    if (height > 700) {
      expect(card.y >= button.y + button.height && card.y <= button.y + button.height + 24).toBe(true);
      expect(Math.abs(card.x - button.x) < 14).toBe(true);
    }
    await app.press("id:uhf-group-1");
    expect(journal(app)).toBe("choose All channels");
  });
  test(`${width}x${height}: a long menu stays inside the window and shows the marked choice`, async () => {
    const app = await start(width, height);
    await app.press("id:set-menuLong");
    const card = inside(app, "uhf-menu", width, height);
    const row = app.layout("label:Choice 30")!;
    expect(row.y >= card.y && row.y + row.height <= card.y + card.height).toBe(true);
  });
}

test("a playlist opens in place, a group has its own options, and a press beside the list closes it", async () => {
  const app = await start();
  await app.press("id:set-groups");
  expect(app.count("text:Generated group 0")).toBe(0);
  await app.press("id:uhf-group-2");
  expect(app.count("text:Generated group 0")).toBe(1);
  expect(app.count("id:uhf-group-more-0")).toBe(0);
  await app.press("id:uhf-group-more-3");
  expect(journal(app)).toBe("more Generated group 0");
  await beside(app, "uhf-groups-away", 1000, 700);
  expect(journal(app)).toBe("close groups");
  expect(app.count("id:uhf-groups")).toBe(0);
});

test("the entry the keys are on is in sight", async () => {
  const app = await start();
  await app.press("id:set-expand");
  await app.press("id:set-groups");
  await app.press("id:set-lit");
  const card = app.layout("id:uhf-groups")!, row = app.layout("id:uhf-group-30")!;
  expect(row.y >= card.y && row.y + row.height <= card.y + card.height).toBe(true);
});

test("the menu runs its choices, leaves out what cannot be used, and closes beside it", async () => {
  const app = await start();
  await app.press("id:set-menu");
  await app.press("label:Reorder channel");
  expect(journal(app)).toBe("menu Reorder channel");
  await app.press("label:Second group");
  expect(journal(app)).toBe("menu Second group");
  expect(app.count("role:checkbox")).toBe(2);
  await beside(app, "uhf-menu-away", 200, 10);
  expect(journal(app)).toBe("menu back");
  expect(app.count("id:uhf-menu")).toBe(0);
});
