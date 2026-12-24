// Movies, Shows and Recordings for a remote. Each control drawn here is one the
// remote stops at. Back is the key, and lists load more as the focus nears
// their end, so there is no Back, Close, page or "Load more" button.
import { View, Text } from "nsh";
import type { Browse, Command, Control, Detail, Recordings } from "patina-sdk";
import { mWatched, rInitials, rJewelColor } from "../../../shared/recordings";
import { gJoin } from "../../../shared/guide";
import { gInk, gText, gMuted, mFill } from "../theme";
import { mBackdrop, mCardArt, mPercent } from "../media";
import { rFormatMeta } from "../recordings";
import { tvLead } from "./guide";
import { tvBottom, tvEdge, tvInk, tvOneLine, tvRed, tvRight, tvText, tvTop } from "./parts";

export function tvPill(id: string, control: Control | undefined, more: { width?: number; before?: string; tall?: boolean } = {}) {
  if (!control?.label) return null;
  const ink = control.focused ? (control.destructive ? "#9E1B12" : gInk) : control.destructive ? "#FF9C93" : control.run ? gText : gMuted;
  return <View testID={control.focused ? "uhf-tv-focus" : undefined} style={{ height: more.tall ? 48 : 40, width: more.width, maxWidth: 260, borderRadius: 24, flexShrink: 0,
    paddingHorizontal: 18, justifyContent: "center", backgroundColor: control.focused ? gText : control.selected ? "#FFFFFF40" : "#FFFFFF1A" }}>
    {tvText(() => (more.before ?? "") + control.label, 16, ink, { fontWeight: control.focused || control.selected ? "700" : "500" })}
    <View testID={id} accessible role="button" accessibilityLabel={control.label} accessibilityState={{ disabled: !control.run, selected: control.selected }}
      onPress={control.run} style={{ ...mFill, borderRadius: 24 }} />
  </View>;
}

// The picture is 2.1 times as wide as high. Two lines of title fit under it.
const tvTileHeight = (width: number) => Math.round((width - 6) / 2.1) + 56;

function tvTile(id: string, card: { label: string; focused: boolean; selected?: boolean; completed: boolean; positionSecs?: number | null; durationSecs?: number | null },
                run: Command | undefined, art: number, width: number) {
  const value = mPercent(card.completed, card.positionSecs, card.durationSecs);
  return <View testID={card.focused ? "uhf-tv-focus" : undefined} style={{ width, height: tvTileHeight(width), borderRadius: 14, overflow: "hidden", borderWidth: 3, flexShrink: 0,
    borderColor: card.focused ? gText : card.selected ? "#FFFFFF66" : "transparent", backgroundColor: card.focused ? gText : "#222127" }}>
    {mCardArt(art, value)}
    <Text style={{ fontSize: 15, lineHeight: 19, paddingHorizontal: 10, paddingTop: 5, numberOfLines: 2, textOverflow: "ellipsis", fontWeight: "600",
      color: card.focused ? gInk : gText }}>{card.label}</Text>
    <View testID={id} accessible role={run ? "button" : undefined} accessibilityLabel={gJoin([card.label, mWatched(value)], ", ")} onPress={run} style={mFill} />
  </View>;
}

const tvPageTitle = (text: string) => <Text accessible role="header" style={{ color: gText, fontSize: 28, lineHeight: 36, fontWeight: "800", ...tvOneLine }}>{text}</Text>;

