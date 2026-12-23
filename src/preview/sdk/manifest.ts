import type { Contribution, Grant, Kind, Plugin } from "./types.ts";

type Entry = Omit<Contribution, "run">;
export type Descriptor = Omit<Plugin, "contributions"> & {
  readonly contributions: readonly Entry[];
};

const grants: readonly Grant[] = [
  "guide.read",
  "sports.read",
  "library.read",
  "playback.request",
  "layout.write",
  "network",
  "progress.write",
];
const kinds: readonly Kind[] = [
  "destination",
  "screen",
  "widget",
  "provider",
  "action",
];
const local = /^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/;
const semver =
  /^(?:0|[1-9][0-9]*)\.(?:0|[1-9][0-9]*)\.(?:0|[1-9][0-9]*)(?:-([0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*))?(?:\+[0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*)?$/;

function check(ok: unknown, field: string): asserts ok {
  if (!ok) throw new TypeError(`Invalid manifest ${field}`);
}

// Inspect data descriptors directly so validation never invokes a field getter.
function read(obj: object, key: string): unknown {
  const prop = Object.getOwnPropertyDescriptor(obj, key);
  check(prop?.enumerable && Object.hasOwn(prop, "value"), "property");
  return prop.value;
}

function record(value: unknown, keys: readonly string[]): object {
  check(
    typeof value === "object" && value !== null && !Array.isArray(value),
    "record",
  );
  const proto = Object.getPrototypeOf(value);
  check(proto === Object.prototype || proto === null, "prototype");
  const own = Reflect.ownKeys(value);
  check(
    own.length === keys.length &&
      own.every((k) => typeof k === "string" && keys.includes(k)),
    "keys",
  );
  return value;
}

function list<T>(
  value: unknown,
  min: number,
  max: number,
  parse: (v: unknown) => T,
): readonly T[] {
  check(
    Array.isArray(value) && Object.getPrototypeOf(value) === Array.prototype,
    "array",
  );
  const length = Object.getOwnPropertyDescriptor(value, "length")?.value;
  check(Number.isInteger(length) && length >= min && length <= max, "length");
  check(Reflect.ownKeys(value).length === length + 1, "array keys");
  const result: T[] = [];
  for (let i = 0; i < length; i++) result.push(parse(read(value, String(i))));
  return Object.freeze(result);
}

function member<T extends string>(value: unknown, options: readonly T[]): T {
  const match = options.find((option) => option === value);
  check(match !== undefined, "enum");
  return match;
}

function entry(value: unknown): Entry {
  const obj = record(value, ["id", "kind"]);
  const id = read(obj, "id");
  check(
    typeof id === "string" && id.length <= 64 && local.test(id),
    "local id",
  );
  return Object.freeze({ id, kind: member(read(obj, "kind"), kinds) });
}

export function validate(input: unknown): Descriptor {
  const obj = record(input, [
    "api",
    "id",
    "version",
    "permissions",
    "contributions",
  ]);
  check(read(obj, "api") === 1, "api");
  const id = read(obj, "id");
  check(
    typeof id === "string" &&
      id.length <= 128 &&
      id.includes(".") &&
      id.split(".").every((part) => local.test(part)),
    "plugin id",
  );

  const version = read(obj, "version");
  check(typeof version === "string" && version.length <= 128, "version");
  const match = semver.exec(version);
  check(
    match && !match[1]?.split(".").some((part) => /^0[0-9]+$/.test(part)),
    "semver",
  );

  const permissions = list(read(obj, "permissions"), 0, grants.length, (v) =>
    member(v, grants),
  );
  const contributions = list(read(obj, "contributions"), 1, 64, entry);
  check(
    new Set(permissions).size === permissions.length,
    "duplicate permission",
  );
  check(
    new Set(contributions.map((c) => c.id)).size === contributions.length,
    "duplicate id",
  );
  return Object.freeze({ api: 1, id, version, permissions, contributions });
}
