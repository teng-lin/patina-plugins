import { Scroll, Text, View } from "nsh";
import type { Game, Screen } from "./sdk";

export const api = 2;
export const geometry = "rows";

const paper = "#F4F8FA";
const ink = "#0B1014";

function Tile(props: { game: Game; screen: Screen; lead: boolean }) {
  const { game, screen, lead } = props;
  const note = [game.startLabel, game.feedCount > 1 ? game.feedCount + " feeds" : "", game.followed ? "Following" : ""].filter(Boolean).join(" · ");
  return (
    <View
      testID={game.id}
      role="button"
      accessibilityLabel={[game.title, game.competition, game.live ? "Live" : "", note].filter(Boolean).join(", ")}
      onPress={game.watch}
      onLongPress={game.details}
      // The host marks the active game but doesn't scroll to it.
      ref={game.active ? node => node.reveal({ vertical: "nearest", animated: false }) : undefined}
      style={{ flex: 1, minHeight: lead ? 150 : 104, borderRadius: 14, borderWidth: 3, overflow: "hidden",
        borderColor: game.active ? screen.accent : "transparent", backgroundColor: game.active ? screen.main : screen.panel }}
    >
      <View testID={game.active ? "sports-focused-event" : undefined} style={{ flex: 1, padding: lead ? 20 : 14, gap: 8, justifyContent: "flex-end" }}>
        <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 8 }}>
          {game.live && (
            <View style={{ backgroundColor: screen.accent, borderRadius: 4, paddingHorizontal: 7, paddingVertical: 2 }}>
              <Text style={{ color: ink, fontSize: 12, fontWeight: 800 }}>LIVE</Text>
            </View>
          )}
          <Text style={{ color: paper, opacity: 0.8, fontSize: 13, flexShrink: 1 }}>{game.competition}</Text>
        </View>
        <Text style={{ color: paper, fontSize: lead ? 28 : 18, fontWeight: 700 }}>{game.title}</Text>
        <Text style={{ color: paper, opacity: 0.8, fontSize: 14 }}>{note}</Text>
      </View>
    </View>
  );
}

export function render(screen: Screen) {
  const { games, width, height, columns } = screen;
  const phone = width < 600; // The host gives "rows" a single column here.
  const edge = phone ? 12 : 28;
  const rows: Game[][] = [];
  for (const game of games) (rows[game.slotRow] ??= []).push(game);

  // Each game stretches to the next one in its row, so skipped columns are filled.
  // A row that skips column 0 keeps that space empty.
  const line = (row: Game[]) => (
    <View style={{ flexDirection: "row", gap: 12 }}>
      {row[0]!.slotCol > 0 && <View style={{ flexGrow: row[0]!.slotCol, flexBasis: 0 }} />}
      {row.map((game, i) => {
        const span = (row[i + 1]?.slotCol ?? columns) - game.slotCol;
        return (
          <View style={{ flexGrow: span, flexBasis: 0, minWidth: 0 }}>
            <Tile game={game} screen={screen} lead={span === columns && columns > 1} />
          </View>
        );
      })}
    </View>
  );

  return (
    <View testID="sports-mosaic" style={{ width, height, backgroundColor: screen.background, paddingHorizontal: edge }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 16, paddingVertical: phone ? 10 : 20 }}>
        <View testID="sports-corner-back" role="button" accessibilityLabel="Back" onPress={screen.back}
          style={{ minHeight: 44, minWidth: 72, alignItems: "center", justifyContent: "center", borderRadius: 22, backgroundColor: screen.panel }}>
          <Text style={{ color: paper, fontSize: 16, fontWeight: 600 }}>Back</Text>
        </View>
        <Text role="header" style={{ color: paper, fontSize: phone ? 24 : 32, fontWeight: 800 }}>Sports</Text>
      </View>
      {games.length === 0 ? (
        <View style={{ flex: 1, alignItems: "center", justifyContent: "center" }}>
          <Text style={{ color: paper, fontSize: 20 }}>No games right now</Text>
        </View>
      ) : (
        <Scroll style={{ flex: 1, minHeight: 0 }} contentStyle={{ gap: 12, paddingBottom: edge }}>
          {rows.map(line)}
        </Scroll>
      )}
    </View>
  );
}
