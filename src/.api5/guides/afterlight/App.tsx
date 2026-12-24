import { mount, signal, Text, View } from "nsh";
import type { Guide } from "patina-sdk";
import { mountedGuide, views } from "./Plugin";

// Synthetic host for local tests. Only Plugin.tsx is packaged.
type Row = Guide["rows"][number];
const LONG = "The Exceptionally Long Overnight Harbour Restoration Marathon With Every Bolt, Rope and Lantern Explained in Full";
const off = { label: "", focused: false, selected: false, destructive: false };
const none = { title: "", timeSpan: "" };

function Preview() {
  const result = signal("Nothing pressed");
  const did = (what: string) => () => result.set(what);
  const row = (channel: string, title: string, next: Row["next"], tag = channel, more: Partial<Row> = {}): Row => ({
    channel, title, timeSpan: title ? "20:00–21:00" : "", state: title ? "title" : "", live: true, focused: false,
    endOffsetMinutes: title ? 30 : undefined, next, select: did("Selected " + tag), menu: did("Options " + tag), ...more,
  });
  const then = (title: string, start?: number): Row["next"] => ({ title, timeSpan: "21:00–22:00", startOffsetMinutes: start });
  const list = [
    row("River", "Tide Tables", then("Night Ferry", 30), "River", { playing: true }),
    row("Hill", "Slow Climb", then("Summit Kitchen", 45)),
    row("Orchard", "Grafting Hour", none),
    row("Quarry", "", then("Stone Choir", 60)),
    row("Lantern", LONG, then(LONG, 20)),
    row("Meadow", "Hay Day", then("Untimed Tale")),
    row("Echo", "Same Show", then("Same Next", 30), "Echo A", { menu: undefined }),
    row("Echo", "Same Show", then("Same Next", 30), "Echo B"),
    row("Harbour", "Last Light", then("First Boat", 30)),
  ];
  function frame(at: number, rows = list, more: Partial<Guide> = {}): Guide {
    const all = rows.map((r, i) => ({ ...r, focused: i === at }));
    const f = all[at];
    return {
      kind: "guide", time: "20:30", keys: true, rows: all, next: f?.next ?? none,
      theme: { accent: "#a7d8ff", background: "#172331", text: "#ffffff", muted: "#aaaaaa" },
      channel: f?.channel ?? "", title: f?.title ?? "", timeSpan: f?.timeSpan ?? "",
      description: "A generated description.", source: "", emptyMessage: "",
      emptyAction: off, menu: { ...off, label: "Menu", run: did("Menu") }, now: off,
      groups: { ...off, label: "Groups", run: did("Groups") },
      state: "ready", covered: false, columnsOpen: false, columnsWidth: 0,
      preview: { x: 0, y: 0, width: 0, height: 0, playing: true, focused: false }, ...more,
    };
  }
  const busy = (at: number, more: Partial<Guide> = {}) => frame(at, list, {
    openRail: did("Rail"), rowsUp: did("Up"), rowsDown: did("Down"),
    now: { ...off, label: "Return to now", run: did("Now") },
    navigation: ["Live TV", "Guide", "Movies", "TV Shows", "Recordings", "Settings"].map((label, i) => ({
      label, icon: "", selected: i === 1, run: did("Go " + label),
    })), ...more,
  });
  const frames: Record<string, Guide> = {
    first: frame(0), last: frame(8), long: frame(4), five: frame(0, list.slice(0, 5)),
    gap: frame(1), unlisted: frame(2), missing: frame(3), untimed: frame(5), later: frame(1, list.map((r) => ({ ...r, live: false }))),
    // Same words at position 0, a different command.
    echoA: frame(0, [list[6]]), echoB: frame(0, [list[7]]),
    withdrawn: frame(0, [{ ...list[0], select: undefined, menu: undefined }]),
    mismatch: frame(0, list, { channel: "Elsewhere", title: "Off the List", timeSpan: "20:15–20:45", next: then("Return Trip") }),
    nav: frame(0, list, {
      navigation: ["Live TV", "Movies"].map((label, i) => ({ label, icon: "", selected: !i, run: did("Go " + label) })), destinationFocus: 1,
    }),
    covered: frame(0, list, { covered: true }),
    // Everything a host can offer at once, with focus in different places.
    busyRow: busy(4), busyLast: busy(8),
    busyMenu: busy(0, { menu: { ...off, label: "Menu", focused: true, run: did("Opened menu") } }),
    busyPlace: busy(0, { destinationFocus: 5 }),
    plainRow: frame(4),
    busyEmpty: { ...busy(-1), rows: [], emptyMessage: LONG,
      emptyAction: { ...off, label: "Show all channels", run: did("All channels") },
      addPlaylist: { ...off, label: "Add playlist", focused: true, run: did("Add") } },
    columns: frame(0, list, { columnsOpen: true, columnsWidth: 240 }),
    empty: frame(-1, [], { emptyMessage: "No channels in this group", emptyAction: { ...off, label: "Show all channels", run: did("All channels") } }),
  };
  const key = signal("first");
  const legacy = signal(false);
  // The control strip floats so that the guide keeps the whole viewport.
  return (
    <View style={{ flex: 1 }}>
      {() => legacy() ? views.guide(frames[key()]) : null}
      {() => legacy() ? null : mountedGuide(() => frames[key()])}
      <View style={{ position: "absolute", top: 0, left: 0, height: 4, flexDirection: "row" }}>
        {Object.keys(frames).map((name) => <View testID={"to-" + name} onPress={() => key.set(name)} style={{ width: 4, height: 4 }} />)}
        <View testID="swap-soon" onPress={() => { setTimeout(() => key.set("echoA"), 150); }} style={{ width: 4, height: 4 }} />
        <View testID="legacy" onPress={() => legacy.set(true)} style={{ width: 4, height: 4 }} />
        <Text testID="result" style={{ fontSize: 1 }}>{result()}</Text>
      </View>
    </View>
  );
}
mount(Preview);
