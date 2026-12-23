import { Scroll, Text, View } from "nsh";
import type { Game, Screen } from "../../src/sdk";

export const api = 2;
// One column keeps the remote simple: Up and Down visit every game in the host's order.
export const geometry = "list";

const paper = "#F4F8FA";
const ink = "#0B1014";

type Layout = { wide: boolean; phone: boolean; short: boolean; edge: number; scale: number };
type Reveal = (id: string) => void;

function layoutFor({ width, height }: Screen): Layout {
  const phone = width < 600, short = height < 500;
  return { wide: width >= 1000 && !short, phone, short, edge: phone ? 14 : width < 1000 ? 28 : 40, scale: width >= 1800 ? 1.3 : 1 };
}

const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
const time = (game: Game) => game.startLabel || "Time unknown";

/** What the SDK really says about watching. Feeds are only counted while a game is live. */
function feeds(game: Game): string {
  if (!game.live) return "Feeds listed once live";
  return game.feedCount > 0 ? count(game.feedCount, "feed", "feeds") : "No feed available";
}

function GameRow(props: { game: Game; screen: Screen; layout: Layout; keep: (node: Node) => void }) {
  const { game, screen, layout, keep } = props;
  const { phone, scale } = layout;
  const mine = game.followed;
  const hot = mine && game.live; // The one thing a fan must not miss.
  const railInk = hot ? ink : paper;
  return (
    <View
      testID={game.id}
      role="button"
      accessibilityLabel={[game.title, mine ? "Following" : "", game.live ? "Live" : "Not live", game.competition, time(game), feeds(game)].filter(Boolean).join(", ")}
      onPress={game.watch}
      onLongPress={game.details}
      ref={node => keep(node)}
      style={{ borderRadius: 14, borderWidth: 3, overflow: "hidden",
        borderColor: game.active ? screen.accent : "transparent", backgroundColor: game.active ? screen.main : screen.panel }}
    >
      <View testID={game.active ? "sports-focused-event" : undefined} style={{ flexDirection: "row", minHeight: (mine ? 96 : 68) * scale }}>
        <View style={{ width: (phone ? 98 : 116) * scale, flexShrink: 0, justifyContent: "center", gap: 3, paddingHorizontal: phone ? 10 : 16, paddingVertical: 10,
          backgroundColor: hot ? screen.accent : "transparent" }}>
          {game.live && <Text style={{ color: hot ? ink : screen.accent, fontSize: (hot ? 20 : 15) * scale, fontWeight: 800 }}>LIVE</Text>}
          <Text style={{ color: railInk, fontSize: (game.live || !game.startLabel ? 14 : phone ? 16 : 17) * scale, fontWeight: 600, fontVariant: ["tabular-nums"] }}>{time(game)}</Text>
        </View>
        <View style={{ flex: 1, minWidth: 0, justifyContent: "center", gap: 4, paddingVertical: 12, paddingLeft: 14, paddingRight: 14 }}>
          {mine && <Text style={{ color: screen.accent, fontSize: 14 * scale, fontWeight: 700 }}>Following</Text>}
          <Text style={{ color: paper, fontSize: (mine ? (phone ? 20 : 24) : 17) * scale, fontWeight: mine ? 700 : 600 }}>{game.title}</Text>
          {game.competition !== "" && <Text style={{ color: paper, opacity: 0.8, fontSize: 14 * scale }}>{game.competition}</Text>}
          {phone && <Text style={{ color: paper, opacity: 0.8, fontSize: 14 }}>{feeds(game)}</Text>}
        </View>
        {!phone && (
          <View style={{ width: 176 * scale, flexShrink: 0, justifyContent: "center", paddingRight: 18 }}>
            <Text style={{ color: paper, opacity: game.live ? 1 : 0.75, fontSize: 14 * scale, fontWeight: game.live ? 600 : 400, textAlign: "right" }}>{feeds(game)}</Text>
          </View>
        )}
      </View>
    </View>
  );
}

/** A pointer shortcut: it scrolls to the game's own row. It never plays, and the remote doesn't stop here. */
function Pointer(props: { game: Game; screen: Screen; layout: Layout; reveal: Reveal }) {
  const { game, screen, layout: { scale }, reveal } = props;
  return (
    <View role="button" accessibilityLabel={`Show ${game.title} in the list`} onPress={() => reveal(game.id)}
      style={{ minHeight: 44, justifyContent: "center", gap: 2, paddingVertical: 8 }}>
      <Text style={{ color: paper, fontSize: 17 * scale, fontWeight: 600 }}>{game.title}</Text>
      <Text style={{ color: game.live ? screen.accent : paper, opacity: game.live ? 1 : 0.8, fontSize: 14 * scale }}>
        {game.live ? `Live, ${feeds(game).toLowerCase()}` : time(game)}
      </Text>
    </View>
  );
}

