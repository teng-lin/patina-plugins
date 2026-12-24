// Synthetic timeline host for the mounted path. Stage beside Plugin.tsx with
// the pinned kit's patina-sdk, starter/nsh.json and starter/tsconfig.json.
import { computed, mount, signal, Text, View } from "nsh";
import type { Guide } from "patina-sdk";
import { mountedGuide } from "./Plugin";

function Timeline() {
  const mode = signal("start");
  const result = signal("");
  const control = { label: "Group", focused: false, selected: false, destructive: false };
  const next = { title: "After", timeSpan: "20:00" };
  let mounts = 0;
  const logo: Guide["mountedLogo"] = () => {
    const id = ++mounts;
    return <Text>{"logo " + id}</Text>;
  };
  const read = computed((): Guide => {
    const frame = mode();
    const home = frame.startsWith("home");
    const short = frame === "short";
    const rows = Array.from({ length: short ? 8 : 9 }, (_, index) => {
      const id = short ? 8 - index : index;
      const send = (kind: string) => () => result.set(kind + " " + frame + " " + id);
      return {
        rowKey: "key-" + id, channel: "Station " + id, title: "Show " + id,
        timeSpan: "19:00", state: "title", next, live: true,
        focused: id === (frame === "last" ? 8 : short ? 7 : 0),
        select: short && id === 8 ? undefined : send("select"), menu: send("menu"),
      };
    });
    return {
      kind: "guide", compact: true, timeline: !home, rows, mountedLogo: logo,
      switchPage: home ? () => result.set("route") : undefined,
      keys: frame === "keys" || frame === "homeKeys",
      theme: { accent: "#ffeecc", background: "#000000", text: "#ffffff", muted: "#aaaaaa" },
      ...rows.find(row => row.focused)!, time: frame === "start" || frame === "home" ? "19:00" : "19:01", description: "", source: "",
      emptyMessage: "", emptyAction: control, menu: control, now: control, groups: control,
      covered: false, columnsOpen: false, columnsWidth: 0,
      preview: { x: 0, y: 0, width: 0, height: 0, playing: false, focused: false },
    };
  });
  return <View style={{flex:1}}>
    <View style={{height:44,flexDirection:"row"}}>
      {["short","last","repaint","keys","count","home","homePaint","homeKeys"].map(name =>
        <View testID={name} style={{width:48}} onPress={() =>
          name === "count" ? result.set("mounts " + mounts) : mode.set(name)}/>)}
      <Text>{result()}</Text>
    </View>
    {mountedGuide(read)}
  </View>;
}
mount(Timeline);
