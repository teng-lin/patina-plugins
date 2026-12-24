import { computed, Text, View, windowSize } from "nsh";
import type { Command, Control, Guide } from "patina-sdk";
import { gText, gMuted } from "./theme";

export function gHash(text: string) {
  let hash = 7;
  for (let i = 0; i < text.length; i++)
    hash = (hash * 31 + text.charCodeAt(i)) >>> 0;
  return (hash ^ (hash >>> 13)) >>> 0;
}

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

export function gSummary(read: () => Guide, wide: boolean, beside: boolean) {
  const current = computed(() => read().rows.find((row) => row.focused));
  const listing = () => gListing(current());
  const short = !beside || windowSize().height < 590;
  const size = short ? 21 : wide ? 29 : 23;
  return (
    <View style={{height: short ? 108 : 168, flexShrink:0, overflow:"hidden", justifyContent:"center", gap:5}}>
      <Text style={{fontSize:14,color:"#D2D3DC",numberOfLines:1,textOverflow:"ellipsis"}}>
        {gJoin([listing().title ? read().channel : "", read().source, listing().timeSpan]) || " "}
      </Text>
      <Text accessible role="header" style={{color:gText,fontSize:size,height:size+8,
        fontWeight:"700",numberOfLines:1,textOverflow:"ellipsis"}}>
        {listing().title || read().channel || read().groups.label}
      </Text>
      <Text style={{color:"#C4C4CF",fontSize:short?14:16,lineHeight:21,height:short?21:42,
        numberOfLines:short?1:2,textOverflow:"ellipsis"}}>{(listing().title && read().description) || " "}</Text>
      <Text style={{fontSize:13,color:gMuted,numberOfLines:1,textOverflow:"ellipsis"}}>
        {read().next.title ? "Next  ·  " + gJoin([read().next.title, read().next.timeSpan]) : " "}
      </Text>
    </View>
  );
}

// Minutes since midnight. Across a date boundary the host prefixes the time.
export function clockMinutes(label: string) {
  const match = /^(\d{1,2}):(\d{2})\s*(am|pm)?$/i.exec(label.slice(label.lastIndexOf("·") + 1).trim());
  if (!match) return;
  const hour = Number(match[1]), minute = Number(match[2]);
  const period = match[3]?.toLowerCase();
  if (minute > 59 || (period ? hour < 1 || hour > 12 : hour > 23)) return;
  return minute + 60 * (period ? hour % 12 + (period === "pm" ? 12 : 0) : hour);
}

// One scale for the ruler, the cells and the lines. Offsets count from the
// guide's time; an unknown clock keeps them but shows no invented times.
export function airScale(time: string, wide: boolean) {
  const minutes = clockMinutes(time);
  const lead = (minutes ?? 0) % 30;
  const span = wide ? 90 : 60;
  const at = (value: number): `${number}%` => `${100 * value / span}%`;
  const label = (offset: number) => {
    if (minutes === undefined) return offset ? "" : time;
    const value = (minutes - lead + offset) % 1440;
    return String(Math.floor(value / 60)).padStart(2, "0") + ":" + String(value % 60).padStart(2, "0");
  };
  const clip = (part?: GuideItem["next"], floor = 0) => {
    const a = part?.startOffsetMinutes, b = part?.endOffsetMinutes;
    if (!part?.title.trim() || a === undefined || b === undefined || !Number.isFinite(a) || !Number.isFinite(b)) return;
    const start = Math.max(floor, a + lead), end = Math.min(span, b + lead);
    return end > start ? { start, end, title: part.title, time: part.timeSpan } : undefined;
  };
  return { lead, at, label, clip, halves: Array.from({ length: span / 30 }, (_, i) => i * 30) };
}

// Opening TV Guide is the host's route, not an offer about content. The host
// owns its identity and withdraws it. Older hosts send none: then the button
// follows each offer, as every other button does.
export type Routed = Guide & { pageRoute?: Command };

// Each schedule row has a single host-owned selection and an independent menu.
// Recycle only the visual rows. Only a newly constructed hit node gets
// the new commands. A pointer that went down on a retired node cannot retarget.
export type LiveGuide = () => Guide;

export type GuideItem = Guide["rows"][number];

// Keys for visual rows only. Never look up an action, logo or permission by one.
// Host ids must be opaque and valid for one lease. A missing, empty or repeated
// id gets no identity: that row takes any free view and redraws, as today.
export type RowId = string | undefined;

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

// Patina sends a window of rows around the focus and moves that window, or the time,
// one command at a time. Under a finger both follow the drag point by point:
// `along` scrolls the rows, `drift` slides the timeline. When the window moves,
// the offset moves with the same channels, found by key and never by position.
// A drag only looks. Each frame gives at most one command, always its own.
export const middle = (f: Guide) => Math.floor(f.rows.length / 2);

// Home's dots: at most nine, however many rows the window's height brings.
export const nearby = (rows: Guide["rows"]) => {
  const at = Math.max(0, rows.findIndex((row) => row.focused));
  const first = Math.max(0, Math.min(at - 4, rows.length - 9));
  return rows.slice(first, first + 9);
};
