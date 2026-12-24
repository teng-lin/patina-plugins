import { definePlugin } from "../../sdk/index.ts";

export const plugin = definePlugin({
  api: 1,
  id: "example.missing-guide",
  version: "1.0.0",
  permissions: ["guide.read"],
  contributions: [
    {
      kind: "screen",
      id: "missing-guide",
      async run(ctx, q) {
        const guide = await ctx.read("guide.read", q);
        // An absent subtitle means no guide data; an empty one is still present.
        // Host cards pass through whole, so action stays opaque.
        const cards = guide.cards.filter((card) => card.subtitle === undefined);
        const title =
          cards.length > 0
            ? "Channels missing guide data"
            : guide.next !== undefined
              ? "None on this page, more channels to check"
              : "No channels missing guide data";
        return {
          title,
          cards,
          ...(guide.next !== undefined ? { next: guide.next } : {}),
        };
      },
    },
  ],
});
