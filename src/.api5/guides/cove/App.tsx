import { mount, signal, Text, View } from "nsh";
import type { Guide } from "patina-sdk";
import { api, mountedGuide, views } from "./Plugin";

// Synthetic host for local tests. Only Plugin.tsx is packaged.
function Preview() {
  const result = signal("No selection");
  const phase = signal(0);
  const ctl = { label: "", focused: false, selected: false, destructive: false };
  function frame(name: string, focus = 0, covered = false): Guide {
    const rows = [name, "Dune"].map((channel, i) => ({
      channel, title: i ? "High Sand" : name + " Lights", timeSpan: "20:00–21:30", state: "title",
      live: true, focused: i === focus, next: { title: channel + " Nights", timeSpan: "21:30" },
      select: () => result.set("Selected " + channel),
      logo: () => <Text>{channel + " badge"}</Text>,
    }));
    const row = rows[focus];
    return {
      kind: "guide", time: "20:12", keys: true, rows, next: row.next,
      mountedLogo: current => <Text>{() => current()?.channel + " mark"}</Text>,
      theme: { accent: "#efd09a", background: "#171820", text: "#fafafa", muted: "#bcbccc" },
      channel: row.channel, title: row.title, timeSpan: row.timeSpan, description: "A journey through " + row.channel, source: "",
      emptyMessage: "", emptyAction: ctl, menu: ctl, now: ctl, groups: ctl,
      state: "ready", covered, columnsOpen: false, columnsWidth: 0,
      preview: { x: 0, y: 0, width: 0, height: 0, playing: false, focused: false },
    };
  }
  const frames = [frame("River"), frame("River", 1), frame("Hill"), frame("Hill", 0, true),
    { ...frame("Empty"), rows: [], emptyMessage: "No scheduled channels" }];
  const fallback = { ...frame("Garden"), mountedLogo: undefined };
  return (
    <View style={{ flex: 1 }}>
      <Text>API {api}</Text>
      <Text>{() => result()}</Text>
      <View testID="advance" onPress={() => phase.set((phase() + 1) % frames.length)}>
        <Text>Change frame</Text>
      </View>
      <View testID="live" style={{ flex: 1 }}>
        {mountedGuide(() => frames[phase()])}
      </View>
      <View testID="legacy" style={{ flex: 1 }}>{views.guide(fallback)}</View>
    </View>
  );
}
mount(Preview);
