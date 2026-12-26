// A synthetic host with a long lineup. It windows its rows around the focus
// and steps time as Patina does, and draws a stand-in for the video plane under
// the design. Generated names only. Nothing here tunes.
import { computed, mount, signal, Text, View, type GestureResponderEvent, windowSize } from "nsh";
import type { Browse, Command, Control, Detail, Guide, Recordings } from "patina-sdk";
import * as Plugin from "./Plugin";

const TOTAL = 60;
const PAGE = 9;
// Patina's rule for a guide that asks to be filled.
const pageRows = () => (Plugin as { guideRows?: string }).guideRows === "fill"
  ? Math.max(PAGE, Math.min(32, Math.ceil(windowSize().height / 56))) : PAGE;
const NAMES = ["Amber", "Birch", "Cobalt", "Dune", "Ember", "Fjord", "Grove", "Haven", "Islet", "Juniper"];
const SHOWS = ["Harbor Report", "Night Match", "Garden Hour", "The Crossing", "Late Bulletin", "Quiet Rivers"];
// Every section Patina's panel can hold, in its order.
const RAIL = ["Search", "Live TV", "Sports hub", "Continue watching", "Recently added", "Movies", "Shows", "Recordings", "Settings"];
const icon = "data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 20 20'><circle cx='10' cy='10' r='7'/></svg>";
const theme = { accent: "#a7d8ff", background: "#172331", text: "#ffffff", muted: "#b0b8c0" };

const focus = signal(20);
const cursor = signal(19 * 60 + 10);
const page = signal<"home" | "guide" | "movies" | "posters" | "movie" | "recordings">("guide");
const playing = signal(true);
const keys = signal(false);
const covered = signal(false);
const corner = signal(true);
const paint = signal(0);
const rail = signal(0);
const hub = signal(false);
// Patina gives every channel, for a list that scrolls by itself.
const lists = signal(false);
const held = signal(0);
const journal = signal<readonly string[]>([]);
const note = (text: string) => journal.set([...journal(), text]);
const control = (label: string, run?: Command, more: Partial<Control> = {}): Control =>
  ({ label, run, focused: false, selected: false, destructive: false, ...more });
const clock = (minute: number) => {
  const m = ((minute % 1440) + 1440) % 1440;
  return String(Math.floor(m / 60)).padStart(2, "0") + ":" + String(m % 60).padStart(2, "0");
};

// Each channel runs back-to-back programmes of its own length.
function airing(channel: number, minute: number) {
  const length = [30, 45, 60, 90][channel % 4];
  const n = Math.floor(minute / length);
  const start = n * length;
  return { title: SHOWS[(channel + n) % SHOWS.length] + " " + (n % 10), start, end: start + length };
}

// The header geometry Patina gives a guide with a preview.
function previewRect() {
  const { width, height } = windowSize();
  if (!corner()) return { x: 0, y: 0, width, height };
  if (width < 600) {
    const w = Math.round(width * 0.42);
    return { x: 12, y: 12, width: w, height: Math.round(w * 9 / 16) };
  }
  const h = Math.min(Math.round(height * 0.33) - 24, Math.round(width * 0.32 * 9 / 16));
  return { x: 12, y: 12, width: Math.round(h * 16 / 9), height: h };
}

