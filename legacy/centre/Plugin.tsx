import { Image, Text, View } from "nsh";
import type { SportsFrame, SportsItem } from "../common/native";
import { headline, stadium } from "../common/SpotlightArt";
import { context } from "../common/context";
import { shell } from "../common/shell";
import { board } from "../common/board";
// The host publishes minutes relative to its own clock. Do not recalculate
// event times or infer a time zone from a human-readable guide string.
function segment(e: SportsItem) {
  if (e.startsIn == null || e.endsIn == null) return;
  const start = Math.max(0, e.startsIn),
    end = Math.min(240, e.endsIn);
  if (end > start) return { start, end };
}

function conflicts(events: SportsItem[]) {
  const flagged = new Set<string>();
  const plan = events
    .filter((e) => e.followed && segment(e))
    .sort((a, b) => a.startsIn! - b.startsIn!);
  let latest: SportsItem | undefined;
  for (const e of plan) {
    if (latest && latest.endsIn! > e.startsIn!) {
      flagged.add(latest.id);
      flagged.add(e.id);
    }
    if (!latest || e.endsIn! > latest.endsIn!) latest = e;
  }
  return flagged;
}

export const api = 1;
export const geometry = "list";
export function render(
  panel: SportsFrame,
  send: (action: number) => void,
  preview: () => ReturnType<typeof View> | null,
  navigation: () => ReturnType<typeof View> | null,
) {
  const c = context(panel, send, preview, navigation);
  if (!c) return null;
  const { crest, controls } = c;
  if (panel.rail.visible && (panel.rail.expanded || panel.tabsFocused))
    return shell(c);
  const {
    game,
    selected,
    events,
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
  } = board(c);
  const overlap = conflicts(events);
  const actions = controls();
  const planRow = (e: SportsItem, i: number) => {
    const chosen = i === selected;
    const span = segment(e);
    const warn = overlap.has(e.id);
    const laneWidth = track - 2 * u(13);
    const detail = () => send(e.detailsAction);
    return (
      <View
        testID={e.id}
        accessible
        role="button"
        focusable
        accessibilityLabel={[
          e.title,
          status(e),
          safeScore(e),
          warn ? "Overlap" : "",
        ].join(" ")}
        accessibilityState={{ selected: chosen }}
        onPress={() => activate(e)}
        onContextMenu={detail}
        onLongPress={detail}
        class="hover:bg-[#374753]"
        style={{
          width,
          height: row,
          borderRadius: u(12),
          flexDirection: compact ? "column" : "row",
          alignItems: "center",
          backgroundColor: chosen ? main : base,
          borderWidth: 2,
          borderColor: chosen ? accent : clear,
        }}
      >
        <View
          style={{
            width: compact ? width - 4 : labelWidth - 4,
            paddingHorizontal: u(14),
            flex: compact ? 1 : undefined,
            justifyContent: "center",
            gap: 5,
          }}
        >
          <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
            {text(
              e.live ? "LIVE" : e.startLabel || status(e),
              14,
              e.live ? "#FFB7AF" : accent,
              true,
            )}
            {text(e.competition, 14, muted)}
            {e.followed ? text("★", 16, "#FFD795") : null}
            {warn ? text("Overlap", 14, "#FFE1A1", true) : null}
          </View>
          {text(e.title, 19, white, true)}
        </View>
        <View
          style={{
            width: track,
            paddingHorizontal: u(13),
            height: compact ? 38 : row - 6,
            justifyContent: "center",
          }}
        >
          <View
            style={{
              height: compact ? 20 : u(30),
              borderRadius: 6,
              backgroundColor: "#00000036",
              overflow: "hidden",
            }}
          >
            {span ? (
              <View
                style={{
                  position: "absolute",
                  top: 0,
                  bottom: 0,
                  left: Math.round((laneWidth * span.start) / 240),
                  width: Math.max(
                    3,
                    Math.round((laneWidth * (span.end - span.start)) / 240),
                  ),
                  backgroundColor: warn ? "#F2C483" : accent,
                  borderRadius: 5,
                }}
              />
            ) : null}
            {[1, 2, 3].map((n) => (
              <View
                style={{
                  position: "absolute",
                  top: 0,
                  bottom: 0,
                  left: Math.round((laneWidth * n) / 4),
                  width: 1,
                  backgroundColor: "#FFFFFF38",
                }}
              />
            ))}
            {!span ? (
              <View
                style={{
                  paddingHorizontal: 8,
                  justifyContent: "center",
                  flex: 1,
                }}
              >
                {text(e.phase || e.startLabel, 14, muted)}
              </View>
            ) : null}
          </View>
        </View>
      </View>
    );
  };
  return wrap(
    "sports-centre",
    "SPORT CENTRE",
    planRow,
    game ? (
      <View
        style={{
          height: hero,
          backgroundColor: base,
          borderRadius: u(14),
          overflow: "hidden",
          paddingHorizontal: u(20),
          paddingVertical: u(12),
          justifyContent: "space-between",
        }}
      >
        <Image
          src={stadium}
          accessible={false}
          style={{
            position: "absolute",
            width,
            height: hero,
            objectFit: "cover",
            opacity: 0.32,
            pointerEvents: "none",
          }}
        />
        {badges(game)}
        <View
          testID="sports-focused-event"
          style={{ flexDirection: "row", alignItems: "center", gap: u(14) }}
        >
          {!compact && game.sides.length === 2
            ? crest(game.sides[0], 42)
            : null}
          <Text
            style={{
              flex: 1,
              fontFamily: headline,
              fontSize: Math.max(20, Math.min(u(39), Math.floor(hero * 0.21))),
              color: white,
              numberOfLines: 1,
              textOverflow: "ellipsis",
            }}
          >
            {game.title}
          </Text>
          {text(safeScore(game), 24, white, true)}
          {!compact && game.sides.length === 2
            ? crest(game.sides[1], 42)
            : null}
        </View>
        {actions}
      </View>
    ) : null,
    axis ? (
      <View
        testID="sports-plan-axis"
        style={{ height: axis, flexDirection: "row", alignItems: "center" }}
      >
        {!compact ? (
          <View style={{ width: labelWidth }}>
            {text("Your next four hours", 16, muted, true)}
          </View>
        ) : null}
        <View
          style={{
            width: track,
            flexDirection: "row",
            justifyContent: "space-between",
            paddingHorizontal: u(10),
          }}
        >
          {panel.hourLabels.map((hour, i) =>
            i % 2 && track < 480
              ? null
              : text(hour, 14, i === 0 ? accent : muted),
          )}
        </View>
      </View>
    ) : null,
  );
}