/** Followed games, live ones first. The list itself has to stay in the host's order. */
function Following(props: { title: string; games: Game[]; limit: number; screen: Screen; layout: Layout; reveal: Reveal }) {
  const { title, games, limit, screen, layout, reveal } = props;
  const sorted = [...games.filter(game => game.live), ...games.filter(game => !game.live)];
  const more = sorted.length - limit;
  return (
    <View style={{ gap: 4 }}>
      <Text role="header" style={{ color: paper, fontSize: (layout.wide ? 20 : 16) * layout.scale, fontWeight: 700 }}>{title}</Text>
      {sorted.slice(0, limit).map(game => <Pointer game={game} screen={screen} layout={layout} reveal={reveal} />)}
      {more > 0 && <Text style={{ color: paper, opacity: 0.8, fontSize: 14 * layout.scale }}>{`and ${more} more in the list`}</Text>}
    </View>
  );
}

type Node = { reveal: (to: { vertical: "nearest" | "center"; animated: boolean }) => void };

export function render(screen: Screen) {
  const { games, width, height, accent } = screen;
  const layout = layoutFor(screen);
  const { wide, phone, short, edge, scale } = layout;
  const followed = games.filter(game => game.followed);
  const followedLive = followed.filter(game => game.live).length;
  // Stacked, the first two rows are already in sight, so only point at followed games below them.
  const below = games.filter((game, i) => game.followed && i > 1);

  const nodes = new Map<string, Node>();
  const reveal: Reveal = id => nodes.get(id)?.reveal({ vertical: "center", animated: true });
  const keep = (game: Game) => (node: Node) => {
    nodes.set(game.id, node);
    if (game.active) node.reveal({ vertical: "nearest", animated: false });
  };

  const summary = followedLive ? `${count(followedLive, "followed game is", "followed games are")} live`
    : followed.length ? "No followed game is live"
    : `${count(games.length, "game", "games")}, none followed`;

  return (
    <View testID="sports-centre" style={{ width, height, backgroundColor: screen.background, paddingHorizontal: edge }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: phone ? 12 : 20, paddingVertical: phone || short ? 10 : 20 * scale }}>
        <View testID="sports-corner-back" role="button" accessibilityLabel="Back" onPress={screen.back}
          style={{ minHeight: 44 * scale, minWidth: 72 * scale, alignItems: "center", justifyContent: "center", borderRadius: 14, backgroundColor: screen.panel }}>
          <Text style={{ color: paper, fontSize: 16 * scale, fontWeight: 600 }}>Back</Text>
        </View>
        <View style={{ flex: 1, minWidth: 0, flexDirection: phone ? "column" : "row", alignItems: phone ? "flex-start" : "center", justifyContent: "space-between", gap: phone ? 0 : 20 }}>
          <Text role="header" style={{ color: paper, fontSize: (phone || short ? 22 : 30) * scale, fontWeight: 800 }}>Sports</Text>
          {games.length > 0 && <Text style={{ color: followedLive ? accent : paper, fontSize: (phone ? 14 : 17) * scale, fontWeight: 600, flexShrink: 1 }}>{summary}</Text>}
        </View>
      </View>
      {games.length === 0 ? (
        <View style={{ flex: 1, alignItems: "center", justifyContent: "center", gap: 8, paddingBottom: 40 }}>
          <Text style={{ color: paper, fontSize: 22 * scale, fontWeight: 700, textAlign: "center" }}>No games right now</Text>
          <Text style={{ color: paper, opacity: 0.8, fontSize: 16 * scale, textAlign: "center" }}>Games you follow will stand out here.</Text>
        </View>
      ) : (
        <View style={{ flex: 1, minHeight: 0, flexDirection: "row", gap: 40 * scale }}>
          {wide && followed.length > 0 && (
            <View style={{ width: 280 * scale, flexShrink: 0, overflow: "hidden", paddingTop: 6 }}>
              <Following title="Following" games={followed} limit={Math.max(1, Math.min(6, Math.floor((height - 200) / (110 * scale))))} screen={screen} layout={layout} reveal={reveal} />
            </View>
          )}
          <Scroll style={{ flex: 1, minWidth: 0, minHeight: 0 }} contentStyle={{ gap: 10, paddingBottom: edge }}>
            {!wide && below.length > 0 && (
              <View style={{ paddingHorizontal: 4, paddingBottom: 6 }}>
                <Following title="Following, further down" games={below} limit={2} screen={screen} layout={layout} reveal={reveal} />
              </View>
            )}
            {games.map(game => <GameRow game={game} screen={screen} layout={layout} keep={keep(game)} />)}
          </Scroll>
        </View>
      )}
    </View>
  );
}