let latest: object | undefined;
const read = computed((): Guide => {
  paint();
  const at = focus(), now = cursor(), hidden = covered();
  const mine = {};
  latest = mine;
  // As in Patina, a command works only while its own frame is the current one.
  const offer = (name: string, run: () => void): Command | undefined => hidden ? undefined : () => {
    if (latest !== mine) return note("STALE " + name);
    note(name);
    run();
  };
  const move = (steps: number) => focus.set(Math.max(0, Math.min(TOTAL - 1, at + steps)));
  const size = pageRows();
  const first = Math.min(Math.max(0, at - Math.floor(size / 2)), TOTAL - size);
  const row = (id: number) => {
    const on = airing(id, now), next = airing(id, on.end);
    const span = (p: typeof on) => clock(p.start) + "–" + clock(p.end);
    const airings = [];
    for (let p = airing(id, now - 30); p.start < now + 180; p = airing(id, p.end))
      airings.push({ title: p.title, timeSpan: span(p), startOffsetMinutes: p.start - now, endOffsetMinutes: p.end - now });
    return {
      rowKey: "k" + id, channel: NAMES[id % 10] + " " + id, title: on.title, timeSpan: span(on), state: "title",
      live: true, focused: id === at, playing: playing() && id === 20,
      startOffsetMinutes: on.start - now, endOffsetMinutes: on.end - now,
      next: { title: next.title, timeSpan: span(next), startOffsetMinutes: next.start - now, endOffsetMinutes: next.end - now },
      airings,
      select: offer("select " + id, () => {}), menu: offer("menu " + id, () => {}),
    };
  };
  const rows = Array.from({ length: size }, (_, i) => row(first + i));
  // As in Patina, rows arrive only with a frame of their own.
  const from = Math.min(held(), TOTAL - 31);
  const window = new Map(lists() ? Array.from({ length: 31 }, (_, i) => [from + i, row(from + i)] as const) : []);
  const focused = rows.find(row => row.focused)!;
  const home = page() === "home";
  return {
    kind: "guide", theme, compact: !home, timeline: !home, rows, keys: keys(), time: clock(now),
    channel: focused.channel, title: focused.title, timeSpan: focused.timeSpan, next: focused.next,
    description: "Generated description of the focused programme.", source: "", state: "ready",
    emptyMessage: "", emptyAction: control(""), menu: control("Options", offer("menu", () => {})),
    now: control("Now", offer("now", () => cursor.set(19 * 60 + 10))),
    groups: control("Generated channels", offer("groups", () => {})),
    covered: hidden, columnsOpen: false, columnsWidth: 0,
    navigation: hidden ? undefined : RAIL.map((label, n) => ({ label, icon, selected: n === 1, bottom: label === "Settings", run: offer("open " + label, () => {})! })),
    destinationFocus: rail() || undefined,
    favorites: home ? control("Favorites", offer("favorites", () => {})) : undefined,
    addPlaylist: home ? control("Add playlist", offer("add", () => {})) : undefined,
    switchPage: offer(home ? "guide" : "home", () => page.set(home ? "guide" : "home")),
    home: offer("home", () => page.set("home")),
    preview: { ...previewRect(), playing: playing(), focused: false, open: playing() ? offer("player", () => {}) : undefined },
    rowUp: at > 0 ? offer("rows -1", () => move(-1)) : undefined,
    rowDown: at < TOTAL - 1 ? offer("rows 1", () => move(1)) : undefined,
    wheelRows: hidden ? undefined : (steps: number) => offer("rows " + steps, () => move(steps))?.(),
    rowsUp: at > 0 ? offer("page -1", () => move(-PAGE)) : undefined,
    rowsDown: at < TOTAL - 1 ? offer("page 1", () => move(PAGE)) : undefined,
    ...(lists() ? { list: { count: TOTAL, focus: at, show: (from: number) => { note("show " + from); held.set(from); },
      at: (id: number) => rows.find((r) => r.rowKey === "k" + id) ?? window.get(id) } } : null),
    earlier: offer("time -30", () => cursor.set(now - 30)),
    later: offer("time 30", () => cursor.set(now + 30)),
  };
});

