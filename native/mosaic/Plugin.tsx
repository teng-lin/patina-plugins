import { computed, effect, reduceMotion, Scroll, Text, View } from "nsh";
import type { JSX, ViewRef } from "nsh";
import type { Game, Screen } from "../../src/sdk";

export const api = 2;
export const geometry = "rows";


type Tier = "hero" | "medium" | "small";
const TIERS: readonly Tier[] = ["hero", "medium", "small"];
/** Of the grid's six tracks, how many a card of each tier covers. */
const SPAN = { hero: 6, medium: 3, small: 2 } as const;

// Colors: everything is mixed from the four the host gives.

type Rgb = readonly [number, number, number];

function parse(color: string): Rgb | null {
  const hex = /^#([0-9a-f]{3,8})$/i.exec(color.trim())?.[1];
  if (!hex || hex.length === 5 || hex.length === 7) return null;
  const wide = hex.length < 6 ? [...hex].map((c) => c + c).join("") : hex;
  const at = (i: number) => parseInt(wide.slice(i, i + 2), 16);
  return [at(0), at(2), at(4)];
}

/** `amount` of `over` on `base`; `base` itself when either is not a hex color. */
function mix(base: string, over: string, amount: number): string {
  const a = parse(base);
  const b = parse(over);
  if (!a || !b) return base;
  const channel = (i: 0 | 1 | 2) =>
    Math.round(a[i] + (b[i] - a[i]) * amount).toString(16).padStart(2, "0");
  return `#${channel(0)}${channel(1)}${channel(2)}`;
}

/** Text that reads on `surface`. */
function ink(surface: string): string {
  const rgb = parse(surface);
  if (!rgb) return "#f5f8fa";
  const [r, g, b] = rgb.map((v) => {
    const c = v / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  }) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.18 ? "#10171b" : "#f5f8fa";
}

const softInk = (surface: string) => mix(surface, ink(surface), 0.84);

const clamp = (value: number, low: number, high: number) => Math.min(high, Math.max(low, value));

function feeds(count: number): string {
  if (count <= 0) return "No feeds yet";
  return count === 1 ? "1 feed" : `${count} feeds`;
}

/** Where the host put a game, as this grid draws it. */
function place(game: Game, stacked: boolean) {
  const { slotRow, slotCol } = game;
  const tier = TIERS[slotRow % 3] ?? "small";
  // The medium row's two columns are numbered 0 and 2.
  const nth = tier === "medium" ? (slotCol > 0 ? 1 : 0) : slotCol;
  if (stacked) {
    const order = slotRow;
    return { tier, row: order + 1, column: "1 / -1" };
  }
  return { tier, row: slotRow + 1, column: `${nth * SPAN[tier] + 1} / span ${SPAN[tier]}` };
}

function Card(props: { game: () => Game; screen: Screen; stacked: () => boolean; scale: () => number }): JSX.Element {
  const { game, screen, stacked, scale } = props;
  let node: ViewRef | undefined;
  let shown = false;

  const spot = computed(() => place(game(), stacked()));
  const tier = computed(() => spot().tier);
  const active = computed(() => game().active);
  // Changes only when focus arrives or the focused card is laid out elsewhere,
  // so a refresh of the games does not pull back a list the user scrolled.
  const focusedAt = computed(() => (active() ? `${spot().row}:${spot().column}` : ""));

  effect(() => {
    if (focusedAt()) node?.reveal({ vertical: "nearest", animated: shown && !reduceMotion() });
    shown = true;
  });

  const surface = computed(() => {
    const strength = { hero: 0.85, medium: 0.4, small: 0 }[tier()];
    const rest = mix(screen.panel, screen.main, strength);
    return active() ? mix(rest, screen.accent, 0.14) : rest;
  });

  const titleSize = () => {
    if (tier() === "hero") return Math.round(stacked() ? 28 : 40 * scale());
    return Math.round(tier() === "medium" ? (stacked() ? 22 : 25 * scale()) : 19 * Math.max(1, scale()));
  };
  const metaSize = () => Math.round((tier() === "hero" ? 17 : 15) * Math.max(1, scale()));
  const pad = () => Math.round((tier() === "hero" ? 26 : 18) * scale());
  const minHeight = () => {
    if (tier() === "hero") return Math.round(clamp(screen.height * 0.36, 190, 420));
    return Math.round(clamp(screen.height * (tier() === "medium" ? 0.25 : 0.21), stacked() ? 130 : 160, 290));
  };

  const spoken = () => {
    const g = game();
    return [g.title, g.competition, g.live ? "Live" : "", g.startLabel, feeds(g.feedCount), g.followed ? "Following" : ""]
      .filter(Boolean)
      .join(", ");
  };

  return (
    <View
      ref={(view: ViewRef) => { node = view; }}
      testID={game().id}
      role="button"
      accessibilityLabel={spoken()}
      accessibilityState={{ selected: active() }}
      onPress={() => game().watch()}
      onLongPress={() => game().details()}
      style={{
        gridRow: spot().row,
        gridColumn: spot().column,
        minWidth: 0,
        minHeight: minHeight(),
        padding: pad(),
        gap: Math.round(16 * scale()),
        justifyContent: "space-between",
        borderRadius: tier() === "hero" ? 18 : 12,
        // Always there, so focus moves nothing; inside the card, so the scroll view cannot clip it.
        borderWidth: 4,
        borderColor: active() ? screen.accent : surface(),
        backgroundColor: surface(),
        overflow: "hidden",
        cursor: "pointer",
        transitionProperty: "colors",
        transitionDuration: reduceMotion() ? 0 : 140,
      }}
      hoverStyle={{ borderColor: active() ? screen.accent : mix(surface(), screen.accent, 0.45) }}
      activeStyle={{ opacity: 0.85 }}
    >
      <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", columnGap: 10, rowGap: 6 }}>
        <If when={game().live}>
          <View style={{ backgroundColor: screen.accent, borderRadius: 6, paddingHorizontal: 9, paddingVertical: 3 }}>
            <Text style={{ color: ink(screen.accent), fontSize: metaSize() - 1, fontWeight: 700 }}>Live</Text>
          </View>
        </If>
        <Text style={{ color: ink(surface()), fontSize: metaSize(), fontWeight: 600, fontVariant: ["tabular-nums"], flexShrink: 1 }}>
          {game().startLabel}
        </Text>
      </View>

      <View style={{ gap: Math.round(8 * scale()), minWidth: 0 }}>
        <View testID={game().active ? "sports-focused-event" : undefined} style={{ minWidth: 0 }}>
          <Text
            style={{
              numberOfLines: tier() === "small" ? 4 : 3,
              color: ink(surface()),
              fontSize: titleSize(),
              lineHeight: Math.round(titleSize() * 1.18),
              fontWeight: 700,
              letterSpacing: tier() === "hero" ? -0.5 : 0,
              maxWidth: tier() === "hero" && !stacked() ? "82%" : "100%",
            }}
          >
            {game().title}
          </Text>
        </View>
        <Text style={{ numberOfLines: 2, color: softInk(surface()), fontSize: metaSize(), lineHeight: Math.round(metaSize() * 1.35) }}>
          {game().competition}
        </Text>
        <View style={{ flexDirection: "row", flexWrap: "wrap", columnGap: 14, rowGap: 4 }}>
          <Text style={{ color: softInk(surface()), fontSize: metaSize() }}>{feeds(game().feedCount)}</Text>
          <If when={game().followed}>
            <Text style={{ color: ink(surface()), fontSize: metaSize(), fontWeight: 600 }}>★ Following</Text>
          </If>
        </View>
      </View>
    </View>
  );
}

