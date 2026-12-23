import { Image, Scroll, Text, View, type ScrollRef } from "nsh";
import { stadium } from "./SpotlightArt";
import { type Context } from "./context";
export function shell(
  c: Context,
  body?: (height: number) => ReturnType<typeof View>,
) {
  const {
    panel,
    send,
    preview,
    navigation,
    t,
    w,
    h,
    accent,
    main,
    ink,
    base,
    u,
    pad,
    font,
    raw,
    event,
    title,
    sides,
    scores,
    crest,
    cardGap,
    card,
    groups,
    selected,
    controls,
    white,
    muted,
    clear,
  } = c;
  const video = panel.preview;
  const stacked = w - video.width - 3 * pad < Math.min(385, w * 0.72);
  const tight = h < 625;
  const heroH = Math.max(
    stacked ? 0 : video.height,
    tight ? 153 : Math.max(184, u(218)),
  );
  const badge = tight ? 30 : 38;
  const headlineSize = Math.max(
    18,
    Math.min(
      u(tight ? 23 : 30),
      Math.floor((stacked ? w : w - video.width) * 0.06),
    ),
  );
  const browsing =
    panel.rail.visible && (panel.rail.expanded || panel.tabsFocused);
  const close = panel.rail.rows.find((row) => row.selected);
  const groupHeight = Math.max(48, Math.round(50 * t.scale));
  const groupWidth = Math.min(Math.round(260 * t.scale), w - panel.rail.width);
  const gridHeight =
    h -
    (stacked ? video.height + pad : 0) -
    heroH -
    3 * pad -
    Math.max(48, u(58)) -
    Math.max(48, u(62));
  const heroColor = base.slice(0, 7);
  const matchup = (
    <View
      style={{
        height: heroH,
        flex: stacked ? undefined : 1,
        flexShrink: 0,
        minWidth: 0,
        backgroundColor: base,
        borderRadius: u(14),
        overflow: "hidden",
        justifyContent: "space-between",
        paddingVertical: tight ? 6 : u(14),
        paddingHorizontal: u(stacked ? 15 : 23),
      }}
    >
      {video.playing ? (
        <View
          style={{
            position: "absolute",
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            pointerEvents: "none",
          }}
        >
          <Image
            src={stadium}
            accessible={false}
            style={{ width: "100%", height: "100%", objectFit: "cover" }}
          />
          <View
            style={{
              position: "absolute",
              top: 0,
              left: 0,
              right: 0,
              bottom: 0,
              backgroundImage: `linear-gradient(to right, ${heroColor} 0%, ${heroColor}F5 24%, ${heroColor}D8 56%, ${heroColor}40 100%)`,
            }}
          />
        </View>
      ) : null}
      <View style={{ flexDirection: "row", alignItems: "center", gap: u(12) }}>
        {event?.live ? (
          <View
            style={{
              backgroundColor: "#BD353B",
              borderRadius: 5,
              paddingHorizontal: u(9),
              paddingVertical: 3,
            }}
          >
            <Text
              style={{
                color: white,
                fontSize: Math.max(12, u(14)),
                fontWeight: 700,
                fontFamily: font,
              }}
            >
              LIVE
            </Text>
          </View>
        ) : null}
        <Text
          testID="sports-event-time"
          style={{
            flex: 1,
            fontSize: Math.max(14, u(17)),
            fontWeight: 600,
            color: white,
            fontFamily: font,
            numberOfLines: 1,
            textOverflow: "ellipsis",
          }}
        >
          {[
            event?.competition,
            event?.live ? event.phase.replace(/^Live · /, "") : event?.phase,
          ]
            .filter(Boolean)
            .join("  ·  ") || panel.title}
        </Text>
      </View>
      <View
        testID="sports-focused-event"
        style={{ gap: u(4), width: stacked || w < 1000 ? "100%" : "68%" }}
      >
        {sides.length ? (
          sides.map((side, j) => (
            <View
              style={{
                flexDirection: "row",
                alignItems: "center",
                gap: u(12),
              }}
            >
              {crest(side, badge)}
              <Text
                style={{
                  fontFamily: font,
                  fontSize: headlineSize,
                  fontWeight: 700,
                  color: white,
                  numberOfLines: 1,
                  textOverflow: "ellipsis",
                  flex: 1,
                }}
              >
                {side.name}
              </Text>
              {scores[j] ? (
                <Text
                  style={{
                    fontFamily: font,
                    fontSize: headlineSize,
                    fontWeight: 700,
                    color: accent,
                    numberOfLines: 1,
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
              fontFamily: font,
              fontSize: headlineSize,
              color: white,
              fontWeight: 600,
              numberOfLines: 2,
            }}
          >
            {event ? title : panel.emptyMessage || panel.fixtureStatus}
          </Text>
        )}
      </View>
      <View style={{ flexDirection: "row", alignItems: "center", gap: u(18) }}>
        {controls()}
        {w > 940 ? (
          <Text
            testID="sports-watch-state"
            style={{
              fontSize: u(16),
              fontFamily: font,
              color: muted,
              flex: 1,
              numberOfLines: 2,
            }}
          >
            {panel.watchState || panel.fixtureStatus}
          </Text>
        ) : null}
      </View>
    </View>
  );
  return (
    <View
      testID="tsx-sports-matchday"
      style={{ width: w, height: h, flexShrink: 0, overflow: "hidden" }}
    >
      {/* Keep the native video cutout aligned with the guide's preview rectangle. */}
      <View
        accessible={false}
        style={{
          position: "absolute",
          top: 0,
          left: 0,
          right: 0,
          height: pad,
          backgroundColor: ink,
        }}
      />
      <View
        accessible={false}
        style={{
          position: "absolute",
          top: pad,
          left: 0,
          width: pad,
          height: video.height,
          backgroundColor: ink,
        }}
      />
      <View
        accessible={false}
        style={{
          position: "absolute",
          top: pad,
          left: pad + video.width,
          right: 0,
          height: video.height,
          backgroundColor: ink,
        }}
      />
      <View
        accessible={false}
        style={{
          position: "absolute",
          top: pad + video.height,
          left: 0,
          right: 0,
          bottom: 0,
          backgroundColor: ink,
        }}
      />
      <View
        style={{
          flexDirection: stacked ? "column" : "row",
          padding: pad,
          gap: pad,
          flexShrink: 0,
        }}
      >
        <View
          style={{ width: video.width, height: video.height, flexShrink: 0 }}
        >
          {preview()}
        </View>
        {matchup}
      </View>
      {browsing ? (
        <View
          testID="matchday-navigation"
          style={{
            flex: 1,
            minHeight: 0,
            flexDirection: "row",
            backgroundColor: ink,
          }}
        >
          <View style={{ width: panel.rail.width, flexShrink: 0 }}>
            {navigation()}
          </View>
          {groupWidth >= 110 ? (
            <Scroll
              testID="matchday-groups"
              scrollbar
              style={{
                width: groupWidth,
                flexShrink: 0,
                backgroundColor: base,
              }}
              ref={(node: ScrollRef | null) => {
                if (node)
                  node.scrollTo({
                    y: Math.max(0, (selected - 2) * groupHeight),
                    animated: false,
                  });
              }}
            >
              <View style={{ paddingHorizontal: 6, paddingVertical: 8 }}>
                {groups.map((group) => (
                  <View
                    testID={group.id}
                    accessible
                    role="tab"
                    accessibilityLabel={group.title}
                    accessibilityState={{ selected: group.active }}
                    onPress={() =>
                      send(group.active && close ? close.action : group.action)
                    }
                    onLongPress={
                      group.detailsAction
                        ? () => send(group.detailsAction)
                        : undefined
                    }
                    onContextMenu={
                      group.detailsAction
                        ? () => send(group.detailsAction)
                        : undefined
                    }
                    class="hover:bg-[#FFFFFF20]"
                    style={{
                      height: groupHeight,
                      justifyContent: "center",
                      paddingHorizontal: 14,
                      borderRadius: 7,
                      backgroundColor: group.active ? main : clear,
                    }}
                  >
                    <Text
                      style={{
                        fontFamily: font,
                        fontSize: Math.max(16, panel.rail.textSize),
                        fontWeight: group.active ? 700 : 500,
                        color: group.active ? white : muted,
                        numberOfLines: 1,
                        textOverflow: "ellipsis",
                      }}
                    >
                      {group.title}
                    </Text>
                  </View>
                ))}
              </View>
            </Scroll>
          ) : null}
          {close ? (
            <View
              style={{
                flex: 1,
                paddingHorizontal: pad,
                backgroundColor: ink,
                overflow: "hidden",
              }}
            >
              <View
                testID="sports-drawer-dismiss"
                accessible
                role="button"
                accessibilityLabel="Close navigation"
                onPress={() => send(close.action)}
                style={{
                  height: Math.max(50, u(60)),
                  justifyContent: "center",
                }}
              >
                <Text
                  style={{
                    fontFamily: font,
                    fontSize: u(22),
                    fontWeight: 700,
                    color: white,
                    numberOfLines: 1,
                  }}
                >
                  {panel.title}
                </Text>
              </View>
              <Scroll scrollbar style={{ flex: 1, minHeight: 0 }}>
                <View
                  style={{
                    flexDirection: "row",
                    flexWrap: "wrap",
                    gap: cardGap,
                  }}
                >
                  {raw.map(card)}
                </View>
              </Scroll>
            </View>
          ) : null}
        </View>
      ) : null}
      {browsing ? null : body?.(gridHeight)}
    </View>
  );
}
