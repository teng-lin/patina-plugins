import { defineList } from "../../sdk/list.ts";

export const plugin = defineList({
  id: "example.cinema",
  version: "1.0.0",
  kind: "destination",
  name: "continue-watching",
  read: "library.read",
  action: "playback.request",
  present: (page) => ({ ...page, title: "Continue Watching Movies and Shows" }),
});
