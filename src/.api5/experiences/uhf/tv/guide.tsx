// TV Guide for a remote: the picture and the focused programme above six rows
// of ninety minutes. Patina moves the focus. This page marks where it is.
import { computed, View, Text } from "nsh";
import { recycledKeys } from "patina-sdk";
import type { Guide } from "patina-sdk";
import { type LiveGuide, type GuideItem, type Airings, onChannelName } from "../../../shared/guide";
import { airScale, gHash } from "../data";
import { sinceGuideTime } from "../clock";
import { aroundPicture, readSlot } from "../picture";
import { gInk, gText, gMuted, tones, mFill } from "../theme";
import { type Place, rowTarget, tileLogo, type MountedLogo } from "../timeline";
import { airProgress, tvEdge, tvFacts, tvInk, tvOneLine, tvRailWidth, tvRed, tvRight, tvText } from "./parts";
import { tvMenu, tvRail } from "./rail";

export const tvGuideLeft = tvRailWidth + 8;
export const tvStation = 172;
export const tvGridLeft = tvGuideLeft + tvStation + 4;
export const tvGridWidth = tvRight - tvGridLeft;
export const tvRowsTop = 218;
export const tvPitch = 46;
export const tvRowHeight = 42;
export const tvRowsShown = 6;

/** The first row drawn: the focus rests on the third, except near the ends. */
export function tvLead(rows: readonly { focused: boolean }[], shown = tvRowsShown, before = 2) {
  const at = Math.max(0, rows.findIndex((row) => row.focused));
  return Math.max(0, Math.min(at - before, rows.length - shown));
}

export type TvCell = Readonly<{ start: number; end: number; title: string; focused: boolean; gap: boolean; early: boolean }>;

/** What one row draws: programmes, and "No info" where the guide has none. */
export function tvCells(row: GuideItem | undefined, time: string): TvCell[] {
  if (!row || row.state === "unavailable") return [];
  const scale = airScale(time, true), span = 90, lead = scale.lead;
  const titled = row.state === "title";
  const sent = (row as Airings).airings;
  const airings = sent?.length ? sent : titled ? [row, row.next] : [row.next];
  const cells: TvCell[] = [];
  const gap = (start: number, end: number) => {
    if (end - start < 1) return;
    cells.push({ start, end, title: "No info", gap: true, early: false,
      focused: row.focused && !titled && start <= lead && lead < end });
  };
  let at = 0;
  for (const airing of airings) {
    const part = scale.clip(airing, at);
    if (!part) continue;
    gap(at, part.start);
    cells.push({ start: part.start, end: part.end, title: part.title, gap: false,
      early: (airing.startOffsetMinutes ?? 0) + lead < 0,
      focused: row.focused && titled && airing.startOffsetMinutes === row.startOffsetMinutes });
    at = part.end;
  }
  gap(at, span);
  return cells;
}

/** The place of a cell. A focused programme too short to read grows. */
export function tvCellBox(cell: TvCell) {
  const at = (minutes: number) => minutes * tvGridWidth / 90;
  const natural = at(cell.end - cell.start) - 3;
  const width = cell.focused ? Math.max(natural, 150) : natural;
  return { left: Math.min(at(cell.start), tvGridWidth - width), width, natural };
}

export function tvCell(cell: TvCell, tone: string, resting: boolean) {
  const { left, width } = tvCellBox(cell);
  const lit = cell.focused && !resting;
  return <View testID={lit ? "uhf-tv-focus" : undefined} style={{ position: "absolute", top: 0, height: tvRowHeight, left, width,
    borderRadius: 8, overflow: "hidden", justifyContent: "center", paddingHorizontal: width < 44 ? 4 : 10,
    backgroundColor: lit ? gText : cell.focused ? "#5A5560" : cell.gap ? "#17161B" : tone }}>
    <Text style={{ fontSize: cell.gap ? 14 : 16, lineHeight: 22, fontWeight: lit ? "700" : "400",
      color: lit ? gInk : cell.gap ? gMuted : gText, ...tvOneLine }}>
      {width < 44 ? "·" : (cell.early ? "◂ " : "") + cell.title}</Text>
  </View>;
}

