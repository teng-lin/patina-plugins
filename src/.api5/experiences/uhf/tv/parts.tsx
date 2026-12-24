// Sizes and pieces every TV page shares. A TV window is 960 x 540 points. Its
// outer 48 and 27 points can be cut off, so nothing to read goes there.
import { computed, View, Text } from "nsh";
import { type GuideItem, gListing } from "../../../shared/guide";
import { gText, gMuted } from "../theme";

export const tvEdge = 48;
export const tvTop = 27;
export const tvBottom = 513;
export const tvRight = 912;
export const tvRailWidth = 100;
export const tvInk = "#141216";
export const tvRed = "#FF4D5E";
export const tvOneLine = { numberOfLines: 1, textOverflow: "ellipsis" } as const;

export function tvText(text: () => string, size: number, color: string | (() => string), more: object = {}) {
  return <Text style={{ fontSize: size, lineHeight: Math.round(size * 1.35), ...tvOneLine, ...more,
    color: typeof color === "function" ? color() : color }}>{text()}</Text>;
}

/** How far the programme on now has run (0 to 1), and the minutes it has left. */
export function airProgress(row?: GuideItem) {
  const start = row?.startOffsetMinutes, end = row?.endOffsetMinutes;
  if (!row?.live || start === undefined || end === undefined || !(start <= 0 && end > 0)) return;
  return { done: -start / (end - start), left: Math.ceil(end) };
}

export function tvBar(done: () => number, width: number | "100%") {
  return <View style={{ width, height: 4, borderRadius: 2, overflow: "hidden", backgroundColor: "#FFFFFF33" }}>
    <View style={{ width: `${Math.round(100 * done())}%`, height: 4, backgroundColor: tvRed }} />
  </View>;
}

// Channel, programme, time and description of the focused row, in full.
export function tvFacts(row: () => GuideItem | undefined, facts: () => { group: string; description: string; next: string },
                        size: number, width: number) {
  const listing = computed(() => gListing(row()));
  const progress = computed(() => airProgress(row()));
  const title = computed(() => row()?.state === "unavailable" ? "Unavailable" : listing().title || "No information");
  return <View style={{ width }}>
    {tvText(() => row()?.channel || facts().group, 16, "#D2D3DC", { fontWeight: "500" })}
    <Text accessible role="header" testID="uhf-tv-title" style={{ color: gText, fontSize: size, lineHeight: Math.round(size * 1.25),
      fontWeight: "800", ...tvOneLine }}>{title()}</Text>
    <View style={{ height: 24, flexDirection: "row", alignItems: "center", gap: 14 }}>
      {() => listing().timeSpan ? tvText(() => listing().timeSpan, 16, gText) : null}
      {() => progress() ? tvBar(() => progress()?.done ?? 0, 130) : null}
      {() => progress() ? tvText(() => (progress()?.left ?? 0) + " min left", 16, gMuted) : null}
    </View>
    <Text style={{ color: "#E6E2E2", fontSize: 16, lineHeight: 22, height: 44, numberOfLines: 2, textOverflow: "ellipsis" }}>
      {(listing().title && facts().description) || " "}</Text>
    {() => facts().next ? tvText(() => facts().next, 14, gMuted, { marginTop: 4 }) : null}
  </View>;
}
