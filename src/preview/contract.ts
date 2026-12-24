import { definePlugin, mount, validate } from "./sdk/index.ts";
import type {
  Broker, Card, Context, Contribution, Grant, Intent, Kind, Page, Plugin, Request,
} from "./sdk/index.ts";
import type { Descriptor } from "./sdk/manifest.ts";

type Equal<A, B> =
  (<T>() => T extends A ? 1 : 2) extends (<T>() => T extends B ? 1 : 2) ? true : false;
type Expect<T extends true> = T;

type ReadGrant = "guide.read" | "sports.read" | "library.read";
type WriteGrant = "playback.request" | "layout.write" | "progress.write";
type Roles = Expect<Equal<Kind, "destination" | "screen" | "widget" | "provider" | "action">>;
type Grants = Expect<Equal<Grant, ReadGrant | WriteGrant | "network">>;
type ReadGrants = Expect<Equal<Parameters<Context["read"]>[0], ReadGrant>>;
type RequestVerbs = Expect<Equal<Parameters<Context["request"]>[0], WriteGrant>>;
type IntentShape = Expect<Equal<Intent, Readonly<{ verb: WriteGrant; ref: string }>>>;
type ContextKeys = Expect<Equal<keyof Context, "cancelled" | "read" | "fetch" | "request">>;
type RequestKeys = Expect<Equal<keyof Request, "query" | "cursor" | "item">>;
type PageKeys = Expect<Equal<keyof Page, "title" | "cards" | "next">>;
type CardKeys = Expect<Equal<keyof Card, "id" | "title" | "subtitle" | "action">>;
type DescriptorEntryKeys = Expect<Equal<keyof Descriptor["contributions"][number], "id" | "kind">>;
type ApiVersion = Expect<Equal<Plugin["api"], 1>>;

const legacy: Plugin = {
  api: 1,
  id: "fixture.legacy",
  version: "1.0.0",
  permissions: ["guide.read"],
  contributions: [
    { kind: "widget", id: "summary", run: () => ({ title: "Summary", cards: [] }) },
    { kind: "screen", id: "guide", run: (ctx, query) => ctx.read("guide.read", query) },
  ],
};

function entryPoints(broker: Broker, input: unknown) {
  const descriptor: Descriptor = validate(input);
  const rawPage: Promise<Page> = mount(legacy, "summary", ["guide.read"], broker).show({ query: "" });
  const definedPage: Promise<Page> = mount(definePlugin(legacy), "guide", ["guide.read"], broker)
    .show({ query: "", cursor: "page-2", item: "card-1" });

  // @ts-expect-error A wire entry carries no executable callback.
  descriptor.contributions[0]!.run;
  return { rawPage, definedPage };
}

function negativeAuthorCalls(ctx: Context, page: Page, contribution: Contribution) {
  // @ts-expect-error The executable SDK accepts only API 1.
  definePlugin({ ...legacy, api: 2 });
  // @ts-expect-error Arbitrary roles are outside the author ABI.
  definePlugin({ ...legacy, contributions: [{ ...contribution, kind: "overlay" }] });
  // @ts-expect-error Arbitrary permissions are outside the author ABI.
  definePlugin({ ...legacy, permissions: ["fixture.read"] });
  // @ts-expect-error A descriptor entry alone is not executable.
  definePlugin({ ...legacy, contributions: [{ kind: "widget", id: "summary" }] });
  // @ts-expect-error A run callback must return a Page or Promise<Page>.
  definePlugin({ ...legacy, contributions: [{ ...contribution, run: () => ({ title: "Missing cards" }) }] });
  // @ts-expect-error Network is a fetch grant, not a read grant.
  ctx.read("network", { query: "" });
  // @ts-expect-error A write verb is not a read grant.
  ctx.read("playback.request", { query: "" });
  // @ts-expect-error A read grant is not a request verb.
  ctx.request("guide.read", "card-1");
  // @ts-expect-error Action refs are opaque strings.
  ctx.request("playback.request", 1);
  // @ts-expect-error Query is required even for a cursor request.
  ctx.read("guide.read", { cursor: "page-2" });
  // @ts-expect-error Card actions are opaque strings.
  const card: Card = { id: "card-1", title: "Fixture", action: 1 };
  // @ts-expect-error Context methods are readonly.
  ctx.cancelled = () => false;
  // @ts-expect-error Page card collections are readonly.
  page.cards.push(card);
  // @ts-expect-error Plugin grant collections are readonly.
  legacy.permissions.push("network");
}
