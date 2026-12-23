import test from "node:test";
import assert from "node:assert/strict";
import { definePlugin, mount, project } from "../sdk/index.ts";

const page = { title: "Watch", cards: [{ id: "first", title: "Morning" }] };
const verb = "playback.request";
function view(run, broker = {}, permissions = []) {
  const plugin = definePlugin({
    api: 1,
    id: "test.session",
    version: "1.0.0",
    permissions,
    contributions: [{ kind: "screen", id: "watch", run }],
  });
  return mount(plugin, "watch", permissions, broker);
}
test("invalid input does not replace a page still loading", async () => {
  const gate = Promise.withResolvers();
  const screen = view(() => gate.promise);
  const valid = screen.show({ query: "" });
  await assert.rejects(screen.show({ query: 42 }), /Invalid plugin data/);
  gate.resolve(page);
  assert.deepEqual(await valid, page);
});
test("replacing a hung page releases its caller and expires retained callbacks", async () => {
  let stale;
  const screen = view(
    (ctx, q) => {
      if (q.query === "new") return page;
      stale = ctx;
      return new Promise(() => {});
    },
    {},
    ["guide.read"],
  );
  const old = screen.show({ query: "old" });
  assert.deepEqual(await screen.show({ query: "new" }), page);
  await assert.rejects(old, /Expired/);
  assert.equal(stale.cancelled(), true);
  await assert.rejects(stale.read("guide.read", { query: "" }), /Expired/);
  screen.dispose();
  await assert.rejects(screen.show({ query: "new" }), /Expired/);
});
test("a selection is consumed before the broker can yield, even across mounts", async () => {
  let effects = 0;
  const gate = Promise.withResolvers();
  const broker = {
    async request() {
      effects++;
      return gate.promise;
    },
  };
  const run = async (ctx) => {
    await ctx.request(verb, "one");
    return page;
  };
  const first = view(run, broker, [verb]),
    second = view(run, broker, [verb]);
  const selection = { verb, ref: "one" };
  await first.show({ query: "" });
  await second.show({ query: "" }, { verb, ref: "another" });
  assert.equal(effects, 0);
  const pending = first.show({ query: "" }, selection);
  await second.show({ query: "" }, selection);
  gate.resolve(true);
  await pending;
  assert.equal(effects, 1);
});
test("reject undeclared access before invoking a broker", async () => {
  const calls = [];
  const screen = view(
    async (ctx) => {
      await assert.rejects(ctx.read("guide.read", { query: "" }), /Denied/);
      await assert.rejects(ctx.fetch("/catalog"), /Denied/);
      await assert.rejects(ctx.request(verb, "one"), /Denied/);
      return page;
    },
    new Proxy(
      {},
      {
        get(_, key) {
          calls.push(key);
        },
      },
    ),
  );
  await screen.show({ query: "" }, { verb, ref: "one" });
  assert.deepEqual(calls, []);
});
test("projection is bounded and drops unknown fields", () => {
  const cards = [{ id: "first", title: "Morning", internal: "private" }];
  cards[Symbol.iterator] = function* () {
    throw Error("unexpected iterator");
  };
  const output = project({ title: "Watch", cards, internal: true });
  cards[0].title = "Changed";
  assert.deepEqual(output, page);
  assert.ok(Object.isFrozen(output.cards[0]));
  assert.throws(() => project({ title: "Watch", cards: [cards[0], cards[0]] }));
  assert.throws(() =>
    project({
      title: "Watch",
      cards: Array.from({ length: 101 }, (_, i) => ({
        id: String(i),
        title: "X",
      })),
    }),
  );
});

test("invalid UTF-16 never reaches the renderer", () => {
  assert.throws(() => project({ ...page, title: "\ud83d" }), /Invalid plugin data/);
  assert.equal(project({ ...page, title: "🏆" }).title, "🏆");
});

test("abandoning a read cannot leave a rejected promise unobserved", async () => {
  const gate = Promise.withResolvers();
  const screen = view(ctx => {
    void ctx.read("guide.read", { query: "" });
    return page;
  }, { read: () => gate.promise }, ["guide.read"]);
  await screen.show({ query: "" });
  gate.reject(new Error("synthetic late failure"));
  await new Promise(resolve => setImmediate(resolve));
});
