import { MAX_CARDS } from "./limits.ts";
export type * from "./types.ts";
export { validate } from "./manifest.ts";
import { validate } from "./manifest.ts";
import type { Page, Plugin, Context, Request, Grant, Card } from "./types.ts";

function requireValue(ok: unknown): asserts ok {
  if (!ok) throw new Error("Invalid plugin data");
}
export function definePlugin(p: Plugin): Plugin {
  const entries = p.contributions.map(({ kind, id, run }) => {
    requireValue(typeof run === "function");
    return Object.freeze({ kind, id, run });
  });
  const d = validate({
    api: p.api,
    id: p.id,
    permissions: p.permissions,
    version: p.version,
    contributions: entries.map(({ kind, id }) => ({ kind, id })),
  });
  return Object.freeze({ ...d, contributions: Object.freeze(entries) });
}
function text(s: string, max = 256, empty = false) {
  requireValue(
    typeof s === "string" &&
      s.length <= max &&
      (empty || s.trim().length) &&
      !/[\u0000-\u001f\u007f\p{Cs}]/u.test(s),
  );
  return s;
}
function query(q: Request) {
  requireValue(q && typeof q === "object");
  const { query, cursor, item } = q;
  return Object.freeze({
    query: text(query, 256, true),
    ...(cursor !== undefined ? { cursor: text(cursor) } : {}),
    ...(item !== undefined ? { item: text(item) } : {}),
  });
}
export function project(p: Page): Page {
  requireValue(p && typeof p === "object");
  const { title, cards, next } = p;
  requireValue(Array.isArray(cards) && cards.length <= MAX_CARDS);
  const ids = new Set<string>();
  const out: Card[] = [];
  // By index: a custom iterator could yield more than the checked length.
  for (let i = 0, n = cards.length; i < n; i++) {
    const card = cards[i];
    requireValue(card && typeof card === "object");
    const { id, title, subtitle, action } = card;
    requireValue(!ids.has(id));
    ids.add(id);
    out.push(
      Object.freeze({
        id: text(id),
        title: text(title),
        ...(subtitle !== undefined
          ? { subtitle: text(subtitle, 512, true) }
          : {}),
        ...(action !== undefined ? { action: text(action) } : {}),
      }),
    );
  }
  return Object.freeze({
    title: text(title),
    cards: Object.freeze(out),
    ...(next !== undefined ? { next: text(next) } : {}),
  });
}
export type Intent = Readonly<{
  verb: Parameters<Context["request"]>[0];
  ref: string;
}>;
// An intent object is one user selection. Never build it again for a retry.
const spent = new WeakSet<Intent>();
export type Broker = Omit<Context, "cancelled">;
// One session per mounted contribution. The owner must dispose on profile, grant,
// origin, install or visibility changes. Only a host-selected intent may run.
export function mount(
  input: Plugin,
  id: string,
  approved: readonly Grant[],
  broker: Broker,
) {
  const plugin = definePlugin(input);
  const entry = plugin.contributions.find((c) => c.id === id);
  if (!entry || plugin.permissions.some((g) => !approved.includes(g)))
    throw Error("Not approved");
  const run = entry.run;
  let disposed = false,
    epoch = 0;
  let expire = () => {};
  return Object.freeze({
    dispose() {
      disposed = true;
      epoch++;
      expire();
    },
    async show(q: Request, intent?: Intent): Promise<Page> {
      if (disposed) throw Error("Expired");
      const cleanRequest = query(q);
      const stamp = ++epoch;
      expire();
      const stopped = new Promise<never>((_, reject) => {
        expire = () => reject(Error("Expired"));
      });
      stopped.catch(() => {});
      let active = true;
      const verb = intent?.verb,
        ref = intent?.ref;
      const cancelled = () => disposed || stamp !== epoch || !active;
      function check(g?: Grant) {
        if (cancelled()) throw Error("Expired");
        if (g !== undefined && !plugin.permissions.includes(g))
          throw Error("Denied");
      }
      const ctx: Context = {
        cancelled,
        async read(g, q) {
          requireValue(
            g === "library.read" || g === "sports.read" || g === "guide.read",
          );
          const clean = query(q);
          check(g);
          const page = await broker.read(g, clean);
          check(g);
          return project(page);
        },
        async fetch(path) {
          check("network");
          text(path, 2048);
          requireValue(/^\/(?!\/)/.test(path) && !/[\\#\s]/.test(path));
          const data = await broker.fetch(path);
          check("network");
          return data;
        },
        async request(g, r) {
          check(g);
          if (
            !intent ||
            spent.has(intent) ||
            g !== verb ||
            r !== ref ||
            !["playback.request", "progress.write", "layout.write"].includes(g)
          )
            return false;
          spent.add(intent);
          // Report what happened even if the show has ended: the effect is not undone.
          return (await broker.request(g, text(r))) === true;
        },
      };
      // Observe abandoned calls while preserving the rejection for callers that await them.
      function handled<T>(p: Promise<T>): Promise<T> {
        void p.catch(() => {});
        return p;
      }
      const exposed: Context = {
        cancelled,
        read: (g, q) => handled(ctx.read(g, q)),
        fetch: (path) => handled(ctx.fetch(path)),
        request: (g, r) => handled(ctx.request(g, r)),
      };
      try {
        const result = await Promise.race([
          run(Object.freeze(exposed), cleanRequest),
          stopped,
        ]);
        check();
        const page = project(result);
        check();
        return page;
      } finally {
        active = false;
      }
    },
  });
}
