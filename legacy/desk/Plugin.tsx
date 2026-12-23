import { Image, View } from "nsh";
import type { SportsFrame, SportsItem } from "../common/native";
import { stadium } from "../common/SpotlightArt";
import { context } from "../common/context";
import { shell } from "../common/shell";
import { board } from "../common/board";

export const api = 1;
export const geometry = "cards";
export function render(
  panel: SportsFrame,
  send: (action: number) => void,
  preview: () => ReturnType<typeof View> | null,
  navigation: () => ReturnType<typeof View> | null,
) {
  const c = context(panel, send, preview, navigation);
  if (!c) return null;
  const { crest } = c;
  if (panel.rail.visible && (panel.rail.expanded || panel.tabsFocused))
    return shell(c);
  const {
    selected,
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
    wrap,
  } = board(c);
  const feeds = (e: SportsItem) =>
    e.feedCount === 0
      ? "Find channel"
      : e.feedCount === 1
        ? "1 feed"
        : e.feedCount + " feeds";
  const deskCard = (e: SportsItem, i: number) => {
    const chosen = i === selected;
    const pair = safeScore(e).split("–");
    const detail = () => send(e.detailsAction);
    return (
      <View
        style={{
          width: cell,
          height: row,
          borderRadius: u(15),
          backgroundColor: base,
          overflow: "hidden",
          borderWidth: 2,
          borderColor: chosen ? accent : "#FFFFFF18",
        }}
      >
        {chosen ? (
          <Image
            src={stadium}
            accessible={false}
            style={{
              position: "absolute",
              width: cell,
              height: row,
              objectFit: "cover",
              opacity: 0.27,
              pointerEvents: "none",
            }}
          />
        ) : e.sides[0]?.badge ? (
          <Image
            src={e.sides[0].badge}
            accessible={false}
            style={{
              position: "absolute",
              right: -u(24),
              top: -u(25),
              width: row * 0.92,
              height: row * 0.92,
              objectFit: "contain",
              opacity: 0.1,
              pointerEvents: "none",
            }}
          />
        ) : null}
        <View
          testID={e.id}
          accessible
          role="button"
          focusable
          accessibilityLabel={[e.title, status(e), safeScore(e)].join(" ")}
          accessibilityState={{ selected: chosen }}
          onPress={() => activate(e)}
          onLongPress={detail}
          onContextMenu={detail}
          class="hover:bg-[#FFFFFF12]"
          style={{
            paddingHorizontal: u(18),
            paddingTop: u(13),
            paddingBottom: 8,
            flex: 1,
            justifyContent: "space-between",
          }}
        >
          {badges(e)}
          <View
            testID={chosen ? "sports-focused-event" : undefined}
            style={{ gap: u(5) }}
          >
            {e.sides.length === 2
              ? e.sides.map((s, j) => (
                  <View
                    style={{
                      flexDirection: "row",
                      gap: u(10),
                      alignItems: "center",
                    }}
                  >
                    {crest(s, 34)}
                    <View style={{ flex: 1 }}>
                      {text(s.name, 20, white, true)}
                    </View>
                    {pair[j] ? text(pair[j], 22, white, true) : null}
                  </View>
                ))
              : text(e.title, 20, white, true)}
          </View>
        </View>
        <View
          style={{
            flexDirection: "row",
            gap: 8,
            paddingHorizontal: u(14),
            paddingBottom: u(12),
          }}
        >
          <View
            accessible
            role="button"
            focusable
            onPress={() => activate(e)}
            class="hover:bg-[#366489]"
            style={{
              height: 44,
              flex: 1,
              borderRadius: 8,
              justifyContent: "center",
              alignItems: "center",
              backgroundColor: chosen ? accent : main,
            }}
          >
            {text(
              e.live
                ? e.feedCount
                  ? "Watch live"
                  : "Find channel"
                : "Game details",
              16,
              chosen ? "#091724" : white,
              true,
            )}
          </View>
          {e.live && e.feedCount ? (
            <View
              accessible
              role="button"
              focusable
              testID={chosen ? "sports-spotlight-details" : undefined}
              onPress={detail}
              class="hover:bg-[#415469]"
              style={{
                height: 44,
                paddingHorizontal: 14,
                borderRadius: 8,
                justifyContent: "center",
                backgroundColor: alt,
              }}
            >
              {text(feeds(e), 15, white, true)}
            </View>
          ) : null}
        </View>
      </View>
    );
  };
  return wrap("sports-desk", "MATCHDAY DESK", deskCard);
}
