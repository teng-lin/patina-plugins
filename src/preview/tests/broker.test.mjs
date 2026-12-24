import test from "node:test";
import assert from "node:assert/strict";
import { definePlugin, mount } from "../sdk/index.ts";
import { delayedResponse, mockBroker } from "../testing/broker.ts";

const lookup = definePlugin({
  api: 1, id: "example.lookup", version: "1.0.0", permissions: ["network"],
  contributions: [{
    id: "catalog", kind: "provider",
    async run(ctx, q) {
      return { title: await ctx.fetch(q.query), cards: [] };
    },
  }],
});
const path = "/media?q=one";
function setup(handler, signedIn = true) {
  const { paths, broker } = mockBroker(new Map([[path, handler]]), signedIn);
  return { paths, screen: mount(lookup, "catalog", ["network"], broker) };
}

test("a provider needs a matching route and an authenticated host", async () => {
  const { paths, screen } = setup(() => "One");
  assert.equal((await screen.show({ query: path })).title, "One");
  await assert.rejects(screen.show({ query: "/media?q=two" }), /Path refused/);
  await assert.rejects(screen.show({ query: "//example.invalid" }), /Invalid/);
  assert.deepEqual(paths, [path, "/media?q=two"]);
  const guest = setup(() => assert.fail(), false);
  await assert.rejects(guest.screen.show({ query: path }), /Authentication refused/);
});

test("provider loss while waiting drops a late page", async () => {
  const gate = delayedResponse();
  const { screen } = setup(gate.handler);
  const loading = screen.show({ query: path });
  await gate.started;
  screen.dispose();
  gate.resolve("One");
  await assert.rejects(loading, /Expired/);
});
