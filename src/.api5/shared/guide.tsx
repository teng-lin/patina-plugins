// What every layout reads from Patina's guide, and which of its commands stay offered.
import { computed, untracked } from "nsh";
import type { Guide, Command, Control } from "patina-sdk";

export type LiveGuide = () => Guide;

export type GuideItem = Guide["rows"][number];

// Newer hosts also send these. An older one leaves them out.
export type Airings = GuideItem & { airings?: readonly GuideItem["next"][] };
export type RemoteGuide = Guide & { channelFocus?: boolean };
export const onChannelName = (f: Guide) => !!(f as RemoteGuide).channelFocus;

// Opening TV Guide is the host's route, not an offer about content. The host
// owns its identity and withdraws it. Older hosts send none: then the button
// follows each offer, as every other button does.
export type Routed = Guide & { pageRoute?: Command };

export function gJoin(parts: readonly string[], separator = "  ·  ") {
  return parts.filter(Boolean).join(separator);
}

// A guide gap still has a cursor interval and can tune live.
// Only a visible programme has displayable airtime.
export function gListing(row?: Guide["rows"][number]) {
  return row?.state === "title" && row.title
    ? row
    : { title: "", timeSpan: "", live: false };
}

// Groups and the rail are modal drawers when they take no column of the guide.
// Pointers stop at the drawer. Assistive activation does not, so the guide
// behind it leaves the accessibility tree and its commands do nothing.
export const behindDrawer = (f: Guide) => f.columnsOpen && !f.columnsWidth;

export const idle: Command = () => {};

// The host draws a logo only for its own row object, so a quiet copy leads back to it.
export const hostRow = new WeakMap<object, GuideItem>();

export const quietRow = (row: GuideItem, hush: (run?: Command) => Command | undefined) => {
  const quiet = { ...row, select: hush(row.select), menu: hush(row.menu) };
  hostRow.set(quiet, row);
  return quiet;
};

// Same labels, states and offered or absent commands, so nothing looks different.
export function quietGuide(f: Guide): Routed {
  const hush = (run?: Command) => run && idle;
  const calm = (c: Control): Control => ({ ...c, run: hush(c.run) });
  const maybe = (c?: Control) => c && calm(c);
  return { ...f,
    pageRoute: hush((f as Routed).pageRoute), toggleLayout: hush(f.toggleLayout), switchPage: hush(f.switchPage), home: hush(f.home),
    openRail: hush(f.openRail), closeColumns: hush(f.closeColumns),
    rowUp: hush(f.rowUp), rowDown: hush(f.rowDown), rowsUp: hush(f.rowsUp), rowsDown: hush(f.rowsDown),
    earlier: hush(f.earlier), later: hush(f.later),
    navigation: f.navigation?.map(item => ({ ...item, run: idle })),
    addPlaylist: maybe(f.addPlaylist), favorites: maybe(f.favorites), allChannels: maybe(f.allChannels),
    emptyAction: calm(f.emptyAction), menu: calm(f.menu), now: calm(f.now), groups: calm(f.groups),
    preview: { ...f.preview, open: hush(f.preview.open) },
    rows: f.rows.map(row => quietRow(row, hush)) };
}

export function routeButton(read: () => Guide, offer: (f: Guide) => Command | undefined,
                     draw: (run: Command, keys: () => boolean) => any) {
  const run = computed(() => {
    const f: Routed = read(), offered = offer(f);
    return offered && (f.pageRoute ?? offered);
  });
  return <Each of={run() ? [run()!] : []} key={(command) => command}>
    {(command) => untracked(() => draw(command(), () => read().keys))}
  </Each>;
}
