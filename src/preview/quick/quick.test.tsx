import { expect, open, test } from "nsh/test";
test("QuickJS: every case passes and every fault is noticed", async () => {
  const app = await open("./App.tsx", { width: 900, height: 900 });
  await app.waitFor("id:done");
  const texts = app.texts();
  expect(texts).toContain("lifecycle cases=27 cycles=100 failed=0");
  expect(texts.filter((t) => t.startsWith("FAIL"))).toEqual([]);
  expect(texts).toContain("PREVIEW quickjs cases=14 faults=4 failed=0");
});
