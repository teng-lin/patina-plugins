import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { createScreenHost } from "../sdk/host.ts";
import type { Lifetime, ScreenBroker } from "../sdk/host.ts";
import type { Intent, Plugin } from "../sdk/index.ts";

type Step = { window: string } & (
  | { op: "mount"; expectActivation: number }
  | { op: "suspend" | "dispose" }
  | { op: "resume"; expectActivation?: number; expectPhase?: string }
  | { op: "startOp"; expectReq: number }
  | { op: "commit"; activation: number; req: number; expectCommitted: boolean; expectCommits: number }
);
type Trace = { id: string; proof: string; steps: Step[] };
const { schema, traces }: { schema: string; traces: Trace[] } = JSON.parse(
  readFileSync(new URL("./window-traces.json", import.meta.url), "utf8"),
);
assert.equal(schema, "patina.p79.window-activation-traces.v1");
assert.ok(traces.length > 0);

const verb = "playback.request";
type Host = ReturnType<typeof createScreenHost>;

function bind(host: Host, windowId: string, effects: string[], pages: string[]) {
  // The host exposes phases and lifetimes, not numeric epochs. Label actual
  // activations and prepare calls only to address them from the trace.
  let activation = 1;
  const queue: Array<{
    activation: number;
    ref: string;
    run: Lifetime;
    release: () => void;
    ends: number;
    deliveries: number;
  }> = [];
  const broker: ScreenBroker = {
    async read() { throw Error("unexpected read"); },
    async fetch() { throw Error("unexpected fetch"); },
    prepare(action, ref, run) {
      assert.equal(action, verb);
      const gate = Promise.withResolvers<() => boolean>();
      const entry = {
        activation, ref, run, ends: 0, deliveries: 0,
        // Deliberately unconditional. Only the host may suppress stale effects.
        release: () => gate.resolve(() => { effects.push(ref); return true; }),
      };
      queue.push(entry);
      run.onEnd(() => { entry.ends++; });
      return gate.promise;
    },
  };
  const replies = new Map<string, ReturnType<typeof Promise.withResolvers<boolean>>>();
  const plugin: Plugin = {
    api: 1, id: "test.replay", version: "1.0.0", permissions: [verb],
    contributions: [{
      id: "screen", kind: "screen",
      async run(ctx, q) {
        const ok = await ctx.request(verb, q.query);
        replies.get(q.query)!.resolve(ok);
        return { title: ok ? q.query : "declined", cards: [] };
      },
    }],
  };
  const screen = host.open({
    plugin, broker, windowId, surfaceId: "shared", contributionId: "screen", approved: [verb],
  });
  const shows: Promise<boolean>[] = [];
  const intents: Intent[] = [];
  function show(intent: Intent) {
    replies.set(intent.ref, Promise.withResolvers<boolean>());
    return screen.show({ query: intent.ref }, page => { pages.push(page.title); }, intent);
  }
  function start(req: number) {
    const intent = { verb, ref: [windowId, activation, req].join("/") } as const;
    intents.push(intent);
    shows.push(show(intent));
    assert.equal(queue.length, req, "one synchronous prepare per start");
    const entry = queue[req - 1];
    assert.equal(entry.ref, intent.ref);
    assert.ok(entry.run.current());
    assert.equal(entry.ends, 0);
  }
  async function deliver(req: number, epoch: number, expected: boolean) {
    const entry = queue[req - 1];
    assert.ok(entry, "unknown request");
    assert.equal(entry.activation, epoch);
    const priorEffects = effects.length, priorPages = pages.length;
    entry.deliveries++;
    entry.release();
    const shown = await shows[req - 1];
    // A cancelled show may settle before its abandoned request continuation.
    const answer = await replies.get(entry.ref)!.promise;
    if (entry.deliveries === 1) {
      assert.equal(shown, expected);
      assert.equal(answer, expected);
    } else {
      assert.equal(expected, false, "a settled request cannot succeed again");
    }
    assert.deepEqual(effects.slice(priorEffects), expected ? [entry.ref] : []);
    assert.deepEqual(pages.slice(priorPages), expected ? [entry.ref] : []);
    assert.equal(entry.run.current(), false);
    assert.equal(entry.ends, 1);
  }
  return {
    screen, queue, start, deliver, activation: () => activation,
    resume() { if (screen.resume()) activation++; },
    async retry(req: number) {
      const count = queue.length;
      const intent = intents[req - 1];
      const pending = show(intent);
      assert.equal(queue.length, count, "spent intent reached prepare again");
      assert.equal(await pending, true);
      assert.equal(await replies.get(intent.ref)!.promise, false);
    },
  };
}

for (const trace of traces) {
  test(trace.id + " · " + trace.proof, async () => {
    const host = createScreenHost();
    const windows = new Map<string, ReturnType<typeof bind>>();
    const effects: string[] = [], pages: string[] = [];

    for (const step of trace.steps) {
      const priorEffects = effects.length, priorPages = pages.length;
      const id = step.window;
      if (step.op === "mount") {
        const binding = bind(host, id, effects, pages);
        windows.set(id, binding);
        assert.equal(binding.screen.state(), "active");
        assert.equal(binding.activation(), step.expectActivation);
        assert.equal(host.size(), windows.size);
        continue;
      }
      const w = windows.get(id);
      assert.ok(w, "unmounted window " + id);
      switch (step.op) {
        case "startOp":
          w.start(step.expectReq);
          break;
        case "suspend":
          assert.equal(w.screen.suspend(), true);
          assert.equal(w.screen.state(), "suspended");
          break;
        case "resume":
          w.resume();
          assert.equal(w.screen.state(), step.expectPhase ?? "active");
          if (step.expectActivation !== undefined) assert.equal(w.activation(), step.expectActivation);
          break;
        case "dispose":
          assert.equal(w.screen.dispose(), true);
          assert.equal(w.screen.state(), "disposed");
          break;
        case "commit":
          await w.deliver(step.req, step.activation, step.expectCommitted);

          assert.equal(effects.length, step.expectCommits);
          assert.deepEqual(pages, effects);
          break;
        default:
          assert.fail("unsupported trace step " + JSON.stringify(step));
      }
      if (step.op !== "commit") {
        assert.equal(effects.length, priorEffects);
        assert.equal(pages.length, priorPages);
      }
    }
    // T4 leaves two preparations parked in disposed A. Release both while B
    // is still mounted, so teardown cannot hide a missing disposal fence.
    for (const w of windows.values()) {
      for (const [i, entry] of w.queue.entries()) {
        if (!entry.deliveries) await w.deliver(i + 1, entry.activation, false);
      }
    }
    host.reset();
    assert.equal(host.size(), 0);
  });
}

// Resolving a promise twice is inert by construction. Also try the same
// selection through a new real show to exercise the SDK's intent check.
test("duplicate delivery control · spent intent cannot prepare a second effect", async () => {
  const host = createScreenHost();
  const effects: string[] = [], pages: string[] = [];
  const w = bind(host, "A", effects, pages);
  w.start(1);
  await w.deliver(1, 1, true);
  await w.retry(1);
  assert.deepEqual(effects, ["A/1/1"]);
  assert.deepEqual(pages, ["A/1/1", "declined"]);
  host.reset();
});
