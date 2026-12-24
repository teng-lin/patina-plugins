import assert from "node:assert/strict";
import test from "node:test";
import { createScreenHost } from "../sdk/host.ts";
import type { Lifetime, ScreenBroker } from "../sdk/host.ts";
import type { Grant, Intent, Page, Plugin } from "../sdk/index.ts";

const query = { query: "" };
const ref = "synthetic-ref";
const page = (title: string): Page => ({ title, cards: [] });
const unexpected = () => assert.fail("unexpected broker call");
const emptyBroker: ScreenBroker = { read: unexpected, fetch: unexpected, prepare: unexpected };

function binding(
  run: Plugin["contributions"][number]["run"] = () => page("fresh"),
  broker = emptyBroker,
  approved: readonly Grant[] = [],
  windowId = "main",
  surfaceId = "guide",
) {
  const plugin: Plugin = {
    api: 1,
    id: "fixture.panel",
    version: "1.0.0",
    permissions: approved,
    contributions: [{ kind: "screen", id: "panel", run }],
  };
  return { windowId, surfaceId, plugin, contributionId: "panel", approved, broker };
}

function sink() {
  const pages: Page[] = [];
  return { pages, publish: (value: Page) => { pages.push(value); return undefined; } };
}

function readFixture(onRead: (run: Lifetime) => void) {
  const pending = Promise.withResolvers<Page>();
  return {
    pending,
    source: binding((ctx, q) => ctx.read("guide.read", q), {
      ...emptyBroker,
      read(_grant, _q, run) {
        onRead(run);
        return pending.promise;
      },
    }, ["guide.read"]),
  };
}

function actionFixture() {
  const prepared = Promise.withResolvers<(() => boolean) | null>();
  const returned = Promise.withResolvers<boolean>();
  const prepareCalls: string[] = [];
  const currentAtCleanup: boolean[] = [];
  const source = binding(async ctx => {
    const result = await ctx.request("layout.write", ref);
    returned.resolve(result);
    return page(result ? "committed" : "declined");
  }, {
    ...emptyBroker,
    prepare(verb, target, run) {
      prepareCalls.push(verb + ":" + target);
      run.onEnd(() => currentAtCleanup.push(run.current()));
      return prepared.promise;
    },
  }, ["layout.write"]);
  const intent: Intent = { verb: "layout.write", ref };
  return { source, prepared, returned, prepareCalls, currentAtCleanup, intent };
}

test("onEnd runs once, isolates errors and releases late registrations", async () => {
  const events: string[] = [];
  const host = createScreenHost(() => {
    events.push("diagnostic");
    throw Error("diagnostic unavailable");
  });
  let captured!: Lifetime;
  const { source, pending } = readFixture(run => {
    captured = run;
    run.onEnd(() => events.push("first:" + run.current()));
    run.onEnd(() => { events.push("throws"); throw Error("fixture cleanup"); });
    run.onEnd(() => events.push("last"));
  });
  const view = host.open(source);
  const output = sink();
  const running = view.show(query, output.publish);
  assert.equal(captured.current(), true);
  assert.equal(view.suspend(), true);
  assert.equal(view.dispose(), true);
  assert.equal(view.dispose(), false);
  captured.onEnd(() => events.push("late:" + captured.current()));
  pending.resolve(page("stale"));
  assert.equal(await running, false);
  assert.deepEqual(output.pages, []);
  assert.deepEqual(events, ["last", "throws", "diagnostic", "first:false", "late:false"]);
});

