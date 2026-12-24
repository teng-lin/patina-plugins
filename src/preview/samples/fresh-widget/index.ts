import { definePlugin } from "../../sdk/index.ts";
import type { Card, Page, Request } from "../../sdk/index.ts";

type ActionableCard = Card & { readonly action: string };

const MAX_TITLE_LENGTH = 256;
const MAX_SUBTITLE_LENGTH = 512;

function clampText(value: string, max: number): string {
  if (value.length <= max) return value;
  let end = max - 3;
  const code = value.charCodeAt(end - 1);
  if (code >= 0xd800 && code <= 0xdbff) end -= 1;
  return `${value.slice(0, end)}...`;
}

function withStatusSubtitle(
  subtitle: string | undefined,
  status: string,
): string {
  if (subtitle === undefined || subtitle.trim().length === 0) {
    return clampText(status, MAX_SUBTITLE_LENGTH);
  }
  return clampText(`${status} - ${subtitle}`, MAX_SUBTITLE_LENGTH);
}

function isActionable(card: Card): card is ActionableCard {
  return card.action !== undefined;
}

function buildPage(
  title: string,
  cards: readonly ActionableCard[],
  next?: string,
): Page {
  return {
    title: clampText(title, MAX_TITLE_LENGTH),
    cards,
    ...(next !== undefined ? { next } : {}),
  };
}

export const plugin = definePlugin({
  api: 1,
  id: "guide.reminder-pin",
  version: "1.0.0",
  permissions: ["guide.read", "layout.write"],
  contributions: [
    {
      kind: "action",
      id: "pin-reminder",
      async run(ctx, q) {
        const readQuery: Request =
          q.cursor !== undefined
            ? { query: q.query, cursor: q.cursor }
            : { query: q.query };

        const guide = await ctx.read("guide.read", readQuery);
        if (ctx.cancelled()) return buildPage("Pin reminders", []);

        const actionable = guide.cards.filter(isActionable);
        if (q.item === undefined) {
          return buildPage("Pin reminders", actionable, guide.next);
        }

        const matched = actionable.find((card) => card.action === q.item);
        if (matched === undefined) {
          return buildPage("Reminder unavailable", actionable, guide.next);
        }

        const approved = await ctx.request("layout.write", matched.action);
        if (ctx.cancelled()) return buildPage("Pin reminders", []);

        const status = approved ? "Pinned" : "Pin declined";
        const updatedCards: ActionableCard[] = actionable.map((card) =>
          card.action === matched.action
            ? {
                id: card.id,
                title: card.title,
                subtitle: withStatusSubtitle(card.subtitle, status),
                action: card.action,
              }
            : card,
        );

        return buildPage(
          `${status}: ${matched.title}`,
          updatedCards,
          guide.next,
        );
      },
    },
  ],
});
