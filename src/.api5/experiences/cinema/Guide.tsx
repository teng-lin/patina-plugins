// Synthetic long list for Cinema's timeline. It keeps the player's contract:
// nine rows around one place, and commands that die with their frame.
import { computed, mount, signal, Text, View, platform } from "nsh";
import type { Guide } from "patina-sdk";
import { mountedGuide, sports, views } from "./Plugin";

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
  const none = signal(false);
  const ids = computed(() => none() ? [] : Array.from({ length: COUNT }, (_, i) => i).filter((i) => !few() || i % 10 === 5));
  const marathon = signal(false), halves = signal(false);
  const log = signal<readonly string[]>([]);
  let frames = 0, opening = false;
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
      const from = Math.floor(minute / long) * long, start = marathon() ? OPENED - 100 : from, end = marathon() ? OPENED + 40 : from + long;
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
      kind: "guide", compact: !home(), timeline: home(), rows, ...row, keys: keys() && !remote().active, time: halves() ? (Math.floor(minute / 60) % 12 || 12) + clock(minute).slice(-3) + (minute < 720 ? " AM" : " PM") : clock(minute),
      theme: { accent: "#ffeecc", background: "#000000", text: "#ffffff", muted: "#aaaaaa" },
      description: "", source: "", emptyMessage: none() ? "No favorite channels yet." : "", emptyAction: control, menu: control, groups: tv() ? { ...control, label: "Everything", run: did("groups", () => columns.set(true)) } : control,      now: { ...control, label: "Now", run: did("now", () => { if (tv()) cursor.set(OPENED); }) }, state: "ready", covered: covered(), columnsOpen: columns(), columnsWidth: 0,
      preview: tv() ? { x: 720, y: 27, width: 192, height: 108, playing: playing() >= 0, focused: false, open: did("player", () => {}),
          ...{ channel: playing() >= 0 ? "Station " + playing() : "" } }
        : { x: 0, y: 0, width: 0, height: 0, playing: false, focused: false },
      ...(tv() ? { controls: { active: !columns() && (home() || remote().active), entry: remote().entry, keys: remote().keys,
        leave: did("leave", stay), root: (at: boolean) => did("root", () => opening || remote.set({ ...remote(), root: at && remote().active }))() } } : {}),
      navigation: ["Search", "Live TV", "Settings"].map((label, n) => ({ label, icon: "", selected: n === 1, run: did("open " + label, () => {
        // The page takes a moment to cover the guide, and the player drops what is said meanwhile.
        if (tv()) { opening = true; queueMicrotask(() => queueMicrotask(() => { opening = false; covered.set(true); })); }
      }) })),
      destinationFocus: menu() || undefined,
      toggleLayout: did("page", () => { home.set(!home()); if (tv()) stay(); }),
      rowUp: at ? move(-1) : undefined, rowDown: at < count - 1 ? move(1) : undefined,
      rowsUp: at ? move(-9) : undefined, rowsDown: at < count - 1 ? move(9) : undefined,
      wheelRows: (steps: number) => move(steps)(),
      // A television's keys go to a programme's start, so a long one starts well before now.
      earlier: did("earlier", () => cursor.set(tv() && row ? minute + row.startOffsetMinutes - HALF : minute - HALF)),
      later: did("later", () => cursor.set(tv() && row ? minute + row.endOffsetMinutes : minute + HALF)),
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
    } else if (name === "l" && (none() || live() && !days())) send("l");
    else if (name === "b") { if (live()) columns.set(true); else cursor.set(OPENED); }
    else ({ u: () => wrap(-1), d: () => wrap(1), l: f.earlier, r: f.later, o: f.rows.find((row) => row.focused)?.select,
      m: f.rows.find((row) => row.focused)?.menu } as Record<string, (() => void) | undefined>)[name]?.();
  };
  const press: Record<string, () => void> = {
    // As after Right and Left: on the programme that is on, but hours before now.
    onair: () => { marathon.set(true); cursor.set(OPENED - 90); },
    halves: () => halves.set(!halves()),
    tv: () => { tv.set(true); keys.set(true); }, days: () => days.set(!days()),
    ...Object.fromEntries([..."udlrombx"].map((name) => ["k" + name, key(name)])),
    burst: () => { for (let i = 0; i < 20; i++) key("d")(); },
    keys: () => keys.set(true), down: () => read().rowDown?.(), up: () => read().rowUp?.(),
    wheel: () => read().wheelRows?.(1), fast: () => read().wheelRows?.(9), back: () => read().wheelRows?.(-9), later: () => read().later?.(), end: () => place.set(COUNT - 1), home: () => home.set(true),
    late: () => late.set(!late()), cover: () => covered.set(!covered()),
    menu: () => menu.set((menu() + 1) % 4),
    none: () => { place.set(0); none.set(!none()); },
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

// Cinema's other pages on a television, with the focus on each place that
// can have it, one at a time. They show that the page can draw the focus there, not
// that today's player moves it there.
const nowhere = () => {}, theme = { accent: "#a7d8ff", background: "#172331", text: "#ffffff", muted: "#b0b8c0" };
const control = (label: string, focused = false, run: (() => void) | undefined = nowhere) => ({ label, run, focused, selected: false, destructive: false });
const PAGES: Record<string, { places: number; draw: (at: number) => any }> = {
  movies: { places: 11, draw: (at) => views.movies({
    kind: "movies", page: "browse", theme, columns: 3, hasMore: true, offset: 60, total: 90,
    cards: [0, 1, 2, 3, 4, 5].map((i) => ({ title: "Film " + i, isSeries: false, focused: at === i, completed: false, select: nowhere })),
    tools: [control("Search", at === 6), control("Sort", at === 7)], source: control("All playlists", at === 8), category: control("Drama", at === 9),
    retry: control("Retry", at === 10), tabs: [], close: control("Back"), previousCategory: nowhere, nextCategory: nowhere, previousPage: nowhere, nextPage: nowhere,
    loadMore: control("Load more"), heroTitle: "Film", heroMetadata: "2021", status: "", searchVisible: false, loading: false, empty: false, emptyText: "", emptyAction: { ...control(""), run: undefined },
  } as any) },
  shows: { places: 5, draw: (at) => views.shows({
    kind: "shows", page: "detail", theme, title: "Generated Voyage", metadata: "2 seasons", plot: "A synthetic plot.", close: control("Back"),
    actions: [control("Play", at === 0), control("Trailer", at === 1)], status: "", statusKind: "", focusArea: "actions", completed: false,
    previousSeason: nowhere, nextSeason: nowhere, previousPage: nowhere, nextPage: nowhere,
    seasons: [control("Season 1", at === 2)],
    episodes: [3, 4].map((i) => ({ ...control("Episode " + i, at === i), select: nowhere, completed: false, positionSecs: null, durationSecs: 2700 })),
  } as any) },
  recordings: { places: 3, draw: (at) => views.recordings({
    kind: "recordings", theme, active: 0, offset: 30, total: 60, title: "Recordings", close: control("Back"), status: "", error: "", emptyMessage: "", requirements: "",
    focusedTitle: "", focusedStatus: "", returnToPlayer: control("Return to playback"), previousPage: nowhere, nextPage: nowhere, actions: [],
    items: [0, 1, 2].map((i) => ({ title: "Recording " + i, channelName: "Station " + i, statusKind: "done", statusLabel: "Recorded", dateLabel: "Today",
      timeSpan: "19:00–20:00", durationSecs: 3600, reason: "", focused: at === i, busy: false, playing: false, select: nowhere, options: nowhere })),
  } as any) },
  sports: { places: 6, draw: (at) => sports.render({
    width: 960, height: 520, columns: 2, accent: "#fff", main: "#fff", background: "#000", panel: "#000", back: nowhere,
    focus: at < 4 ? "cards" : at === 4 ? "watch" : "details",
    games: [0, 1, 2, 3].map((i) => ({ slotRow: Math.floor(i / 2), slotCol: i % 2, id: "game-" + i, title: "Team A" + i + " - Team B" + i, competition: "Synthetic League",
      active: i === (at < 4 ? at : 0), live: true, followed: false, feedCount: 2, startLabel: "19:00", watch: nowhere, details: nowhere })),
  } as any) },
};
function Page() {
  const name = signal(""), at = signal(0);
  return <View style={{ flex: 1 }}>
    <View style={{ flexDirection: "row", height: 1 }}>
      {Object.keys(PAGES).map((page) => <View testID={"page-" + page} style={{ width: 10 }} onPress={() => { name.set(page); at.set(0); }} />)}
      <View testID="page-tv" style={{ width: 10 }} onPress={() => { Object.defineProperty(platform, "idiom", { value: "tv", configurable: true }); }} />
      <View testID="page-next" style={{ width: 10 }} onPress={() => at.set(at() + 1)} />
      <Text testID="page-places">{"places " + (PAGES[name()]?.places ?? 0) + " " + platform.idiom}</Text>
    </View>
    <View style={{ flex: 1 }}>{() => PAGES[name()]?.draw(at()) ?? <Host />}</View>
  </View>;
}
mount(Page);
