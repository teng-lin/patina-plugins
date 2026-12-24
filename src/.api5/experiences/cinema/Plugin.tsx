import { platform, cleanup, computed, effect, signal, untracked, Image, Scroll, Text, View, type GestureResponderEvent, type PressEvent, type ScrollEvent, type ViewRef, type ScrollRef, type ImageAsset, windowSize } from "nsh";
import { createGuideInput, recycledKeys, TimelineRow, TimelineRuler } from "patina-sdk";
import type { Browse, Command, Control, Detail, Guide, Recordings, Theme, Views } from "patina-sdk";
export const api = 5;

const gInk = "#090C13";
const gSurface = "#192334";
const gText = "#FFFFFF";
const gMuted = "#B7C2D2";
const gLive = "#FF4D5E";
export const extensionTheme = { background: gInk, text: gText, muted: gMuted, accent: "#68EFCB" } as const;

function gJoin(parts: readonly string[], separator = "  ·  ") {
  return parts.filter(Boolean).join(separator);
}

// A frame can be replaced before its first layout.
function gReveal(focused: boolean, vertical: "end" | "nearest" = "nearest") {
  if (!focused) return {};
  let node: ViewRef | null = null;
  return {
    ref: (current: ViewRef | null) => {
      node = current;
    },
    onLayout: () => {
      node?.reveal({ horizontal: "nearest", vertical, animated: false });
      node = null;
    },
  };
}

// On a television the host hands the remote's keys to the guide's own buttons.
// This is the one they are on. Elsewhere it stays unset and nothing reads differently.
const remoteAt = signal<string | undefined>(undefined);
// Whether a button is lit, and in which colours. A television tells the button
// the remote is on (white) from the one that is merely chosen (dark teal).
function pillLook(id: string, remote: boolean, run: unknown, state?: Partial<Control>) {
  const { focused = false, selected = false, destructive = false } = state ?? {};
  const color = destructive ? gLive : run ? gText : gMuted;
  if (remote) {
    const here = remoteAt() === id;
    return { focused: here, selected, destructive, background: here ? gText : selected ? "#25534E" : gSurface,
      color: here ? gInk : color };
  }
  const lit = focused || selected;
  return { focused, selected, destructive, background: lit ? "#68EFCB" : gSurface, color: lit ? gInk : color };
}

