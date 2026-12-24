import { definePlugin } from "../../sdk/index.ts";

export const plugin = definePlugin({
  api: 1,
  id: "patina.sports-favorites",
  version: "1.0.0",
  permissions: ["sports.read"],
  contributions: [
    {
      kind: "widget",
      id: "sports-favorites",
      async run(ctx, q) {
        const page = await ctx.read("sports.read", q);

        return {
          ...page,
          title: page.cards.length
            ? "Sports favorites"
            : q.query.trim()
              ? "No sports favorites match your search."
              : "No sports favorites to show.",
        };
      },
    },
  ],
});