export function tvBrowse(f: Browse) {
  const id = "uhf-" + f.kind, side = 196, left = tvEdge + side + 16, gap = 12;
  const columns = Math.max(1, Math.floor(f.columns) || 1);
  const width = Math.floor((tvRight - left - (columns - 1) * gap) / columns);
  const tall = tvTileHeight(width);
  const rows = Array.from({ length: Math.ceil(f.cards.length / columns) }, (_, row) => {
    const cards = f.cards.slice(row * columns, (row + 1) * columns);
    return { row, cards, focused: cards.some((card) => card.focused) };
  });
  const lead = tvLead(rows, 2, 0);
  const picking = f.category.focused || f.source.focused;
  return <View testID={id} style={{ flex: 1, minHeight: 0, backgroundColor: tvInk }}>
    <View style={{ position: "absolute", left: tvEdge, top: tvTop, width: side, gap: 10 }}>
      {tvPageTitle(f.kind === "movies" ? "Movies" : "Shows")}
      {tvPill(id + "-source", f.source, { width: side })}
      {f.category.label ? <View style={{ gap: 4 }}>
        {tvText(() => "Category", 14, gMuted)}
        {tvPill(id + "-category", f.category, { width: side })}
        {tvText(() => f.category.focused ? gJoin([f.previousCategory ? "▲ previous" : "", f.nextCategory ? "▼ next" : ""], "   ") || " " : " ", 14, gMuted)}
      </View> : null}
      {tvText(() => picking ? "▶ titles" : "◀ categories", 14, gMuted)}
    </View>
    <View style={{ position: "absolute", left, right: 960 - tvRight, top: tvTop, height: 40, flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
      {tvText(() => f.status || (f.cards.length ? `${f.offset + 1}–${f.offset + f.cards.length}` + (f.hasMore ? " and more" : "") : ""), 14, gMuted, { flexShrink: 1 })}
      <View style={{ flexDirection: "row", gap: 8 }}>{f.tools.map((tool, n) => tvPill(id + "-tool-" + n, tool))}{f.retry.run ? tvPill(id + "-retry", f.retry) : null}</View>
    </View>
    {f.cards.length ? <View testID="uhf-tv-titles" style={{ position: "absolute", left, right: 0, top: tvTop + 52, bottom: 0, overflow: "hidden" }}>
      <View style={{ position: "absolute", left: 0, top: -lead * (tall + gap), gap }}>
        {rows.map(({ row, cards }) => <View style={{ flexDirection: "row", gap }}>
          {cards.map((card, n) => tvTile(id + "-" + (row * columns + n), { ...card, label: card.title }, card.select, f.offset + row * columns + n, width))}
        </View>)}
      </View>
    </View> : <View style={{ position: "absolute", left, right: 960 - tvRight, top: 190, gap: 16, alignItems: "flex-start" }}>
      <Text style={{ color: gText, fontSize: 20, lineHeight: 28 }}>{f.emptyText || (f.loading ? "Loading titles…" : "No titles in this view")}</Text>
      {f.emptyAction.run ? tvPill(id + "-empty-action", f.emptyAction, { tall: true }) : null}
    </View>}
  </View>;
}

export function tvDetail(f: Detail) {
  const id = "uhf-" + f.kind, value = mPercent(f.completed, f.positionSecs, f.durationSecs);
  const strip = (items: readonly { focused: boolean; selected?: boolean }[], shown: number) =>
    tvLead(items.some((item) => item.focused) ? items : items.map((item) => ({ focused: !!item.selected })), shown, 1);
  const episode = 207, seasons = strip(f.seasons, 6), episodes = strip(f.episodes, 4);
  return <View testID={id + "-detail"} style={{ flex: 1, minHeight: 0, backgroundColor: "#000000" }}>
    {mBackdrop()}
    <View style={{ position: "absolute", left: tvEdge, right: 960 - tvRight, top: tvTop, bottom: 0, gap: 8 }}>
      <Text accessible role="header" testID="uhf-tv-title" style={{ color: gText, fontSize: 40, lineHeight: 48, fontWeight: "800", ...tvOneLine }}>{f.title}</Text>
      {tvText(() => gJoin([f.metadata, mWatched(value)]), 16, "#D2D3DC")}
      {f.plot ? <Text style={{ color: gText, fontSize: 16, lineHeight: 22, maxWidth: 620, numberOfLines: f.episodes.length ? 2 : 6, textOverflow: "ellipsis" }}>{f.plot}</Text> : null}
      {f.status ? tvText(() => f.status, 16, gText) : null}
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10, paddingVertical: 6 }}>{f.actions.map((action, n) => tvPill(id + "-action-" + n, action, { tall: true }))}</View>
      {f.seasons.length ? <View style={{ height: 40, overflow: "hidden", flexDirection: "row", gap: 8 }}>
        {f.seasons.slice(seasons).map((season, n) => tvPill(id + "-season-" + (seasons + n), season))}</View> : null}
      {f.episodes.length ? <View testID="uhf-tv-episodes" style={{ height: 170, marginTop: 4, flexDirection: "row", gap: 12, overflow: "hidden", marginRight: tvRight - 960 }}>
        {f.episodes.slice(episodes, episodes + 5).map((item, n) =>
          tvTile(id + "-episode-" + (episodes + n), item, item.select ?? item.run, episodes + n, episode))}</View> : null}
    </View>
  </View>;
}