type Press = Command | ((e: PressEvent) => void);
type Look = Partial<Control> & { remote?: boolean };
function gPill(id: string, label: string, run?: Press, state?: Look, name = label, keys?: () => boolean) {
  if (!label) return null;
  const { focused, selected, background, color } = pillLook(id, !!state?.remote, run, state);
  const reveal = gReveal(focused);
  return (
    <View
      testID={id}
      accessible
      role="button"
      accessibilityLabel={name}
      accessibilityState={{ disabled: !run, selected }}
      hoverStyle={{opacity:keys?.()?1:0.82}} activeStyle={{opacity:0.65}} onPress={run}
      ref={reveal.ref}
      onLayout={reveal.onLayout}
      style={{
        minHeight: 44,
        minWidth: 44,
        maxWidth: 260,
        flexShrink: 0,
        paddingHorizontal: 13,
        borderRadius: 22,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: background,
      }}
    >
      <Text
        style={{
          color,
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

function gControl(id: string, control: Control, fallback: string, suffix = "") {
  const label = control.label || (control.run ? fallback : "");
  return gPill(id, label && label + suffix, control.run, control, label);
}

function gStep(id: string, label: string, run?: Press, name = label, remote = false) {
  return run ? gPill(id, label, run, { remote }, name) : null;
}

function gLine(text: string, size = 13, color = gMuted) {
  return text ? (
    <Text style={{ color, fontSize: size, numberOfLines: 1, textOverflow: "ellipsis" }}>{text}</Text>
  ) : null;
}

// The ruler and every row share one axis from the last half-hour. A cell is as
// wide as its programme. The SDK clips it to the 60 or 90 minutes on show.
const gTimeTheme: Theme = { ...extensionTheme, onAccent: gInk, surface: "#1A283C", border: "#31445F",
  hover: gSurface, pressed: gSurface, danger: gLive, radius: 10, gap: 10, inset: 24, bodySize: 15,
  titleSize: 24, target: 44, motionMs: 0 };
// The SDK marks the guide's own time in the accent. Beside the now line it would
// read as a second now, so only the focused row keeps the accent.
const gQuietTheme: Theme = { ...gTimeTheme, accent: "transparent" };
const gTime = (focused: boolean) => focused ? gTimeTheme : gQuietTheme;
const gSpan = (wide: boolean) => wide ? 90 : 60;
type Airing = Guide["rows"][number]["next"];
// A row carries its own programme and the next one. Shorter ones leave room for
// more, which the host sends as `airings`. The SDK's track draws the first two.
function gTrack(row: () => Guide["rows"][number] | undefined, focused: () => boolean, time: () => string, wide: boolean, id: string) {
  const others = computed(() => {
    const item = row(), lead = Number(/:(\d{2})/.exec(time())?.[1] ?? 0) % 30, span = gSpan(wide);
    const all = (item as {airings?: readonly Airing[]} | undefined)?.airings ?? [];
    return all.flatMap(({title,timeSpan,startOffsetMinutes:a,endOffsetMinutes:b}) => {
      if (!title.trim() || a === undefined || b === undefined) return [];
      if (a === item!.next.startOffsetMinutes || (item!.state === "title" && a === item!.startOffsetMinutes)) return [];
      const start = Math.max(0,a+lead), end = Math.min(span,b+lead);
      return end > start ? [{title,timeSpan,start,length:end-start}] : [];
    });
  });
  const theme = gTimeTheme;
  const line = {marginHorizontal:theme.gap,fontSize:theme.bodySize,numberOfLines:1,textOverflow:"ellipsis"} as const;
  const percent = (minutes: number): `${number}%` => `${100*minutes/gSpan(wide)}%`;
  return <View style={{flex:1,minWidth:0,flexDirection:"row"}}>
    <TimelineRow theme={()=>gTime(focused())} time={time} compact={()=>!wide} row={row} testID={id}/>
    {()=>others().map((part,i)=><View testID={id+"-airing-"+i} style={{position:"absolute",top:3,bottom:3,
      left:percent(part.start),width:percent(part.length),overflow:"hidden",justifyContent:"center",pointerEvents:"none",
      backgroundColor:theme.surface,borderLeftWidth:1,borderColor:theme.border}}>
      {part.length>=8?<Text style={{...line,color:theme.text,fontWeight:"600"}}>{part.title}</Text>:null}
      {part.length>=15&&wide&&part.timeSpan?<Text style={{...line,color:theme.muted}}>{part.timeSpan}</Text>:null}
    </View>)}
  </View>;
}
// While the keys are in the menu only the button they are on is lit.
const gSection = (f: Guide, index: number, on: boolean) =>
  ({selected:on && !f.destinationFocus,focused:f.destinationFocus === index+1});
const gMenuWidth = 44;
const gGap = 5;
const gStation = (wide: boolean) => wide ? 142 : 74;
const isTouch = () => platform.idiom === "phone" || platform.idiom === "pad";

// The guide's time is its cursor, which browsing moves. The line marks now, so
// it takes the clock. The host names the day when the cursor is not on today.
function gNowAt(time: string, wide: boolean): `${number}%` | undefined {
  const label = /^(\d{1,2}):(\d{2})\s*(am|pm)?$/i.exec(time.trim());
  if (!label) return;
  const [, hour, minute, half] = label;
  const cursor = Number(minute) + 60 * (half ? Number(hour) % 12 + (/pm/i.test(half) ? 12 : 0) : Number(hour));
  const now = new Date();
  const at = now.getHours() * 60 + now.getMinutes() - cursor + cursor % 30;
  return at >= 0 && at < gSpan(wide) ? `${100 * at / gSpan(wide)}%` : undefined;
}
function gNowLine(time: () => string, wide: boolean) {
  const at = computed(() => gNowAt(time(), wide));
  return <View accessible={false} style={{position:"absolute",left:gStation(wide)+gGap,right:gMenuWidth+gGap,
      top:0,bottom:0,pointerEvents:"none"}}>
    {()=>at()?<View testID="cinema-now" style={{position:"absolute",left:at(),top:0,bottom:0,width:2,
      backgroundColor:gLive}}/>:null}
  </View>;
}
function gRuler(read: () => Guide, wide: boolean, width?: (points: number) => void) {
  const time = () => read().time;
  const actions = computed(() => [
    ...(read().earlier ? [{name:"earlier",label:"Earlier"}] : []),
    ...(read().later ? [{name:"later",label:"Later"}] : []),
  ]);
  return <View style={{flexDirection:"row",height:28,flexShrink:0,gap:gGap,alignItems:"center"}}>
    <View style={{width:gStation(wide)}}>{gLine("Channel",13)}</View>
    <View accessible accessibilityLabel={"Guide time "+time()} accessibilityActions={actions()}
      onAccessibilityAction={(e)=>(e.actionName === "later" ? read().later : read().earlier)?.()}
      onLayout={(e)=>width?.(e.bounds.size.width)} style={{flex:1,minWidth:0}}>
      <TimelineRuler theme={()=>gTime(false)} time={time} compact={()=>!wide} testID="cinema-ruler"/>
    </View>
    <View style={{width:gMenuWidth}}/>
  </View>;
}
function gNavigation(f: Guide, wide: boolean, home: Command) {
  return <View style={{flexDirection:"row",height:58,flexShrink:0,alignItems:"center",gap:8,paddingHorizontal:wide?24:10}}>
    {drawPills([homePill(f,home)])}
    <Scroll testID="cinema-top-navigation" horizontal style={{flex:1,height:54}}
      contentStyle={{flexDirection:"row",gap:8,alignItems:"center"}}>
      {drawPills(navPills(f,()=>f.compact ? f.now.run : f.toggleLayout))}
    </Scroll>
  </View>;
}
function gLogo(row:Guide["rows"][number],width:number,height:number) {
  return (
    <View style={{width,height,flexShrink:0,overflow:"hidden",borderRadius:10,
      alignItems:"center",justifyContent:"center",backgroundColor:"#1B2B42",paddingHorizontal:4}}>
      <View style={{width:width-8,height:Math.max(18,height-23),overflow:"hidden",borderRadius:6,pointerEvents:"none"}}>
        {row.logo?.()}
      </View>
      <Text style={{color:gText,textAlign:"center",fontSize:width<96?11:13,fontWeight:"700",
        numberOfLines:1,textOverflow:"ellipsis"}}>{row.channel}</Text>
    {row.playing?<View style={{position:"absolute",top:2,right:2,backgroundColor:"#68EFCB",borderRadius:8,paddingHorizontal:6}}>
      {gLine("▶",12,gInk)}</View>:null}
  </View>);
}
// A guide gap still has a cursor interval and can tune live.
// Only a visible programme has displayable airtime.
function gListing(row?: Guide["rows"][number]) {
  return row?.state === "title" && row.title
    ? row
    : { title: "", timeSpan: "", live: false };
}

// Android still presses a row when the finger that went down on it panned
// within it. A touch that moved is no choice, until the next touch. A key's or
// a screen reader's press has no clicks and stays one. Whatever is guarded stands
// in a watched view. Watching the whole guide would start its scrolls late.
const panned = { x: 0, y: 0, moved: false };
const panWatch = () => !isTouch() ? {} : {
  onTouchStartCapture: (e: GestureResponderEvent) => {
    if (e.touches.length === 1) Object.assign(panned, { x: e.pageX, y: e.pageY, moved: false });
  },
  onTouchMoveCapture: (e: GestureResponderEvent) => {
    if (Math.hypot(e.pageX - panned.x, e.pageY - panned.y) > 10) panned.moved = true;
  },
};
const unlessPanned = (run?: Command) => run && ((e: PressEvent) => {
  if (!panned.moved || !e.clickCount) run();
});

// A phone on its side takes the lower rows, still 66 points for a finger.
const gRowHeight = (wide: boolean) => wide || windowSize().height < 480 ? 66 : 76;
// The line naming the focused programme gives way first. Its row says the same.
const gFocusLine = () => windowSize().height >= 345;

// Only the rows scroll on Home, so what stands above them is cut to the window.
// Three rows stay in view beside the artwork. The channel strip, which repeats
// the rows, goes first, then the description. A phone on its side keeps one
// strip of buttons in place of the artwork.
function homeFrame(wide: boolean) {
  const height = windowSize().height, pitch = gRowHeight(wide) + 8;
  const room = height - 166; // Without navigation, tools, ruler and their gaps.
  const spare = room - 3 * pitch - 8;
  const full = wide ? Math.max(260, Math.min(380, height * 0.32)) : 214;
  const least = wide ? 196 : 172, small = 122, shelf = wide ? 156 : 140;
  if (spare - shelf - 8 >= least) return {hero: Math.min(full, spare - shelf - 8), shelf, detail: true};
  if (spare >= least) return {hero: Math.min(full, spare), shelf: 0, detail: true};
  if (room - small - 8 >= 2.4 * pitch) return {hero: small, shelf: 0, detail: false};
  return {hero: 0, shelf: 0, detail: false};
}

// The host sends nine rows at most, so in a tall window they grow to fill the
// page. Touch keeps one of them off it, to scroll to. The frame under a menu asks
// for the same height, or its rows would jump.
function gFilledRow(wide: boolean, compact: boolean) {
  const base = gRowHeight(wide), height = windowSize().height;
  const {hero, shelf} = homeFrame(wide);
  const page = compact ? height - 194 : height - 166 - (hero ? hero + 8 : 28) - (shelf ? shelf + 8 : 0);
  return Math.max(base,Math.floor(page/(isTouch() ? 8 : 9))-8);
}

function gBand(row:Guide["rows"][number],index:number,wide:boolean,keys:boolean,time:string,h:number,remote:boolean) {
  const reveal=gReveal((keys || !isTouch()) && row.focused,"end");
  const title=((row as {favorite?:boolean}).favorite?"★ ":"")+row.channel;
  const listing=gListing(row);
  return <View testID="guide-row" ref={reveal.ref} onLayout={reveal.onLayout}
    style={{flexDirection:"row",gap:gGap,height:h,flexShrink:0,alignItems:"stretch"}}>
    <View testID={"cinema-guide-"+index} accessible role={row.select?"button":undefined}
      hoverStyle={{opacity:0.86}} activeStyle={{opacity:0.67}} onPress={unlessPanned(row.select)}
      onLongPress={unlessPanned(row.menu)} onContextMenu={row.menu}
      accessibilityLabel={gJoin([title,listing.title,listing.timeSpan,row.playing?"Playing":""])}
      style={{flexDirection:"row",gap:gGap,flex:1,minWidth:0}}>
      {gLogo(row,gStation(wide),h)}
      {gTrack(()=>row,()=>row.focused && remoteAt() === undefined,()=>time,wide,"cinema-track-"+index)}
    </View>
    <View style={{width:gMenuWidth,justifyContent:"center"}}>{remote?null:gStep("cinema-guide-"+index+"-menu","•••",unlessPanned(row.menu),"Options for "+title)}</View>
  </View>
}
function gBands(f: Guide, wide: boolean) {
  return <View {...panWatch()} style={{gap:8,flexShrink:0}}>
    {f.rows.map((row,index)=>gBand(row,index,wide,f.keys,f.time,gFilledRow(wide,!!f.compact),onRemote(f)))}{gNowLine(()=>f.time,wide)}
  </View>;
}

export const guideReturn = "direct";
export const guideLayout = "backdrop";
// On a television Patina hands the remote's keys to the buttons around the rows.
export const guideControls = "keys";
// The sections are the row of buttons across the top. Patina marks its place there.
export const sectionMenu = "top";

function gShelf(first: Guide, wide: boolean, read?: GuideRead) {
  const h=wide?110:94;
  // Keep the native drag owner across the keys-to-touch repaint. Only the
  // cards retire with their offers. A touch repaint must not reveal over a drag.
  let shelf: ScrollRef | null = null;
  const touch = platform.idiom === "phone" || platform.idiom === "pad";
  const follow = (f: Guide) => !touch || f.keys || f === first;
  if (read) effect(() => {
    if (follow(read())) shelf?.scrollTo({x:0,animated:false});
  });
  const cards = () => {
    const f = read ? read() : first;
    return f.rows.map((row,i)=>{
      const reveal=gReveal(row.focused && follow(f));
      const w=wide?202:152;
      const listing=gListing(row);
      return <View ref={reveal.ref} onLayout={reveal.onLayout} testID={"cinema-channel-"+i}
        accessible role={row.select?"button":undefined} accessibilityLabel={gJoin([row.channel,listing.title])}
        hoverStyle={{opacity:0.86}} activeStyle={{opacity:0.67}} onPress={unlessPanned(row.select)} onLongPress={unlessPanned(row.menu)} onContextMenu={row.menu}
        style={{width:w,height:h,overflow:"hidden",borderRadius:14,backgroundColor:"#151E30",borderWidth:2,borderColor:row.focused?"#68EFCB":"#223149"}}>
        {gLogo(row,w-4,h-38)}
        <View style={{paddingHorizontal:12,height:34,justifyContent:"center"}}>
          {gLine(listing.title,14,"#F0F5FD")}
        </View>
      </View>;
    });
  };
  return <Scroll ref={node=>{shelf=node}} horizontal style={{height:h+6,flexShrink:0}}
    contentStyle={{flexDirection:"row",gap:10}}>
    {cards}
  </Scroll>
}

function gStrip(...parts: any[]) {
  return <View {...panWatch()} style={{height:54,flexShrink:0}}>
    <Scroll horizontal style={{height:54}} contentStyle={{flexDirection:"row",alignItems:"center",gap:7}}>{parts}</Scroll>
  </View>;
}

// What Home says about the focused programme.
function gHeadline(f: Guide, size: number) {
  const current=f.rows.find(row=>row.focused), listing=gListing(current);
  return <View testID="cinema-home-focus" style={{gap:8}}>
    <View style={{flexDirection:"row",height:24,alignItems:"center",gap:10,overflow:"hidden"}}>
      {gLine(listing.live?"LIVE":"ON THE GUIDE",13,"#68EFCB")}
      <View style={{flex:1,minWidth:0}}>{gLine(listing.title ? current?.channel||f.channel : "",15,gText)}</View><View>{gLine(listing.timeSpan,14,gMuted)}</View>
    </View>
    <Text style={{color:gText,height:size>26?60:36,fontSize:size,fontWeight:"800",numberOfLines:1,textOverflow:"ellipsis"}}>{listing.title||current?.channel||f.channel||f.groups.label}</Text>
  </View>;
}
function gFocus(f: Guide) {
  const row = f.rows.find(r=>r.focused), listing = gListing(row);
  return row ? gJoin([row.channel,listing.live?"LIVE":"",listing.title,listing.timeSpan]) : "";
}
const gFocusText = (text: string) => <Text testID="cinema-focus"
  style={{height:20,flexShrink:0,fontSize:15,color:gText,numberOfLines:1,textOverflow:"ellipsis"}}>{text}</Text>;

type GuideRead = () => Guide;
type GuideStamp = { key: number; frame: Guide };

// Views are visual slots only. A gesture belongs to the immutable offer
// at pointer-down, never to the current occupant of that position.
// Keys for visual rows only. Never look up an action, logo or permission by one.
// Host ids must be opaque and valid for one lease. A missing, empty or repeated
// id gets no identity: that row takes any free view and redraws, as today.
type RowId = string | number | null | undefined;

// Optional, from the host. Older hosts send none and rows keep their positions.
const rowKey = (row: Guide["rows"][number]): RowId => {
  const key: unknown = (row as {rowKey?: unknown}).rowKey;
  return typeof key === "string" ? key : undefined;
};

// One value holds the row, its place and its offer, so they cannot disagree.
type Place = {view: number; offer: number; index: number; row: Guide["rows"][number]};
type MountedLogo = (row: () => Guide["rows"][number] | undefined) => ReturnType<NonNullable<Guide["rows"][number]["logo"]>>;
// Only geometry is shared across offers. Each hit still captures its own commands.
const hitArea = {position:"absolute",left:0,right:0,top:0,bottom:0} as const;
const pillArea = {...hitArea,borderRadius:22} as const;

function mountedBand(item: () => Place, index: () => number, wide: boolean, height: () => number,
                     cursor: () => string, keys: () => boolean, follow: () => boolean, remote: () => boolean, logo?: MountedLogo) {
  const row = (): Guide["rows"][number] | undefined => item().row;
  const focused = computed(() => !!row()?.focused);
  const channel = computed(() => row()?.channel ?? "");
  const playing = computed(() => !!row()?.playing);
  const width = gStation(wide);
  const h = height;
  // A finger moves the page, and the guide's place follows it. Mark that place
  // only for keys and pointers, which move it themselves.
  const shown = computed(() => {
    const r = row();
    return r && r.focused && (remoteAt() !== undefined || isTouch() && !keys()) ? {...r, focused:false} : r;
  });
  let node: ViewRef | null = null;
  const reveal = () => {
    // Preserve native scroll until keyboard focus resumes, even on the same row.
    if (!focused() || !follow()) return;
    // Match a fresh guide by clamping to the origin until the focused band reaches the bottom.
    node?.reveal({horizontal:"nearest",vertical:"end",animated:false});
  };
  // Horizontal navigation changes the guide cursor without changing the focused channel.
  effect(() => { if (focused()) cursor(); reveal(); });
  const target = (offer: Place) => {
    const item = offer.row;
    const title = ((item as {favorite?:boolean}).favorite ? "★ " : "") + item.channel;
    const program = gListing(item);
    // Each hit is immutable for its offer. Bind values once when the key mounts.
    const {select, menu} = item;
    const role = select ? "button" : undefined;
    const name = gJoin([title,program.title,program.timeSpan,item.playing?"Playing":""]);
    return <View accessible role={role} accessibilityLabel={name}
      onPress={unlessPanned(select)} onLongPress={unlessPanned(menu)} onContextMenu={menu}
      style={hitArea}/>;
  };
  const menu = (offer: Place) => {
    const item = offer.row;
    if (!item.menu) return null;
    const title = ((item as {favorite?:boolean}).favorite ? "★ " : "") + item.channel;
    const id = "cinema-guide-"+offer.index+"-menu";
    const run = unlessPanned(item.menu);
    return <View testID={id} accessible role="button"
      accessibilityLabel={"Options for "+title} accessibilityState={{disabled:false,selected:false}}
      onPress={run} style={pillArea}/>;
  };
  const hasMenu = computed(() => !!row()?.menu && !remote());
  return <View testID="guide-row" ref={(v)=>{node=v}} onLayout={reveal}
    style={{flexDirection:"row",gap:gGap,height:h(),flexShrink:0,alignItems:"stretch"}}>
    <View testID={"cinema-guide-"+index()} hoverStyle={{opacity:0.86}} activeStyle={{opacity:0.67}}
      style={{flexDirection:"row",gap:gGap,flex:1,minWidth:0}}>
      <View accessible={false} style={{width,height:h(),flexShrink:0,overflow:"hidden",borderRadius:10,
        alignItems:"center",justifyContent:"center",backgroundColor:"#1B2B42",paddingHorizontal:4,pointerEvents:"none"}}>
        <View style={{width:width-8,height:Math.max(18,h()-23),overflow:"hidden",borderRadius:6,pointerEvents:"none"}}>
          {logo ? logo(() => { const r = row(); return r && (hostRow.get(r) ?? r); }) : row()?.logo?.()}
        </View>
        <Text style={{color:gText,textAlign:"center",fontSize:width<96?11:13,fontWeight:"700",
          numberOfLines:1,textOverflow:"ellipsis"}}>{channel()}</Text>
        {playing()?<View style={{position:"absolute",top:2,right:2,backgroundColor:"#68EFCB",borderRadius:8,paddingHorizontal:6}}>
          {gLine("▶",12,gInk)}</View>:null}
      </View>
      {gTrack(shown,()=>!!shown()?.focused,cursor,wide,"cinema-track-"+index())}
      <Each of={[item()]} key={(p: Place)=>p.offer}>{(p)=>target(p())}</Each>
    </View>
    <View style={{width:gMenuWidth,justifyContent:"center"}}>
      {hasMenu()?<View hoverStyle={{opacity:keys()?1:0.82}} activeStyle={{opacity:0.65}}
        style={{minHeight:44,minWidth:44,maxWidth:260,flexShrink:0,paddingHorizontal:13,
          borderRadius:22,alignItems:"center",justifyContent:"center",backgroundColor:gSurface}}>
        <Text accessibilityElementsHidden style={{pointerEvents:"none",color:gText,fontSize:15,
          fontWeight:"600",numberOfLines:1,textOverflow:"ellipsis"}}>•••</Text>
        <Each of={[item()]} key={(p: Place)=>p.offer}>{(p)=>menu(p())}</Each>
      </View>:null}
    </View>
  </View>;
}

// Only presentation follows the slot. Every accessible hit captures one offer.
function chromePill(id: string, label: string, run?: Command, state?: Look, name = label) {
  const remote = !!state?.remote;
  return { id, label, run, name, remote, ...pillLook(id, remote, run, state) };
}
type Pill = ReturnType<typeof chromePill> & {route?: Command};
function chromeList(stamps: () => readonly GuideStamp[], keys: () => boolean, project: (frame: Guide) => (Pill|null)[]) {
  const slots = computed(() => {
    const {key,frame} = stamps()[0]!;
    return project(frame).filter((p): p is Pill => !!p?.label).map(p=>({...p,key}));
  });
  // As before retention, keys put out a resting mouse's highlight. frame.keys is
  // the app's input mode. Keep hoverStyle present or NSH stops tracking hover.
  return <Each of={slots()} key={p=>p.id}>{slot=>{
    const label = computed(()=>slot().label);
    const color = computed(()=>slot().color);
    const background = computed(()=>slot().background);
    const hit = (p: Pill & {key:number}) => {
      const {id, name, run, selected, route, key} = p;
      const reveal = gReveal(p.focused);
      const state = {disabled:!run, selected};
      const press = run ? ()=>{ if (route || stamps()[0]?.key === key) run(); } : undefined;
      const onLayout = reveal.onLayout;
      return <View testID={id} accessible role="button" accessibilityLabel={name}
        accessibilityState={state} ref={reveal.ref} onLayout={onLayout} onPress={press}
        style={pillArea}/>;
    };
    return <View testID={slot().id+"-face"} hoverStyle={{opacity:keys()?1:0.82}} activeStyle={{opacity:0.65}}
      style={{minHeight:44,minWidth:44,maxWidth:260,flexShrink:0,paddingHorizontal:13,
        borderRadius:22,alignItems:"center",justifyContent:"center",backgroundColor:background()}}>
      <Text accessibilityElementsHidden style={{pointerEvents:"none",color:color(),fontSize:15,
        fontWeight:"600",numberOfLines:1,textOverflow:"ellipsis"}}>{label()}</Text>
      <Each of={[slot()]} key={p=>(p.remote && p.focused ? "on/"+p.key : p.route ?? p.key)}>{p=>untracked(()=>hit(p()))}</Each>
    </View>;
  }}</Each>;
}

// Optional, from the host, and only on a television. The remote's keys since it
// came to the guide's buttons, oldest first: u, d, l, r and o for OK.
type Remote = Readonly<{ active: boolean; entry: number; keys: string; leave: Command }>;
const remoteOf = (f: Guide) => (f as Guide & { controls?: Remote }).controls;
const onRemote = (f: Guide) => !!remoteOf(f);
const chromeControl = (id: string, c: Control, fallback: string, remote = false) =>
  chromePill(id,c.label || (c.run ? fallback : ""),c.run,{...c,remote});
const shown = (pills: readonly (Pill|null)[]) => pills.filter((p): p is Pill => !!p?.label);
// Every button around the rows, in the order it is drawn. Both pages draw these,
// and a remote walks them (controlRows).
function homePill(f: Guide, run?: Command) {
  return chromePill(f.compact?"cinema-home-open":"cinema-home-reset","Home",run,{selected:!f.compact,remote:onRemote(f)});
}
function navPills(f: Guide, here: (item: NonNullable<Guide["navigation"]>[number]) => Command | undefined): Pill[] {
  return (f.navigation ?? []).map((item,i)=>chromePill("cinema-nav-"+i,item.label,item.selected ? here(item) : item.run,
    {...gSection(f,i,!!f.compact && item.selected),remote:onRemote(f)}));
}
function previewPill(f: Guide) {
  const {preview} = f;
  return preview.playing && preview.open
    ? chromePill("cinema-guide-preview","Return to player",preview.open,{selected:preview.focused,remote:onRemote(f)}) : null;
}
function chromeTools(f: Guide): Pill[] {
  const current = f.rows.find(row=>row.focused), remote = onRemote(f);
  return shown([
    chromePill("cinema-guide-groups",f.columnsOpen?"Close groups":"Groups  ▾",f.columnsOpen?f.closeColumns:f.groups.run,{selected:f.columnsOpen,remote}),
    chromeControl("cinema-guide-now",f.now,"Now",remote),
    f.compact ? previewPill(f) : null,
    f.allChannels?chromeControl("cinema-schedule-all",f.allChannels,"All channels",remote):null,
    f.favorites?chromeControl("cinema-home-favorites",f.favorites,"Favorites",remote):null,
    // A row's own button would need a way into each row, so a remote has one here.
    f.compact && remote && current?.menu?chromePill("cinema-guide-options","Options",current.menu,{remote},"Options for "+current.channel):null,
    !current?chromeControl("cinema-guide-menu",f.menu,"Menu",remote):null,
  ]);
}
const watchPill = (f: Guide, run?: Press) => {
  const current = f.rows.find(row=>row.focused);
  return current?.select ? gPill("cinema-home-play",current.live?"Watch live":"Open",run,{selected:!f.preview.focused && !onRemote(f),remote:onRemote(f)}) : null;
};
const drawPills = (pills: readonly (Pill|null)[]) => pills.map(p=>p &&
  gPill(p.id,p.label,p.run,{focused:p.focused,selected:p.selected,destructive:p.destructive,remote:p.remote},p.name));

type Stop = { id: string; run: Command; rows?: boolean };
// What a remote walks: the drawn buttons that do something, row by row. `rows`
// marks a button that changes the lineup, so the remote goes on in it.
function controlRows(f: Guide, hero: boolean): Stop[][] {
  const current = f.rows.find(row=>row.focused);
  const LINEUP = ["cinema-home-open","cinema-home-reset","cinema-guide-now","cinema-schedule-all","cinema-home-favorites"];
  const stops = (pills: readonly (Pill|null)[]) => shown(pills).flatMap((p): Stop[] =>
    p.run ? [{id:p.id,run:p.run,rows:LINEUP.includes(p.id)}] : []);
  const section = f.navigation?.findIndex(item=>item.selected) ?? -1;
  const nav = stops([homePill(f,f.compact ? f.toggleLayout : f.now.run),
    ...navPills(f,()=>f.compact ? f.now.run : f.toggleLayout)])
    .map(stop=>stop.id === "cinema-nav-"+section ? {...stop,rows:true} : stop);
  const tools = stops(chromeTools(f));
  if (f.compact) return [nav,tools].filter(row=>row.length);
  const actions: Stop[] = [...stops([previewPill(f)]),
    ...(current?.select ? [{id:"cinema-home-play",run:current.select}] : []),
    ...(f.toggleLayout ? [{id:"cinema-home-guide",run:f.toggleLayout,rows:true}] : []),
    ...(current?.menu ? [{id:"cinema-home-options",run:current.menu}] : [])];
  return (hero ? [nav,actions,tools] : [nav,[...actions,...tools]]).filter(row=>row.length);
}

// The host tells which keys were pressed since the remote came to the buttons.
// It keeps the place while a menu, the groups or another page is in front.
function walkControls(read: GuideRead) {
  const opened = remoteOf(untracked(read));
  let entry = opened?.entry, done = opened?.keys.length ?? 0;
  let last: string | undefined = untracked(remoteAt);
  let leaving = false;
  // The way back up or down returns to the button it left.
  let columns: Record<number,string> = {};
  effect(() => {
    const f = read(), controls = remoteOf(f);
    windowSize();
    untracked(() => {
      if (!controls?.active) {
        leaving = false;
        if (remoteAt() !== undefined) { last = remoteAt(); remoteAt.set(undefined); }
        return;
      }
      if (leaving) return controls.leave();
      if (controls.entry !== entry) { entry = controls.entry; done = 0; columns = {}; }
      const width = windowSize().width-f.columnsWidth;
      const rows = controlRows(f,homeFrame(width>=720 && windowSize().height>=480).hero > 0);
      if (!rows.length) return controls.leave();
      let y = rows.findIndex(row=>row.some(stop=>stop.id === (remoteAt() ?? last)));
      let x = y < 0 ? 0 : rows[y]!.findIndex(stop=>stop.id === (remoteAt() ?? last));
      if (y < 0) y = rows.length-1;
      const keys = controls.keys.slice(done);
      done = controls.keys.length;
      for (const key of keys) {
        const row = rows[y]!, stop = row[x]!;
        if (key === "l") x = Math.max(0,x-1);
        else if (key === "r") x = Math.min(row.length-1,x+1);
        else if (key === "o") {
          leaving = !!stop.rows;
          stop.run();
          break;
        } else {
          const to = y + (key === "u" ? -1 : 1);
          if (to >= rows.length) { leaving = true; break; }
          if (to < 0) continue;
          columns[y] = stop.id;
          const back = rows[to]!.findIndex(({id})=>id === columns[to]);
          x = back < 0 ? Math.min(x,rows[to]!.length-1) : back;
          y = to;
        }
        if (key === "l" || key === "r") columns = {};
      }
      last = rows[y]![x]!.id;
      remoteAt.set(last);
    });
    // The button's own command may retire this frame, so leave with the next one.
    if (leaving) queueMicrotask(() => untracked(() => {
      const now = remoteOf(read());
      if (leaving && now?.active) now.leave();
    }));
  });
  cleanup(() => remoteAt.set(undefined));
}

// The host sends the rows around its place, never the whole list. Wheels and
// the D-pad move that place. A finger scrolls the page natively, and the place
// follows the middle of the page, so the next rows are there before the finger
// is. Empty runway stands in for the rows that left. Nothing here selects.
const RUNWAY = 50;
const MIDDLE = 4;
const WINDOW = 9;

// How many rows a finger had scrolled past the first of these. A menu draws the
// guide anew, twice, and the rows must not jump behind it. A count holds when a
// resize changes the rows' height, where points would not.
type Spot = { at?: (f: Guide) => number };

function touchRows(read: GuideRead, pitch: () => number, page: () => ScrollRef | null, spot?: Spot) {
  let y = 0, view = 0, top = 0, way = 0, before = 0;
  let held = new Map<string, number>();
  let spent: Guide | undefined;
  // Once the list's start was seen, before is exact and needs no more runway.
  let exact = false;
  let landing: number | undefined;
  const place = (f: Guide) => f.rows.findIndex(row => row.focused);
  const atStart = (f: Guide) => !f.rowUp || (f.rows.length === WINDOW && place(f) < MIDDLE);
  // Where a row stands on the page. Its identity never finds a command.
  const names = (f: Guide) => {
    const all = f.rows.map(row => rowKey(row) || "name " + row.channel);
    return new Map(all.flatMap((name,index): [string, number][] =>
      all.indexOf(name) === all.lastIndexOf(name) ? [[String(name),index]] : []));
  };
  // The page can still have its old height here, and stop the jump short.
  const go = (to: number) => {
    y = Math.max(0,to);
    page()?.scrollTo({y,animated:false});
    if (landing !== undefined) cancelAnimationFrame(landing);
    landing = requestAnimationFrame(() => {
      landing = undefined;
      page()?.scrollTo({y,animated:false});
    });
  };
  cleanup(() => { if (landing !== undefined) cancelAnimationFrame(landing); });
  const first = untracked(read);
  exact = atStart(first);
  // Only a finger scrolls into the runway. Keys and wheels reveal the row at the
  // page's end, and would leave the runway standing above the rows as a blank band.
  before = isTouch() && !atStart(first) ? RUNWAY : 0;
  held = names(first);
  let drawn = untracked(pitch);
  const start = {y: (before + untracked(() => spot?.at?.(first) ?? 0)) * drawn};
  y = start.y;
  if (spot) spot.at = f => {
    const [name] = names(f).keys();
    return !isTouch() || f.keys || name === undefined || held.get(name) !== 0 ? 0 : Math.max(0,y / drawn - before);
  };
  const runway = signal(before);
  // A resize changes the rows' height, also under a jump that has yet to land.
  // Keep the same rows on the page.
  effect(() => {
    const now = pitch();
    if (now === drawn) return;
    const to = y / drawn * now;
    drawn = now;
    if (isTouch()) go(to);
  });
  effect(() => {
    const f = read(), next = names(f);
    if (!isTouch() || !f.rows.length) return;
    const kept = [...next.keys()].find(name => held.has(name));
    let to = kept === undefined ? NaN : before + held.get(kept)! - next.get(kept)!;
    held = next;
    if (Number.isNaN(to)) {
      // Another list, or a jump. Show it from its place.
      exact = atStart(f);
      to = !exact ? RUNWAY : 0;
      way = 0;
      before = to;
      runway.set(to);
      go(to * pitch());
      return;
    }
    let moved = 0;
    if (atStart(f)) {
      moved = -to;
      exact = true;
    } else if (!exact && to < 1) moved = RUNWAY;
    before = to + moved;
    runway.set(before);
    if (moved) go(y + moved * pitch());
    follow();
  });
  function follow() {
    const f = untracked(read), at = place(f);
    if (!isTouch() || !way || !view || at < 0 || f === spent || f.keys || f.covered || behindDrawer(f)) return;
    let steps = Math.floor((y + view / 2 - top) / untracked(pitch)) - before - at;
    steps = Math.max(-WINDOW,Math.min(WINDOW,steps));
    if (steps * way <= 0) return;
    spent = f;
    if (f.wheelRows) f.wheelRows(steps);
    else (steps > 0 ? f.rowDown : f.rowUp)?.();
  }
  return {
    start,
    before: () => runway() * pitch(),
    // Past the middle the host holds the end of the list. Then the page ends.
    after: () => {
      const f = read(), at = place(f);
      return isTouch() && f.rowDown && f.rows.length - at > MIDDLE ? (MIDDLE + 1) * pitch() : 0;
    },
    onLayout: (offset: number) => { top = offset; },
    onScroll: (e: ScrollEvent) => {
      view = e.size.height;
      if (landing !== undefined) return;
      way = Math.sign(e.offset.y - y) || way;
      y = e.offset.y;
      follow();
    },
  };
}

// Sideways, half an hour of finger is half an hour of guide.
function timeDrag(read: GuideRead, half: () => number) {
  if (!isTouch()) return {};
  let from: number | undefined;
  let spent: Guide | undefined;
  const end = () => { from = undefined; };
  return {
    panActivation: {activeOffsetX: 12, failOffsetY: 12},
    onResponderGrant: (e: GestureResponderEvent) => { from = e.pageX; },
    onResponderMove: (e: GestureResponderEvent) => {
      const step = half(), f = untracked(read);
      if (from === undefined || !step || f === spent) return;
      const by = from - e.pageX;
      if (Math.abs(by) < step) return;
      const run = by > 0 ? f.later : f.earlier;
      if (!run) { from = e.pageX; return; }
      spent = f;
      from -= Math.sign(by) * step;
      run();
    },
    onResponderRelease: end,
    onResponderTerminate: end,
  };
}

function guideRows(read: GuideRead, stamps: () => readonly GuideStamp[], wide: boolean,
                   height: () => number, page: () => ScrollRef | null, spot?: Spot) {
  // Optional host renderer, one per lease. Older hosts draw a logo per projection.
  const hook: unknown = untracked(() => (read() as {mountedLogo?: unknown}).mountedLogo);
  const logo = typeof hook === "function" ? hook as MountedLogo : undefined;
  const keys = computed(() => read().keys);
  const time = computed(() => read().time);
  const assign = recycledKeys();
  const places = computed((): Place[] => {
    const {key, frame} = stamps()[0]!;
    const views = assign(frame.rows.map(rowKey));
    return frame.rows.map((row,index)=>({view:views[index]!,offer:key,index,row}));
  });
  const input = createGuideInput(read);
  const touch = touchRows(read,()=>height()+8,page,spot);
  let axis = 0;
  const follow = () => !isTouch() || keys();
  const remote = computed(() => onRemote(read()));
  return {
    start: touch.start,
    onScroll: touch.onScroll,
    scrollable: input.scrollable,
    ruler: gRuler(read,wide,(points)=>{axis=points;}),
    view: <View onLayout={(e)=>touch.onLayout(e.bounds.origin.y)} {...timeDrag(read,()=>axis*30/gSpan(wide))} {...panWatch()}
      style={{flexShrink:0,paddingTop:touch.before(),paddingBottom:touch.after()}}>
      <View testID="cinema-rows" onWheel={input.wheel()} style={{gap:8,flexShrink:0}}>
        <Each of={places()} key={(p: Place)=>p.view}>{(p,index)=>mountedBand(p,index,wide,height,time,keys,follow,remote,logo)}</Each>
        {gNowLine(time,wide)}
      </View>
    </View>,
  };
}

function mountedTimeline(read: GuideRead, wide: boolean) {
  let serial = 0;
  const stamps = computed(() => [{key: ++serial, frame: read()}]);
  const keys = computed(() => read().keys);
  const empty = computed(() => read().emptyMessage);
  // Match gControl's fallback and keep an absent action out of the keyed list.
  const noActions: readonly GuideStamp[] = [];
  const actions = computed(() => {
    const current = stamps();
    const action = current[0]!.frame.emptyAction;
    return action.label || action.run ? current : noActions;
  });
  const height = computed(() => gFilledRow(wide,true));
  let page: ScrollRef | null = null;
  const rows = guideRows(read,stamps,wide,height,()=>page);
  const focus = computed(() => gFocus(read()));
  const home = (f: Guide): Pill[] => {
    const route = (f as Routed).pageRoute, run = f.toggleLayout && (route ?? f.toggleLayout);
    return [{...homePill(f,run && (()=>{
      page?.scrollTo({y:0,animated:false});
      run();
    })),route}];
  };
  return <View testID="cinema-guide" style={{flex:1,minHeight:0,backgroundColor:gInk}}>
    <View style={{flexDirection:"row",height:58,flexShrink:0,alignItems:"center",gap:8,paddingHorizontal:wide?24:10}}>
      {chromeList(stamps,keys,home)}
      <Scroll testID="cinema-top-navigation" horizontal style={{flex:1,height:54}}
        contentStyle={{flexDirection:"row",gap:8,alignItems:"center"}}>
        {chromeList(stamps,keys,f=>navPills(f,()=>f.now.run))}
      </Scroll>
    </View>
    <View style={{flex:1,minHeight:0,marginLeft:read().columnsWidth,paddingHorizontal:wide?24:10,paddingTop:10,gap:8}}>
      <View style={{height:54,flexShrink:0}}>
        <Scroll horizontal style={{height:54}} contentStyle={{flexDirection:"row",alignItems:"center",gap:7}}>
          {chromeList(stamps,keys,f=>chromeTools(f))}
        </Scroll>
      </View>
      {gFocusLine() ? gFocusText(focus()) : null}
      {rows.ruler}
      <Scroll ref={(v)=>{page=v}} testID="cinema-channel-scroll" onScroll={rows.onScroll} contentOffset={rows.start}
        scrollable={rows.scrollable()}
        style={{flex:1,minHeight:0}} contentStyle={{paddingBottom:8}}>
      {rows.view}
      {empty()?<Text style={{color:gText,fontSize:17,paddingVertical:14}}>{empty()}</Text>:null}
      <View style={{flexDirection:"row"}}>
        <Each of={actions()} key={(s: GuideStamp)=>s.key}>{s=>gControl("cinema-guide-empty-action",s().frame.emptyAction,"Action")}</Each>
      </View>
      </Scroll>
    </View>
  </View>;
}

// Groups and the rail are modal drawers when they take no column of the guide.
// Pointers stop at the drawer. Assistive activation does not, so the guide
// behind it leaves the accessibility tree and its commands do nothing.
const behindDrawer = (f: Guide) => f.columnsOpen && !f.columnsWidth;
const idle: Command = () => {};
// The host draws a logo only for its own row object, so a quiet copy leads back to it.
const hostRow = new WeakMap<object, Guide["rows"][number]>();
const quietRow = (row: Guide["rows"][number], hush: (run?: Command) => Command | undefined) => {
  const quiet = { ...row, select: hush(row.select), menu: hush(row.menu) };
  hostRow.set(quiet, row);
  return quiet;
};

// Same labels, states and offered or absent commands, so nothing looks different.
function quietGuide(f: Guide): Routed {
  const hush = (run?: Command) => run && idle;
  const calm = (c: Control): Control => ({ ...c, run: hush(c.run) });
  const maybe = (c?: Control) => c && calm(c);
  return { ...f,
    pageRoute: hush((f as Routed).pageRoute), toggleLayout: hush(f.toggleLayout), switchPage: hush(f.switchPage), home: hush(f.home),
    openRail: hush(f.openRail), closeColumns: hush(f.closeColumns),
    ...{wheelRows: undefined}, rowUp: hush(f.rowUp), rowDown: hush(f.rowDown), rowsUp: hush(f.rowsUp), rowsDown: hush(f.rowsDown),
    earlier: hush(f.earlier), later: hush(f.later),
    navigation: f.navigation?.map(item => ({ ...item, run: idle })),
    addPlaylist: maybe(f.addPlaylist), favorites: maybe(f.favorites), allChannels: maybe(f.allChannels),
    emptyAction: calm(f.emptyAction), menu: calm(f.menu), now: calm(f.now), groups: calm(f.groups),
    preview: { ...f.preview, open: hush(f.preview.open) },
    rows: f.rows.map(row => quietRow(row, hush)) };
}

function guideView(f: Guide) {
  return behindDrawer(f)
    ? <View accessibilityElementsHidden style={{flex:1,minHeight:0}}>{renderGuide(quietGuide(f))}</View>
    : renderGuide(f);
}

export function mountedGuide(live: GuideRead) {
  const behind = computed(() => behindDrawer(live()));
  const read = computed(() => behind() ? quietGuide(live()) : live());
  const timeline = computed(() => !!read().compact && !read().covered);
  const wide = computed(() => windowSize().width-read().columnsWidth>=720 && windowSize().height>=480);
  // Whatever changes Home's frame, or withdraws TV Guide, mounts a new button.
  const home = computed(() => {
    const f = read();
    return !f.compact && !f.covered && f.toggleLayout ? "home/" + f.columnsWidth : "";
  });
  const spot: Spot = {};
  walkControls(read);
  return <View accessibilityElementsHidden={behind()} style={{flex:1,minHeight:0}}>
    {() => {
      if (timeline()) {
        spot.at = undefined;
        return mountedTimeline(read,wide());
      }
      if (!home()) return renderGuide(read(),spot);
      const w = wide();
      windowSize();
      return untracked(()=>mountedHome(read,w,spot));
    }}
  </View>;
}

// Opening TV Guide is the host's route, not an offer about content. The host
// owns its identity and withdraws it. Older hosts send none: then the button
// follows each offer, as every other button does.
type Routed = Guide & { pageRoute?: Command };
function routeButton(read: () => Guide, offer: (f: Guide) => Command | undefined,
                     draw: (run: Command, keys: () => boolean) => any) {
  const run = computed(() => {
    const f: Routed = read(), offered = offer(f);
    return offered && (f.pageRoute ?? offered);
  });
  return <Each of={run() ? [run()!] : []} key={(command) => command}>
    {(command) => () => {
      remoteAt(); // Lit and put out in place. It never changes off a television.
      return untracked(() => draw(command(), () => read().keys));
    }}
  </Each>;
}

function mountedHome(read: GuideRead, wide: boolean, spot: Spot) {
  const first = untracked(read);
  const {hero, shelf, detail} = homeFrame(wide);
  let page: ScrollRef|null = null;
  let serial = 0;
  const stamps = computed(() => [{key: ++serial, frame: read()}]);
  const rows = guideRows(read,stamps,wide,()=>gFilledRow(wide,false),()=>page,spot);
  const part = (draw: (f: Guide, current: Guide["rows"][number]|undefined) => any) => () => {
    const f = read();
    return draw(f, f.rows.find(row=>row.focused));
  };
  const actions = [
    part((f,current)=>[...drawPills([previewPill(f)]), watchPill(f,unlessPanned(current?.select))]),
    routeButton(read,f=>f.toggleLayout,(run,keys)=>gPill("cinema-home-guide","TV Guide",run,{remote:onRemote(untracked(read))},"TV Guide",keys)),
    part((f,current)=>gStep("cinema-home-options","Options",unlessPanned(current?.menu),"Options",onRemote(f))),
  ];
  return <View testID="cinema-guide" style={{flex:1,minHeight:0,backgroundColor:gInk}}>
    {part(f=>gNavigation(f,wide,()=>{
      if(f.columnsOpen) f.closeColumns?.();
      else f.now.run?.();
    }))}
    <View style={{flex:1,minHeight:0,marginLeft:first.columnsWidth,paddingHorizontal:wide?24:10,paddingTop:10,gap:8}}>
      {hero ? <View testID="cinema-live-home" {...panWatch()}
        style={{height:hero,flexShrink:0,overflow:"hidden",
          borderRadius:18,paddingHorizontal:wide?32:14,gap:8,justifyContent:"center"}}>
        {part(f=>[
          mBackdrop(4),
          gHeadline(f,wide&&detail?44:26),
          detail?gAbout(f):null,
        ])}
        <View style={{height:46}}>
          <Scroll horizontal style={{height:46}} contentStyle={{flexDirection:"row",gap:8,alignItems:"center"}}>{actions}</Scroll>
        </View>
      </View> : gFocusLine() ? part(f=>gFocusText(gFocus(f))) : null}
      {shelf ? <View {...panWatch()} style={{height:shelf,flexShrink:0,gap:8,paddingTop:6}}>
        {part(f=>gLine(gJoin([f.groups.label,f.time]),17,gText))}
        {gShelf(first,wide,read)}
      </View> : null}
      {hero ? gStrip(part(f=>drawPills(chromeTools(f)))) : gStrip(...actions,part(f=>drawPills(chromeTools(f))))}
      {rows.ruler}
      <Scroll ref={(node)=>{page=node}} testID="cinema-home-scroll" onScroll={rows.onScroll} contentOffset={rows.start}
        scrollable={rows.scrollable()} style={{flex:1,minHeight:0}} contentStyle={{paddingBottom:8}}>
        {rows.view}
        {part(f=>gEmpty(f))}
      </Scroll>
    </View>
  </View>;
}

function gAbout(f: Guide) {
  const {title} = gListing(f.rows.find(row=>row.focused));
  return <Text style={{color:"#D7E1E9",maxWidth:680,height:42,lineHeight:21,fontSize:15,numberOfLines:2,textOverflow:"ellipsis"}}>{title && f.description || " "}</Text>;
}
function gEmpty(f: Guide) {
  return [
    f.emptyMessage ? <Text style={{ color: gText, fontSize: 17, paddingVertical: 14 }}>{f.emptyMessage}</Text> : null,
    <View style={{ flexDirection: "row" }}>{gControl("cinema-guide-empty-action", f.emptyAction, "Action")}</View>,
  ];
}

// One whole frame: under a menu, and for a host that mounts no guide.
function renderGuide(f: Guide, spot?: Spot) {
  const current=f.rows.find(row=>row.focused);
  const width=windowSize().width-f.columnsWidth;
  const wide=width>=720 && windowSize().height>=480;
  let page:ScrollRef|null=null;
  const home=()=>{
    page?.scrollTo({y:0,animated:false});
    if(f.compact) f.toggleLayout?.();
    else if(f.columnsOpen) f.closeColumns?.();
    else f.now.run?.();
  };
  const {hero, shelf, detail}=f.compact?{hero:0,shelf:0,detail:false}:homeFrame(wide);
  const actions=f.compact||f.covered?[]:[
    ...drawPills([previewPill(f)]), watchPill(f,unlessPanned(current?.select)),
    gStep("cinema-home-guide","TV Guide",f.toggleLayout,"TV Guide",onRemote(f)),
    gStep("cinema-home-options","Options",unlessPanned(current?.menu),"Options",onRemote(f)),
  ];
  return <View testID="cinema-guide" style={{flex:1,minHeight:0,backgroundColor:gInk}}>
    {gNavigation(f,wide,home)}
    <View style={{flex:1,minHeight:0,marginLeft:f.columnsWidth,paddingHorizontal:wide?24:10,paddingTop:10,gap:8}}>
      {/* Keep the guide rows in place under a menu without drawing covered metadata or controls. */}
      {hero && f.covered ? (
        <View accessible={false} style={{height:hero+(shelf?shelf+8:0),
          flexShrink:0,overflow:"hidden",borderRadius:18,pointerEvents:"none"}}>
          {mBackdrop(4)}
        </View>
      ) : null}
      {hero && !f.covered ? <View testID="cinema-live-home" {...panWatch()}
        style={{height:hero,flexShrink:0,overflow:"hidden",
          borderRadius:18,paddingHorizontal:wide?32:14,gap:8,justifyContent:"center"}}>
        {mBackdrop(4)}
        {gHeadline(f,wide&&detail?44:26)}
        {detail?gAbout(f):null}
        <View style={{height:46}}>
          <Scroll horizontal style={{height:46}} contentStyle={{flexDirection:"row",gap:8,alignItems:"center"}}>{actions}</Scroll>
        </View>
      </View>:null}
      {shelf && !f.covered ?
        <View {...panWatch()} style={{height:shelf,flexShrink:0,gap:8,paddingTop:6}}>
          {gLine(gJoin([f.groups.label,f.time]),17,gText)}{gShelf(f,wide)}
        </View>:null}
      {!hero && gFocusLine() ? gFocusText(f.covered?"":gFocus(f)) : null}
      {hero ? gStrip(drawPills(chromeTools(f))) : gStrip(...actions,drawPills(chromeTools(f)))}
      {gRuler(()=>f,wide)}
      <Scroll ref={(node)=>{page=node}} contentOffset={{y:f.compact?0:untracked(()=>spot?.at?.(f) ?? 0)*(gFilledRow(wide,false)+8)}} style={{flex:1,minHeight:0}} contentStyle={{paddingBottom:8}}>
        {gBands(f,wide)}
        {gEmpty(f)}
      </Scroll>
    </View>
  </View>;
}

const tones = ["#184959", "#4A365D", "#883E42", "#284574", "#255A50", "#87512B"];

// Cinema's fixed palette: black canvas, smoked glass, white text and a white focus fill.
const mInk = "#090C13";
const mText = "#FFFFFF";
const mSoft = "#E6ECF5";
const mDim = "#BDCADC";
const mGlass = "#1D2638E6";
const mPicked = "#25534E";
const mCaption = "#151E2D";
const mBlank = "#3A3336";
const mLine = "#FFFFFF1F";
const mRed = "#FF9C93";

const mFill = { position: "absolute", top: 0, right: 0, bottom: 0, left: 0 } as const;
const mRow = { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 6 } as const;

// A frame can be replaced before its first layout.
function mReveal(focused?: boolean) {
  let node: ViewRef | null = null;
  return {
    ref: focused ? (current: ViewRef | null) => { node = current; } : undefined,
    onLayout: focused
      ? () => {
          node?.reveal({ horizontal: "nearest", vertical: "nearest", animated: false });
          node = null;
        }
      : undefined,
  };
}

/** Decorative only: hidden from accessibility and never a press target. */
function mPhoto(index: number, shades: readonly string[]) {
  const tint = tones[index % tones.length] ?? tones[0];
  return (
    <View accessible={false} style={{ ...mFill, overflow: "hidden", pointerEvents: "none" }}>
      <View accessible={false} style={{ ...mFill, backgroundImage: `linear-gradient(to right, ${mInk} 0%, ${tint} 100%)` }} />
      {shades.map((shade) => (
        <View accessible={false} style={{ ...mFill, backgroundImage: shade }} />
      ))}
    </View>
  );
}

function mBackdrop(index: number) {
  return mPhoto(index, [
    windowSize().width < 720 ? `linear-gradient(to right, ${mInk}F2 0%, ${mInk}B0 65%, ${mInk}70 100%)` : `linear-gradient(to right, ${mInk}E6 0%, ${mInk}A0 36%, ${mInk}1A 70%, ${mInk}00 100%)`,
    `linear-gradient(to bottom, ${mInk}73 0%, ${mInk}00 20%, ${mInk}33 42%, ${mInk}D9 68%, ${mInk} 88%)`,
  ]);
}

// Picture on top, progress along its lower edge, as on Cinema's shelf cards.
function mCardArt(index: number, value: number) {
  return (
    <View style={{ width: "100%", aspectRatio: 2.1, overflow: "hidden", backgroundColor: mBlank }}>
      {mPhoto(1 + ((3 + index) % 6), [`linear-gradient(to bottom, ${mInk}00 60%, ${mInk}59 100%)`])}
      {value ? (
        <View style={{ position: "absolute", right: 0, bottom: 0, left: 0, height: 4, backgroundColor: "#FFFFFF59" }}>
          <View style={{ height: 4, width: `${value}%`, backgroundColor: "#68EFCB" }} />
        </View>
      ) : null}
    </View>
  );
}

function mCardText(title: string, value: number, focused: boolean) {
  return (
    <View style={{ paddingHorizontal: 14, paddingVertical: 10, gap: 2, minHeight: 62 }}>
      <Text
        style={{
          color: focused ? mInk : mText,
          fontSize: 17,
          fontWeight: "600",
          numberOfLines: 2,
          textOverflow: "ellipsis",
        }}
      >
        {title}
      </Text>
      {value ? (
        <Text style={{ color: focused ? "#4A4648" : mDim, fontSize: 14, fontWeight: "500", numberOfLines: 1 }}>
          {mWatched(value)}
        </Text>
      ) : null}
    </View>
  );
}

type mPillProps = {
  id: string;
  label: string;
  name?: string;
  run?: Command;
  focused?: boolean;
  selected?: boolean;
  destructive?: boolean;
  large?: boolean;
  wide?: boolean;
};

// White fill means focused only. A selected pill is lighter glass, so the two never look alike.
function mPill({ id, label, name, run, focused, selected, destructive, large, wide }: mPillProps) {
  if (!run && !label) return null;
  const reveal = mReveal(focused);
  return (
    <View
      testID={id}
      accessible
      role="button"
      accessibilityLabel={name ?? label}
      accessibilityState={{ disabled: !run, selected: !!selected }}
      hoverStyle={{opacity:0.84}} activeStyle={{opacity:0.64}} onPress={run}
      ref={reveal.ref}
      onLayout={reveal.onLayout}
      style={{
        width: wide ? "100%" : undefined,
        minHeight: large ? 54 : 44,
        minWidth: large ? 54 : 44,
        maxWidth: "100%",
        flexShrink: 0,
        paddingHorizontal: large ? 24 : 16,
        borderWidth: 1,
        borderRadius: 27,
        borderColor: focused ? mText : mLine,
        backgroundColor: focused || large && !destructive ? "#68EFCB" : selected ? mPicked : mGlass,
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      <Text
        style={{
          color: focused || large && !destructive ? (destructive ? "#9E1B12" : mInk) : !run ? mDim : destructive ? mRed : mText,
          fontSize: large ? 19 : 16,
          fontWeight: focused || selected || large ? "600" : "500",
          numberOfLines: 1,
          textOverflow: "ellipsis",
        }}
      >
        {destructive ? "! " + label : label}
      </Text>
    </View>
  );
}

function mAction(id: string, control?: Control, fallback?: string, large?: boolean, wide?: boolean) {
  if (!control) return null;
  return mPill({
    id,
    label: control.label || (control.run ? fallback || "Action" : ""),
    run: control.run,
    focused: control.focused,
    selected: control.selected,
    destructive: control.destructive,
    large,
    wide,
  });
}

function mStep(id: string, label: string, run?: Command) {
  return run ? mPill({ id, label, run }) : null;
}

function mPager(id: string, previous?: Command, next?: Command) {
  return previous || next ? (
    <View style={mRow}>
      {mStep(id + "-previous", "‹ Previous", previous)}
      {mStep(id + "-next", "Next ›", next)}
    </View>
  ) : null;
}

function mTitle(text: string, size: number, lines = 1) {
  return (
    <Text
      accessible
      role="header"
      style={{ color: mText, fontSize: size, fontWeight: size > 40 ? "800" : "600", numberOfLines: lines, textOverflow: "ellipsis" }}
    >
      {text}
    </Text>
  );
}

// Cinema's shelf headings are bold and grey, not white.
function mShelf(text: string) {
  return (
    <Text accessible role="header" style={{ color: mDim, fontSize: 21, fontWeight: "600", numberOfLines: 1 }}>
      {text}
    </Text>
  );
}

function mNote(text: string) {
  return text ? <Text style={{ color: mSoft, fontSize: 17, fontWeight: "500" }}>{text}</Text> : null;
}

function mBody(text: string) {
  return text ? <Text style={{ color: mText, fontSize: 17 }}>{text}</Text> : null;
}

function mTop(id: string, label: string, close: Control) {
  const text = close.label || (close.run ? "‹ Back" : "");
  return (
    <>
      {mPill({ ...close, id: id + "-close", label: text, name: text === "‹" ? "Back" : text })}
      <View style={{ marginHorizontal: 8 }}>{mTitle(label, 24)}</View>
    </>
  );
}

function mPercent(completed: boolean, position?: number | null, duration?: number | null) {
  if (completed) return 100;
  if (
    typeof position !== "number" || typeof duration !== "number" ||
    !Number.isFinite(position) || !Number.isFinite(duration) ||
    position <= 0 || duration <= 0
  )
    return 0;
  return Math.max(1, Math.min(99, Math.floor((position / duration) * 100)));
}

function mWatched(value: number) {
  return value === 100 ? "Watched" : value ? `${value}% watched` : "";
}

function mProgress(value: number) {
  return value ? (
    <View style={{ gap: 5 }}>
      <Text style={{ color: mSoft, fontSize: 13, fontWeight: "600", numberOfLines: 1 }}>{mWatched(value)}</Text>
      <View style={{ height: 3, borderRadius: 2, overflow: "hidden", backgroundColor: "#FFFFFF4D" }}>
        <View style={{ height: 3, width: `${value}%`, backgroundColor: "#68EFCB" }} />
      </View>
    </View>
  ) : null;
}

// Keep decorative nodes within one browse lease. Every offer still builds
// fresh hit targets, accessibility labels and focus reveal callbacks.
type CardFace = {
  art: number;
  value: number;
  title: string;
  focused: boolean;
  picture: ReturnType<typeof mCardArt>;
  caption: ReturnType<typeof mCardText>;
};

function mountedMedia(read: () => Browse | Detail) {
  const faces = computed<CardFace[]>((previous) => {
    const f = read();
    if (f.page === "detail") return [];
    return f.cards.map((card, index) => {
      const last = previous?.[index];
      const { title, focused } = card;
      const art = f.offset + index;
      const value = mPercent(card.completed, card.positionSecs, card.durationSecs);
      const sameProgress = last && last.value === value;
      return {
        art, value, title, focused,
        picture: sameProgress && last.art === art ? last.picture : mCardArt(art, value),
        caption: sameProgress && last.title === title && last.focused === focused
          ? last.caption : mCardText(title, value, focused),
      };
    });
  });
  return <>{() => {
    const f = read();
    return f.page === "detail" ? mDetail(f) : mBrowse(f, faces());
  }}</>;
}

export const mountedViews = { movies: mountedMedia, shows: mountedMedia };

function mCard(id: string, card: Browse["cards"][number], index: number, art: number, face?: CardFace) {
  const value = face?.value ?? mPercent(card.completed, card.positionSecs, card.durationSecs);
  const reveal = mReveal(card.focused);
  return (
    <View
      testID={id + "-" + index}
      accessible
      role={card.select ? "button" : undefined}
      accessibilityLabel={[card.title, mWatched(value)].filter(Boolean).join(", ")}
      hoverStyle={{opacity:0.84}} activeStyle={{opacity:0.64}} onPress={card.select}
      ref={reveal.ref}
      onLayout={reveal.onLayout}
      style={{
        flex: 1,
        minWidth: 0,
        borderWidth: 3,
        borderRadius: 18,
        borderColor: card.focused ? "#68EFCB" : "#00000000",
        backgroundColor: card.focused ? "#68EFCB" : mCaption,
        overflow: "hidden",
      }}
    >
      {face?.picture ?? mCardArt(art, value)}
      {face?.caption ?? mCardText(card.title, value, card.focused)}
    </View>
  );
}

function mBrowse(f: Browse, faces?: readonly CardFace[]) {
  const id = "cinema-" + f.kind;
  const picked = f.cards.find((item) => item.focused);
  const progress = picked ? mPercent(picked.completed, picked.positionSecs, picked.durationSecs) : 0;
  const small = windowSize().width < 1040 || windowSize().height < 550;
  const poster = picked ? 1 + ((3 + f.offset + f.cards.indexOf(picked)) % 6) : 0;
  const columns = f.columns > 0 && Number.isFinite(f.columns) ? Math.max(1, Math.floor(f.columns)) : 1;
  const range = f.cards.length ? `${f.offset + 1}–${f.offset + f.cards.length}` : "";
  const count = [range, f.hasMore ? "More available" : ""].filter(Boolean).join(" · ");
  const empty = f.empty || !f.cards.length;
  return (
    <View testID={id} style={{ width:windowSize().width, height:windowSize().height, minHeight:0, backgroundColor:mInk }}>
      {mBackdrop(poster)}
      {/* Keep browse navigation mounted above the scrolling shelf. */}
      <View style={{flexDirection:"row",alignItems:"center",paddingHorizontal:small?12:24,paddingTop:10,paddingBottom:8,gap:10}}>
        {mTop(id, f.kind === "movies" ? "Movies" : "Shows", f.close)}
        {!small?<View style={{flex:1}}/>:null}
        {!small?f.tabs.map((tab,index)=>mAction(id+"-tab-"+index,tab)):null}
        {!small?f.tools.map((tool,index)=>mAction(id+"-tool-"+index,tool)):null}
      </View>
      {small?<Scroll horizontal style={{height:50,flexShrink:0}} contentStyle={{paddingHorizontal:12,flexDirection:"row",gap:7}}>
         {f.tools.map((tool,index)=>mAction(id+"-tool-"+index,tool))}
         {f.tabs.map((tab,index)=>mAction(id+"-tab-"+index,tab))}
      </Scroll>:null}
      {f.heroTitle && windowSize().height >= 450 ? (
        <View style={{flexDirection:"row",alignItems:"center",flexShrink:0,paddingHorizontal:small?14:32,paddingVertical:windowSize().height<650?6:18,gap:10}}>
          <View style={{flex:1,minWidth:0,gap:4}}>
            {windowSize().height>=780?gLine(f.kind==="movies"?"CINEMA   /   MOVIES":"CINEMA   /   SERIES",14,"#68EFCB"):null}
            {mTitle(f.heroTitle,small?24:windowSize().height<780?34:46,1)}
            {f.heroMetadata ? gLine(f.heroMetadata,small?13:16,mSoft) : null}
          </View>
          {picked?.select ? mPill({id:id+"-feature",label:"View details",run:picked.select,focused:true}) : null}
        </View>
      ) : null}
      <Scroll style={{ flex: 1, minHeight: 0 }} contentStyle={{ paddingHorizontal: small?14:32, paddingTop: 6, paddingBottom: 24, gap: small?8:14 }}>
        {f.searchVisible ? mNote("Search is open") : null}
        {f.heroTitle && windowSize().height<450 ? mTitle(f.heroTitle,22,1):null}
        {progress>0 && progress<100 ? mProgress(progress):null}
        {f.status ? mBody(f.status) : null}
        <View style={{...mRow, gap:small?4:8}}>
          {mAction(id + "-source", f.source, "Source")}
          {mStep(id + "-category-previous", small?"‹":"‹ Category", f.previousCategory)}
          {mAction(id + "-category", f.category, "Categories")}
          {mStep(id + "-category-next", small?"›":"Category ›", f.nextCategory)}
        </View>
        {count || f.previousPage || f.nextPage ? (
          <View style={{ ...mRow, justifyContent: "space-between", paddingTop: 8 }}>
            {count ? mShelf((f.category?.label || "Library") + "   ·   " + count) : <View />}
            {mPager(id, f.previousPage, f.nextPage)}
          </View>
        ) : null}
        {Array.from({ length: Math.ceil(f.cards.length / columns) }, (_, row) => (
          <View style={{ flexDirection: "row", alignItems: "flex-start", gap: small?10:20 }}>
            {Array.from({ length: columns }, (_, column) => {
              const index = row * columns + column;
              const card = f.cards[index];
              return card
                ? mCard(id, card, index, f.offset + index, faces?.[index])
                : <View style={{ flex: 1, minWidth: 0 }} />;
            })}
          </View>
        ))}
        {empty ? mBody(f.emptyText || (f.loading ? "Loading titles…" : "No titles in this view")) : null}
        <View style={mRow}>
          {mAction(id + "-empty-action", f.emptyAction)}
          {f.retry?.run ? mAction(id + "-retry", f.retry, "Retry") : null}
          {f.loadMore?.run ? mAction(id + "-load-more", f.loadMore, "Load more") : null}
        </View>
      </Scroll>
    </View>
  );
}

function mEpisode(id: string, episode: Detail["episodes"][number], index: number) {
  const reveal = mReveal(episode.focused);
  const value = mPercent(episode.completed, episode.positionSecs, episode.durationSecs);
  return (
    <View
      ref={reveal.ref}
      onLayout={reveal.onLayout}
      style={{
        width: 272,
        borderWidth: 3,
        borderRadius: 18,
        borderColor: episode.focused ? mText : episode.selected ? "#FFFFFF80" : "#00000000",
        backgroundColor: episode.focused ? mText : mCaption,
        overflow: "hidden",
      }}
    >
      <View
        testID={id}
        accessible
        role={episode.select || episode.run ? "button" : undefined}
        accessibilityLabel={episode.label}
        accessibilityState={{ selected: episode.selected }}
        hoverStyle={{opacity:0.84}} activeStyle={{opacity:0.64}} onPress={episode.select ?? episode.run}
      >
        {mCardArt(index, value)}
        {mCardText(episode.label, value, episode.focused)}
      </View>
      {episode.select && episode.run ? (
        <View style={{ paddingHorizontal: 12, paddingBottom: 12, alignItems: "flex-start" }}>
          {mPill({ id: id + "-play", label: "Play", name: "Play " + episode.label, run: episode.run })}
        </View>
      ) : null}
    </View>
  );
}

function mDetail(f: Detail) {
  const small=windowSize().width<720;
  const id = "cinema-" + f.kind;
  const strip = { flexDirection: "row", alignItems: "flex-start", gap: 20, paddingVertical: 3 } as const;
  return (
    <View testID={id + "-detail"} style={{ flex: 1, minHeight: 0, backgroundColor: mInk }}>
      {mBackdrop(f.kind === "movies" ? 4 : 5)}
      <Scroll style={{ flex: 1, minHeight: 0 }} contentStyle={{ paddingHorizontal: small?14:32, paddingTop: 20, paddingBottom: 32, gap: 20 }}>
        <View style={mRow}>{mTop(id, f.kind === "movies" ? "Movies" : "Shows", f.close)}</View>
        <View style={{ width: "100%", maxWidth: 560, paddingTop: f.kind === "movies" ? 150 : 60, gap: 12 }}>
          {mTitle(f.title, windowSize().width < 720 ? 34 : 56, 3)}
          {mNote(f.metadata)}
          {mBody(f.plot)}
          {mBody(f.status)}
          {mProgress(mPercent(f.completed, f.positionSecs, f.durationSecs))}
        </View>
        {f.actions.length ? (
          <View style={{ ...mRow, gap: 12, width: "100%", maxWidth: 520 }}>
            {f.actions.map((control, index) => mAction(id + "-action-" + index, control, undefined, true, index === 0))}
          </View>
        ) : null}
        {f.seasons.length || f.previousSeason || f.nextSeason ? (
          <View style={{ gap: 12, borderTopWidth: 1, borderColor: mLine, paddingTop: 18 }}>
            {mShelf("Seasons")}
            {mPager(id + "-season", f.previousSeason, f.nextSeason)}
            <Scroll horizontal contentStyle={strip}>
              {f.seasons.map((season, index) => mAction(id + "-season-" + index, season))}
            </Scroll>
          </View>
        ) : null}
        {f.episodes.length || f.previousPage || f.nextPage ? (
          <View style={{ gap: 8 }}>
            {f.kind === "shows" ? mShelf("Episodes") : null}
            {mPager(id, f.previousPage, f.nextPage)}
            {f.episodes.length ? (
              <Scroll horizontal contentStyle={strip}>
                {f.episodes.map((episode, index) => mEpisode(id + "-episode-" + index, episode, index))}
              </Scroll>
            ) : null}
          </View>
        ) : null}
      </Scroll>
    </View>
  );
}

function renderMedia(f: Browse | Detail) {
  return f.page === "detail" ? mDetail(f) : mBrowse(f);
}

const rColors = {
  bg: "#090C13",
  surface: "#131B29",
  card: "#1B2536",
  cardFocused: "#68EFCB",
  cardFocusedText: "#090C13",
  cardFocusedSub: "#3A3A3C",
  border: "#283447",
  borderSubtle: "#1F1F22",
  pillResting: "#283447",
  pillActive: "#68EFCB",
  pillActiveInk: "#090C13",
  danger: "#D9303E",
  dangerFocused: "#FF453A",
  text: "#FFFFFF",
  secondary: "#B9C4D7",
  muted: "#71717A",
  errorBg: "#2C1215",
  errorBorder: "#8F242F",
  errorText: "#FF9AA2",
  noticeBg: "#131B29",
  noticeAccent: "#FFFFFF",
} as const;

const rJewels = [
  "#1B7F6E",
  "#2B63D9",
  "#D96B27",
  "#26A65B",
  "#8A4FD3",
  "#C83E4D",
] as const;

type rButtonProps = {
  id: string;
  label: string;
  accessibleName?: string;
  run?: Command;
  focused?: boolean;
  selected?: boolean;
  destructive?: boolean;
  compact?: boolean;
  onLight?: boolean;
};

function rAfterLayout(focused?: boolean) {
  let node: ViewRef | null = null;
  return {
    ref: focused
      ? (current: ViewRef | null) => {
          node = current;
        }
      : undefined,
    onLayout: focused
      ? () => {
          node?.reveal({ vertical: "nearest", animated: false });
          node = null;
        }
      : undefined,
  };
}

function rInitials(source: string): string {
  const words = source
    .replace(/[^A-Za-z0-9\s]/g, " ")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (words.length >= 2) {
    return (words[0][0] + words[1][0]).toUpperCase();
  }
  if (words.length === 1) {
    return words[0].slice(0, 3).toUpperCase();
  }
  return "TV";
}

function rJewelColor(seed: string): string {
  let hash = 0;
  for (let i = 0; i < seed.length; i += 1) {
    hash = (hash * 31 + seed.charCodeAt(i)) >>> 0;
  }
  return rJewels[hash % rJewels.length];
}

function rStatusTone(
  kind: string,
  playing: boolean,
  busy: boolean,
  onLight: boolean,
): { bg: string; ink: string; dot: string } {
  if (playing) {
    return onLight
      ? { bg: "#E6F4F1", ink: "#0F5E50", dot: "#16A34A" }
      : { bg: "#132E27", ink: "#5EEAD4", dot: "#34D399" };
  }
  if (busy) {
    return onLight
      ? { bg: "#FEF3C7", ink: "#92400E", dot: "#D97706" }
      : { bg: "#2E220D", ink: "#FCD34D", dot: "#FBBF24" };
  }
  const k = kind.toLowerCase();
  if (k.includes("record") || k.includes("active") || k.includes("live")) {
    return onLight
      ? { bg: "#FEE2E2", ink: "#991B1B", dot: "#DC2626" }
      : { bg: "#331419", ink: "#FDA4AF", dot: "#FF453A" };
  }
  if (k.includes("fail") || k.includes("error")) {
    return onLight
      ? { bg: "#FEE2E2", ink: "#991B1B", dot: "#DC2626" }
      : { bg: "#331419", ink: "#FCA5A5", dot: "#FF453A" };
  }
  if (k.includes("complete") || k.includes("ready") || k.includes("done")) {
    return onLight
      ? { bg: "#DCFCE7", ink: "#166534", dot: "#16A34A" }
      : { bg: "#122B22", ink: "#86EFAC", dot: "#34D399" };
  }
  return onLight
    ? { bg: "#E4E4E7", ink: "#27272A", dot: "" }
    : { bg: "#27272A", ink: "#D4D4D8", dot: "" };
}

function rFormatMeta(durationSecs: number, capturedMib?: number | null): string {
  const parts: string[] = [];
  if (durationSecs > 0) {
    const mins = Math.max(1, Math.round(durationSecs / 60));
    parts.push(
      mins >= 60 ? `${Math.floor(mins / 60)}h ${mins % 60}m` : `${mins}m`,
    );
  }
  if (typeof capturedMib === "number" && capturedMib > 0) {
    parts.push(
      capturedMib >= 1024
        ? `${(capturedMib / 1024).toFixed(1)} GB`
        : `${Math.round(capturedMib)} MB`,
    );
  }
  return parts.join(" · ");
}

function rPill({
  id,
  label,
  accessibleName,
  run,
  focused,
  selected,
  destructive,
  compact,
  onLight,
}: rButtonProps) {
  if (!run && !label) return null;
  const reveal = rAfterLayout(focused);
  const active = Boolean(focused || selected);
  const bg = destructive
    ? focused
      ? rColors.dangerFocused
      : rColors.danger
    : active
      ? rColors.pillActive
      : onLight
        ? "#E5E5EA"
        : rColors.pillResting;
  const ink = destructive
    ? "#FFFFFF"
    : active
      ? rColors.pillActiveInk
      : onLight
        ? run
          ? "#090C13"
          : "#71717A"
        : run
          ? rColors.text
          : rColors.muted;
  const borderColor = destructive
    ? focused
      ? "#FFFFFF"
      : rColors.danger
    : active
      ? rColors.pillActive
      : onLight
        ? "#D1D1D6"
        : rColors.border;

  return (
    <View
      testID={id}
      accessible
      role="button"
      accessibilityLabel={accessibleName ?? label}
      accessibilityState={{ disabled: !run, selected: !!selected }}
      hoverStyle={{opacity:0.84}} activeStyle={{opacity:0.64}} onPress={run}
      ref={reveal.ref}
      onLayout={reveal.onLayout}
      style={{
        minHeight: compact ? 38 : 46,
        flexShrink: 0,
        paddingHorizontal: compact ? 15 : 22,
        paddingVertical: compact ? 6 : 9,
        borderWidth: 2,
        borderRadius: 999,
        borderColor,
        backgroundColor: bg,
        justifyContent: "center",
        alignItems: "center",
      }}
    >
      <Text
        style={{
          color: ink,
          fontSize: compact ? 14 : 16,
          fontWeight: active || destructive ? "700" : "600",
          numberOfLines: 1,
        }}
      >
        {destructive ? "! " + label : label}
      </Text>
    </View>
  );
}

function rControl(id: string, control?: Control, fallback?: string) {
  if (!control) return null;
  return rPill({
    id,
    label: control.label || (control.run ? fallback || "Action" : ""),
    run: control.run,
    focused: control.focused,
    selected: control.selected,
    destructive: control.destructive,
  });
}

function renderRecordings(f: Recordings) {
  const id = "cinema-recordings";
  const { width, height } = windowSize();
  const narrow = width < 710;
  const range = f.items.length
    ? `${f.offset + 1}–${f.offset + f.items.length}`
    : "";
  const countSummary = [
    range && f.total > 0 ? `${range} of ${f.total}` : range,
    f.active ? `${f.active} recording` : "",
  ]
    .filter(Boolean)
    .join(" · ");

  return (
    <View
      testID={"cinema-" + f.kind}
      style={{ height, flexShrink: 0, backgroundColor: rColors.bg }}
    >
      <View
        style={{
          flexDirection: "row",
          alignItems: "center",
          paddingHorizontal: narrow?12:28,
          paddingTop:narrow?10:22,
          flexWrap:"wrap",paddingBottom:narrow?8:16,
          gap:narrow?8:16,
          borderBottomWidth: 1,
          borderColor: rColors.borderSubtle,
          backgroundColor: rColors.bg,
        }}
      >
        {rControl(id + "-close", f.close, "‹ Back")}
        <View style={{ flex: 1, minWidth: 0, gap: 3 }}>
          <Text
            accessible
            role="header"
            style={{
              color: rColors.text,
              fontSize: narrow?23:34,
              fontWeight: "800",
              numberOfLines: 1,
            }}
          >
            {f.title || "Recordings"}
          </Text>
          {countSummary ? (
            <Text
              style={{
                color: rColors.secondary,
                fontSize: 15,
                fontWeight: "500",
                numberOfLines: 1,
              }}
            >
              {countSummary}
            </Text>
          ) : null}
        </View>
        <View
          style={{
            flexDirection: "row",
            flexWrap: "wrap",
            width:narrow?"100%":undefined, alignItems: "center",
            gap: 8,
          }}
        >
          {f.previousPage
            ? rPill({
                id: id + "-previous",
                label: "‹ Previous",
                run: f.previousPage,
                compact: true,
              })
            : null}
          {f.nextPage
            ? rPill({
                id: id + "-next",
                label: "Next ›",
                run: f.nextPage,
                compact: true,
              })
            : null}
          {rControl(id + "-return", f.returnToPlayer, "Return to player")}
        </View>
      </View>

      <Scroll
        style={{ flex: 1, minHeight: 0 }}
        contentStyle={{ paddingHorizontal: narrow?12:28, paddingVertical: 20, gap: 16 }}
      >
        {f.error ? (
          <View
            style={{
              backgroundColor: rColors.errorBg,
              borderWidth: 1,
              borderColor: rColors.errorBorder,
              borderRadius: 16,
              paddingHorizontal: 18,
              paddingVertical: 14,
            }}
          >
            <Text
              style={{
                color: rColors.errorText,
                fontSize: 15,
                fontWeight: "600",
              }}
            >
              {f.error}
            </Text>
          </View>
        ) : null}

        {f.status || f.requirements ? (
          <View
            style={{
              backgroundColor: rColors.surface,
              borderWidth: 1,
              borderColor: rColors.borderSubtle,
              borderRadius: 16,
              paddingHorizontal: 18,
              paddingVertical: 14,
              gap: 4,
            }}
          >
            {f.status ? (
              <Text
                style={{
                  color: rColors.text,
                  fontSize: 15,
                  fontWeight: "600",
                }}
              >
                {f.status}
              </Text>
            ) : null}
            {f.requirements ? (
              <Text style={{ color: rColors.secondary, fontSize: 14 }}>
                {f.requirements}
              </Text>
            ) : null}
          </View>
        ) : null}

        {f.notice ? (
          <View
            style={{
              flexDirection: "row",
              gap: 14,
              backgroundColor: rColors.noticeBg,
              borderWidth: 1,
              borderColor: rColors.border,
              borderRadius: 18,
              padding: 18,
            }}
          >
            <View
              style={{
                width: 4,
                borderRadius: 999,
                backgroundColor: rColors.noticeAccent,
              }}
            />
            <View style={{ flex: 1, minWidth: 0, gap: 6 }}>
              <Text
                accessible
                role="header"
                style={{
                  color: rColors.text,
                  fontSize: 20,
                  fontWeight: "700",
                }}
              >
                {f.notice.title}
              </Text>
              {f.notice.description ? (
                <Text style={{ color: rColors.secondary, fontSize: 15 }}>
                  {f.notice.description}
                </Text>
              ) : null}
              {f.notice.lines.map((line) =>
                line ? (
                  <Text style={{ color: rColors.text, fontSize: 14 }}>
                    {line}
                  </Text>
                ) : null,
              )}
            </View>
          </View>
        ) : null}

        {f.actions.length ? (
          <View
            style={{
              backgroundColor: rColors.card,
              borderWidth: 1,
              borderColor: rColors.border,
              borderRadius: 20,
              padding: 20,
              gap: 14,
            }}
          >
            {f.focusedTitle || f.focusedStatus ? (
              <View style={{ gap: 4 }}>
                {f.focusedTitle ? (
                  <Text
                    accessible
                    role="header"
                    style={{
                      color: rColors.text,
                      fontSize: 24,
                      fontWeight: "800",
                      numberOfLines: 1,
                    }}
                  >
                    {f.focusedTitle}
                  </Text>
                ) : null}
                {f.focusedStatus ? (
                  <Text style={{ color: rColors.secondary, fontSize: 15 }}>
                    {f.focusedStatus}
                  </Text>
                ) : null}
              </View>
            ) : null}
            {f.actions.length ? (
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10 }}>
                {f.actions.map((action, index) =>
                  rControl(id + "-action-" + index, action),
                )}
              </View>
            ) : null}
          </View>
        ) : null}

        <View style={{ gap: 10 }}>
          {f.items.map((item, index) => {
            const context = [
              item.statusLabel,
              item.channelName,
              item.dateLabel,
              item.timeSpan,
            ]
              .filter(Boolean)
              .join(" · ");
            const techMeta = rFormatMeta(item.durationSecs, item.capturedMib);
            const subtitle = [
              item.channelName,
              item.dateLabel,
              item.timeSpan,
              techMeta,
            ]
              .filter(Boolean)
              .join(" · ");
            const itemId = id + "-" + index;
            const reveal = rAfterLayout(item.focused);
            const tileBg = rJewelColor(item.channelName || item.title);
            const initials = rInitials(item.channelName || item.title);
            const tone = rStatusTone(
              item.statusKind,
              item.playing,
              item.busy,
              item.focused,
            );

            return (
              <View
                ref={reveal.ref}
                onLayout={reveal.onLayout}
                style={{
                  flexDirection: "row",
                  alignItems: "center",
                  gap: narrow?6:14,
                  paddingHorizontal: narrow?8:14,
                  paddingVertical: 12,
                  borderRadius: 16,
                  borderWidth: 2,
                  borderColor: item.focused
                    ? rColors.cardFocused
                    : rColors.borderSubtle,
                  backgroundColor: item.focused
                    ? rColors.cardFocused
                    : rColors.card,
                }}
              >
                <View
                  testID={itemId}
                  accessible
                  role={item.select ? "button" : undefined}
                  accessibilityLabel={
                    context ? item.title + ", " + context : item.title
                  }
                  hoverStyle={{opacity:0.84}} activeStyle={{opacity:0.64}} onPress={item.select}
                  style={{
                    flex: 1,
                    minWidth: 0,
                    minHeight: 56,
                    flexDirection: "row",
                    alignItems: "center",
                    gap: 16,
                  }}
                >
                  {narrow?null:(<View
                    style={{
                      width: 64,
                      height: 46,
                      borderRadius: 11,
                      backgroundColor: tileBg,
                      justifyContent: "center",
                      alignItems: "center",
                      flexShrink: 0,
                    }}
                  >
                    <Text
                      style={{
                        color: "#FFFFFF",
                        fontSize: 16,
                        fontWeight: "800",
                        numberOfLines: 1,
                      }}
                    >
                      {initials}
                    </Text>
                  </View>)}
                  <View style={{ flex: 1, minWidth: 0, gap: 4 }}>
                    <View
                      style={{
                        flexDirection: narrow?"column":"row",
                        alignItems: narrow?"flex-start":"center",
                        gap: narrow?4:10,
                      }}
                    >
                      <Text
                        style={{
                          flex: narrow?undefined:1,
                          minWidth: 0,
                          color: item.focused
                            ? rColors.cardFocusedText
                            : rColors.text,
                          fontSize: narrow?17:19,
                          fontWeight: "700",
                          numberOfLines: 1,
                        }}
                      >
                        {item.title}
                      </Text>
                      {item.statusLabel ? (
                        <View
                          style={{
                            flexDirection: "row",
                            alignItems: "center",
                            gap: 6,
                            paddingHorizontal: 11,
                            paddingVertical: 4,
                            borderRadius: 999,
                            backgroundColor: tone.bg,
                            flexShrink: 0,
                          }}
                        >
                          {tone.dot ? (
                            <View
                              style={{
                                width: 7,
                                height: 7,
                                borderRadius: 999,
                                backgroundColor: tone.dot,
                              }}
                            />
                          ) : null}
                          <Text
                            style={{
                              color: tone.ink,
                              fontSize: 12,
                              fontWeight: "700",
                              numberOfLines: 1,
                            }}
                          >
                            {item.statusLabel}
                          </Text>
                        </View>
                      ) : null}
                    </View>
                    {subtitle ? (
                      <Text
                        style={{
                          color: item.focused
                            ? rColors.cardFocusedSub
                            : rColors.secondary,
                          fontSize: 14,
                          fontWeight: "500",
                          numberOfLines: narrow?2:1,
                        }}
                      >
                        {subtitle}
                      </Text>
                    ) : null}
                    {item.reason ? (
                      <Text
                        style={{
                          color: item.focused
                            ? rColors.cardFocusedSub
                            : rColors.muted,
                          fontSize: 13,
                          numberOfLines: 1,
                        }}
                      >
                        {item.reason}
                      </Text>
                    ) : null}
                  </View>
                </View>

                {item.options
                  ? rPill({
                      id: itemId + "-options",
                      label: "Options",
                      accessibleName: "Options for " + item.title,
                      run: item.options,
                      compact: true,
                      onLight: item.focused,
                    })
                  : null}
              </View>
            );
          })}
        </View>

        {!f.items.length ? (
          <View
            style={{
              backgroundColor: rColors.surface,
              borderWidth: 1,
              borderColor: rColors.borderSubtle,
              borderRadius: 20,
              padding: 36,
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <Text
              style={{
                color: rColors.secondary,
                fontSize: 17,
                fontWeight: "500",
              }}
            >
              {f.emptyMessage || "No recordings in this view"}
            </Text>
          </View>
        ) : null}
      </Scroll>
    </View>
  );
}


export const views={guide:guideView,movies:renderMedia,shows:renderMedia,recordings:renderRecordings} satisfies Views;
type Game = Readonly<{
  slotRow: number;
  slotCol: number;
  id: string;
  title: string;
  competition: string;
  active: boolean;
  live: boolean;
  followed: boolean;
  sides?: readonly Readonly<{name:string; badge?:string|ImageAsset|null}>[];
  phase?:string;
  feedCount: number;
  startLabel: string;
  watch: () => void;
  details: () => void;
}>;
type Screen = Readonly<{
  games: readonly Game[];
  width: number;
  height: number;
  columns: number;
  accent: string;
  main: string;
  background: string;
  panel: string;
  back: () => void;
}>;
function renderSports(s: Screen) {
  const pick = s.games.find(g=>g.active) ?? s.games[0];
  const compact = s.width < 640 || s.height < 500;
  const cols = Math.max(1,s.columns);
  const rows = Array.from(new Set(s.games.map(g=>g.slotRow))).sort((a,b)=>a-b);
  const mint = "#68EFCB";
  function teams(g:Game,hero=false) {
    const size=hero?(compact?38:72):(compact?26:42);
    const pair=g.sides?.length===2 && g.sides.some(side=>!!side.badge);
    const ink=hero||!g.active?"#FFFFFF":mInk;
    return pair?<View style={{flexDirection:"row",alignItems:"center",gap:compact?6:12}}>
      {g.sides?.map(side=><View style={{flex:1,minWidth:0,alignItems:"center",gap:4}}>
        <View style={{height:size,justifyContent:"center"}}>
          {side.badge?<Image accessible={false} src={side.badge} style={{width:size,height:size,objectFit:"contain"}}/>:null}
        </View>
        {gLine(side.name,hero&&!compact?23:14,ink)}
      </View>)}
    </View>:<Text style={{fontWeight:"700",fontSize:hero?(compact?24:42):(compact?17:21),color:ink,numberOfLines:2,textOverflow:"ellipsis"}}>{g.title}</Text>;
  }
  function label(g: Game) {
    return [g.live?"LIVE":g.phase||g.startLabel, g.competition, g.followed?"Following":""].filter(Boolean).join("    ·    ");
  }
  function button(id:string,text:string,run:()=>void,primary=false) {
    return <View testID={id} accessible role="button" accessibilityLabel={text} hoverStyle={{opacity:0.84}} activeStyle={{opacity:0.64}} onPress={run}
      style={{backgroundColor:primary?mint:"#203044",paddingHorizontal:16,height:44,borderRadius:22,justifyContent:"center"}}>
      <Text style={{fontSize:15,fontWeight:"700",color:primary?mInk:"#FFFFFF"}}>{text}</Text></View>;
  }
  return <View testID="sports-desk" style={{width:s.width,height:s.height,backgroundColor:mInk}}>
    <View testID="cinema-sports" style={{flex:1}}>
      <View style={{padding:compact?12:28,paddingTop:compact?12:32,paddingBottom:compact?14:44,gap:compact?9:Math.min(95,s.height*0.09),overflow:"hidden"}}>
        <View accessible={false} style={{...mFill,pointerEvents:"none"}}>
          <View style={{...mFill,backgroundImage:"linear-gradient(to right, #14283A 0%, #1B7565 100%)"}}/>
          <View style={{...mFill,backgroundImage:"linear-gradient(to right, #090C13F7 0%, #090C13BE 44%, #090C1322 100%)"}}/>
          <View style={{...mFill,backgroundImage:"linear-gradient(to bottom, #090C1300 25%, #090C13 100%)"}}/>
        </View>
        <View style={{flexDirection:"row",alignItems:"center",gap:16}}>
          {button("sports-corner-back","‹  Sports",s.back)}
          {gLine(s.games.filter(g=>g.live).length+" live",15,mint)}
        </View>
        {pick?<View testID="sports-focused-event" style={{gap:14}}>
          {gLine(label(pick),compact?13:16,mint)}
          {teams(pick,true)}
          <View style={{flexDirection:"row",gap:10,alignItems:"center"}}>
            {pick.live&&pick.feedCount>0?button("cinema-watch","Watch live",pick.watch,true):null}
            {button("cinema-details","Details",pick.details,!pick.live||!pick.feedCount)}
          </View>
        </View>:gLine("No events in this group",18)}
      </View>
      <Scroll style={{flex:1,minHeight:0}}>
        <View style={{gap:10,padding:compact?10:24}}>
          {rows.map(row=><View style={{flexDirection:"row",gap:10}}>
            {Array.from({length:cols},(_,col)=>{
              const g=s.games.find(item=>item.slotRow===row&&item.slotCol===col);
              if(!g)return <View style={{flex:1}}/>;
              const r=gReveal(g.active);
              return <View ref={r.ref} onLayout={r.onLayout} testID={g.id} accessible role="button"
                accessibilityLabel={g.title+", "+label(g)} hoverStyle={{opacity:0.84}} activeStyle={{opacity:0.64}} onPress={g.live?g.watch:g.details}
                onLongPress={g.details} onContextMenu={g.details}
                style={{flex:1,minWidth:0,minHeight:compact?132:168,justifyContent:"space-between",borderRadius:14,padding:compact?10:18,gap:9,backgroundColor:g.active?mint:"#162030"}}>
                {gLine(label(g),13,g.active?"#153932":g.live?mint:"#B5C4D9")}
                {teams(g)}
                {gLine(g.feedCount?g.feedCount+(g.feedCount===1?" channel":" channels"):"Details",14,g.active?"#153932":"#BDD0DC")}
              </View>;
            })}
          </View>)}
        </View>
      </Scroll>
    </View>
  </View>;
}
export const sports = {api:2, geometry:"cards", render:renderSports} as const;