// `menu`: the rail has the focus, and the row only keeps its place.
export function tvRow(place: () => Place, time: () => string, named: () => boolean, menu: () => boolean, logo?: MountedLogo) {
  const row = () => place().row;
  const focused = computed(() => !!row()?.focused);
  const onName = computed(() => focused() && named());
  const playing = computed(() => !!row()?.playing);
  const channel = computed(() => row()?.channel ?? "");
  const tone = computed(() => tones[gHash(channel()) % tones.length]);
  // A programme keeps its cell while only another row's focus moves.
  const cells = computed(() => JSON.stringify(tvCells(row(), time())));
  return <View style={{ height: tvRowHeight, marginBottom: tvPitch - tvRowHeight, flexDirection: "row" }}>
    <View testID={onName() ? "uhf-tv-name-focus" : undefined} style={{ width: tvStation, height: tvRowHeight, marginRight: 4, borderRadius: 8, paddingHorizontal: 6, gap: 8,
      flexDirection: "row", alignItems: "center", backgroundColor: onName() ? gText : focused() ? "#3A3640" : "#17161B" }}>
      <View style={{ width: 34, height: 30, flexShrink: 0, borderRadius: 6, overflow: "hidden", pointerEvents: "none", backgroundColor: tone() }}>
        {logo ? logo(row) : row()?.logo?.()}
      </View>
      <Text style={{ flex: 1, minWidth: 0, fontSize: 14, lineHeight: 17, numberOfLines: 2, textOverflow: "ellipsis",
        fontWeight: focused() || playing() ? "700" : "400", color: onName() ? gInk : playing() ? tvRed : gText }}>
        {(playing() ? "▶ " : "") + (channel() || "Unavailable")}</Text>
    </View>
    <View style={{ width: tvGridWidth, height: tvRowHeight }}>
      {() => {
        const all: TvCell[] = JSON.parse(cells());
        // The focused one last: a short programme grows over its neighbours.
        return [...all.filter((c) => !c.focused), ...all.filter((c) => c.focused)].map((c) => tvCell(c, tone() + "B0", named() || menu()));
      }}
    </View>
    <Each of={[place()]} key={(p: Place) => p.offer}>{(p) => rowTarget(p().row, tvRowHeight)}</Each>
  </View>;
}

/** What OK and Left do from here, in the viewer's words. */
export function tvHint(f: Guide) {
  const row = f.rows.find((r) => r.focused);
  if (onChannelName(f)) return "OK channel options   ·   ◀ groups   ·   ▶ programmes";
  const ok = row?.live || row?.state !== "title"
    ? row?.playing ? "OK full screen" : "OK play here, again for full screen" : "OK details";
  return ok + "   ·   ◀ earlier, then options and groups";
}

