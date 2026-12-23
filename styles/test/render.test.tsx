import { expect, open, test } from "nsh/test";
import { size } from "./size";
const start = () => open("./App.tsx", { width: size.w, height: size.h + 20 });
test("every press sends exactly the number the host issued for it", async () => {
  const app = await start();
  let log = "sent ";
  const tap = async (id: string, action: number) => { await app.press("id:" + id); log += action + " "; expect(app.texts()).toContain(log); };
  if (size.drawer) {
    await app.waitFor("Host preview"); await app.waitFor("Host navigation");
    await tap("sports-group-0", 200); await tap("sports-group-2", 500); // the open group closes the drawer
    return;
  }
  await tap("sports-corner-back", 100); await tap("sports-group-1", 210); await tap("sports-control-search", 300); await tap("sports-scores-toggle", 310);
  await tap("sports-event-0-0", 400); await tap("sports-event-0-1", 410); await tap("sports-event-0-3", 431); // live plays, scheduled opens details
  await app.longPress("id:sports-event-0-1"); log += "411 "; expect(app.texts()).toContain(log);
  expect(app.count("id:sports-focused-event")).toBe(1);
  expect(app.texts().some(t => t.includes("1–0"))).toBe(size.scores);
});
test("controls and rows fit the window and are big enough to press", async () => {
  const app = await start();
  const ids = size.drawer ? ["matchday-groups", "sports-group-0", "sports-drawer-dismiss"] : ["sports-corner-back", "sports-event-0-0", "sports-event-0-1", "sports-event-0-2", "sports-group-0", "sports-control-search"];
  for (const id of ids) {
    const v = app.layout("id:" + id)!;
    expect(v.height >= 44 && v.width >= 44).toBe(true);
    expect(v.x >= 0 && v.x + v.width <= size.w).toBe(true);
  }
  if (!size.drawer) {
    const row = app.layout("id:sports-event-0-2")!, first = app.layout("id:sports-event-0-0")!, name = app.layout("id:sports-focused-event")!;
    expect(name.y >= first.y && name.y + name.height <= first.y + first.height).toBe(true); // text isn't cut by the row
    expect(row.width).toBe(first.width); // a long title doesn't widen its row
  }
});
