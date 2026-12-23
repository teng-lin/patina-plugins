import { Scroll, Text, View, type ScrollRef } from "nsh";
import type { SportsItem } from "./native";
import { headline } from "./SpotlightArt";
import { type Context } from "./context";
export function board(c: Context) {
  const {
    panel,
    send,
    t,
    w,
    h,
    accent,
    main,
    ink,
    base,
    alt,
    font,
    search,
    toggle,
    now,
    refresh,
    more,
    chip,
    tabs,
    u,
  } = c;
  const tools = (
    <Scroll
      horizontal
      scrollbar={false}
      style={{ maxWidth: w * 0.52, height: Math.max(44, u(54)) }}
    >
      <View style={{ flexDirection: "row", alignItems: "center", gap: u(4) }}>
        {toggle ? chip(toggle) : null}
        {search ? chip(search) : null}
        {refresh ? chip(refresh) : null}
        {more.map(chip)}
        {now ? chip(now) : null}
      </View>
    </Scroll>
  );
  const tabsView = tabs();
  const centre = t.board === "list";
  const compact = w < 700;

  const pad = Math.max(12, Math.min(u(38), Math.floor(w * 0.028)));
  const gap = Math.max(10, u(15)),
    width = w - 2 * pad;
  const white = "#FFFFFF",
    muted = "#CCD8E6",
    clear = "#00000000";
  const events = panel.events;
  const selected = Math.max(
    0,
    events.findIndex((e) => e.active),
  );
  const game = events[selected];
  const hot = events.filter((e) => e.live).length;
  const columns = t.columns;
  const cell = Math.floor((width - gap * (columns - 1)) / columns);
  const row = centre
    ? Math.max(88, u(compact ? 123 : 102))
    : Math.max(204, u(224));
  const top = Math.max(54, u(66)),
    bar = Math.max(48, u(56));
  const hero =
    centre && game ? Math.max(132, Math.min(Math.round(h * 0.25), u(224))) : 0;
  const axis = centre && game ? Math.max(28, u(34)) : 0;
  const labelWidth = compact ? 0 : Math.round(width * 0.43);
  const track = width - labelWidth;
  const scrollerHeight = h - top - bar - hero - axis - pad;
  const rows = Math.max(1, Math.floor((scrollerHeight + gap) / (row + gap)));
  const text = (value: string, size: number, color = white, bold = false) => (
    <Text
      style={{
        fontFamily: font,
        fontSize: Math.max(12, u(size)),
        fontWeight: bold ? 700 : 500,
        color,
        numberOfLines: 1,
        textOverflow: "ellipsis",
        flexShrink: 1,
      }}
    >
      {value}
    </Text>
  );
  const activate = (e: SportsItem) =>
    send(e.live ? e.action : e.detailsAction || e.focusAction);
  const status = (e: SportsItem) =>
    e.live ? "LIVE" : e.phase.split(" · ")[0] || e.startLabel;
  const badges = (e: SportsItem) => (
    <View style={{ flexDirection: "row", alignItems: "center", gap: u(8) }}>
      <View
        style={{
          backgroundColor: e.live ? "#BD3044" : alt,
          borderRadius: 5,
          paddingHorizontal: 8,
          paddingVertical: 3,
          flexShrink: 0,
        }}
      >
        {text(status(e), 13, white, true)}
      </View>
      {text(e.competition, 15, muted, true)}
      {e.followed ? text("★", 19, "#FFD795", true) : null}
    </View>
  );
  const safeScore = (e: SportsItem) => (panel.scoresVisible ? e.score : "");
  const wrap = (
    id: string,
    title: string,
    draw: (e: SportsItem, i: number) => ReturnType<typeof View>,
    feature: ReturnType<typeof View> | null = null,
    hours: ReturnType<typeof View> | null = null,
  ) => (
    <View
      testID={id}
      style={{
        width: w,
        height: h,
        backgroundColor: ink,
        paddingHorizontal: pad,
        paddingBottom: pad,
      }}
    >
      <View
        style={{
          flexDirection: "row",
          height: top,
          alignItems: "center",
          gap: u(12),
        }}
      >
        <View
          testID="sports-corner-back"
          accessible
          accessibilityLabel="Back"
          role="button"
          focusable
          onPress={() => send(panel.back)}
          class="hover:bg-[#374753]"
          style={{
            height: 46,
            width: 44,
            alignItems: "center",
            justifyContent: "center",
            borderRadius: 9,
            backgroundColor: base,
          }}
        >
          {text("‹", 32, accent, true)}
        </View>
        {tabsView}
      </View>
      <View
        style={{
          height: bar,
          flexDirection: "row",
          alignItems: "center",
          gap: 8,
        }}
      >
        <Text
          style={{
            fontFamily: headline,
            color: white,
            fontSize: Math.max(20, u(30)),
            flex: 1,
            numberOfLines: 1,
          }}
        >
          {title}
        </Text>
        {!compact && hot ? text(hot + " live", 16, accent, true) : null}
        {tools}
      </View>
      {feature}
      {hours}
      <Scroll
        testID="sports-spotlight-strip"
        scrollbar
        style={{ flex: 1, minHeight: 0 }}
        ref={(node: ScrollRef | null) => {
          if (node && panel.cardsFocused)
            node.scrollTo({
              y: Math.max(
                0,
                (Math.floor(selected / columns) - rows + 1) * (row + gap),
              ),
              animated: false,
            });
        }}
      >
        {events.length ? (
          <View style={{ width, flexDirection: "row", flexWrap: "wrap", gap }}>
            {events.map(draw)}
          </View>
        ) : (
          <View style={{ paddingVertical: 20 }}>
            {text(
              panel.emptyMessage || panel.fixtureStatus || panel.watchState,
              19,
              muted,
            )}
          </View>
        )}
        {panel.nextSchedule ? (
          <View
            accessible
            role="button"
            onPress={() => send(panel.nextSchedule!.action)}
            style={{ paddingVertical: 20 }}
          >
            {text(panel.nextSchedule.label, 18, accent, true)}
          </View>
        ) : null}
      </Scroll>
    </View>
  );
  return {
    game,
    selected,
    events,
    cell,
    row,
    base,
    accent,
    u,
    text,
    badges,
    safeScore,
    activate,
    status,
    main,
    alt,
    white,
    muted,
    clear,
    width,
    compact,
    labelWidth,
    track,
    hero,
    axis,
    wrap,
  };
}
