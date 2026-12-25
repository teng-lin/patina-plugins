// Synthetic long list for Cinema's timeline. It keeps the player's contract:
// nine rows around one place, and commands that die with their frame.
import { computed, mount, signal, Text, View } from "nsh";
import type { Guide } from "patina-sdk";
import { guideNavigation, mountedGuide } from "./Plugin";

const COUNT = 60, HALF = 30;
const OPENED = new Date().getHours() * 60 + new Date().getMinutes();
const clock = (minute: number) =>
  String(Math.floor(minute / 60) % 24).padStart(2, "0") + ":" + String(minute % 60).padStart(2, "0");

function Host() {
  const place = signal(0);
  const cursor = signal(OPENED);
  const home = signal(false);
  const keys = signal(false);
  const late = signal(false);
  const menu = signal(0);
  const covered = signal(false);
  // Every tenth station, as a filter such as Favorites would leave.
  const few = signal(false);
  const ids = computed(() => Array.from({ length: COUNT }, (_, i) => i).filter((i) => !few() || i % 10 === 5));
  const log = signal<readonly string[]>([]);
  // Patina gives every channel, for a list that scrolls by itself. The rows of
  // the place it looks at arrive only with a frame of their own.
  const lists = signal(false);
  const held = signal<number | undefined>(undefined);
  const drawer = signal(false);
  const none = signal(false);
  // The station whose picture plays behind the page.
  const on = signal<number | undefined>(undefined);
  let frames = 0;
  const control = { label: "", focused: false, selected: false, destructive: false };
  const read = computed((): Guide => {
    const at = place(), stations = ids(), count = stations.length, minute = cursor(), mine = ++frames;
    // A command kept past its frame is a defect. The player would drop it.
    const did = (name: string, run: () => void) => () => {
      log.set([...log(), mine === frames ? name : "STALE " + name]);
      if (mine === frames) run();
    };
    const move = (steps: number) => did("rows " + steps, () => place.set(Math.max(0, Math.min(count - 1, at + steps))));
    const first = Math.max(0, Math.min(at - 4, count - 9));
    const draw = (index: number) => {
      const id = stations[index]!;
      // Every fourth station has half-hour programmes, the others an hour.
      const long = id % 4 === 1 || id % 4 === 3 ? HALF : 2 * HALF;
      // Every other one of those has them all day, so it needs more than two.
      const after = id % 4 === 3 ? HALF : 60;
      const start = Math.floor(minute / long) * long, end = start + long;
      const airings = id % 4 !== 3 ? undefined : Array.from({ length: 8 }, (_, n) => {
        const from = start + (n - 1) * HALF;
        return { title: "Half " + n, timeSpan: clock(from) + "–" + clock(from + HALF),
          startOffsetMinutes: from - minute, endOffsetMinutes: from + HALF - minute };
      });
      return {
        rowKey: "row-" + id, channel: "Station " + id, title: "Show " + id + " at " + clock(start),
        timeSpan: clock(start) + "–" + clock(end), state: "title", live: start <= OPENED && OPENED < end,
        focused: index === at, playing: on() === id,
        startOffsetMinutes: start - minute, endOffsetMinutes: end - minute,
        next: { title: "After " + id, timeSpan: clock(end) + "–" + clock(end + after),
          startOffsetMinutes: end - minute, endOffsetMinutes: end + after - minute },
        airings,
        select: did("TUNE " + id, () => {}), menu: did("menu " + id, () => {}),
      };
    };
    const rows = none() ? [] : stations.slice(first, first + 9).map((_, i) => draw(first + i));
    const looked = held();
    const from = Math.max(0, Math.min(looked ?? 0, count - 31));
    const placed = new Map(rows.map((row, i) => [first + i, row] as const));
    if (lists() && looked !== undefined) for (let i = from; i < Math.min(count, from + 31); i++)
      if (!placed.has(i)) placed.set(i, draw(i));
    const row = rows[at - first];
    return {
      kind: "guide", compact: !home(), timeline: home(), rows, ...row, keys: keys(), time: clock(minute),
      theme: { accent: "#ffeecc", background: "#000000", text: "#ffffff", muted: "#aaaaaa" },
      description: "Long enough for every line there is. ".repeat(12), source: "", emptyMessage: none() ? "No channels here" : "", emptyAction: control, menu: control, groups: control,
      now: { ...control, label: "Now", run: did("now", () => {}) }, state: "ready", covered: covered(), columnsOpen: drawer(), columnsWidth: 0,
      preview: { x: 0, y: 0, width: 0, height: 0, playing: on() !== undefined, focused: false,
        open: on() === undefined ? undefined : did("player", () => {}) },
      navigation: ["Search", "Live TV", "Settings"].map((label, n) => ({ label, icon: "", selected: n === 1, run: did("open " + label, () => {}) })),
      destinationFocus: menu() || undefined,
      // As in Patina, a menu over the guide takes the page switch away.
      toggleLayout: covered() ? undefined : did("page", () => home.set(!home())),
      rowUp: at ? move(-1) : undefined, rowDown: at < count - 1 ? move(1) : undefined,
      rowsUp: at ? move(-9) : undefined, rowsDown: at < count - 1 ? move(9) : undefined,
      wheelRows: (steps: number) => move(steps)(),
      // Only TV Guide has it, also under a menu.
      ...(lists() && !home() ? { list: { count, focus: at, at: (index: number) => placed.get(index),
        show: (index: number) => { log.set([...log(), "show " + index]); held.set(index); } } } : null),
      earlier: did("earlier", () => cursor.set(minute - HALF)), later: did("later", () => cursor.set(minute + HALF)),
    };
  });
  const press: Record<string, () => void> = {
    keys: () => keys.set(true), down: () => read().rowDown?.(), up: () => read().rowUp?.(),
    wheel: () => read().wheelRows?.(1), fast: () => read().wheelRows?.(9), back: () => read().wheelRows?.(-9), later: () => read().later?.(), end: () => place.set(COUNT - 1), home: () => home.set(true),
    late: () => late.set(!late()), cover: () => covered.set(!covered()),
    menu: () => menu.set((menu() + 1) % 4),
    list: () => lists.set(!lists()), drawer: () => drawer.set(!drawer()), middle: () => place.set(30), none: () => none.set(!none()), play: () => on.set(ids()[place()]),
    few: () => { place.set(0); few.set(!few()); },
  };
  return <View style={{ flex: 1 }}>
    {/* One point tall, so the guide has the window it believes it has. */}
    <View style={{ flexDirection: "row", height: 1 }}>
      {Object.entries(press).map(([name, run]) => <View testID={"do-" + name} style={{ width: 12 }} onPress={run} />)}
      <Text testID="keys-along">{guideNavigation ?? "rows"}</Text>
      <Text testID="place">{"at " + place()}</Text>
      <Text testID="log">{"log:" + log().join("|")}</Text>
    </View>
    {/* "late" presses come after the finger is gone, as Android's do: no touch begins with them. */}
    <View style={{ flex: 1 }} onTouchStartCapture={late() ? (e) => e.stopPropagation() : undefined}>{mountedGuide(read)}</View>
  </View>;
}
mount(Host);
