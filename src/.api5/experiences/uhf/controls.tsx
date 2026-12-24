import { cleanup, computed, effect, untracked, Image, Text, View, type ViewRef } from "nsh";
import type { Command, Control, Guide } from "patina-sdk";
import { gSurface, gText, gMuted, backSize, gInk, gLive } from "./theme";
import { type Routed } from "./data";

// A frame can be replaced before its first layout.
export function gReveal(focused: boolean) {
  if (!focused) return {};
  let node: ViewRef | null = null;
  return {
    ref: (current: ViewRef | null) => {
      node = current;
    },
    onLayout: () => {
      node?.reveal({
        horizontal: "nearest",
        vertical: "nearest",
        animated: false,
      });
      node = null;
    },
  };
}

export function gPill(
  id: string,
  label: string,
  run?: Command,
  state?: Partial<Control>,
  name = label,
  inset = 13,
  keys?: () => boolean,
) {
  if (!label) return null;
  const {
    focused = false,
    selected = false,
    destructive = false,
  } = state ?? {};
  const white = focused;
  const reveal = gReveal(focused);
  return (
    <View
      testID={id}
      accessible
      role="button"
      accessibilityLabel={name}
      accessibilityState={{ disabled: !run, selected }}
      hoverStyle={run ? { opacity: keys?.() ? 1 : 0.77 } : undefined}
      onPress={run}
      ref={reveal.ref}
      onLayout={reveal.onLayout}
      style={{
        minHeight: 44,
        minWidth: 44,
        maxWidth: 260,
        flexShrink: 0,
        paddingHorizontal: inset,
        borderRadius: 22,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: white ? gText : selected ? "#42383E" : gSurface,
      }}
    >
      <Text
        style={{
          color: white ? gInk : destructive ? gLive : run ? gText : gMuted,
          fontSize: 15,
          fontWeight: "600",
          numberOfLines: 1,
          textOverflow: "ellipsis",
        }}
      >
        {label}
      </Text>
    </View>
  );
}

export function gControl(id: string, control: Control, fallback: string, suffix = "") {
  const label = control.label || (control.run ? fallback : "");
  return gPill(id, label && label + suffix, control.run, control, label);
}

export function gStep(id: string, label: string, run?: Command, name = label) {
  return run ? gPill(id, label, run, undefined, name) : null;
}

