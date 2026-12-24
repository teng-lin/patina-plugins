import test from "node:test";
import assert from "node:assert/strict";
import { validate } from "../sdk/index.ts";

const sample = () => ({
  api: 1,
  id: "lab.fixture-board",
  version: "1.0.0",
  permissions: ["guide.read"],
  contributions: [{ id: "my-board", kind: "widget" }],
});
const reject = (input) => assert.throws(() => validate(input), TypeError);
const patch = (fields) => ({ ...sample(), ...fields });

test("JSON round trip, snapshots and all SDK literals", () => {
  const input = sample();
  input.permissions = [
    "guide.read",
    "sports.read",
    "library.read",
    "playback.request",
    "layout.write",
    "network",
    "progress.write",
  ];
  input.contributions = [
    "destination",
    "screen",
    "widget",
    "provider",
    "action",
  ].map((kind) => ({ id: kind, kind }));
  const descriptor = validate(input);
  assert.deepEqual(JSON.parse(JSON.stringify(descriptor)), input);
  input.contributions[0].id = "changed";
  input.permissions.pop();
  assert.equal(descriptor.contributions[0].id, "destination");
  assert.equal(descriptor.permissions.length, 7);
  for (const obj of [
    descriptor,
    descriptor.permissions,
    descriptor.contributions,
    ...descriptor.contributions,
  ])
    assert.ok(Object.isFrozen(obj));
  validate(Object.assign(Object.create(null), sample()));
  validate(patch({ permissions: [] }));
});

test("closed records and primitive types", () => {
  for (const value of [
    null,
    undefined,
    1,
    [],
    true,
    "{}",
    new Date(),
    Object.create(sample()),
    Object.assign(Object.create({ custom: true }), sample()),
    patch({ api: "1" }),
    patch({ api: 2 }),
    patch({ api: NaN }),
    patch({ extra: undefined }),
    patch({ [Symbol()]: 1 }),
    Object.defineProperty(sample(), "hidden", { value: 1 }),
    patch(JSON.parse('{"__proto__":{}}')),
    patch({ version: new String("1.0.0") }),
  ])
    reject(value);
  for (const key of Object.keys(sample())) {
    const obj = sample();
    delete obj[key];
    reject(obj);
  }
  for (const entry of [
    null,
    {},
    { id: "one", kind: "unknown" },
    { id: "one", kind: "action", run() {} },
    { id: "one", kind: "screen", run: null },
    { id: "one", kind: "screen", extra: 1 },
  ]) {
    reject(patch({ contributions: [entry] }));
  }
});

test("no execution of getters, setters or conversion hooks", () => {
  let calls = 0;
  const touch = () => {
    calls++;
    return "1.0.0";
  };
  for (const [path, key] of [
    [[], "version"],
    [["permissions"], "0"],
    [["contributions"], "0"],
    [["contributions", 0], "kind"],
    [[], "extra"],
  ]) {
    const obj = sample();
    Object.defineProperty(
      path.reduce((o, k) => o[k], obj),
      key,
      { get: touch, set: touch, enumerable: true },
    );
    reject(obj);
  }
  reject(patch({ id: { toString: touch }, toJSON: touch }));
  reject(patch({ version: { toString: touch } }));
  assert.equal(calls, 0);
});

test("dense plain arrays and unique grants and local IDs", () => {
  class Derived extends Array {}
  for (const permissions of [
    null,
    "network",
    ["admin"],
    ["network", "network"],
    new Array(1),
    new Derived("network"),
    Object.assign([], { x: 1 }),
    Object.assign(new Array(1), { x: "network" }),
    Object.defineProperty(["network"], "0", { enumerable: false }),
    Array(8).fill("network"),
  ])
    reject(patch({ permissions }));
  const first = sample().contributions[0];
  for (const contributions of [
    [],
    {},
    [first, first],
    [first, { ...first, kind: "action" }],
    new Array(2 ** 32 - 1),
    Object.assign([first], { [Symbol()]: 0 }),
  ])
    reject(patch({ contributions }));
});

test("identifier grammar and inclusive bounds", () => {
  for (const id of [
    "single",
    ".a",
    "a.",
    "a..b",
    "org.Bad",
    "a.2b",
    "a.b\n",
    "a.b_c",
    "a." + "b".repeat(127),
  ])
    reject(patch({ id }));
  for (const id of [
    "",
    "a.b",
    "A",
    "-a",
    "a-",
    "a--b",
    "1",
    "a b",
    "a".repeat(65),
  ])
    reject(patch({ contributions: [{ id, kind: "screen" }] }));
  const entries = Array.from({ length: 65 }, (_, i) => ({
    id: "item-" + i,
    kind: "widget",
  }));
  entries[0].id = "a".repeat(64);
  validate(
    patch({ id: "a." + "b".repeat(126), contributions: entries.slice(0, 64) }),
  );
  reject(patch({ contributions: entries }));
});

test("SemVer core, prerelease, build metadata and length", () => {
  for (const version of [
    "0.0.0",
    "10.22.333-rc.0+build.001",
    "1.2.3-01a",
    "1.2.3+" + "a".repeat(122),
  ])
    validate(patch({ version }));
  for (const version of [
    "1",
    "v1.0.0",
    "01.0.0",
    "1.00.0",
    "1.0.01",
    "1.0.0-01",
    "1.0.0-a.00",
    "1.0.0-",
    "1.0.0+",
    "1.0.0+foo..bar",
    "1.0.0-β",
    "1.0.0\n",
    "1.2.3+" + "a".repeat(123),
  ])
    reject(patch({ version }));
});
