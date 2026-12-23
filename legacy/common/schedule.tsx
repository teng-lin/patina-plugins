import { Scroll, Text, View, type ScrollRef } from "nsh";
import { type Context } from "./context";
export function schedule(
  c: Context,
  gridHeight: number,
  selectedRow: number,
  items: ReturnType<typeof View>,
  axisHeight = 0,
  axis: ReturnType<typeof View> | null = null,
) {
  const {
    panel,
    send,
    w,
    accent,
    ink,
    u,
    pad,
    font,
    raw,
    search,
    toggle,
    now,
    refresh,
    more,
    chip,
    cardGap,
    cardHeight,
    tabs,
    white,
    muted,
  } = c;
  const rowSize = cardHeight + cardGap;
  const visibleRows = Math.max(
    1,
    Math.floor((gridHeight - axisHeight + cardGap) / rowSize),
  );
  return (
    <View
      style={{
        flex: 1,
        minHeight: 0,
        backgroundColor: ink,
        paddingHorizontal: pad,
      }}
    >
      <View
        style={{
          flexDirection: "row",
          height: Math.max(48, u(58)),
          alignItems: "center",
          gap: u(5),
          borderBottomWidth: 1,
          borderBottomColor: "#FFFFFF1A",
        }}
      >
        {tabs()}
        {refresh && w >= 650 ? chip(refresh) : null}
        {search ? chip(search) : null}
      </View>
      <View
        testID="sports-spotlight-strip"
        style={{ flex: 1, minHeight: 0, paddingBottom: pad }}
      >
        <View
          style={{
            flexDirection: "row",
            height: Math.max(48, u(62)),
            alignItems: "center",
            gap: u(8),
          }}
        >
          <Text
            style={{
              flexShrink: 1,
              fontSize: Math.max(17, u(23)),
              color: white,
              fontFamily: font,
              fontWeight: 700,
              numberOfLines: 1,
            }}
          >
            {panel.title}
          </Text>
          {w > 740 && raw.length ? (
            <Text style={{ color: muted, fontFamily: font, fontSize: u(16) }}>
              {String(raw.length)}
            </Text>
          ) : null}
          <View style={{ flex: 1 }} />
          {more.map(chip)}
          {now && w >= 500 ? chip(now) : null}
          {toggle ? chip(toggle) : null}
        </View>
        {axis}
        {raw.length ? (
          <Scroll
            scrollbar
            style={{ flex: 1, minHeight: 0 }}
            ref={(node: ScrollRef | null) => {
              if (node && panel.cardsFocused)
                node.scrollTo({
                  y: Math.max(0, (selectedRow - visibleRows + 1) * rowSize),
                  animated: false,
                });
            }}
          >
            {items}
            {panel.nextSchedule ? (
              <View
                accessible
                role="button"
                onPress={() => send(panel.nextSchedule!.action)}
                style={{ paddingVertical: pad }}
              >
                <Text
                  style={{
                    fontFamily: font,
                    color: accent,
                    fontSize: Math.max(16, u(18)),
                  }}
                >
                  {panel.nextSchedule.label}
                </Text>
              </View>
            ) : null}
          </Scroll>
        ) : (
          <Text
            style={{
              fontSize: Math.max(16, u(18)),
              fontFamily: font,
              color: muted,
            }}
          >
            {panel.fixtureStatus || panel.emptyMessage}
          </Text>
        )}
      </View>
    </View>
  );
}
