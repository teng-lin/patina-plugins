// Preview 1. This is independent of the Sports layout protocol.
export type Kind = "destination" | "screen" | "widget" | "provider" | "action";
export type Grant =
  | "guide.read"
  | "sports.read"
  | "library.read"
  | "playback.request"
  | "layout.write"
  | "network"
  | "progress.write";
export type Request = Readonly<{
  query: string;
  cursor?: string;
  item?: string;
}>;
export type Card = Readonly<{
  id: string;
  title: string;
  subtitle?: string;
  action?: string;
}>;
export type Page = Readonly<{
  title: string;
  cards: readonly Card[];
  next?: string;
}>;
export type Context = Readonly<{
  cancelled: () => boolean;
  read: (
    grant: "sports.read" | "guide.read" | "library.read",
    q: Request,
  ) => Promise<Page>;
  fetch: (path: string) => Promise<unknown>;
  request: (
    verb: "playback.request" | "layout.write" | "progress.write",
    ref: string,
  ) => Promise<boolean>;
}>;
export type Contribution = Readonly<{
  kind: Kind;
  id: string;
  run: (ctx: Context, q: Request) => Page | Promise<Page>;
}>;
export type Plugin = Readonly<{
  api: 1;
  id: string;
  version: string;
  permissions: readonly Grant[];
  contributions: readonly Contribution[];
}>;
