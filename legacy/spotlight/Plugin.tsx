import { Scroll, Text, View, type ScrollRef } from "nsh";
import type { SportsFrame, SportsItem } from "../common/native";
import { headline, SpotlightArt } from "../common/SpotlightArt";
import { context } from "../common/context";

export const api = 1;
export const geometry = "rail";
export function render(
  panel: SportsFrame,
  send: (action: number) => void,
  preview: () => ReturnType<typeof View> | null,
  navigation: () => ReturnType<typeof View> | null,
) {
  const c = context(panel, send, preview, navigation);
  if (!c) return null;
  const {
    t,
    w,
    h,
    accent,
    ink,
    tall,
    scale,
    u,
    pad,
    headerHeight,
    heroTop,
    grid,
    font,
    icon,
    raw,
    at,
    event,
    title,
    sides,
    scores,
    search,
    toggle,
    now,
    refresh,
    chip,
    crest,
    cardGap,
    columns,
    cardWidth,
    cardHeight,
    jump,
    card,
    big,
    tabs,
    controls,
    white,
    muted,
  } = c;
  // Spotlight keeps the Rust-selected order intact, including the featured
  // item in the strip so remote focus and the highlighted card stay aligned.
  const narrow = w < 660 && tall;
  const short = h < 560;
  const paired = sides.length === 2;
  const phase = event?.live
    ? event.phase.replace(/^Live · /, "")
    : event?.phase;
  const liveCount = raw.filter((item) => item.live).length;
  // Apply the same privacy gate to visible and accessible scores.
  const spotlightCard = (item: SportsItem, index: number) =>
    card(
      panel.scoresVisible || !item.score ? item : { ...item, score: "" },
      index,
    );
  const topHeight = narrow ? 52 : headerHeight;
  const navHeight = topHeight + (narrow ? Math.max(46, u(55)) : 0);
  const heroWidth = tall ? w - 2 * pad : Math.round(w * 0.46);
  const artSpace = tall
    ? Math.max(0, Math.min(heroTop - navHeight, Math.floor(h * 0.22)))
    : 0;
  const badgeSize = Math.floor(
    Math.min(w * (tall ? 0.27 : 0.175), tall ? artSpace * 0.9 : h * 0.29) /
      scale,
  );
  const gridColumns = Math.max(
    1,
    Math.min(
      columns,
      Math.floor((w - 2 * pad + cardGap) / (cardWidth + cardGap)),
    ),
  );
  const heroSize = Math.max(
    22,
    Math.min(
      u(big),
      Math.floor(heroWidth * 0.145),
      Math.floor(h * (short ? 0.07 : 0.096)),
    ),
  );
  const duel =
    paired && badgeSize > 0 ? (
      <View
        accessible={false}
        style={{
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "center",
          gap: u(tall ? 22 : 26),
          pointerEvents: "none",
          flex: tall ? undefined : 1,
          height: tall ? artSpace : undefined,
          flexShrink: 0,
        }}
      >
        {crest(sides[0], badgeSize)}
        <Text
          style={{
            color: white,
            fontFamily: headline,
            fontWeight: 700,
            fontSize: Math.max(19, Math.round(u(badgeSize) * 0.21)),
          }}
        >
          VS
        </Text>
        {crest(sides[1], badgeSize)}
      </View>
    ) : null;

  return (
    <View
      testID="tsx-sports-spotlight"
      style={{
        width: w,
        height: h,
        flexShrink: 0,
        minWidth: 0,
        minHeight: 0,
        overflow: "hidden",
        backgroundColor: ink,
      }}
    >
      {SpotlightArt(t)}
      <View
        style={{
          height: topHeight,
          flexShrink: 0,
          flexDirection: "row",
          marginHorizontal: pad,
          gap: narrow ? 6 : u(24),
          alignItems: "center",
        }}
      >
        <View
          style={{
            flexDirection: "row",
            alignItems: "center",
            gap: u(10),
            minHeight: 44,
          }}
        >
          <View
            accessible={false}
            style={{ flexDirection: "row", gap: Math.max(2, u(3)) }}
          >
            {[0, 1, 2].map(() => (
              <View
                style={{
                  width: Math.max(4, u(7)),
                  height: Math.max(18, u(24)),
                  backgroundColor: accent,
                  transform: [{ rotate: "18deg" }],
                }}
              />
            ))}
          </View>
          <Text
            style={{
              fontFamily: headline,
              fontSize: Math.max(23, u(32)),
              fontWeight: 700,
              color: white,
            }}
          >
            SPORTS
          </Text>
        </View>
        {narrow ? <View style={{ flex: 1 }} /> : tabs()}
        {refresh ? chip(refresh) : null}
        {search ? chip(search) : null}
        <View
          accessible
          role="button"
          accessibilityLabel="Back"
          onPress={() => send(panel.back)}
          style={{
            width: Math.max(44, u(44)),
            height: Math.max(44, u(44)),
            backgroundColor: "#FFFFFF16",
            alignItems: "center",
            justifyContent: "center",
            borderRadius: Math.max(22, u(22)),
          }}
        >
          {icon("back")}
        </View>
      </View>
      {narrow ? (
        <View
          style={{
            flexDirection: "row",
            height: navHeight - topHeight,
            marginHorizontal: pad,
            flexShrink: 0,
          }}
        >
          {tabs()}
        </View>
      ) : null}
      {tall ? duel : null}
      <View
        style={{
          flexDirection: "row",
          alignItems: "center",
          flex: tall || grid ? undefined : 1,
          flexShrink: 0,
          minHeight: 0,
          marginHorizontal: pad,
          paddingVertical: short ? 4 : u(tall ? 10 : 16),
        }}
      >
        <View style={{ width: heroWidth, gap: short ? 4 : u(tall ? 11 : 15) }}>
          <View
            style={{ flexDirection: "row", alignItems: "center", gap: u(12) }}
          >
            {event?.live ? (
              <View
                style={{
                  flexDirection: "row",
                  alignItems: "center",
                  gap: u(6),
                  backgroundColor: "#BD353B",
                  borderRadius: Math.max(4, u(5)),
                  paddingHorizontal: Math.max(7, u(10)),
                  paddingVertical: Math.max(3, u(4)),
                  flexShrink: 0,
                }}
              >
                <View
                  style={{
                    width: 6,
                    height: 6,
                    borderRadius: 3,
                    backgroundColor: white,
                  }}
                />
                <Text
                  style={{
                    fontFamily: font,
                    fontSize: Math.max(12, u(14)),
                    fontWeight: 700,
                    color: white,
                  }}
                >
                  LIVE
                </Text>
              </View>
            ) : null}
            <View
              style={{
                maxWidth: heroWidth * 0.45,
                flexShrink: 1,
              }}
            >
              <Text
                style={{
                  fontFamily: font,
                  color: white,
                  fontWeight: 700,
                  fontSize: Math.max(13, u(16)),
                  numberOfLines: 1,
                }}
              >
                {event?.competition || "Patina"}
              </Text>
            </View>
            <View
              style={{
                width: 1,
                height: Math.max(14, u(16)),
                backgroundColor: "#FFFFFF66",
              }}
            />
            <Text
              testID="sports-event-time"
              style={{
                flex: 1,
                color: white,
                fontFamily: font,
                fontWeight: 600,
                fontSize: Math.max(13, u(17)),
                numberOfLines: 1,
              }}
            >
              {phase || panel.fixtureStatus}
            </Text>
          </View>
          <View testID="sports-focused-event" style={{ gap: 0 }}>
            {paired ? (
              sides.map((s, j) => (
                <View
                  style={{
                    flexDirection: "row",
                    alignItems: "center",
                    gap: u(17),
                  }}
                >
                  <Text
                    style={{
                      flex: 1,
                      color: white,
                      fontFamily: headline,
                      fontWeight: 700,
                      fontSize: heroSize,
                      letterSpacing: -0.6,
                      numberOfLines: 1,
                      textOverflow: "ellipsis",
                      textTransform: "uppercase",
                    }}
                  >
                    {s.name}
                  </Text>
                  {panel.scoresVisible && scores[j] ? (
                    <Text
                      style={{
                        fontFamily: headline,
                        fontSize: heroSize,
                        fontWeight: 700,
                        color: accent,
                      }}
                    >
                      {scores[j]}
                    </Text>
                  ) : null}
                </View>
              ))
            ) : (
              <Text
                style={{
                  fontFamily: headline,
                  fontWeight: 700,
                  fontSize: Math.min(heroSize, u(56)),
                  color: white,
                  numberOfLines: 2,
                }}
              >
                {title}
              </Text>
            )}
          </View>
          {controls()}
          <Text
            testID="sports-watch-state"
            style={{
              fontFamily: font,
              color: muted,
              fontSize: Math.max(13, u(16)),
              numberOfLines: 2,
            }}
          >
            {(event ? panel.watchState : panel.emptyMessage) ||
              panel.fixtureStatus}
          </Text>
        </View>
        {!tall ? duel : null}
      </View>
      <View
        testID="sports-spotlight-strip"
        style={{
          marginLeft: pad,
          marginTop: tall ? u(10) : 0,
          flex: tall || grid ? 1 : undefined,
          minHeight: 0,
          justifyContent: "flex-start",
          paddingBottom: short ? 4 : u(20),
          gap: short ? 4 : u(12),
        }}
      >
        <View
          style={{
            flexDirection: "row",
            alignItems: "center",
            gap: narrow ? 5 : u(12),
            paddingRight: pad,
          }}
        >
          <Text
            style={{
              fontFamily: headline,
              maxWidth: w * 0.42,
              flexShrink: 1,
              fontSize: Math.max(21, u(30)),
              fontWeight: 700,
              color: white,
              numberOfLines: 1,
            }}
          >
            {panel.title}
          </Text>
          <Text
            style={{
              fontFamily: font,
              fontSize: Math.max(13, u(17)),
              color: muted,
              flex: 1,
              numberOfLines: 1,
            }}
          >
            {raw.length ? "·  " + String(raw.length) : ""}
          </Text>
          {liveCount && w >= 900 ? (
            <View
              style={{
                flexDirection: "row",
                alignItems: "center",
                gap: u(7),
                flexShrink: 0,
              }}
            >
              <View
                style={{
                  width: u(8),
                  height: u(8),
                  borderRadius: u(4),
                  backgroundColor: "#FF9085",
                }}
              />
              <Text
                style={{
                  color: "#FF9085",
                  fontFamily: font,
                  fontSize: Math.max(14, u(16)),
                  fontWeight: 700,
                  numberOfLines: 1,
                }}
              >
                {String(liveCount) + " LIVE"}
              </Text>
            </View>
          ) : null}
          {now ? chip(now) : null}
          {toggle ? chip(toggle) : null}
          {raw.length > columns && w >= 640 ? jump(-1) : null}
          {raw.length > columns && w >= 640 ? jump(1) : null}
        </View>
        {grid && raw.length ? (
          <Scroll
            scrollbar
            style={{ flex: 1, minHeight: 0, marginRight: pad }}
            ref={(node: ScrollRef | null) => {
              if (node)
                node.scrollTo({
                  y: Math.max(
                    0,
                    (Math.floor(at / gridColumns) - (h >= 800 ? 1 : 0)) *
                      (cardHeight + cardGap),
                  ),
                  animated: false,
                });
            }}
          >
            <View
              style={{
                flexDirection: "row",
                flexWrap: "wrap",
                gap: cardGap,
                width: w - 2 * pad,
              }}
            >
              {raw.map(spotlightCard)}
            </View>
          </Scroll>
        ) : raw.length ? (
          <Scroll
            horizontal
            scrollbar={false}
            style={{ height: cardHeight, flexShrink: 0 }}
            ref={(node: ScrollRef | null) => {
              if (node)
                node.scrollTo({
                  x: Math.max(0, (at - 1) * (cardWidth + cardGap)),
                  animated: false,
                });
            }}
          >
            <View
              style={{ flexDirection: "row", gap: cardGap, paddingRight: pad }}
            >
              {raw.map(spotlightCard)}
            </View>
          </Scroll>
        ) : null}
        {panel.nextSchedule ? (
          <View
            accessible
            role="button"
            onPress={() => send(panel.nextSchedule!.action)}
          >
            <Text
              style={{
                color: accent,
                fontFamily: font,
                fontSize: Math.max(14, u(16)),
              }}
            >
              {panel.nextSchedule.label}
            </Text>
          </View>
        ) : null}
      </View>
    </View>
  );
}