test("superseding show installs its lifetime before cleanup reenters show", async () => {
  const host = createScreenHost();
  const pending = Promise.withResolvers<Page>();
  const output = sink();
  const queries: string[] = [];
  let nested: Promise<boolean> | undefined;
  const view = host.open(binding((ctx, q) => ctx.read("guide.read", q), {
    ...emptyBroker,
    read(_grant, { query }, run) {
      queries.push(query);
      if (query !== "old") return Promise.resolve(page(query));
      run.onEnd(() => { nested = view.show({ query: "nested" }, output.publish); });
      return pending.promise;
    },
  }, ["guide.read"]));
  const old = view.show({ query: "old" }, output.publish);
  const outer = view.show({ query: "outer" }, output.publish);
  assert.equal(await old, false);
  assert.equal(await outer, false);
  assert.equal(await nested, true);
  pending.resolve(page("stale"));
  assert.deepEqual(queries, ["old", "nested"]);
  assert.deepEqual(output.pages, [page("nested")]);
});

test("reentrant reset from window cleanup revokes the peer and drains each run once", async () => {
  const host = createScreenHost();
  const output = sink();
  const events: string[] = [];
  const main = readFixture(run => run.onEnd(() => {
    events.push("main:" + host.size());
    host.reset();
    host.closeWindow("main");
  }));
  const peer = readFixture(run => run.onEnd(() => events.push("peer:" + host.size())));
  const mainView = host.open(main.source);
  const peerView = host.open({ ...peer.source, windowId: "peer" });
  const running = [mainView.show(query, output.publish), peerView.show(query, output.publish)];
  host.closeWindow("main");
  assert.deepEqual(events, ["main:1", "peer:0"]);
  assert.equal(host.size(), 0);
  assert.deepEqual([mainView.state(), peerView.state()], ["disposed", "disposed"]);
  main.pending.resolve(page("late main"));
  peer.pending.resolve(page("late peer"));
  assert.deepEqual(await Promise.all(running), [false, false]);
  assert.deepEqual(output.pages, []);
});

test("same-id replacement is safe when old cleanup opens another replacement", async () => {
  const host = createScreenHost();
  const output = sink();
  const first = readFixture(run => run.onEnd(() => {
    nested = host.open(binding(() => page("nested replacement")));
  }));
  let nested: ReturnType<typeof host.open> | undefined;
  const original = host.open(first.source);
  const running = original.show(query, output.publish);
  const outer = host.open(binding(() => page("outer replacement")));
  assert.equal(host.size(), 1);
  assert.equal(original.dispose(), false);
  assert.equal(outer.state(), "disposed");
  assert.equal(await outer.show(query, output.publish), false);
  assert.ok(nested);
  assert.equal(await nested.show(query, output.publish), true);
  first.pending.resolve(page("late original"));
  assert.equal(await running, false);
  assert.deepEqual(output.pages, [page("nested replacement")]);
});

test("a rejected same-id registration preserves the last approved owner", async () => {
  const host = createScreenHost();
  const output = sink();
  const live = host.open(binding());
  assert.throws(() => host.open({ ...binding(), contributionId: "missing" }), /Not approved/);
  assert.deepEqual(
    [host.size(), live.state(), await live.show(query, output.publish), output.pages],
    [1, "active", true, [page("fresh")]],
  );
});

for (const operation of ["closeWindow", "reset"] as const) {
  test(operation + " bars synchronous reopening of the retiring scope", async () => {
    const host = createScreenHost();
    const output = sink();
    let reopened: ReturnType<typeof host.open> | undefined;
    const original = readFixture(run => run.onEnd(() => { reopened = host.open(binding()); }));
    const view = host.open(original.source);
    const running = view.show(query, output.publish);
    if (operation === "reset") host.reset();
    else host.closeWindow("main");
    original.pending.resolve(page("late original"));
    assert.equal(await running, false);
    const admitted = reopened ? await reopened.show(query, output.publish) : false;
    assert.deepEqual([host.size(), admitted, output.pages], [0, false, []]);
  });
}

test("onEnd drains a finite chain of callbacks registered during teardown", async () => {
  const host = createScreenHost(() => { diagnostics++; });
  const length = 30_000;
  let released = 0;
  let diagnostics = 0;
  const original = readFixture(run => {
    function next() {
      released++;
      if (released < length) run.onEnd(next);
    }
    run.onEnd(next);
  });
  const view = host.open(original.source);
  const running = view.show(query, sink().publish);
  view.dispose();
  original.pending.resolve(page("late original"));
  assert.equal(await running, false);
  assert.deepEqual(
    { allReleased: released === length, diagnostics },
    { allReleased: true, diagnostics: 0 },
    "released " + released + " of " + length,
  );
});

