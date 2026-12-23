import { View, Text, Scroll } from "nsh";
import type { Game, Screen } from "../../src/sdk";

export const api = 2;
export const geometry = "list";

const DARK = "#0b1014";
const LIGHT = "#f4f8fa";

/** Readable ink for a #rgb or #rrggbb surface; light ink for anything else. */
function inkOn(surface: string): string {
  const short = /^#([\da-f])([\da-f])([\da-f])$/i.exec(surface);
  const hex = short ? `#${short.slice(1).map((c) => c + c).join("")}` : surface;
  const parts = /^#([\da-f]{2})([\da-f]{2})([\da-f]{2})/i.exec(hex);
  if (!parts) return LIGHT;
  const [r = 0, g = 0, b = 0] = parts.slice(1).map((c) => {
    const v = parseInt(c, 16) / 255;
    return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.2 ? DARK : LIGHT;
}

function feedsLabel(count: number): string {
  return count === 0 ? "No feeds" : count === 1 ? "1 feed" : `${count} feeds`;
}

type Layout = { compact: boolean; pad: number; time: number; feeds: number; status: number };

function layoutFor(width: number): Layout {
  const compact = width < 720;
  return {
    compact,
    pad: compact ? 14 : width < 1100 ? 24 : 36,
    time: compact ? 76 : 112,
    feeds: 92,
    status: 108,
  };
}

function Status(props: { game: Game; screen: Screen; ink: string }) {
  const { game, screen, ink } = props;
  return game.live ? (
    <View style={{ backgroundColor: screen.accent, borderRadius: 3, paddingHorizontal: 9, paddingVertical: 3 }}>
      <Text style={{ color: inkOn(screen.accent), fontSize: 13, fontWeight: 800, letterSpacing: 1.2 }}>LIVE</Text>
    </View>
  ) : (
    <Text style={{ color: ink, opacity: 0.75, fontSize: 14, fontWeight: 500 }}>Scheduled</Text>
  );
}

function Departure(props: { game: Game; screen: Screen; layout: Layout }) {
  const { game, screen, layout } = props;
  const surface = game.active ? screen.main : screen.panel;
  const ink = inkOn(surface);
  const detail = [
    game.competition,
    game.followed ? "Following" : "",
    layout.compact ? feedsLabel(game.feedCount) : "",
  ].filter(Boolean).join("  ·  ");

  return (
    <View
      testID={game.id}
      role="button"
      accessibilityLabel={[game.title, game.competition, game.startLabel, game.live ? "Live" : "Scheduled",
        feedsLabel(game.feedCount), game.followed ? "Following" : ""].filter(Boolean).join(", ")}
      onPress={game.watch}
      onLongPress={game.details}
      ref={game.active ? (node) => node.reveal({ vertical: "nearest", animated: false }) : undefined}
      activeStyle={{ opacity: 0.8 }}
      style={{ width: "100%", backgroundColor: surface, borderRadius: 4, overflow: "hidden" }}
    >
      <View
        testID={game.active ? "sports-focused-event" : undefined}
        style={{
          flexDirection: "row",
          alignItems: "center",
          gap: layout.compact ? 10 : 18,
          minHeight: 64,
          paddingVertical: 10,
          paddingRight: layout.compact ? 12 : 18,
          paddingLeft: layout.compact ? 10 : 14,
          borderLeftWidth: 4,
          borderColor: game.active ? screen.accent : surface,
        }}
      >
        <Text
          style={{
            width: layout.time,
            flexShrink: 0,
            color: ink,
            fontSize: layout.compact ? 16 : 21,
            fontWeight: 600,
            fontVariant: ["tabular-nums"],
          }}
        >
          {game.startLabel}
        </Text>
        <View style={{ flex: 1, minWidth: 0, gap: 3 }}>
          <Text style={{ color: ink, fontSize: layout.compact ? 17 : 21, fontWeight: 700 }}>{game.title}</Text>
          <Text style={{ color: ink, opacity: 0.75, fontSize: 14 }}>{detail}</Text>
        </View>
        {layout.compact ? null : (
          <Text style={{ width: layout.feeds, flexShrink: 0, color: ink, opacity: 0.85, fontSize: 15 }}>
            {feedsLabel(game.feedCount)}
          </Text>
        )}
        <View style={{ width: layout.compact ? undefined : layout.status, flexShrink: 0, alignItems: "flex-end" }}>
          <Status game={game} screen={screen} ink={ink} />
        </View>
      </View>
    </View>
  );
}

function ColumnHeads(props: { layout: Layout; ink: string }) {
  const { layout, ink } = props;
  const head = { color: ink, opacity: 0.7, fontSize: 13, fontWeight: 600 } as const;
  return (
    <View style={{ flexDirection: "row", gap: 18, paddingLeft: 18, paddingRight: 18, paddingBottom: 8 }}>
      <Text style={[head, { width: layout.time }]}>Start</Text>
      <Text style={[head, { flex: 1, minWidth: 0 }]}>Fixture</Text>
      <Text style={[head, { width: layout.feeds }]}>Feeds</Text>
      <Text style={[head, { width: layout.status, textAlign: "right" }]}>Status</Text>
    </View>
  );
}

export function render(screen: Screen) {
  const layout = layoutFor(screen.width);
  const ink = inkOn(screen.background);
  const live = screen.games.filter((game) => game.live).length;
  const total = screen.games.length;
  const summary = `${total} ${total === 1 ? "game" : "games"}${live ? `, ${live} live` : ""}`;

  return (
    <View
      testID="sports-centre"
      style={{
        width: "100%",
        height: "100%",
        backgroundColor: screen.background,
        paddingHorizontal: layout.pad,
        paddingTop: layout.compact ? 12 : 22,
      }}
    >
      <View style={{ flexDirection: "row", alignItems: "center", gap: 16, paddingBottom: layout.compact ? 12 : 18 }}>
        <View
          testID="sports-corner-back"
          role="button"
          accessibilityLabel="Back"
          onPress={screen.back}
          activeStyle={{ opacity: 0.7 }}
          focusVisibleStyle={{ outlineWidth: 2, outlineColor: screen.accent, outlineStyle: "solid" }}
          style={{
            minHeight: 44,
            minWidth: 72,
            alignItems: "center",
            justifyContent: "center",
            paddingHorizontal: 14,
            borderRadius: 4,
            backgroundColor: screen.panel,
          }}
        >
          <Text style={{ color: inkOn(screen.panel), fontSize: 15, fontWeight: 600 }}>Back</Text>
        </View>
        <Text
          role="header"
          style={{ flex: 1, minWidth: 0, color: ink, fontSize: layout.compact ? 22 : 30, fontWeight: 700 }}
        >
          Sports
        </Text>
        {total ? <Text style={{ color: ink, opacity: 0.75, fontSize: 15 }}>{summary}</Text> : null}
      </View>

      {total === 0 ? (
        <View style={{ flex: 1, alignItems: "center", justifyContent: "center", gap: 8, paddingBottom: 48 }}>
          <Text style={{ color: ink, fontSize: 22, fontWeight: 700, textAlign: "center" }}>No games on the board</Text>
          <Text style={{ color: ink, opacity: 0.75, fontSize: 16, textAlign: "center" }}>
            Games appear here when the guide lists them.
          </Text>
        </View>
      ) : (
        <View style={{ flex: 1, minHeight: 0 }}>
          {layout.compact ? null : <ColumnHeads layout={layout} ink={ink} />}
          <Scroll style={{ flex: 1, minHeight: 0 }} contentStyle={{ gap: 4, paddingBottom: 24 }}>
            {screen.games.map((game) => (
              <Departure game={game} screen={screen} layout={layout} />
            ))}
          </Scroll>
        </View>
      )}
    </View>
  );
}