export function render(screen: Screen): JSX.Element {
  const stacked = computed(() => screen.columns === 1);
  const scale = computed(() => clamp(screen.width / 1200, 0.8, 1.5));
  const margin = () => (stacked() ? 14 : Math.round(28 * scale()));
  const gap = () => (stacked() ? 10 : Math.round(16 * scale()));

  return (
    <View
      testID="sports-mosaic"
      style={{ width: screen.width, height: screen.height, maxWidth: "100%", maxHeight: "100%", backgroundColor: screen.background }}
    >
      <View
        style={{ flexDirection: "row", alignItems: "center", gap: 16, paddingHorizontal: margin(), paddingVertical: stacked() ? 12 : 18 }}
      >
        <View
          testID="sports-corner-back"
          role="button"
          accessibilityLabel="Back"
          onPress={() => screen.back()}
          style={{
            minHeight: 44,
            justifyContent: "center",
            paddingHorizontal: 16,
            borderRadius: 10,
            backgroundColor: screen.panel,
            cursor: "pointer",
          }}
          hoverStyle={{ backgroundColor: mix(screen.panel, screen.accent, 0.18) }}
          focusVisibleStyle={{ outlineWidth: 3, outlineColor: screen.accent, outlineStyle: "solid" }}
          activeStyle={{ opacity: 0.8 }}
        >
          <Text style={{ color: ink(screen.panel), fontSize: 17, fontWeight: 600 }}>‹ Back</Text>
        </View>
        <Text
          role="header"
          accessibilityLevel={1}
          style={{ numberOfLines: 1, flex: 1, minWidth: 0, color: ink(screen.background), fontSize: stacked() ? 24 : Math.round(30 * scale()), fontWeight: 700 }}
        >
          Sports
        </Text>
      </View>

      <If
        when={screen.games.length > 0}
        else={
          <View style={{ flex: 1, alignItems: "center", justifyContent: "center", gap: 10, padding: 28 }}>
            <Text style={{ color: ink(screen.background), fontSize: 26, fontWeight: 700, textAlign: "center" }}>No games to show</Text>
            <Text style={{ color: softInk(screen.background), fontSize: 17, lineHeight: 24, textAlign: "center", maxWidth: 420 }}>
              Games appear here when your guide lists them.
            </Text>
          </View>
        }
      >
        <Scroll style={{ flex: 1, minHeight: 0 }}>
          <View
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(6, minmax(0, 1fr))",
              gap: gap(),
              paddingHorizontal: margin(),
              paddingBottom: margin(),
            }}
          >
            <Each of={screen.games} key={(game) => game.id}>
              {(game) => <Card game={game} screen={screen} stacked={stacked} scale={scale} />}
            </Each>
          </View>
        </Scroll>
      </If>
    </View>
  );
}
