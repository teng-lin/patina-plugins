import { computed, effect, View, Image, Scroll } from "nsh";
import type { ViewRef } from "nsh";
import type { Guide, Command } from "patina-sdk";
import { type LiveGuide } from "../../shared/guide";
import { offerHit, livePill, liveControl } from "./controls";
import { gInk, gText } from "./theme";

// The slim rail: Home's menu without its labels, on Live TV and in Sports. It
// takes the place of Patina's panel, so it lists every section of that panel.
export type RailItem = Readonly<{ label: string; icon: any; selected: boolean; focused: boolean }>;

export function railButton(item: () => RailItem | undefined, keys: () => boolean, hit: any) {
  const selected = computed(() => !!item()?.selected);
  const focused = computed(() => !!item()?.focused);
  const icon = computed(() => item()?.icon);
  let node: ViewRef | null = null;
  let laidOut = false;
  const reveal = () => {
    if (focused() && laidOut) node?.reveal({horizontal:"nearest",vertical:"nearest",animated:false});
  };
  effect(reveal);
  const rest = () => focused() ? gText : selected() ? "#F03255" : "#FFFFFF10";
  return <View ref={v=>{node=v;if(!v)laidOut=false}} onLayout={()=>{laidOut=true;reveal()}}
    testID={focused() ? "uhf-rail-focus" : undefined}
    hoverStyle={{ backgroundColor: keys() || focused() ? rest() : "#FFFFFF44" }}
    style={{ height: 46, flexShrink: 0, alignItems: "center", justifyContent: "center", borderRadius: 25, backgroundColor: rest() }}>
    {() => { const src = icon(); return src
      ? <Image src={src} style={{ width: 19, height: 19, tintColor: focused() ? gInk : gText }}/> : null; }}
    {hit}
  </View>;
}

export function railFrame(count: number, bottom: (n: number) => boolean, draw: (n: number) => any, gap: number) {
  const all = Array.from({ length: count }, (_, n) => n);
  return <Scroll testID="uhf-rail" scrollbar={false} style={{ width: 76, flexShrink: 0, backgroundColor: "#09090D" }}
    contentStyle={{ paddingHorizontal: 12, paddingVertical: gap, gap, minHeight: "100%" }}>
    {all.filter((n) => !bottom(n)).map(draw)}
    <View style={{ flex: 1 }} />
    {all.filter(bottom).map(draw)}
  </Scroll>;
}

// Patina 0.3 offers these. An older host ignores the export and sends no
// `bottom`, and then opens its own panel as before.
export type SectionRail = Readonly<{
  width: number;
  items: readonly (RailItem & Readonly<{ bottom: boolean; run: Command }>)[];
}>;

export type Section = NonNullable<Guide["navigation"]>[number] & Readonly<{ bottom?: boolean }>;

export function liveNavItem(read: LiveGuide, n: number, keys: () => boolean) {
  const item = () => {
    const f = read(), entry = f.navigation?.[n];
    return entry && { ...entry, focused: f.destinationFocus === n + 1 };
  };
  const selected = computed(() => !!item()?.selected);
  const run = () => selected() ? read().now.run : item()?.run;
  return railButton(item, keys, offerHit("uhf-schedule-nav-" + n, run, () => item()?.label || "", 25,
    () => ({ disabled: !run(), selected: selected() }), "tab"));
}

export function scheduleNav(read: LiveGuide, wide: boolean) {
  const count = computed(() => read().navigation?.length || 0);
  const last = computed(() => (read().navigation ?? []).map((item: Section) => item.bottom ? 1 : 0).join(""));
  const keys = computed(() => read().keys);
  // A narrow page has no room to spare, but the focus is never out of sight.
  const shown = computed(() => count() > 0 && (wide || !!read().destinationFocus));
  return () => {
    const bottom = last();
    return shown() ? railFrame(count(), (n) => bottom[n] === "1", (n) => liveNavItem(read, n, keys), 6) : null;
  };
}

export function scheduleTools(read: LiveGuide, wide: boolean) {
  const keys = computed(() => read().keys);
  const pill = (id: string, text: string, run: () => Command | undefined, name = text, step = false) =>
    livePill({ keys, id, label: () => text, run, name: () => name, step });
  return (
        <Scroll horizontal style={{height:50,flexShrink:0}}
          contentStyle={{flexDirection:"row",alignItems:"center",gap:7}}>
          {livePill({ keys, id: "uhf-guide-groups", label: () => (read().groups.label || "Channels") + "  ▾",
            run: () => read().groups.run })}
          {liveControl(keys, "uhf-schedule-favorites", () => read().favorites, "Favorites", true)}
          {liveControl(keys, "uhf-schedule-all", () => read().allChannels, "All channels", true)}
          {pill("uhf-guide-preview", wide ? "▶   Player" : "▶", () => read().preview.open, "Player", true)}
          {livePill({ keys, id: "uhf-guide-now", label: () => "Now", run: () => read().now.run, state: () => read().now })}
          {wide ? liveControl(keys, "uhf-guide-menu", () => read().menu, "Options")
            : livePill({ keys, id: "uhf-guide-menu", label: () => "•••", run: () => read().menu.run,
                name: () => read().menu.label || "Options", step: true })}
        </Scroll>
  );
}