const films = (): Browse => ({
  kind: "movies", page: "browse", theme, columns: 3, hasMore: true, offset: 0, total: 40,
  cards: ["Quince", "Rhubarb", "Saffron", "Tamarind", "Umbra", "Vetiver"].map((title, i) => ({
    title, isSeries: false, focused: i === 0, completed: false, select: () => note("film " + title),
  })),
  close: control("Close", () => note("close")), tabs: [control("Movies", undefined, { selected: true }), control("Shows", () => {})],
  tools: [control("Search", () => {})], source: control("All playlists", () => {}), category: control("Comedy", () => {}),
  heroTitle: "Quince", heroMetadata: "Film", status: "", searchVisible: false, loading: false, empty: false, emptyText: "",
  emptyAction: control(""), retry: control(""), loadMore: control(""), nextPage: () => note("films next"),
} as Browse);
// The scrolling pages: titles arrive a window at a time, and the list grows.
const LOADED = 100;
const last = signal(170);
const loaded = signal(LOADED), from = signal(0), title = signal(0), group = signal(1), choosing = signal(false);
const NAMED = ["Quince", "Rhubarb and the Long Winter", "Saffron", "Tamarind", "Umbra", "Vetiver"];
const across = () => Math.max(3, Math.min(10, Math.floor((windowSize().width - 44) / 196)));
let newest: object | undefined;
const walls = computed(() => {
  const mine = {};
  newest = mine;
  const act = (name: string, run: () => void = () => {}) => () => { if (newest !== mine) return note("STALE " + name); note(name); run(); };
  const start = from(), group_ = group(), at = title();
  const card = (n: number) => ({ title: NAMED[n % 6] + " " + n, isSeries: false, focused: n === at && !choosing(), completed: n % 11 === 5,
    positionSecs: n % 5 === 2 ? 1500 : 0, durationSecs: 6000, select: act("title " + n), note: n % 7 ? 2000 + n % 25 + "  ·  ★ 7." + n % 10 : "", poster: n % 9 === 4 ? 0 : n + 1 });
  const window = Array.from({ length: Math.min(72, loaded() - start) }, (_, i) => card(start + i));
  const groups = ["Continue watching", "All movies", ...Array.from({ length: 60 }, (_, n) => "Category " + n)];
  return { ...films(), total: loaded(), hasMore: loaded() < last(), cards: window.slice(0, 6),
    close: control("Close", act("close")),
    tabs: [control("Live TV", act("live")), { ...control("Movies", act("movies"), { selected: true }), id: "movies" }, { ...control("Shows", act("shows")), id: "shows" }],
    tools: [control("Search", act("search")), control("Recently added", act("sort"))], source: control("All playlists", act("source")),
    category: control(groups[group_], act("categories", () => choosing.set(true)), { focused: choosing() }),
    grid: { count: loaded(), columns: across(), focus: at, at: (place: number) => window[place - start],
      show: (first: number) => { note("titles " + first); from.set(first); if (first + 72 >= loaded() && loaded() < last()) loaded.set(Math.min(last(), loaded() + LOADED)); },
      poster: (_place: () => number, poster: () => number) => <View style={{ flex: 1, opacity: poster() ? 1 : 0,
        backgroundImage: `linear-gradient(to bottom right, ${["#7A3E8E", "#B34747", "#2E6EA6", "#2F8F6B", "#B8742A", "#35508F"][poster() % 6]} 0%, #16141C 100%)` }} />,
      categories: groups.map((label, n) => control(label, act("category " + n, () => { group.set(n); choosing.set(true); from.set(0); }), { selected: n === group_ })) },
  };
});
const film = (): Detail => ({
  kind: "movies", page: "detail", theme, title: "Quince", metadata: "2021", plot: "A generated plot.", close: control("‹", () => note("close")),
  actions: [control("Play", () => note("play"), { focused: true })], status: "", statusKind: "", focusArea: "actions",
  completed: false, positionSecs: null, durationSecs: null, seasons: [], episodes: [],
});
const library = (): Recordings => ({
  kind: "recordings", theme, active: 0, offset: 0, total: 1, title: "Recordings", close: control("Close", () => note("close")),
  items: [{ title: "Generated Evening News", channelName: "Amber 0", statusKind: "completed", statusLabel: "Saved", dateLabel: "Yesterday",
    timeSpan: "18:00–18:30", durationSecs: 1800, capturedMib: 200, reason: "", focused: true, busy: false, playing: false, select: () => note("play") }],
  status: "", error: "", emptyMessage: "", requirements: "", focusedTitle: "", focusedStatus: "", actions: [],
} as Recordings);

// The lists Patina opens over the guide.
const listing = signal(false), over = signal(false), opened = signal(false), lit = signal(3), keyed = signal(false), menuing = signal("");
const entries = (): any[] => ["Favorites", "All channels", "Generated playlist", ...(opened() ? Array.from({ length: 40 }, (_, n) => "Generated group " + n) : []), "Second playlist"]
  .map((name, n) => ({ name, selected: n === 1, expanded: name.includes("playlist") ? name[0] === "G" && opened() : undefined,
    choose: () => { note("choose " + name); if (name === "Generated playlist") opened.set(!opened()); }, more: n ? () => note("more " + name) : undefined }));
const groupList = computed(() => ({ title: "Groups", closeLabel: "Close", moreLabel: "More", overPlayer: over(), keys: keyed(), focused: lit(),
  entries: entries(), close: () => { note("close groups"); listing.set(false); } }));
const menuRow = (title: string, extra: object = {}) => ({ kind: "item", title, detail: "", focused: false, run: () => note("menu " + title), ...extra });
const menuFor = () => ({ title: "Amber 20", back: () => { note("menu back"); menuing.set(""); }, rows: menuing() === "long"
  ? Array.from({ length: 40 }, (_, n) => menuRow("Choice " + n, { focused: n === 30 }))
  : [menuRow("Remove from favorites", { focused: menuing() === "keys" }), menuRow("Record", { detail: "Late Bulletin 8 · 19:00–19:30" }), menuRow("Reorder channel"),
    { kind: "heading", title: "Shown in", detail: "", focused: false }, menuRow("Generated channels", { checked: true }), menuRow("Second group", { checked: false }),
    menuRow("Multiview", { run: undefined, detail: "Your playlist allows one stream" })] });

