import { defineList } from "../../sdk/list.ts";

export const plugin = defineList({
  id: "patina.sports-favorites",
  version: "1.0.0",
  kind: "widget",
  name: "sports-favorites",
  read: "sports.read",
  present: (page, q) => ({
    ...page,
    title: page.cards.length
      ? "Sports favorites"
      : q.query.trim()
        ? "No sports favorites match your search."
        : "No sports favorites to show.",
  }),
});
