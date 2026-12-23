import { Image, Scroll, Text, View, type ScrollRef } from "nsh";
import type { SportsFrame, SportsItem, SportsSide } from "./native";
import { ensureSportsFont } from "./SpotlightArt";

const white = "#FFFFFF",
  muted = "#FFFFFFC4",
  clear = "#00000000";
const paths = {
  tv: "M3 6h18v14H3ZM8 2l4 4 4-4M8 23l2-3m6 3-2-3",
  prev: "M15 5l-7 7 7 7",
  next: "M9 5l7 7-7 7",
  back: "M20 12H4M11 5l-7 7 7 7",
  search: "M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0M15 15l6 6",
  play: "M6 4l14 8-14 8Z",
  list: "M3 6h2m4 0h12M3 12h2m4 0h12M3 18h2m4 0h12",
  eye: "M2 12Q12 -3 22 12Q12 27 2 12ZM15 12a3 3 0 1 1-6 0a3 3 0 1 1 6 0",
  refresh: "M3 10a9 9 0 1 1 2 8M3 4v6h6",
};

export function context(
  panel: SportsFrame,
  send: (action: number) => void,
  preview: () => ReturnType<typeof View> | null,
  navigation: () => ReturnType<typeof View> | null,
) {
  const t = panel.spotlight;
  if (!t || !panel.visible) return null;
  ensureSportsFont();
  const {
    width: w,
    height: h,
    accent,
    main,
    window: ink,
    panel: base,
    alt,
  } = t;
  // Use a 16:9 canvas for the featured game. The hero meets its
  // lower edge, even when the window is several times taller than the artwork.
  const tall = w < h;
  const portrait = h >= w * 1.42;
  const matchday = t.matchday;
  const scale = matchday
    ? Math.max(
        0.8,
        Math.min(
          Math.max(1, w / 1416),
          Math.max(0.8, h / 790),
          Math.max(0.8, w / 1100),
        ),
      )
    : Math.max(
        0.55,
        tall
          ? Math.min(w / (portrait ? 730 : 930), h / 1020)
          : Math.min(w / 1380, h / 790),
      );
  const u = (x: number) => Math.round(x * scale);
  const pad = matchday ? t.inset : u(tall ? 32 : 54);
  const headerHeight = Math.max(54, u(tall ? 72 : 92));
  const artHeight = (w * 9) / 16;
  const heroTop = Math.max(
    headerHeight,
    Math.round(artHeight * (portrait ? 0.88 : 0.74)),
  );
  const grid = t.columns > 0;
  const font = t.fontFamily;
  const icon = (name: keyof typeof paths, n = 22, color = white) => (
    <Image
      accessible={false}
      src={
        "data:image/svg+xml," +
        encodeURIComponent(
          `<svg xmlns="http://www.w3.org/2000/svg" width="48" height="48" viewBox="0 0 24 24"><path d="${paths[name]}" stroke="white" fill="${name === "play" ? "white" : "none"}" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/></svg>`,
        )
      }
      style={{ width: u(n), height: u(n), flexShrink: 0, tintColor: color }}
    />
  );
  const raw = panel.scoresVisible
    ? panel.events
    : panel.events.map((e) => (e.score ? { ...e, score: "" } : e));
  const at = Math.max(
    0,
    raw.findIndex((e) => e.active),
  );
  const event = raw[at];

  const title = event?.title || panel.title;
  const sides = event?.sides || [];
  const scores = (event?.score || "").split("–");
  const control = (id: string) =>
    panel.controls.find((c) => c.id === "sports-control-" + id);
  const search = control("search");
  const toggle = panel.controls.find((c) => c.isSwitch);
  const now = control("now");
  const refresh = control("refresh");
  const more = panel.controls.filter(
    (c) => c !== refresh && c !== now && c !== search && c !== toggle,
  );
  const chip = (c: SportsItem) => (
    <View
      testID={c.id}
      accessible
      focusable
      role={c.isSwitch ? "switch" : "button"}
      accessibilityLabel={c.title}
      accessibilityState={
        c.isSwitch ? { checked: c.checked } : { selected: c.active }
      }
      onPress={() => send(c.action)}
      class="hover:bg-[#FFFFFF24]"
      style={{
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "center",
        gap: u(9),
        minHeight: Math.max(42, u(44)),
        paddingHorizontal: u(12),
        borderRadius: u(7),
        backgroundColor: c.active ? main : clear,
        flexShrink: 0,
      }}
    >
      {c === refresh
        ? icon("refresh", 19, muted)
        : c === search
          ? icon("search")
          : c.isSwitch
            ? icon("eye", 21, muted)
            : null}
      {c !== search && c !== refresh ? (
        <Text
          style={{
            fontFamily: font,
            fontSize: Math.max(14, u(16)),
            fontWeight: 600,
            color: white,
            numberOfLines: 1,
          }}
        >
          {c.title}
        </Text>
      ) : null}
    </View>
  );
  const crest = (side: SportsSide, n: number) => (
    <View
      style={{
        width: u(n),
        height: u(n),
        flexShrink: 0,
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      {side.badge ? (
        <Image
          src={side.badge}
          accessible={false}
          style={{ width: u(n), height: u(n), objectFit: "contain" }}
        />
      ) : (
        <View
          style={{
            width: u(n * 0.95),
            height: u(n * 0.95),
            backgroundColor: alt,
            borderRadius: u(n * 0.5),
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <Text
            style={{
              color: accent,
              fontSize: u(n * 0.32),
              fontWeight: 800,
              numberOfLines: 1,
            }}
          >
            {side.initials || side.name.slice(0, 2)}
          </Text>
        </View>
      )}
    </View>
  );
  const cardGap = u(15);
  const columns = grid ? t.columns : tall ? 3 : 5;
  const cardWidth = Math.max(
    174,
    Math.floor((w - 2 * pad - cardGap * (columns - 1)) / columns),
  );
  const cardHeight = Math.max(112, u(grid ? 151 : 150));
  const jump = (offset: number) => {
    const target = raw[at + offset];
    return (
      <View
        accessible
        focusable={!!target}
        role="button"
        accessibilityLabel={offset < 0 ? "Previous game" : "Next game"}
        accessibilityState={{ disabled: !target }}
        class="hover:bg-[#FFFFFF28]"
        onPress={target ? () => send(target.focusAction) : undefined}
        style={{
          opacity: target ? 1 : 0.3,
          alignItems: "center",
          justifyContent: "center",
          width: Math.max(42, u(42)),
          height: Math.max(42, u(42)),
          borderRadius: u(22),
          backgroundColor: "#FFFFFF12",
        }}
      >
        {icon(offset < 0 ? "prev" : "next", 20)}
      </View>
    );
  };
  const card = (e: SportsItem, index: number) => {
    const chosen = index === at;
    const pair = e.score.split("–");
    const details = e.detailsAction ? () => send(e.detailsAction) : undefined;
    return (
      <View
        testID={e.id}
        accessible
        focusable
        role="button"
        accessibilityLabel={[e.title, e.phase, e.score]
          .filter(Boolean)
          .join(", ")}
        accessibilityState={{ selected: chosen }}
        onPress={() =>
          send(
            e.live
              ? e.action
              : matchday && e.detailsAction
                ? e.detailsAction
                : e.focusAction,
          )
        }
        onLongPress={details}
        onContextMenu={details}
        class="hover:bg-[#374753]"
        style={{
          width: cardWidth,
          height: cardHeight,
          flexShrink: 0,
          paddingHorizontal: u(15),
          paddingVertical: u(13),
          borderRadius: u(15),
          borderWidth: chosen && panel.cardsFocused ? Math.max(2, u(3)) : 1,
          borderColor: chosen ? accent : "#FFFFFF1F",
          backgroundColor: chosen ? main : base,
          justifyContent: "space-between",
        }}
      >
        <View style={{ flexDirection: "row", alignItems: "center", gap: u(6) }}>
          <Text
            style={{
              fontFamily: font,
              fontWeight: 600,
              fontSize: Math.max(12, u(14)),
              color: chosen ? white : muted,
              flex: 1,
              numberOfLines: 1,
              textOverflow: "ellipsis",
            }}
          >
            {e.competition}
          </Text>
          <Text
            style={{
              fontFamily: font,
              fontSize: Math.max(12, u(14)),
              color: e.live ? "#FF9085" : chosen ? white : accent,
              numberOfLines: 1,
            }}
          >
            {e.phase.split(" · ")[0]}
          </Text>
        </View>
        {e.sides.length ? (
          e.sides.map((side, j) => (
            <View
              style={{ flexDirection: "row", alignItems: "center", gap: u(9) }}
            >
              {crest(side, 33)}
              <Text
                style={{
                  flex: 1,
                  fontSize: Math.max(14, u(18)),
                  fontFamily: font,
                  fontWeight: 700,
                  color: white,
                  numberOfLines: 1,
                  textOverflow: "ellipsis",
                }}
              >
                {side.name}
              </Text>
              {pair[j] ? (
                <Text
                  style={{ fontSize: u(20), fontWeight: 700, color: white }}
                >
                  {pair[j]}
                </Text>
              ) : null}
            </View>
          ))
        ) : (
          <Text style={{ color: white, fontSize: u(18), numberOfLines: 2 }}>
            {e.title}
          </Text>
        )}
        {!e.score ? (
          <Text
            style={{
              color: muted,
              fontSize: Math.max(12, u(13)),
              numberOfLines: 1,
            }}
          >
            {e.phase
              .split(" · ")
              .slice(1)
              .join(" · ")
              .replace(/ \(UTC.*?\)$/, "")}
          </Text>
        ) : null}
      </View>
    );
  };
  const groups = panel.groups;
  const selected = groups.findIndex((c) => c.active);
  const actionHeight = matchday ? Math.max(42, u(44)) : Math.max(46, u(57));
  const big = Math.max(
    38,
    Math.min(
      tall ? (portrait ? 76 : 64) : 79,
      (tall ? (portrait ? 1050 : 1300) : 1050) /
        Math.max(...sides.map((s) => s.name.length), 1),
    ),
  );
  const detail = event?.detailsAction
    ? () => send(event.detailsAction)
    : undefined;
  const hint = panel.okHint.replace(/^OK: /, "").split(" · ")[0];
  const label = hint ? hint[0].toUpperCase() + hint.slice(1) : "";
  const tabs = () => (
    <Scroll
      horizontal
      scrollbar={false}
      style={{ flex: 1, height: Math.max(46, u(55)) }}
      ref={(node: ScrollRef | null) => {
        if (node)
          node.scrollTo({
            x: Math.max(0, u((selected - 2) * 115)),
            animated: false,
          });
      }}
    >
      <View
        testID="sports-groups"
        style={{ flexDirection: "row", alignItems: "center", gap: u(21) }}
      >
        {groups.map((c) => (
          <View
            testID={c.id}
            accessible
            focusable
            role="tab"
            accessibilityLabel={c.title}
            accessibilityState={{ selected: c.active }}
            onPress={() => send(c.action)}
            onLongPress={
              c.detailsAction ? () => send(c.detailsAction) : undefined
            }
            onContextMenu={
              c.detailsAction ? () => send(c.detailsAction) : undefined
            }
            style={{
              height: Math.max(44, u(51)),
              justifyContent: "center",
              paddingHorizontal: u(4),
              backgroundColor: c.active && panel.tabsFocused ? main : clear,
              borderBottomWidth: Math.max(2, u(3)),
              borderBottomColor: c.active ? accent : clear,
            }}
          >
            <Text
              style={{
                fontFamily: font,
                fontSize: Math.max(15, u(18)),
                fontWeight: 600,
                color: c.active ? white : muted,
                numberOfLines: 1,
              }}
            >
              {c.title}
            </Text>
          </View>
        ))}
      </View>
    </Scroll>
  );
  const controls = () => (
    <View
      testID="sports-controls"
      style={{
        flexDirection: "row",
        alignItems: "center",
        gap: u(12),
        flexWrap: matchday ? "nowrap" : "wrap",
      }}
    >
      {event && label && event.live ? (
        <View
          testID="sports-spotlight-active"
          accessible
          focusable
          role="button"
          accessibilityLabel={label + " · " + title}
          onPress={() => send(event.action)}
          onLongPress={detail}
          onContextMenu={detail}
          class="hover:bg-[#386C8D]"
          style={{
            height: actionHeight,
            backgroundColor: main,
            borderWidth: 1.5,
            borderColor: accent,
            borderRadius: u(9),
            paddingHorizontal: u(matchday ? 14 : 20),
            flexDirection: "row",
            gap: u(9),
            alignItems: "center",
          }}
        >
          {icon("play", 20)}
          <Text
            style={{
              fontFamily: font,
              fontWeight: 700,
              fontSize: Math.max(15, u(19)),
              color: white,
            }}
          >
            {label}
          </Text>
        </View>
      ) : null}
      {detail ? (
        <View
          accessible
          focusable
          role="button"
          accessibilityLabel="Details"
          testID="sports-spotlight-details"
          onPress={detail}
          class="hover:bg-[#FFFFFF33]"
          style={{
            height: actionHeight,
            backgroundColor: label ? alt : main,
            borderRadius: u(9),
            paddingHorizontal: u(matchday ? 14 : 20),
            flexDirection: "row",
            alignItems: "center",
            gap: u(10),
          }}
        >
          {icon("list", 21)}
          <Text
            style={{
              fontFamily: font,
              fontWeight: 600,
              fontSize: Math.max(15, u(18)),
              color: white,
            }}
          >
            Details
          </Text>
        </View>
      ) : null}
      {!matchday ? more.map(chip) : null}
    </View>
  );
  return {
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
    alt,
    tall,
    portrait,
    scale,
    u,
    pad,
    headerHeight,
    artHeight,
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
    more,
    chip,
    crest,
    cardGap,
    columns,
    cardWidth,
    cardHeight,
    jump,
    card,
    groups,
    selected,
    big,
    tabs,
    controls,
    white,
    muted,
    clear,
  };
}
export type Context = NonNullable<ReturnType<typeof context>>;