for (const invalidate of ["new show", "suspend and resume", "same-id replacement", "close", "reset"] as const) {
  test("late prepare cannot commit after " + invalidate, async () => {
    const host = createScreenHost();
    const fixture = actionFixture();
    const output = sink();
    const view = host.open(fixture.source);
    const old = view.show(query, output.publish, fixture.intent);
    assert.deepEqual(fixture.prepareCalls, ["layout.write:" + ref]);

    switch (invalidate) {
      case "new show":
        assert.equal(await view.show(query, output.publish), true);
        assert.deepEqual(output.pages.splice(0), [page("declined")]);
        break;
      case "suspend and resume":
        assert.equal(view.suspend(), true);
        assert.equal(view.resume(), true);
        break;
      case "same-id replacement":
        host.open(binding());
        break;
      case "close":
        host.closeWindow("main");
        break;
      case "reset":
        host.reset();
        break;
    }

    let commits = 0;
    fixture.prepared.resolve(() => { commits++; return true; });
    assert.equal(await fixture.returned.promise, false);
    assert.equal(await old, false);
    assert.deepEqual(fixture.currentAtCleanup, [false]);
    assert.deepEqual([commits, output.pages], [0, []]);
  });
}

test("current prepare commits once, and closing a different window preserves it", async () => {
  const host = createScreenHost();
  const fixture = actionFixture();
  const output = sink();
  host.open(binding(undefined, emptyBroker, [], "peer"));
  const view = host.open(fixture.source);
  const running = view.show(query, output.publish, fixture.intent);
  assert.deepEqual(fixture.prepareCalls, ["layout.write:" + ref]);
  host.closeWindow("peer");
  let commits = 0;
  fixture.prepared.resolve(() => { commits++; return true; });
  assert.equal(await running, true);
  assert.equal(await view.show(query, output.publish, fixture.intent), true);
  assert.deepEqual(fixture.prepareCalls, ["layout.write:" + ref]);
  assert.deepEqual(fixture.currentAtCleanup, [false]);
  assert.deepEqual([commits, output.pages], [1, [page("committed"), page("declined")]]);
});

test("window close detaches all of its surfaces before any cleanup callback", async () => {
  const host = createScreenHost();
  const observed: Array<[number, string, boolean]> = [];
  const first = readFixture(run => run.onEnd(() => {
    observed.push([host.size(), second.state(), second.resume()]);
  }));
  const one = host.open(first.source);
  const second = host.open({ ...binding(), surfaceId: "sidebar" });
  const peer = host.open(binding(undefined, emptyBroker, [], "peer"));
  const output = sink();
  const running = one.show(query, output.publish);
  host.closeWindow("main");
  first.pending.resolve(page("late first"));
  assert.equal(await running, false);
  assert.deepEqual(observed, [[1, "disposed", false]]);
  assert.equal(await peer.show(query, output.publish), true);
  assert.deepEqual(output.pages, [page("fresh")]);
});

test("an unawaited prepare cannot commit after its show has published", async () => {
  const host = createScreenHost();
  const prepared = Promise.withResolvers<() => boolean>();
  let result: Promise<boolean> | undefined;
  const source = binding(ctx => {
    result = ctx.request("layout.write", ref);
    return page("published");
  }, { ...emptyBroker, prepare: () => prepared.promise }, ["layout.write"]);
  const output = sink();
  const view = host.open(source);
  assert.equal(await view.show(query, output.publish, { verb: "layout.write", ref }), true);
  let commits = 0;
  prepared.resolve(() => { commits++; return true; });
  assert.ok(result);
  assert.equal(await result, false);
  assert.deepEqual([commits, output.pages], [0, [page("published")]]);
});
