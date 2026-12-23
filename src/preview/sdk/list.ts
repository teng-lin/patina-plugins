import { definePlugin, project } from "./index.ts";
import type { Context, Kind, Page, Request } from "./types.ts";

// A list author chooses the projection. Only a host-issued reference in
// both the source and the visible projection can be selected.
export function defineList({
  id,
  version,
  kind,
  name,
  read,
  action,
  present,
}: {
  id: string;
  version: string;
  kind: Extract<Kind, "screen" | "destination" | "widget">;
  name: string;
  read: Parameters<Context["read"]>[0];
  action?: Parameters<Context["request"]>[0];
  present: (page: Page, query: Request) => Page;
}) {
  return definePlugin({
    api: 1,
    id,
    version,
    permissions: action ? [read, action] : [read],
    contributions: [
      {
        kind,
        id: name,
        async run(ctx, { item, ...query }) {
          const source = await ctx.read(read, query);
          const visible = project(present(source, query));
          if (
            action &&
            item !== undefined &&
            visible.cards.some((card) => card.action === item) &&
            source.cards.some((card) => card.action === item)
          ) {
            await ctx.request(action, item);
          }
          return visible;
        },
      },
    ],
  });
}