const tvLibraryPitch = 64;

export function tvRecordings(f: Recordings) {
  const id = "uhf-recordings", choosing = f.actions.length > 0;
  const top = tvTop + 84, lead = tvLead(f.items, 6, 2);
  const note = f.error || f.status || (f.notice && gJoin([f.notice.title, f.notice.description, ...f.notice.lines])) || f.requirements;
  return <View testID={id} style={{ flex: 1, minHeight: 0, backgroundColor: tvInk }}>
    <View style={{ position: "absolute", left: tvEdge, right: 960 - tvRight, top: tvTop }}>
      {tvPageTitle(f.title || "Recordings")}
      <Text style={{ color: f.error ? "#FF9C93" : gMuted, fontSize: 14, lineHeight: 20, height: 40, numberOfLines: 2, textOverflow: "ellipsis" }}>
        {note || (f.items.length ? "OK plays   ·   ▶ options" : " ")}</Text>
    </View>
    <View testID="uhf-tv-recordings" style={{ position: "absolute", left: tvEdge, top, width: tvRight - tvEdge, bottom: 0, overflow: "hidden" }}>
      <View style={{ position: "absolute", left: 0, right: 0, top: -lead * tvLibraryPitch }}>
        {f.items.map((item, n) => {
          const lit = item.focused && !choosing;
          return <View testID={lit ? "uhf-tv-focus" : undefined} style={{ height: tvLibraryPitch - 8, marginBottom: 8, borderRadius: 12, flexDirection: "row", alignItems: "center",
            gap: 14, paddingHorizontal: 12, backgroundColor: lit ? gText : item.focused ? "#5A5560" : "#222127" }}>
            <View style={{ width: 52, height: 38, borderRadius: 8, flexShrink: 0, alignItems: "center", justifyContent: "center", backgroundColor: rJewelColor(item.channelName || item.title) }}>
              {tvText(() => rInitials(item.channelName || item.title), 14, gText, { fontWeight: "800" })}</View>
            <View style={{ flex: 1, minWidth: 0 }}>
              {tvText(() => item.title, 17, lit ? gInk : gText, { fontWeight: "700" })}
              {tvText(() => gJoin([item.channelName, item.dateLabel, item.timeSpan, rFormatMeta(item.durationSecs, item.capturedMib), item.reason]), 14, lit ? "#464446" : gMuted)}
            </View>
            {tvText(() => (item.playing ? "▶ " : "") + item.statusLabel, 14, lit ? gInk : item.playing ? tvRed : gText, { fontWeight: "700", flexShrink: 0, maxWidth: 180 })}
            <View testID={id + "-" + n} accessible role={item.select ? "button" : undefined} accessibilityLabel={gJoin([item.title, item.statusLabel, item.channelName], ", ")}
              onPress={item.select} onLongPress={item.options} style={mFill} />
          </View>;
        })}
      </View>
    </View>
    {!f.items.length ? <View style={{ position: "absolute", left: tvEdge, top: 200, width: 640 }}>
      <Text style={{ color: gText, fontSize: 20, lineHeight: 28 }}>{f.emptyMessage || "No recordings yet"}</Text></View> : null}
    {choosing ? <View style={{ ...mFill, backgroundColor: "#000000A6" }}>
      <View testID="uhf-tv-sheet" style={{ position: "absolute", right: 0, top: 0, bottom: 0, width: 340, paddingTop: tvTop, paddingLeft: 28, paddingRight: 960 - tvRight,
        paddingBottom: 540 - tvBottom, gap: 10, backgroundColor: "#1B1A20" }}>
        <Text accessible role="header" style={{ color: gText, fontSize: 22, lineHeight: 28, fontWeight: "800", numberOfLines: 2, textOverflow: "ellipsis" }}>{f.focusedTitle}</Text>
        {f.focusedStatus ? tvText(() => f.focusedStatus, 14, gMuted) : null}
        {f.actions.map((action, n) => tvPill(id + "-action-" + n, action, { width: 244, tall: true }))}
      </View>
    </View> : null}
  </View>;
}
