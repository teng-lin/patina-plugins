// Trusted renderer for a styled game list. The style is data (see config.ts).
// Every action, control and game identity comes from the host's frame.
import { Scroll, Text, View, type ScrollRef } from "nsh";
import type { SportsFrame, SportsItem } from "./native";
import { defaults, palettes, readStyle, type Palette } from "./config";
import { packed } from "./style.generated";

type Element = ReturnType<typeof View>;
type Slot = () => Element | null;
export const api = 1;
export const geometry = "list";

const checked = readStyle(packed);
const style = checked.ok ? checked.style : defaults;
const large = style.text === "large";
const corner = { square: 0, soft: 10, round: 22 }[style.corners];
const air = { compact: 5, regular: 12, roomy: 20 }[style.density];
const white = "#FFFFFF";

export function render(panel: SportsFrame, send: (action: number) => void, preview: Slot, navigation: Slot) {
  const t = panel.spotlight;
  if (!t || !panel.visible) return null;
  // Up and Down only match a column when the host uses list geometry.
  if (t.board !== "list") throw new Error("this renderer needs list geometry");
  const { width: w, height: h, fontFamily } = t;
  const look: Palette = style.palette === "patina"
    ? { page: t.window, row: t.panel, chosen: t.main, control: t.alt, accent: t.accent, muted: "#CCD8E6" } : palettes[style.palette];
  const s = Math.max(0.85, Math.min(1.6, t.scale)), u = (n: number) => Math.round(n * s);
  const pad = Math.max(12, Math.min(u(32), Math.round(w * 0.03))), compact = w < 700;
  const small = Math.max(13, u(large ? 18 : 15)), title = Math.max(17, u(large ? 25 : 20));
  const text = (value: string, size: number, color = white, bold = false, grow = false) =>
    <Text style={{ fontFamily, fontSize: size, fontWeight: bold ? 700 : 500, color, numberOfLines: 1, textOverflow: "ellipsis", flexShrink: 1, ...(grow ? { flex: 1 } : {}) }}>{value}</Text>;
  const press = (item: SportsItem) => (item.detailsAction ? () => send(item.detailsAction) : undefined);

  // The host owns which tabs and controls exist, so all of them are drawn.
  const button = (c: SportsItem, tab: boolean) =>
    <View testID={c.id} accessible focusable role={tab ? "tab" : c.isSwitch ? "switch" : "button"} accessibilityLabel={c.title}
      accessibilityState={c.isSwitch ? { checked: c.checked } : { selected: c.active }} onPress={() => send(c.action)} onLongPress={press(c)} onContextMenu={press(c)}
      class="hover:bg-[#FFFFFF24]"
      style={{ minHeight: Math.max(44, u(44)), justifyContent: "center", paddingHorizontal: u(13), borderRadius: Math.min(corner, 22), flexShrink: 0, backgroundColor: c.active ? look.chosen : look.control }}>
      {text(c.isSwitch ? c.title + (c.checked ? ": on" : ": off") : c.title, small, c.active ? white : look.muted, true)}
    </View>;
  const strip = (id: string, items: SportsItem[], tab: boolean) =>
    <Scroll testID={id} horizontal scrollbar={false} style={{ flex: 1, height: Math.max(50, u(50)) }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>{items.map(c => button(c, tab))}</View>
    </Scroll>;

  if (panel.rail.visible && (panel.rail.expanded || panel.tabsFocused)) {
    const video = panel.preview, close = panel.rail.rows.find(r => r.selected), inset = t.inset;
    const groups = Math.min(Math.round(260 * t.scale), w - panel.rail.width), ink = { backgroundColor: look.page };
    const row = Math.max(48, Math.round(50 * t.scale)), at = Math.max(0, panel.groups.findIndex(g => g.active));
    return <View testID="tsx-sports-matchday" style={{ width: w, height: h, flexShrink: 0, overflow: "hidden" }}>
      {/* Nothing is painted over the preview, because the host's video sits underneath it. */}
      <View accessible={false} style={{ height: inset, flexShrink: 0, ...ink }} />
      <View style={{ height: video.height, flexDirection: "row", flexShrink: 0 }}>
        <View accessible={false} style={{ width: inset, flexShrink: 0, ...ink }} />
        <View style={{ width: video.width, height: video.height, flexShrink: 0 }}>{preview()}</View>
        <View style={{ flex: 1, minWidth: 0, justifyContent: "center", paddingHorizontal: pad, ...ink }}>{text(panel.focusedTitle || panel.title, title, white, true)}</View>
      </View>
      <View testID="matchday-navigation" style={{ flex: 1, minHeight: 0, flexDirection: "row", paddingTop: inset, ...ink }}>
        <View style={{ width: panel.rail.width, flexShrink: 0 }}>{navigation()}</View>
        {groups >= 110 ? <Scroll testID="matchday-groups" scrollbar style={{ width: groups, flexShrink: 0, backgroundColor: look.row }}
          ref={(node: ScrollRef | null) => { if (node) node.scrollTo({ y: Math.max(0, (at - 2) * row), animated: false }); }}>
          <View style={{ padding: 6 }}>{panel.groups.map(g =>
            <View testID={g.id} accessible role="tab" accessibilityLabel={g.title} accessibilityState={{ selected: g.active }} class="hover:bg-[#FFFFFF20]"
              onPress={() => send(g.active && close ? close.action : g.action)} onLongPress={press(g)} onContextMenu={press(g)}
              style={{ height: row, justifyContent: "center", paddingHorizontal: 14, borderRadius: Math.min(corner, 12), backgroundColor: g.active ? look.chosen : "#00000000" }}>
              {text(g.title, Math.max(16, panel.rail.textSize), g.active ? white : look.muted, g.active)}
            </View>)}</View>
        </Scroll> : null}
        {close ? <View testID="sports-drawer-dismiss" accessible role="button" accessibilityLabel="Close navigation" onPress={() => send(close.action)} style={{ flex: 1 }} /> : null}
      </View>
    </View>;
  }

  const selected = Math.max(0, panel.events.findIndex(e => e.active));
  const rowHeight = Math.max(56, Math.round(small * 1.35 + title * 1.35 + 2 * u(air) + 8)), gap = Math.max(4, u(air) >> 1);
  const headers = 2 * Math.max(50, u(50)) + 3 * 8;
  const visible = Math.max(1, Math.floor((h - headers - 2 * pad + gap) / (rowHeight + gap)));
  const game = (e: SportsItem, i: number) => {
    const chosen = i === selected, score = panel.scoresVisible ? e.score : "", fill = chosen && style.selection === "fill";
    const when = e.live ? e.phase || "Live" : e.startLabel || e.phase;
    const feeds = e.live ? (e.feedCount === 0 ? "Find channel" : e.feedCount === 1 ? "1 feed" : e.feedCount + " feeds") : "";
    return <View testID={e.id} accessible focusable role="button" accessibilityLabel={[e.title, when, score, feeds].filter(Boolean).join(", ")}
      accessibilityState={{ selected: chosen }} class="hover:bg-[#374753]"
      onPress={() => send(e.live ? e.action : e.detailsAction || e.focusAction)} onLongPress={press(e)} onContextMenu={press(e)}
      style={{ height: rowHeight, flexDirection: "row", alignItems: "center", gap: u(14), paddingHorizontal: u(16), borderRadius: corner,
        backgroundColor: fill ? look.chosen : look.row, borderWidth: 3, borderColor: chosen ? look.accent : "#00000000" }}>
      <View style={{ flex: 1, minWidth: 0 }}>
        <View style={{ flexDirection: "row", gap: u(10) }}>{text(when, small, look.accent, true)}{text(e.competition, small, look.muted)}{e.followed ? text("★", small, look.accent) : null}</View>
        <View testID={chosen ? "sports-focused-event" : undefined}>{text(e.title, title, white, true)}</View>
      </View>
      {score ? text(score, title, white, true) : null}
      {feeds && !compact ? text(feeds, small, look.muted) : null}
    </View>;
  };
  return <View testID="sports-centre" style={{ width: w, height: h, backgroundColor: look.page, padding: pad, gap: 8 }}>
    <View testID="safe-list" style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
      <View testID="sports-corner-back" accessible focusable role="button" accessibilityLabel="Back" onPress={() => send(panel.back)} class="hover:bg-[#FFFFFF24]"
        style={{ width: Math.max(44, u(44)), height: Math.max(44, u(44)), alignItems: "center", justifyContent: "center", borderRadius: corner, backgroundColor: look.control }}>{text("‹", u(28), look.accent, true)}</View>
      {strip("sports-groups", panel.groups, true)}
    </View>
    {strip("sports-controls", panel.controls, false)}
    <Scroll testID="sports-spotlight-strip" scrollbar style={{ flex: 1, minHeight: 0 }}
      ref={(node: ScrollRef | null) => { if (node && panel.cardsFocused) node.scrollTo({ y: Math.max(0, (selected - visible + 1) * (rowHeight + gap)), animated: false }); }}>
      {panel.events.length ? <View style={{ gap }}>{panel.events.map(game)}</View> : <View style={{ paddingVertical: 20 }}>{text(panel.emptyMessage || panel.fixtureStatus || panel.watchState, title, look.muted)}</View>}
      {panel.nextSchedule ? <View accessible focusable role="button" accessibilityLabel={panel.nextSchedule.label} onPress={() => send(panel.nextSchedule!.action)} style={{ minHeight: 48, justifyContent: "center" }}>{text(panel.nextSchedule.label, small, look.accent, true)}</View> : null}
    </Scroll>
  </View>;
}
