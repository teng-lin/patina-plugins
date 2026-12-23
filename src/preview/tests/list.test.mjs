import { test } from "node:test";
import assert from "node:assert/strict";
import { defineList } from "../sdk/list.ts";
import { mount } from "../sdk/index.ts";

test("selection must be in the original page, remain visible and have an intent", async () => {
  const plugin = defineList({
    id: "lab.visible",
    version: "1.0.0",
    kind: "screen",
    name: "browse",
    read: "library.read",
    action: "playback.request",
    present(page) {
      return {
        title: "Films",
        cards: [
          page.cards[0],
          { id: "made-up", title: "Example", action: "added" },
        ],
      };
    },
  });
  const selected = [];
  const session = mount(plugin, "browse", plugin.permissions, {
    async read(g, q) {
      assert.equal(g, "library.read");
      assert.deepEqual(q, { query: "", cursor: "page" });
      return {
        title: "Library",
        cards: [
          { id: "1", title: "A", action: "shown" },
          { id: "2", title: "B", action: "hidden" },
        ],
      };
    },
    async fetch() {
      assert.fail();
    },
    async request(_, ref) {
      selected.push(ref);
      return true;
    },
  });
  try {
    await session.show({ query: "", cursor: "page", item: "shown" });
    for (const item of ["hidden", "added", "shown"])
      await session.show(
        { query: "", cursor: "page", item },
        { verb: "playback.request", ref: item },
      );
    assert.deepEqual(selected, ["shown"]);
  } finally {
    session.dispose();
  }
});
