import { computed, effect, untracked, View, Text, pixelRatio } from "nsh";
import type { ViewRef } from "nsh";
import { recycledKeys } from "patina-sdk";
import type { Guide } from "patina-sdk";
import { type LiveGuide, type GuideItem, gJoin, gListing, hostRow } from "../../shared/guide";
import { unlessPanned } from "../../shared/touch";
import { gLine } from "./controls";
import { airScale } from "./data";
import { gSurface, gText, menuWidth, columnGap, stationWidth, rowHeight, type TimelineTheme, nowColor, mFill } from "./theme";
import { byTouch } from "./touch";

export function gHeading(read: () => Guide, wide: boolean, theme: TimelineTheme, drift: () => number, measure: (width: number) => void) {
  return (
    <View style={{height:30,flexShrink:0,flexDirection:"row",alignItems:"center",gap:columnGap}}>
      <View style={{width:stationWidth(wide)}}>
        <Text style={{fontSize:14,color:gText,numberOfLines:1,textOverflow:"ellipsis"}}>{read().time || "Channel"}</Text>
      </View>
      <View onLayout={(e) => measure(e.bounds.size.width)} style={{flex:1,minWidth:0,overflow:"hidden"}}>
        {/* The steps a finger, wheel or remote makes, for a screen reader. */}
        <View testID="uhf-time" accessible role="adjustable" accessibilityLabel="Guide time"
          accessibilityValue={{ text: read().time || "" }}
          accessibilityActions={[{ name: "increment" }, { name: "decrement" },
            { name: "more", label: "More channels" }, { name: "previous", label: "Previous channels" }]}
          onAccessibilityAction={(e) => {
            const f = read();
            const run = { increment: f.later, decrement: f.earlier, more: f.rowsDown, previous: f.rowsUp }[e.actionName];
            run?.();
          }}
          style={{flexDirection:"row",left:drift()}}>
          {airRuler(() => read().time || "", wide, theme)}
        </View>
      </View>
      <View style={{width:menuWidth}} />
    </View>
  );
}

// Whole device pixels: the host rounds a frame's edges to them, so a line this
// wide has the same width and sharp edges wherever it falls.
export const devicePixels = (points: number) => Math.max(1, Math.round(points * pixelRatio())) / pixelRatio();

export function airRuler(time: () => string, wide: boolean, theme: TimelineTheme) {
  const scale = computed(() => airScale(time(), wide));
  const dot = 7;
  return <View testID="uhf-ruler" style={{flex:1,minWidth:0,height:theme().bodySize+12,pointerEvents:"none",overflow:"hidden"}}>
    {() => scale().halves.map((offset, i) => <View testID={"uhf-ruler-tick-"+i}
      style={{position:"absolute",top:0,left:scale().at(offset),width:scale().at(30)}}>
      <Text style={{color:theme().text,fontSize:theme().bodySize,fontWeight:"600",numberOfLines:1,textOverflow:"ellipsis"}}>{scale().label(offset)}</Text>
    </View>)}
    <View testID="uhf-ruler-cursor" style={{position:"absolute",bottom:0,height:dot,width:dot,borderRadius:dot/2,
      left:scale().at(scale().lead),marginLeft:scale().lead?(devicePixels(2)-dot)/2:0,backgroundColor:nowColor}} />
  </View>;
}

// The lines run over every row and the gaps between them, above the cells.
export function airLines(time: () => string, wide: boolean, drift: () => number) {
  const scale = computed(() => airScale(time(), wide));
  // A half hour this close to the guide's time would look like a second line.
  const halves = computed(() => scale().halves.filter(offset => Math.abs(offset - scale().lead) > 2));
  return <View testID="uhf-lines" accessibilityElementsHidden style={{position:"absolute",top:0,bottom:0,
    left:stationWidth(wide)+columnGap,right:menuWidth+columnGap,overflow:"hidden",pointerEvents:"none"}}>
    <View style={{flex:1,left:drift()}}>
      {() => halves().map(offset => <View testID={"uhf-line-"+offset} style={{position:"absolute",top:0,bottom:0,
        width:devicePixels(1),left:scale().at(offset),backgroundColor:"#FFFFFF2E"}} />)}
      <View testID="uhf-now-line" style={{position:"absolute",top:0,bottom:0,
        width:devicePixels(2),left:scale().at(scale().lead),backgroundColor:nowColor}} />
    </View>
  </View>;
}

