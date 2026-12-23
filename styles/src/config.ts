// The only thing an untrusted author supplies is one small JSON object that
// names choices from these tables. Nothing they write is ever rendered or run:
// a valid name selects a constant defined here, and anything else is refused.
export type Palette = { page: string; row: string; chosen: string; control: string; accent: string; muted: string };
export const palettes = {
  // "patina" keeps the host's own theme colors, so it has no table entry.
  slate: { page: "#12171D", row: "#1D252E", chosen: "#31506E", control: "#2A3541", accent: "#A9D2F2", muted: "#C6D0DA" },
  pine: { page: "#101A17", row: "#1A2824", chosen: "#255646", control: "#263A34", accent: "#A5E0C4", muted: "#C3D3CB" },
  plum: { page: "#19141D", row: "#271F2D", chosen: "#573D68", control: "#382C40", accent: "#E2C3F2", muted: "#D2C7D8" },
} as const satisfies Record<string, Palette>;

export const options = {
  palette: ["patina", "slate", "pine", "plum"],
  density: ["compact", "regular", "roomy"],
  corners: ["square", "soft", "round"],
  text: ["regular", "large"],
  selection: ["fill", "outline"],
} as const;
type Options = typeof options;
type Key = keyof Options;
export type Style = { readonly [K in Key]: Options[K][number] };
export const defaults: Style = Object.freeze({ palette: "patina", density: "regular", corners: "soft", text: "regular", selection: "fill" });
export const MAX_BYTES = 1024;
export type Result = { ok: true; style: Style } | { ok: false; error: string };

const no = (error: string): Result => ({ ok: false, error });

/** Checks an already-parsed value and returns a fresh object built from the tables. */
export function readStyle(value: unknown): Result {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return no("expected a JSON object");
  if (Object.getPrototypeOf(value) !== Object.prototype) return no("expected a plain JSON object");
  const given = new Map<string, unknown>(Object.entries(value));
  if (given.get("version") !== 1) return no("version must be 1");
  given.delete("version");
  const picked: Record<Key, string> = { ...defaults };
  for (const key of Object.keys(options) as Key[]) {
    if (!given.has(key)) continue;
    const want = given.get(key), found = (options[key] as readonly string[]).find(name => name === want);
    if (found === undefined) return no(`${key} must be one of ${options[key].join(", ")}`);
    picked[key] = found;
    given.delete(key);
  }
  if (given.size) return no("unknown option"); // never echo untrusted text
  return { ok: true, style: Object.freeze(picked) as Style };
}

/** Checks untrusted text. JSON.parse is the only thing that ever interprets it. */
export function parseStyle(text: string): Result {
  if (text.length > MAX_BYTES) return no(`larger than ${MAX_BYTES} characters`);
  let value: unknown;
  try { value = JSON.parse(text); } catch { return no("not valid JSON"); }
  const result = readStyle(value);
  // JSON.parse silently keeps the last of two equal keys. No accepted name or
  // value contains a colon, so a repeat shows up as one colon too many.
  if (result.ok && text.split(":").length - 1 !== Object.keys(value as object).length) return no("an option is repeated");
  return result;
}
