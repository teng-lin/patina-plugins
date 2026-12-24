import { definePlugin } from "../../sdk/index.ts";

export const plugin = definePlugin({
  api: 1,
  id: "example.cinema",
  version: "1.0.0",
  permissions: ["library.read", "playback.request"],
  contributions: [
    {
      kind: "destination",
      id: "continue-watching",
      async run(ctx, q) {
        // Read the page being shown, without the selection, so the item can be
        // checked against what the host currently offers.
        const { item, ...pageRequest } = q;
        const page = await ctx.read("library.read", pageRequest);

        // An item alone does not authorize playback: the SDK also requires a
        // matching single-use host intent and returns false without one.
        if (
          item !== undefined &&
          page.cards.some((card) => card.action === item)
        ) {
          await ctx.request("playback.request", item);
        }
        return { ...page, title: "Continue Watching Movies and Shows" };
      },
    },
  ],
});
