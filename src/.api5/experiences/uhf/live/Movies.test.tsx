// Movies and Shows scroll every poster under one bar.
// Run with python3 -B src/guides.py build uhf <new folder>.
import { expect, open, test } from "nsh/test";

type App = Awaited<ReturnType<typeof open>>;
const start = (size: { width: number; height: number; platform?: string }) => open("./App.tsx", size as any);
const journal = (app: App) => (app.texts().find((t) => t.startsWith("journal:")) ?? "journal:").slice(8).split("|").filter(Boolean);

// Looks only near `from`: a page holds far fewer titles than the list.
const titles = (app: App, from = 0) => {
  const page = app.layout("id:uhf-posters")!;
  return Array.from({ length: 90 }, (_, n) => from + n).filter((n) => {
    const box = app.count("id:uhf-title-" + n) ? app.layout("id:uhf-title-" + n) : undefined;
    return !!box && box.y + box.height > page.y + 1 && box.y < page.y + page.height - 1;
  });
};

for (const [width, height, columns] of [[1280, 850, 6], [1728, 1080, 8], [820, 700, 3]] as const)
  test(`${width}x${height}: Movies scrolls to its last title and a press opens the one under it`, async () => {
    const app = await start({ width, height, platform: "macos" });
    // The test driver scrolls a long way slowly.
    const end = columns < 6 ? 57 : 169;
    if (columns < 6) await app.press("id:set-few");
    await app.press("id:set-posters");
    await app.wait(50);
    const rows = new Set(titles(app).map((n) => app.layout("id:uhf-title-" + n)!.y));
    expect(titles(app).length).toBe(rows.size * columns);
    const right = app.layout("id:uhf-title-" + (columns - 1))!;
    expect(right.x + right.width <= width).toBe(true);
    // Posters start at the top. No headline pushes them down.
    expect(app.layout("id:uhf-title-0")!.y < 140).toBe(true);
    let now = titles(app);
    for (let i = 0; i < 90 && !now.includes(end); i++) {
      await app.scroll("id:uhf-posters", height * 0.8);
      await app.wait(20);
      now = titles(app, now[0]);
      // Every place on the page has its title, without a hole.
      expect(now.length > 0 && now.at(-1)! - now[0] === now.length - 1).toBe(true);
    }
    expect(now.at(-1)).toBe(end);
    expect(journal(app).filter((line: string) => !line.startsWith("titles ")).join()).toBe("");
    await app.press("id:uhf-title-" + end);
    expect(journal(app).at(-1)).toBe("title " + end);
    await app.press("id:set-titleDown");
    await app.wait(50);
    expect(titles(app).includes(columns)).toBe(true);
  });

test("the category list opens from its button, chooses and closes", async () => {
  const app = await start({ width: 1280, height: 850, platform: "macos" });
  await app.press("id:set-posters");
  expect(app.count("id:uhf-categories")).toBe(0);
  await app.press("id:uhf-movies-category");
  await app.wait(50);
  expect(app.count("id:uhf-categories")).toBe(1);
  await app.press("id:uhf-category-4");
  await app.wait(50);
  expect(journal(app).filter((line: string) => line.startsWith("category")).join()).toBe("category 4");
  expect(app.count("id:uhf-categories")).toBe(0);
  await app.press("id:uhf-movies-category");
  await app.wait(50);
  await app.press("id:uhf-categories-away");
  await app.wait(50);
  expect(app.count("id:uhf-categories")).toBe(0);
  // The other page of titles is one press away. Live TV is not in the way.
  expect(app.count("id:uhf-movies-tab-0")).toBe(0);
  await app.press("id:uhf-movies-tab-2");
  expect(journal(app).at(-1)).toBe("shows");
});
