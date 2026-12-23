import { Scroll, Text, View } from "nsh";
import type { Game, Screen } from "../../src/sdk";

export const api = 2;
export const geometry = "cards";

const white = "#F5F8FC";
const ink = "#101A22";
const mint = "#95E6C1";

function EventCard({ game, screen }: { game: Game; screen: Screen }) {
  const { active, live, startLabel, feedCount } = game;
  const large = screen.width >= 1350;
  const fg = active ? ink : white;
  const tint = active ? ink : live ? mint : screen.accent;
  const time = startLabel ? (live ? "Started " : "") + startLabel : "Start time unknown";
  const status = live ? "LIVE" : startLabel ? "UPCOMING" : "EVENT";
  const action = !live ? "View details" : feedCount ? "Watch now" : "Hold for details";
  const feeds = feedCount === 0 ? "No feeds listed" : feedCount === 1 ? "1 feed" : feedCount + " feeds";
  const context = [game.competition, game.followed ? "Following" : ""].filter(Boolean).join("  ·  ");
  return (
    <View role="button" testID={game.id} onPress={game.watch} onLongPress={game.details}
      accessibilityLabel={[status, time, game.title, context, live ? feeds : "", action].filter(Boolean).join(", ")}
      ref={active ? node => node.reveal({ vertical: "nearest", animated: false }) : undefined}
      style={{ flex: 1, minWidth: 0, minHeight: large ? 216 : 160, borderRadius: 16,
        backgroundColor: active ? screen.accent : screen.panel, borderWidth: 3,
        borderColor: active ? white : screen.panel }}>
      <View testID={active ? "sports-focused-event" : undefined}
        style={{ padding: large ? 22 : 14, flexGrow: 1, gap: 8 }}>
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 9, alignItems: "center" }}>
          <View style={{ width: 9, height: 9, borderRadius: 5, borderColor: tint, borderWidth: 2,
            backgroundColor: live ? tint : "transparent" }} />
          <Text style={{ color: tint, fontSize: large ? 15 : 12, fontWeight: 800, letterSpacing: 1 }}>{status}</Text>
          <Text style={{ color: fg, fontSize: large ? 18 : 15, fontWeight: 600, flexShrink: 1 }}>{time}</Text>
        </View>
        <Text style={{ color: fg, fontSize: large ? 27 : 20, fontWeight: 800 }}>{game.title}</Text>
        {!!context && <Text style={{ color: fg, opacity: 0.82, fontSize: large ? 17 : 14 }}>{context}</Text>}
        <View style={{ flexGrow: 1 }} />
        <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between",
          flexWrap: "wrap", gap: 6, borderTopWidth: 1, borderColor: active ? screen.main : screen.background, paddingTop: 10 }}>
          <Text style={{ color: tint, fontSize: large ? 18 : 15, fontWeight: 800 }}>{action + "  ›"}</Text>
          {live && <Text style={{ color: fg, fontSize: large ? 17 : 14 }}>{feeds}</Text>}
        </View>
      </View>
    </View>
  );
}

export function render(screen: Screen) {
  const { games, width, height, columns, accent, panel, background } = screen;
  const compact = width < 620 || height < 500;
  const edge = compact ? 12 : Math.round(width * 0.032);
  const gap = compact ? 10 : 16;
  const live = games.filter(g => g.live);
  const ready = live.filter(g => g.feedCount > 0);
  const rows: Game[][] = [];
  for (const game of games) (rows[game.slotRow] ??= [])[game.slotCol] = game;

  return (
    <View testID="sports-desk" style={{ width, height, backgroundColor: background, paddingHorizontal: edge }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap, paddingVertical: compact ? 10 : 22 }}>
        <View role="button" testID="sports-corner-back" accessibilityLabel="Back" onPress={screen.back}
          style={{ minWidth: 70, minHeight: 44, backgroundColor: panel, borderRadius: 22, alignItems: "center", justifyContent: "center" }}>
          <Text style={{ color: accent, fontSize: 16, fontWeight: 700 }}>‹ Back</Text>
        </View>
        <Text role="header" style={{ color: white, fontSize: compact ? 23 : 34, fontWeight: 800, flexShrink: 1 }}>Watch planner</Text>
      </View>
      {!games.length ? (
        <View style={{ flex: 1, alignItems: "center", justifyContent: "center", gap: 10 }}>
          <Text style={{ color: white, fontWeight: 800, fontSize: 24 }}>No events listed</Text>
          <Text style={{ color: accent, fontSize: 16 }}>Check back for the next lineup.</Text>
        </View>
      ) : (
        <View style={{ flex: 1, minHeight: 0 }}>
          <View style={{ flexDirection: "row", gap: 12, alignItems: "center", marginBottom: gap }}>
            <Text style={{ color: mint, fontSize: compact ? 14 : 18, fontWeight: 700 }}>{live.length + " live"}</Text>
            <Text style={{ color: accent, fontSize: compact ? 14 : 18 }}>{ready.length + " with feeds"}</Text>
            <View style={{ flex: 1, height: 1, backgroundColor: screen.main }} />
            <Text style={{ color: white, fontSize: compact ? 14 : 18 }}>{games.length + " total"}</Text>
          </View>
          <Scroll style={{ flex: 1, minHeight: 0 }} contentStyle={{ gap, paddingBottom: gap }}>
            {rows.map(row => (
              <View style={{ flexDirection: "row", gap }}>
                {row.map(game => <EventCard game={game} screen={screen} />)}
                {Array.from({ length: columns - row.length }).map(() => <View style={{ flex: 1, minWidth: 0 }} />)}
              </View>
            ))}
          </Scroll>
          <Text style={{ color: accent, fontSize: compact ? 14 : 17, paddingVertical: compact ? 10 : 16 }}>
            {live.length ? "Wrong channel? Hold an event for details." : "Select an event for details."}
          </Text>
        </View>
      )}
    </View>
  );
}
