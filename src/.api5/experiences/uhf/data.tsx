import { computed, View, windowSize, Text } from "nsh";
import type { Guide } from "patina-sdk";
import { type GuideItem, gJoin, gListing } from "../../shared/guide";
import { gText, gMuted } from "./theme";

export function gHash(text: string) {
  let hash = 7;
  for (let i = 0; i < text.length; i++)
    hash = (hash * 31 + text.charCodeAt(i)) >>> 0;
  return (hash ^ (hash >>> 13)) >>> 0;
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

// Keys for visual rows only. Never look up an action, logo or permission by one.
// Host ids must be opaque and valid for one lease. A missing, empty or repeated
// id gets no identity: that row takes any free view and redraws, as today.
export type RowId = string | undefined;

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