export function backChevron(id: string, run?: Command) {
  return run ? (
    <View
      testID={id}
      accessible
      role="button"
      accessibilityLabel="Back"
      onPress={run}
      hoverStyle={{ opacity: 0.84 }}
      style={{
        width: backSize,
        height: backSize,
        flexShrink: 0,
        borderRadius: backSize / 2,
        backgroundColor: "#19191CE0",
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      <Text style={{ color: gText, fontSize: 30, lineHeight: 34, fontWeight: "600" }}>‹</Text>
    </View>
  ) : null;
}

export function gLine(text: string, size = 13, color = gMuted) {
  return text ? (
    <Text
      style={{
        color,
        fontSize: size,
        numberOfLines: 1,
        textOverflow: "ellipsis",
      }}
    >
      {text}
    </Text>
  ) : null;
}

export function gTile(row: Guide["rows"][number], width: number, height: number) {
  return (
    <View style={{width,height,flexShrink:0,overflow:"hidden",borderRadius:10,
      alignItems:"center",justifyContent:"center",backgroundColor:"#272832",paddingHorizontal:4}}>
      <View style={{width:width-8,height:Math.max(18,height-23),overflow:"hidden",borderRadius:6,pointerEvents:"none"}}>
        {row.logo?.()}
      </View>
      <Text style={{color:gText,textAlign:"center",fontSize:width<96?11:13,fontWeight:"700",
        numberOfLines:1,textOverflow:"ellipsis"}}>{row.channel}</Text>
    {row.playing ? (
        <View style={{position:"absolute",top:4,right:4,backgroundColor:"#E62C53",
          borderRadius:8,paddingHorizontal:6,paddingVertical:2}}>
          {gLine("▶", 10, gText)}
        </View>
      ) : null}
    </View>
  );
}

// Keep the same navigation mounted for pointer and directional input.
export function compactTab(id:string,label:string,icon:string | ReturnType<typeof Image>,
                    run:Command | undefined,focused:boolean,selected=false) {
  const reveal=gReveal(focused);
  const color=focused?gInk:selected?gLive:gText;
  return <View testID={id} accessible role="tab" accessibilityLabel={label}
    accessibilityState={{selected,disabled:!run}} onPress={run}
    ref={reveal.ref} onLayout={reveal.onLayout} hoverStyle={run?{opacity:0.8}:undefined}
    style={{minWidth:76,maxWidth:140,height:58,paddingHorizontal:10,gap:3,
      backgroundColor:focused?gText:"transparent",borderRadius:18,alignItems:"center",justifyContent:"center"}}>
    {typeof icon==="string"?gLine(icon,20,color):icon}
    <View testID={focused?"uhf-nav-focus":undefined}>{gLine(label,13,color)}</View>
  </View>;
}

export function routeButton(read: () => Guide, offer: (f: Guide) => Command | undefined,
                     draw: (run: Command, keys: () => boolean) => any) {
  const run = computed(() => {
    const f: Routed = read(), offered = offer(f);
    return offered && (f.pageRoute ?? offered);
  });
  return <Each of={run() ? [run()!] : []} key={(command) => command}>
    {(command) => untracked(() => draw(command(), () => read().keys))}
  </Each>;
}

// Visuals stay mounted. Each offer still gets its own hit node, so a pointer
// that went down on a retired offer has nothing left to activate.
export function offerHit(id: string, run: () => Command | undefined, name: () => string,
                  radius: number, state?: () => { disabled: boolean; selected: boolean }, role: "button" | "tab" = "button") {
  return <Each of={[run()]} key={(command) => command}>
    {(item) => {
      const offered = item();
      let live = true;
      cleanup(() => { live = false; });
      return <View testID={id} accessible role={role} accessibilityLabel={name()}
        accessibilityState={state?.()}
        onPress={offered ? () => { if (live && run() === offered) offered(); } : undefined}
        style={{position:"absolute",left:0,right:0,top:0,bottom:0,borderRadius:radius}}/>;
    }}
  </Each>;
}

export type LivePill = {
  // A retained button would otherwise stay lit under a resting mouse while keys
  // move the guide. The app clears this once the mouse moves again.
  // Keep hoverStyle present: without it NSH stops tracking the hover.
  keys: () => boolean;
  id: string;
  label: () => string;
  run: () => Command | undefined;
  name?: () => string;
  state?: () => Partial<Control> | undefined;
  step?: boolean; // Absent, not disabled, without a command.
};

// The mounted counterpart of gPill, gStep and gControl.
export function livePill(p: LivePill) {
  const label = computed(p.label);
  const name = computed(p.name ?? p.label);
  const enabled = computed(() => !!p.run());
  const focused = computed(() => !!p.state?.()?.focused);
  const selected = computed(() => !!p.state?.()?.selected);
  const destructive = computed(() => !!p.state?.()?.destructive);
  const shown = computed(() => !!label() && (!p.step || enabled()));
  let node: ViewRef | null = null;
  let laidOut = false;
  const reveal = () => {
    if (focused() && laidOut) node?.reveal({horizontal:"nearest",vertical:"nearest",animated:false});
  };
  effect(reveal);
  return () => shown() ? <View ref={v=>{node=v;if(!v)laidOut=false}} onLayout={()=>{laidOut=true;reveal()}}
    hoverStyle={enabled() ? { opacity: p.keys() ? 1 : 0.77 } : undefined}
    style={{
      minHeight: 44,
      minWidth: 44,
      maxWidth: 260,
      flexShrink: 0,
      paddingHorizontal: 13,
      borderRadius: 22,
      alignItems: "center",
      justifyContent: "center",
      backgroundColor: focused() ? gText : selected() ? "#42383E" : gSurface,
    }}>
    <Text accessibilityElementsHidden style={{
      color: focused() ? gInk : destructive() ? gLive : enabled() ? gText : gMuted,
      fontSize: 15,
      fontWeight: "600",
      numberOfLines: 1,
      textOverflow: "ellipsis",
    }}>{label()}</Text>
    {offerHit(p.id, p.run, name, 22, () => ({ disabled: !enabled(), selected: selected() }))}
  </View> : null;
}

export function liveControl(keys: () => boolean, id: string, control: () => Control | undefined, fallback: string, needsRun = false) {
  const run = () => control()?.run;
  return livePill({ keys, id, run, state: control, step: needsRun,
    label: () => control()?.label || (run() ? fallback : "") });
}