// Visual only: the enclosing row owns the selection and its label.
export function airCells(row: () => GuideItem | undefined, index: number, time: () => string, wide: boolean, theme: TimelineTheme) {
  const scale = computed(() => airScale(time(), wide));
  const focused = computed(() => !!row()?.focused);
  const text = {numberOfLines:1,textOverflow:"ellipsis"} as const;
  type Part = NonNullable<ReturnType<ReturnType<typeof airScale>["clip"]>>;
  const cell = ({kind,part}: {kind: string; part: Part}) => {
    const length = part.end - part.start;
    const picked = () => kind === "current" && focused();
    return <View testID={"uhf-airtime-"+index+"-"+kind} style={{position:"absolute",top:5,bottom:5,left:scale().at(part.start),
      width:scale().at(length),paddingRight:2}}>
      <View style={{flex:1,overflow:"hidden",justifyContent:"center",borderRadius:4,backgroundColor:picked()?theme().accent:theme().surface}}>
        {length >= 8 ? <Text style={{...text,marginHorizontal:theme().gap,color:picked()?theme().onAccent:theme().text,
          fontSize:theme().bodySize,fontWeight:"600"}}>{part.title}</Text> : null}
        {length >= 15 && wide && part.time ? <Text style={{...text,marginHorizontal:theme().gap,
          color:picked()?theme().onAccent:theme().muted,fontSize:theme().bodySize}}>{part.time}</Text> : null}
      </View>
    </View>;
  };
  return <View testID={"uhf-airtime-"+index} style={{flex:1,minWidth:0,justifyContent:"center"}}>
    {() => {
      const item = row();
      if (!item) return null;
      const title = item.state === "title";
      const parts: {kind: string; part: Part}[] = [];
      // Keep gaps. Shorten only a real overlap.
      const add = (kind: string, airing: GuideItem["next"]) => {
        const part = scale().clip(airing, parts[parts.length-1]?.part.end);
        if (part) parts.push({kind,part});
      };
      // Every programme the ruler covers. An older Patina sends only two.
      const airings = (item as {airings?: readonly GuideItem["next"][]}).airings;
      if (airings?.length) airings.forEach((airing,i)=>add(
        title && airing.startOffsetMinutes === item.startOffsetMinutes ? "current"
          : airing.startOffsetMinutes === item.next.startOffsetMinutes ? "next" : "airing-"+i, airing));
      else {
        if (title) add("current",item);
        add("next",item.next);
      }
      const untimed = title && item.startOffsetMinutes === undefined && item.endOffsetMinutes === undefined && item.title.trim();
      return <>
        {parts.map(cell)}
        {!parts.length ? <Text style={{...text,marginHorizontal:theme().gap,fontSize:theme().bodySize,
          color:theme().muted}}>{untimed || "Schedule unavailable"}</Text> : null}
      </>;
    }}
  </View>;
}

// Each schedule row has a single host-owned selection and an independent menu.
// Recycle only the visual rows. Only a newly constructed hit node gets
// the new commands. A pointer that went down on a retired node cannot retarget.
export function rowTarget(row: GuideItem | undefined, height: number) {
  if (!row) return null;
  const listing = gListing(row);
  const next = gJoin([row.next.title, row.next.timeSpan]);
  const label = gJoin([row.channel, listing.title, listing.timeSpan,
    row.playing ? "Playing" : listing.live ? "Live" : "", next && "Next " + next], ", ");
  return <View accessible role={row.select ? "button" : undefined}
    accessibilityLabel={label || "Unavailable"} accessibilityState={{disabled:!row.select}}
    onPress={unlessPanned(row.select)} onContextMenu={row.menu} onLongPress={unlessPanned(row.menu)}
    hoverStyle={row.select ? {backgroundColor:"#FFFFFF16"} : undefined}
    style={{position:"absolute",left:0,right:0,top:0,height}}/>;
}

export type MountedLogo = (row: () => GuideItem | undefined) => ReturnType<NonNullable<GuideItem["logo"]>>;

export function tileLogo(read: LiveGuide) {
  return untracked(() => (read() as Guide & {mountedLogo?: MountedLogo}).mountedLogo);
}

