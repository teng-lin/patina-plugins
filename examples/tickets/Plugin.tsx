import { View, Text, Scroll } from "nsh";
import type { Screen } from "../../src/sdk";

export const api = 2;
export const geometry = "cards";

const paper = "#f3f6f8";
const bars = [2, 1, 3, 1, 1, 2, 4, 1, 2, 1, 3, 2];

export function render(screen: Screen) {
  const { games, width, height, background, main, panel, accent } = screen;
  const columns = Math.max(1, screen.columns);
  const compact = width < 580 || height < 480;
  const edge = compact ? 12 : Math.min(48, Math.round(width * 0.03));
  const gap = compact ? 10 : 16;
  const ticketWidth = (width - edge * 2 - (columns - 1) * gap) / columns;
  const narrow = ticketWidth < 320;
  const wide = ticketWidth >= 540;
  const inset = narrow ? 12 : wide ? 24 : 18;
  const liveCount = games.filter(game => game.live).length;

  return (
    <View testID="sports-desk" style={{ width, height, backgroundColor: background, paddingHorizontal: edge }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap, paddingVertical: compact ? 12 : 24 }}>
        <View testID="sports-corner-back" role="button" onPress={screen.back}
          style={{ backgroundColor: panel, borderRadius: 22, paddingHorizontal: 16, height: 44, justifyContent: "center" }}>
          <Text style={{ color: accent, fontWeight: 700, fontSize: 16 }}>‹ Back</Text>
        </View>
        <Text style={{ flex: 1, color: paper, fontSize: compact ? 25 : 40, fontWeight: 900, letterSpacing: -1 }}>
          Matchday
        </Text>
        {width >= 380 && games.length > 0 && (
          <Text style={{ color: accent, fontSize: 13, fontWeight: 800, letterSpacing: 1 }}>
            {liveCount + " LIVE"}
          </Text>
        )}
      </View>
      {games.length === 0 ? (
        <View style={{ flex: 1, alignItems: "center", justifyContent: "center", gap: 12 }}>
          <View style={{ width: 44, height: 4, backgroundColor: accent }} />
          <Text style={{ color: paper, fontWeight: 700, fontSize: 24 }}>No games scheduled</Text>
          <Text style={{ color: accent, fontSize: 16 }}>Check back for upcoming games.</Text>
        </View>
      ) : (
        <Scroll style={{ flex: 1, minHeight: 0 }}>
          <View style={{ display: "grid", gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))`, gap, paddingBottom: edge }}>
            {games.map((game, index) => {
              const ink = game.active ? background : paper;
              const secondary = game.active ? background : accent;
              const fill = game.active ? accent : panel;
              const stub = game.active ? background : main;
              const feeds = game.feedCount === 1 ? "1 feed" : game.feedCount + " feeds";
              return (
                <View testID={game.id} role="button"
                  onPress={game.watch} onLongPress={game.details}
                  ref={game.active ? node => node.reveal({ vertical: "nearest", animated: false }) : undefined}
                  style={{ minWidth: 0, flexDirection: wide ? "row" : "column",
                    backgroundColor: fill, borderRadius: 14, overflow: "hidden" }}>
                  <View testID={game.active ? "sports-focused-event" : undefined}
                    style={{ flexGrow: 1, flexShrink: 1, minWidth: 0, padding: inset, gap: 10 }}>
                    <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                      <Text style={{ flex: 1, color: secondary, fontSize: 13, fontWeight: 700, letterSpacing: 0.6 }}>
                        {game.competition}
                      </Text>
                      {game.followed && <Text style={{ color: ink, fontSize: 18 }}>★</Text>}
                    </View>
                    <Text style={{ color: ink, fontSize: narrow ? 20 : wide ? 30 : 24, fontWeight: 800 }}>
                      {game.title}
                    </Text>
                    <View style={{ flexDirection: "row", alignItems: "center", gap: 10, marginTop: "auto" }}>
                      {game.live && (
                        <View style={{ backgroundColor: ink, paddingHorizontal: 7, paddingVertical: 3, borderRadius: 4 }}>
                          <Text style={{ color: fill, fontSize: 12, fontWeight: 900, letterSpacing: 1 }}>LIVE</Text>
                        </View>
                      )}
                      <Text style={{ color: ink, fontSize: 15, fontWeight: 600, flexShrink: 1 }}>{game.startLabel}</Text>
                    </View>
                  </View>
                  <View style={{ flexDirection: wide ? "column" : "row", alignItems: "center",
                    justifyContent: "space-between", gap: 6, backgroundColor: stub,
                    width: wide ? 122 : "100%", paddingHorizontal: inset, paddingVertical: wide ? 20 : 12 }}>
                    <Text style={{ color: paper, fontWeight: 800, fontSize: 13, letterSpacing: 1 }}>
                      {"№ " + String(index + 1).padStart(3, "0")}
                    </Text>
                    {ticketWidth >= 240 && (
                      <View style={{ flexDirection: "row", gap: 2 }}>
                        {bars.map(size => (
                          <View style={{ width: size, height: wide ? 32 : 16, backgroundColor: paper }} />
                        ))}
                      </View>
                    )}
                    <Text style={{ color: paper, fontSize: 14, fontWeight: 600 }}>{feeds}</Text>
                  </View>
                </View>
              );
            })}
          </View>
        </Scroll>
      )}
    </View>
  );
}
