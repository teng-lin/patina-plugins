import assert from "node:assert/strict";
import test from "node:test";
import type { Context, Page } from "../sdk/types.ts";
import { createActionTokens } from "../sdk/actions.ts";
import type { Scope } from "../sdk/actions.ts";

const plugin = "example.shelf";
const play = { purpose: "playback.request", itemId: "fixture-film-2" } as const;

function fixture() {
  const host = createActionTokens("fixture-primary");
  host.install(plugin, ["playback.request", "progress.write"]);
  const scope = host.publish(plugin, "main", 1);
  function mint(on: Scope = scope) {
    const issued = host.mint(on, play);
    assert(issued.ok);
    return issued.value;
  }
  return { host, scope, mint };
}

test("a host-issued Page card ref is consumed once through the SDK request shape", async () => {
  const { host, scope, mint } = fixture();
  const ref = mint();
  const page: Page = {
    title: "Fixture library",
    cards: [{ id: "card-2", title: "Moon Ferry", action: ref }],
  };
  const queued: string[] = [];
  const context: Pick<Context, "request"> = {
    async request(purpose, value) {
      const outcome = host.consume(scope, purpose, value);
      if (!outcome.ok || outcome.value.purpose !== "playback.request")
        return false;
      queued.push(outcome.value.itemId);
      return true;
    },
  };

  assert.notEqual(ref, play.itemId);
  assert.notEqual(ref, mint());
  assert.equal(
    await context.request("playback.request", page.cards[0]!.id),
    false,
  );
  const attempts = await Promise.all([
    context.request("playback.request", page.cards[0]!.action!),
    context.request("playback.request", page.cards[0]!.action!),
  ]);
  assert.deepEqual(attempts, [true, false]);
  assert.deepEqual(queued, [play.itemId]);
});

test("wrong purpose is refused without burning the matching request", () => {
  const { host, scope, mint } = fixture();
  const ref = mint();
  assert.deepEqual(host.consume(scope, "progress.write", ref), {
    ok: false,
    reason: "wrong-purpose",
  });
  assert.deepEqual(host.consume(scope, "playback.request", ref), {
    ok: true,
    value: play,
  });
  assert.deepEqual(host.consume(scope, "playback.request", ref), {
    ok: false,
    reason: "unknown-ref",
  });
  assert.deepEqual(
    host.mint(scope, { purpose: "layout.write", layoutId: "fixture" }),
    { ok: false, reason: "ungranted" },
  );
});

test("another live surface cannot use the ref and a stale callback cannot survive retirement", () => {
  const { host, scope, mint } = fixture();
  const ref = mint();
  const other = host.publish(plugin, "peer", 1);
  assert.deepEqual(host.consume(other, "playback.request", ref), {
    ok: false,
    reason: "unknown-ref",
  });
  assert.equal(host.retire(scope), true);
  assert.deepEqual(host.consume(scope, "playback.request", ref), {
    ok: false,
    reason: "stale-scope",
  });
  assert.equal(host.consume(other, "playback.request", mint(other)).ok, true);
});

test("revision advancement rejects old and copied scopes, and stale teardown cannot retire the replacement", () => {
  const { host, scope, mint } = fixture();
  const ref = mint();
  const fresh = host.publish(plugin, "main", 2);
  assert.throws(() => host.publish(plugin, "main", 1), /Out-of-order/);
  assert.equal(host.retire(scope), false);
  assert.deepEqual(host.mint(scope, play), {
    ok: false,
    reason: "stale-scope",
  });
  assert.deepEqual(host.consume(scope, "playback.request", ref), {
    ok: false,
    reason: "stale-scope",
  });
  assert.deepEqual(host.consume(fresh, "playback.request", ref), {
    ok: false,
    reason: "unknown-ref",
  });
  const freshRef = mint(fresh);
  assert.deepEqual(host.consume({ ...fresh }, "playback.request", freshRef), {
    ok: false,
    reason: "stale-scope",
  });
  assert.equal(host.consume(fresh, "playback.request", freshRef).ok, true);
  const sameRevision = host.publish(plugin, "main", 2);
  assert.notEqual(sameRevision, fresh);
  assert.deepEqual(host.mint(fresh, play), {
    ok: false,
    reason: "stale-scope",
  });
});

test("profile takeover and A → B → A cannot resurrect references", () => {
  const { host, scope, mint } = fixture();
  const ref = mint();
  host.switchProfile("fixture-guest");
  const guest = host.publish(plugin, "main", 1);
  const guestRef = mint(guest);
  assert.deepEqual(host.consume(scope, "playback.request", ref), {
    ok: false,
    reason: "stale-scope",
  });
  assert.deepEqual(host.consume(guest, "playback.request", ref), {
    ok: false,
    reason: "unknown-ref",
  });
  host.switchProfile("fixture-primary");
  const again = host.publish(plugin, "main", 1);
  assert.deepEqual(host.consume(guest, "playback.request", guestRef), {
    ok: false,
    reason: "stale-scope",
  });
  assert.deepEqual(host.consume(again, "playback.request", ref), {
    ok: false,
    reason: "unknown-ref",
  });
});

test("reinstall with the same IDs and revision cannot reuse refs or inherit grants", () => {
  const { host, scope, mint } = fixture();
  const ref = mint();
  host.uninstall(plugin);
  host.install(plugin, ["progress.write"]);
  const replacement = host.publish(plugin, "main", 1);
  assert.deepEqual(host.consume(scope, "playback.request", ref), {
    ok: false,
    reason: "stale-scope",
  });
  assert.deepEqual(host.consume(replacement, "playback.request", ref), {
    ok: false,
    reason: "unknown-ref",
  });
  assert.deepEqual(host.mint(replacement, play), {
    ok: false,
    reason: "ungranted",
  });
});

test("a token budget bounds outstanding refs and mint snapshots the intent", () => {
  const { host, scope, mint } = fixture();
  const mutable = {
    purpose: "playback.request" as const,
    itemId: "first-target",
  };
  const issued = host.mint(scope, mutable);
  assert(issued.ok);
  mutable.itemId = "different-target";
  for (let index = 1; index < 100; index++) mint();
  assert.deepEqual(host.mint(scope, play), { ok: false, reason: "capacity" });
  assert.deepEqual(host.consume(scope, "playback.request", issued.value), {
    ok: true,
    value: { purpose: "playback.request", itemId: "first-target" },
  });
  assert.equal(host.mint(scope, play).ok, true);
});

test("consuming a reference does not authorize a later commit in a new profile", async () => {
  const host = createActionTokens("first");
  host.install("example.player", ["playback.request"]);
  const scope = host.publish("example.player", "main", 1);
  const token = host.mint(scope, {
    purpose: "playback.request",
    itemId: "film",
  });
  assert.ok(token.ok);
  assert.ok(host.consume(scope, "playback.request", token.value).ok);
  assert.equal(host.isCurrent(scope), true);
  const completion = Promise.resolve().then(() => host.isCurrent(scope));
  host.switchProfile("second");
  host.switchProfile("first");
  assert.equal(await completion, false);
});
