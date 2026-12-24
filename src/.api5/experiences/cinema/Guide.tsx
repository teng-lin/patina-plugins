// Synthetic long list for Cinema's timeline. It keeps the player's contract:
// nine rows around one place, and commands that die with their frame.
import { computed, mount, signal, Text, View } from "nsh";
import type { Guide } from "patina-sdk";
import { mountedGuide } from "./Plugin";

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
  // A television. The rules are the player's (guide_actions.rs and back.rs).
  const tv = signal(false), playing = signal(-1), columns = signal(false), days = signal(false), left = signal(false);
  const remote = signal({ active: false, entry: 0, keys: "", root: false });
  const send = (key: string) => {
    const now = remote(), next = now.active ? now : { active: true, entry: now.entry + 1, keys: "", root: false };
    remote.set({ ...next, keys: next.keys + key, root: next.root && "ud".includes(key) });
  };
  const stay = () => remote.set({ ...remote(), active: false, root: false });
  const menu = signal(0);
  const covered = signal(false);
  // Every tenth station, as a filter such as Favorites would leave.
  const few = signal(false);
  const ids = computed(() => Array.from({ length: COUNT }, (_, i) => i).filter((i) => !few() || i % 10 === 5));
  const log = signal<readonly string[]>([]);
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
    const rows = stations.slice(first, first + 9).map((id, i) => {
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
        focused: first + i === at, playing: tv() && id === playing(),
        startOffsetMinutes: start - minute, endOffsetMinutes: end - minute,
        next: { title: "After " + id, timeSpan: clock(end) + "–" + clock(end + after),
          startOffsetMinutes: end - minute, endOffsetMinutes: end + after - minute },
        airings,
        select: did("TUNE " + id, () => { if (tv()) playing.set(id); }), menu: did("menu " + id, () => {}),
      };
    });
    const row = rows[at - first];
    return {
      kind: "guide", compact: !home(), timeline: home(), rows, ...row, keys: keys() && !remote().active, time: clock(minute),
      theme: { accent: "#ffeecc", background: "#000000", text: "#ffffff", muted: "#aaaaaa" },
      description: "", source: "", emptyMessage: "", emptyAction: control, menu: control, groups: tv() ? { ...control, label: "Everything", run: did("groups", () => columns.set(true)) } : control,      now: { ...control, label: "Now", run: did("now", () => {}) }, state: "ready", covered: covered(), columnsOpen: columns(), columnsWidth: 0,
      preview: tv() ? { x: 720, y: 27, width: 192, height: 108, playing: playing() >= 0, focused: false, open: did("player", () => {}) }
        : { x: 0, y: 0, width: 0, height: 0, playing: false, focused: false },
      ...(tv() ? { controls: { active: !columns() && (home() || remote().active), entry: remote().entry, keys: remote().keys,
        leave: did("leave", stay), root: (at: boolean) => did("root", () => remote.set({ ...remote(), root: at && remote().active }))() } } : {}),
      navigation: ["Search", "Live TV", "Settings"].map((label, n) => ({ label, icon: "", selected: n === 1, run: did("open " + label, () => {}) })),
      destinationFocus: menu() || undefined,
      toggleLayout: did("page", () => { home.set(!home()); if (tv()) stay(); }),
      rowUp: at ? move(-1) : undefined, rowDown: at < count - 1 ? move(1) : undefined,
      rowsUp: at ? move(-9) : undefined, rowsDown: at < count - 1 ? move(9) : undefined,
      wheelRows: (steps: number) => move(steps)(),
      earlier: did("earlier", () => cursor.set(minute - HALF)), later: did("later", () => cursor.set(minute + HALF)),
    };
  });
  const live = () => !!read().rows.find((row) => row.focused)?.live;
  const wrap = (by: number) => place.set((place() + by + ids().length) % ids().length);
  const key = (name: string) => () => {
    const f = read(), here = home() || remote().active;
    if (columns()) {
      if (name === "l" || (name === "b" && !home())) { columns.set(false); send("g"); }
      if (name === "b" && home()) columns.set(false);
      if (name === "o" || name === "r") { columns.set(false); if (home()) send("c"); else stay(); }
    } else if (here) {
      if (name === "b" && remote().root) left.set(true); else send(name);
    } else if (name === "l" && live() && !days()) send("l");
    else if (name === "b") { if (live()) columns.set(true); else cursor.set(OPENED); }
    else ({ u: () => wrap(-1), d: () => wrap(1), l: f.earlier, r: f.later, o: f.rows.find((row) => row.focused)?.select,
      m: f.rows.find((row) => row.focused)?.menu } as Record<string, (() => void) | undefined>)[name]?.();
  };
  const press: Record<string, () => void> = {
    tv: () => { tv.set(true); keys.set(true); }, days: () => days.set(!days()),
    ...Object.fromEntries([..."udlrombx"].map((name) => ["k" + name, key(name)])),
    burst: () => { for (let i = 0; i < 20; i++) key("d")(); },
    keys: () => keys.set(true), down: () => read().rowDown?.(), up: () => read().rowUp?.(),
    wheel: () => read().wheelRows?.(1), fast: () => read().wheelRows?.(9), back: () => read().wheelRows?.(-9), later: () => read().later?.(), end: () => place.set(COUNT - 1), home: () => home.set(true),
    late: () => late.set(!late()), cover: () => covered.set(!covered()),
    menu: () => menu.set((menu() + 1) % 4),
    few: () => { place.set(0); few.set(!few()); },
  };
  return <View style={{ flex: 1 }}>
    {/* One point tall, so the guide has the window it believes it has. */}
    <View style={{ flexDirection: "row", height: 1 }}>
      {Object.entries(press).map(([name, run]) => <View testID={"do-" + name} style={{ width: 10 }} onPress={run} />)}
      <Text testID="left">{left() ? "gone" : "inside"}</Text>
      <Text testID="place">{"at " + place()}</Text>
      <Text testID="log">{"log:" + log().join("|")}</Text>
    </View>
    {/* "late" presses come after the finger is gone, as Android's do: no touch begins with them. */}
    <View style={{ flex: 1 }} onTouchStartCapture={late() ? (e) => e.stopPropagation() : undefined}>{mountedGuide(read)}</View>
  </View>;
}
mount(Host);
