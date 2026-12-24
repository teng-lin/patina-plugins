// The shared cases in Node, and a trap for Node or browser objects that the SDK or a contributor might touch.
import assert from "node:assert/strict";
import test from "node:test";
import { engine, runCases, runFaults } from "./cases.ts";

test("V8: every case passes and every fault is noticed", { timeout: 20000 }, async () => {
  assert.equal(engine(), "v8");
  const cases = await runCases(), faults = await runFaults();
  assert.deepEqual([...cases, ...faults].filter((r) => !r.ok), []);
  assert.deepEqual([cases.length, faults.length], [14, 4]);
});

test("nothing outside the language is used", { timeout: 20000 }, async () => {
  const used = [], undo = [];
  for (const name of ["process", "Buffer", "require", "module", "fetch", "setTimeout", "setInterval", "setImmediate", "crypto", "performance", "structuredClone", "URL", "TextEncoder", "Intl", "window", "document", "navigator", "localStorage"]) {
    const was = Object.getOwnPropertyDescriptor(globalThis, name);
    Object.defineProperty(globalThis, name, { configurable: true, get() { used.push(name); return was?.get ? was.get.call(globalThis) : was?.value; } });
    undo.push(() => (was ? Object.defineProperty(globalThis, name, was) : delete globalThis[name]));
  }
  let trapped;
  try { void globalThis.process; trapped = used.splice(0); await runCases(); } finally { for (const f of undo) f(); }
  assert.deepEqual([trapped, used], [["process"], []]);
});

import { selfCheck } from "./lifecycle.ts";
test("window and request lifetime", async () => {
  assert.equal(await selfCheck(), "lifecycle cases=27 cycles=100 failed=0");
});
