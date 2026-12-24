import type { Context, Grant } from "./types.ts";

export type Purpose = Parameters<Context["request"]>[0];
export type Intent =
  | Readonly<{ purpose: "playback.request"; itemId: string }>
  | Readonly<{ purpose: "layout.write"; layoutId: string }>
  | Readonly<{ purpose: "progress.write"; itemId: string; positionMs: number }>;

/** Host-only, reference-identified frame. Keep this in the injected request closure. */
export type Scope = Readonly<{
  pluginId: string;
  surfaceId: string;
  profileId: string;
  revision: number;
}>;

type Failure = Readonly<{
  ok: false;
  reason:
    | "stale-scope"
    | "unknown-ref"
    | "wrong-purpose"
    | "ungranted"
    | "capacity";
}>;
type Result<T> = Readonly<{ ok: true; value: T }> | Failure;
type Slot = { scope: Scope; refs: Map<string, Intent> };
type Installation = { grants: ReadonlySet<Grant>; slots: Map<string, Slot> };

import { MAX_CARDS } from "./limits.ts";
const fail = (reason: Failure["reason"]): Failure => ({ ok: false, reason });

/** Host-owned in-memory authority. Ref strings carry no target or scope data. */
export function createActionTokens(initialProfileId: string) {
  let profileId = initialProfileId;
  const installations = new Map<string, Installation>();

  function install(pluginId: string, grants: readonly Grant[]) {
    installations.set(pluginId, { grants: new Set(grants), slots: new Map() });
  }

  function uninstall(pluginId: string) {
    installations.delete(pluginId);
  }

  function switchProfile(nextProfileId: string) {
    profileId = nextProfileId;
    for (const entry of installations.values()) entry.slots.clear();
  }

  /** Every publication replaces the previous authority for this plugin/surface pair. */
  function publish(
    pluginId: string,
    surfaceId: string,
    revision: number,
  ): Scope {
    const installation = installations.get(pluginId);
    if (!installation) throw new Error("Plugin is not installed");
    if (!Number.isSafeInteger(revision) || revision < 0)
      throw new RangeError("Invalid frame revision");
    const prior = installation.slots.get(surfaceId);
    if (prior && revision < prior.scope.revision)
      throw new RangeError("Out-of-order frame revision");

    const scope: Scope = Object.freeze({
      pluginId,
      surfaceId,
      profileId,
      revision,
    });
    installation.slots.set(surfaceId, { scope, refs: new Map() });
    return scope;
  }

  function current(scope: Scope) {
    const installation = installations.get(scope.pluginId);
    const slot = installation?.slots.get(scope.surfaceId);
    return installation && slot?.scope === scope
      ? { installation, slot }
      : undefined;
  }

  const isCurrent = (scope: Scope): boolean => current(scope) !== undefined;

  /** A stale teardown cannot retire a newer publication on the same surface. */
  function retire(scope: Scope): boolean {
    return current(scope)?.installation.slots.delete(scope.surfaceId) ?? false;
  }

  function mint(scope: Scope, intent: Intent): Result<string> {
    const active = current(scope);
    if (!active) return fail("stale-scope");
    if (!active.installation.grants.has(intent.purpose))
      return fail("ungranted");
    if (active.slot.refs.size >= MAX_CARDS) return fail("capacity");

    let ref: string;
    do {
      ref = globalThis.crypto.randomUUID();
    } while (active.slot.refs.has(ref));
    active.slot.refs.set(ref, Object.freeze({ ...intent }));
    return { ok: true, value: ref };
  }

  /** Burn a matching reference synchronously, before any caller awaits or dispatches. */
  function consume(
    scope: Scope,
    purpose: Purpose,
    ref: string,
  ): Result<Intent> {
    const active = current(scope);
    if (!active) return fail("stale-scope");
    const intent = active.slot.refs.get(ref);
    if (!intent) return fail("unknown-ref");
    if (intent.purpose !== purpose) return fail("wrong-purpose");
    if (!active.installation.grants.has(purpose)) return fail("ungranted");

    active.slot.refs.delete(ref);
    return { ok: true, value: intent };
  }

  return {
    install,
    uninstall,
    switchProfile,
    publish,
    retire,
    isCurrent,
    mint,
    consume,
  } as const;
}
