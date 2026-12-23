// Trusted host only. Keep the broker and effect closures out of plugin code.
import { definePlugin, mount } from "./index.ts";
import type { Broker, Grant, Intent, Page, Plugin, Request } from "./index.ts";

export type Lifetime = Readonly<{
  current(): boolean;
  onEnd(release: () => void): void;
}>;

export type ScreenBroker = {
  read(
    grant: Parameters<Broker["read"]>[0],
    q: Request,
    run: Lifetime,
  ): Promise<Page>;
  fetch(path: string, run: Lifetime): Promise<unknown>;
  // Preparation resolves the reference, checking and consuming it once.
  // Only the returned synchronous function may commit an effect.
  prepare(
    verb: Intent["verb"],
    ref: string,
    run: Lifetime,
  ): Promise<(() => boolean) | null>;
};

type Binding = Readonly<{
  windowId: string;
  surfaceId: string;
  plugin: Plugin;
  contributionId: string;
  approved: readonly Grant[];
  broker: ScreenBroker;
}>;

type State = "active" | "suspended" | "disposed";
type Owner = {
  windowId: string;
  state: State;
  end?: () => void;
};

export function createScreenHost(onCleanupError: () => void = () => {}) {
  const slots = new Map<string, Owner>();

  let resetDepth = 0;
  const closing = new Set<string>();

  function release(fn: () => void) {
    try {
      fn();
    } catch {
      // Cleanup of one resource must never prevent the others being released.
      try {
        onCleanupError();
      } catch {
        /* diagnostics only */
      }
    }
  }

  function transition(owner: Owner, state: State) {
    if (owner.state === "disposed" || owner.state === state) return false;
    owner.state = state;
    owner.end?.();
    return true;
  }

  function open({
    windowId,
    surfaceId,
    plugin,
    contributionId,
    approved,
    broker,
  }: Binding) {
    if (resetDepth || closing.has(windowId)) throw Error("Closing");
    // Reject a bad candidate without displacing a valid owner. A profile or
    // permission change must reset the old host before installing replacements.
    plugin = definePlugin(plugin);
    approved = Object.freeze([...approved]);
    if (
      !plugin.contributions.some((c) => c.id === contributionId) ||
      !plugin.permissions.every((g) => approved.includes(g))
    )
      throw Error("Not approved");
    const key = JSON.stringify([windowId, surfaceId]);
    const previous = slots.get(key);
    const owner: Owner = { windowId, state: "active" };
    slots.set(key, owner);
    function dispose() {
      if (slots.get(key) !== owner) return false;
      slots.delete(key);
      return transition(owner, "disposed");
    }
    if (previous) transition(previous, "disposed");

    async function show(
      q: Request,
      publish: (page: Page) => undefined,
      intent?: Intent,
    ) {
      if (owner.state !== "active") return false;
      const old = owner.end;
      const resources: Array<() => void> = [];
      let ended = false;
      let draining = false;
      function drain() {
        if (draining) return;
        draining = true;
        while (resources.length) release(resources.pop()!);
        draining = false;
      }
      function end() {
        if (ended) return;
        ended = true;
        if (owner.end === end) delete owner.end;
        drain();
      }
      const current = () =>
        !ended && owner.state === "active" && owner.end === end;
      const run: Lifetime = Object.freeze({
        current,
        onEnd(fn: () => void) {
          resources.push(fn);
          if (ended) drain();
        },
      });
      // Install before releasing the previous owner, including on reentrant cleanup.
      owner.end = end;
      old?.();
      if (!current()) return false;
      try {
        const session = mount(plugin, contributionId, approved, {
          read: (g, query) => broker.read(g, query, run),
          fetch: (path) => broker.fetch(path, run),
          async request(verb, ref) {
            const commit = await broker.prepare(verb, ref, run);
            return current() && !!commit && commit() === true;
          },
        });
        run.onEnd(session.dispose);
        const page = await session.show(q, intent);
        if (!current()) return false;
        publish(page);
        return true;
      } catch (error) {
        if (!current()) return false;
        throw error;
      } finally {
        end();
      }
    }

    return Object.freeze({
      state: () => owner.state,
      suspend: () => transition(owner, "suspended"),
      resume: () => transition(owner, "active"),
      dispose,
      show,
    });
  }

  // Detach all matching owners before calling any user cleanup.
  function closeWindow(windowId?: string) {
    const removed: Owner[] = [];
    for (const [key, owner] of slots) {
      if (windowId !== undefined && owner.windowId !== windowId) continue;
      slots.delete(key);
      owner.state = "disposed";
      removed.push(owner);
    }
    for (const owner of removed) owner.end?.();
  }

  return Object.freeze({
    open,
    closeWindow(id: string) {
      if (closing.has(id)) return;
      closing.add(id);
      try {
        closeWindow(id);
      } finally {
        closing.delete(id);
      }
    },
    reset() {
      resetDepth++;
      try {
        closeWindow();
      } finally {
        resetDepth--;
      }
    },
    size: () => slots.size,
  });
}