const SCENES: Record<string, () => void> = {
  home: () => page.set("home"), guide: () => page.set("guide"), movies: () => page.set("movies"), movie: () => page.set("movie"),
  posters: () => page.set("posters"), few: () => { loaded.set(40); last.set(58); }, titleDown: () => title.set(title() + across()), browse: () => choosing.set(false),
  recordings: () => page.set("recordings"), idle: () => playing.set(false), full: () => corner.set(false),
  first: () => focus.set(0), last: () => focus.set(TOTAL - 1), paint: () => paint.set(paint() + 1),
  keys: () => keys.set(true), down: () => { keys.set(true); focus.set(focus() + 1); }, pointer: () => keys.set(false),
  twelve: () => focus.set(12), back: () => focus.set(focus() - PAGE), ahead: () => focus.set(focus() + PAGE),
  cover: () => covered.set(!covered()), late: () => { late = true; },
  groups: () => listing.set(true), overPlayer: () => over.set(true), expand: () => opened.set(true), lit: () => { keyed.set(true); lit.set(30); },
  menu: () => menuing.set("yes"), menuKeys: () => menuing.set("keys"), menuLong: () => menuing.set("long"),
  near: () => cursor.set(19 * 60 + 29), ahead30: () => cursor.set(19 * 60 + 40), behind30: () => cursor.set(18 * 60 + 40),
  rail: () => rail.set(1), railDown: () => rail.set(rail() + 1), railUp: () => rail.set(0), hub: () => hub.set(!hub()), list: () => lists.set(!lists()),
};
// Android can press a row again at the end of a pan, with no new touch. The
// test driver's press starts a touch, so "late" hides the next one's start.
let late = false;
const hideStart = (e: GestureResponderEvent) => { if (late) { late = false; e.stopPropagation(); } };

// What the Sports hub passes to a guide that draws the rail itself.
const hubRail = () => <View testID="hub-rail" style={{ width: 76, height: 520 }}>
  {() => Plugin.sectionRail({ width: 76, items: RAIL.map((label, n) => ({
    label, icon, selected: n === 2, focused: rail() === n + 1, bottom: label === "Settings", run: () => note("hub " + label),
  })) })}
</View>;

function Live() {
  const surface = computed(() => page() === "movies" || page() === "posters" || page() === "movie" || page() === "recordings" ? page() : "guide");
  return <View style={{ flex: 1, backgroundColor: "#141C21" }}>
    {() => { const r = previewRect(); return playing() ? <View testID="video" style={{ position: "absolute", left: r.x, top: r.y,
      width: r.width, height: r.height, backgroundImage: "linear-gradient(to bottom right, #1F7A3A 0%, #E0B021 100%)",
      alignItems: "center", justifyContent: "center" }}>
      <Text style={{ fontSize: 26, fontWeight: "700", color: "#FFFFFF" }}>VIDEO</Text></View> : null; }}
    <View testID="design" onTouchStartCapture={hideStart} style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0 }}>
      <Each of={[surface()]}>{(item) => {
        const name = item();
        return name === "guide" ? Plugin.mountedGuide(read)
          : name === "posters" ? Plugin.mountedViews.movies!(walls)
          : name === "movies" ? Plugin.views.movies(films())
          : name === "movie" ? Plugin.views.movies(film()) : Plugin.views.recordings(library());
      }}</Each>
    </View>
    {() => hub() ? hubRail() : null}
    {() => listing() ? <View style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0 }}>{Plugin.popups.groups(groupList)}</View> : null}
    {() => menuing() ? <View style={{ position: "absolute", top: 0, right: 0, bottom: 0, left: 0, backgroundColor: "#00000080" }}>
      <View testID="menu-panel" style={{ position: "absolute", top: 0, right: 0, bottom: 0, width: 420, maxWidth: "100%", paddingHorizontal: 12, paddingVertical: 16 }}>
        {Plugin.popups.menu(menuFor() as any)}</View></View> : null}
    <View style={{ position: "absolute", top: 0, left: 0, height: 2, flexDirection: "row" }}>
      {Object.keys(SCENES).map(name => <View testID={"set-" + name} onPress={SCENES[name]} style={{ width: 2, height: 2 }} />)}
    </View>
    <Text style={{ position: "absolute", bottom: 0, left: 0, fontSize: 1, opacity: 0 }}>{() => "journal:" + journal().join("|")}</Text>
    <Text style={{ position: "absolute", bottom: 0, left: 0, fontSize: 1, opacity: 0 }}>{() => "focus:" + focus() + " at " + clock(cursor())}</Text>
  </View>;
}
mount(Live);