export function liveTile(row: () => GuideItem | undefined, width: number, height: number, logo?: MountedLogo) {
  const playing = computed(() => !!row()?.playing);
  return (
        <View style={{width,height,flexShrink:0,overflow:"hidden",borderRadius:10,alignItems:"center",justifyContent:"center",backgroundColor:"#272832",paddingHorizontal:4}}>
          <View style={{width:width-8,height:Math.max(18,height-23),overflow:"hidden",borderRadius:6,pointerEvents:"none"}}>
            {logo ? logo(() => { const r = row(); return r && (hostRow.get(r) ?? r); }) : row()?.logo?.()}
          </View>
          <Text style={{color:gText,textAlign:"center",fontSize:width<96?11:13,fontWeight:"700",numberOfLines:1,textOverflow:"ellipsis"}}>{row()?.channel || ""}</Text>
          {playing() ? <View style={{position:"absolute",top:4,right:4,backgroundColor:"#E62C53",borderRadius:8,paddingHorizontal:6,paddingVertical:2}}>
            {gLine("▶",10,gText)}
          </View> : null}
        </View>
  );
}

export type Place = {view: number; offer: number; index: number; row: GuideItem};

export function liveBands(read: LiveGuide, wide: boolean, theme: TimelineTheme, drift: () => number) {
  const logo = tileLogo(read);
  const assign = recycledKeys();
  let serial = 0;
  const places = computed((): Place[] => {
    const frame = read();
    const offer = ++serial;
    const views = assign(frame.rows.map(row => {
      const key = (row as GuideItem & {rowKey?: string}).rowKey;
      return !frame.covered && typeof key === "string" && key.trim() ? key : undefined;
    }));
    return frame.rows.map((row,index) => ({view:views[index]!,offer,index,row}));
  });
  // A finger moves the rows itself (createGlide). Elsewhere every step, wheel
  // steps included, keeps the focused row in view.
  const native = byTouch();
  const time = computed(() => read().time || "");
  const cursor = computed(() => native ? undefined : read().time);
  return <Each of={places()} key={(p: Place)=>p.view}>{p=>liveRow(p,wide,cursor,time,theme,drift,logo)}</Each>;
}

export function liveRow(place: () => Place, wide: boolean, cursor: () => string | undefined,
                 time: () => string, theme: TimelineTheme, drift: () => number, logo?: MountedLogo) {
  const height = rowHeight(wide);
  const width = stationWidth(wide);
  const row = () => place().row;
  const focused = computed(() => !!row()?.focused);
  const hasMenu = computed(() => !!row()?.menu);
  let node: ViewRef | null = null;
  let laidOut = false;
  const reveal = () => {
    if (focused() && cursor() !== undefined && laidOut) node?.reveal({horizontal:"nearest",vertical:"nearest",animated:false});
  };
  // Horizontal navigation changes the guide cursor without changing the focused channel.
  effect(reveal);
  return <View ref={v=>{node=v}} onLayout={()=>{laidOut=true;reveal()}}
    style={{height,flexShrink:0,flexDirection:"row",alignItems:"center",gap:columnGap}}>
    <View testID={"uhf-guide-"+place().index} style={{flex:1,minWidth:0,height}}>
      <View accessibilityElementsHidden style={{flex:1,flexDirection:"row",alignItems:"center",gap:columnGap,pointerEvents:"none"}}>
        {liveTile(row,width,height,logo)}
        <View testID={focused() ? "uhf-guide-focus" : undefined} style={{flex:1,minWidth:0,height,overflow:"hidden",borderRadius:10,
          backgroundColor:"#17171E"}}>
          <View style={{flex:1,left:drift()}}>{airCells(row,place().index,time,wide,theme)}</View>
          {/* Laid over the row: a border of its own would shift the times. */}
          <View style={{...mFill,borderRadius:10,borderWidth:2,borderColor:focused()?gText:"transparent"}} />
        </View>
      </View>
      <Each of={[place()]} key={(p: Place)=>p.offer}>{p=>rowTarget(p().row,height)}</Each>
    </View>
    <View style={{width:menuWidth}}>
      {hasMenu() ? <View style={{height:44,borderRadius:22,alignItems:"center",justifyContent:"center",backgroundColor:gSurface}}>
        <Text accessible={false} style={{color:gText,fontSize:15,fontWeight:"600"}}>•••</Text>
        <Each of={[place()]} key={(p: Place)=>p.offer}>{p=>{
          const {row:item,index} = p();
          return item.menu ? <View testID={"uhf-guide-"+index+"-menu"} accessible role="button"
            accessibilityLabel={"Options for "+item.channel} onPress={item.menu}
            hoverStyle={{backgroundColor:"#FFFFFF16"}}
            style={{position:"absolute",top:0,bottom:0,left:0,right:0,borderRadius:22}}/> : null;
        }}</Each>
      </View> : null}
    </View>
  </View>;
}