export function tvGuide(read: LiveGuide) {
  const slot = readSlot(read);
  const playing = computed(() => read().preview.playing);
  const pictured = computed(() => read().preview.focused);
  const time = computed(() => read().time || "");
  const scale = computed(() => airScale(time(), true));
  const current = computed(() => read().rows.find((row) => row.focused));
  // The line marks the real minute, not the focused programme's.
  const now = computed(() => {
    const at = scale().lead + (airProgress(current()) ? 0 : sinceGuideTime(time()) ?? NaN);
    return at >= 0 && at < 90 ? at : undefined;
  });
  const menu = computed(() => tvMenu(read()) || pictured());
  const named = computed(() => onChannelName(read()) && !menu());
  const lead = computed(() => tvLead(read().rows));
  const logo = tileLogo(read);
  const assign = recycledKeys();
  let serial = 0;
  const places = computed((): Place[] => {
    const f = read(), offer = ++serial;
    const views = assign(f.rows.map((row) => !f.covered && row.rowKey?.trim() ? row.rowKey : undefined));
    return f.rows.map((row, index) => ({ view: views[index]!, offer, index, row }));
  });
  const beside = () => slot().x + slot().width + 20;
  const at = (minutes: number) => minutes * tvGridWidth / 90;
  return <View testID="uhf-guide" style={{ flex: 1, minHeight: 0 }}>
    {aroundPicture(slot, playing, "#060508", "#090910DF")}
    <View testID="uhf-picture" style={{ position: "absolute", left: slot().x, top: slot().y, width: slot().width, height: slot().height,
      alignItems: "center", justifyContent: "center", backgroundColor: playing() ? "transparent" : "#1D1D26",
      borderWidth: pictured() ? 4 : 0, borderColor: gText }}>
      {() => playing() ? null : tvText(() => "Nothing playing", 16, gMuted)}
      {() => pictured() ? <View style={{ backgroundColor: gText, borderRadius: 18, paddingHorizontal: 16, paddingVertical: 7 }}>
        {tvText(() => "OK full screen", 16, gInk, { fontWeight: "700" })}</View> : null}
    </View>
    <View style={{ position: "absolute", left: beside(), top: slot().y }}>
      {tvFacts(current, () => ({ group: read().groups.label, description: read().description, next: "" }), 28, tvRight - beside())}
      {tvText(() => tvHint(read()), 14, gMuted, { marginTop: 6 })}
    </View>
    <View style={{ position: "absolute", left: tvGuideLeft, top: 190, width: tvStation, height: 24, justifyContent: "center" }}>
      {tvText(() => "◀ " + (read().groups.label || "Channels"), 16, gText, { fontWeight: "700" })}
    </View>
    <View testID="uhf-ruler" style={{ position: "absolute", left: tvGridLeft, top: 190, width: tvGridWidth, height: 24 }}>
      {() => scale().halves.map((offset) => <View style={{ position: "absolute", left: at(offset) + 4, top: 1, width: at(30) - 8 }}>
        {tvText(() => scale().label(offset), 14, gMuted, { fontWeight: "600" })}</View>)}
    </View>
    <View testID="uhf-rows" style={{ position: "absolute", left: tvGuideLeft, top: tvRowsTop, right: 0, bottom: 0, overflow: "hidden" }}>
      <View style={{ position: "absolute", left: 0, top: -lead() * tvPitch, width: tvRight - tvGuideLeft }}>
        <Each of={places()} key={(p: Place) => p.view}>{(p) => tvRow(p, time, named, menu, logo)}</Each>
      </View>
      {() => now() !== undefined ? <View testID="uhf-now-line" style={{ position: "absolute", top: 0, bottom: 0, width: 2, pointerEvents: "none",
        left: tvStation + 4 + at(now() ?? 0), backgroundColor: tvRed }} /> : null}
      <View style={{ position: "absolute", left: 0, right: 0, bottom: 0, height: 540 - tvRowsTop - tvRowsShown * tvPitch, pointerEvents: "none",
        backgroundImage: "linear-gradient(to bottom, #06050866 0%, #060508F2 100%)" }} />
    </View>
    {tvRail(read)}
  </View>;
}

/** An empty list says why, and shows the one thing OK does. */
export function tvEmpty(read: LiveGuide) {
  const out = computed(() => read().emptyAction.run ? read().emptyAction : undefined);
  const others = computed(() => !!read().allChannels?.run);
  return <View testID="uhf-guide" style={{ flex: 1, minHeight: 0, backgroundColor: tvInk }}>
    <View style={{ ...mFill, left: tvRailWidth + 28, right: tvEdge, justifyContent: "center", gap: 16 }}>
      <Text accessible role="header" style={{ color: gText, fontSize: 40, lineHeight: 50, fontWeight: "800", ...tvOneLine }}>{read().groups.label || "Live TV"}</Text>
      <Text style={{ color: "#E6E2E2", fontSize: 18, lineHeight: 28, maxWidth: 580 }}>
        {read().emptyMessage || (read().state === "loading" ? "Loading channels…" : "There are no channels in this list.")}</Text>
      {() => out() ? <View testID="uhf-tv-empty-action" accessible role="button" onPress={out()?.run}
        style={{ alignSelf: "flex-start", height: 48, borderRadius: 24, paddingHorizontal: 22, justifyContent: "center", backgroundColor: gText }}>
        {tvText(() => out()?.label || "Open", 18, gInk, { fontWeight: "700" })}</View> : null}
      {tvText(() => others() ? "◀ groups   ·   Back shows all channels" : "◀ groups and sections", 14, gMuted)}
    </View>
    {tvRail(read)}
  </View>;
}
