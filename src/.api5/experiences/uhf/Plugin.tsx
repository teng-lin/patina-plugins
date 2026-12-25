import { PanResponder, platform, cleanup, computed, effect, pixelRatio, signal, untracked, Image, List, Scroll, Text, View, type ViewRef, type ScrollRef, type ListRef, type GestureResponderEvent, type PressEvent, type WheelEvent, windowSize } from "nsh";
import { createGuideInput, createTheme, recycledKeys } from "patina-sdk";
import type { Browse as KitBrowse, Command, Control, Detail, Guide, Recordings, Views } from "patina-sdk";
export const api = 5;

const gInk = "#000000";
const gSurface = "#19191C";
const gText = "#FFFFFF";
const gMuted = "#B4B4BE";
const gLive = "#FF4D5E";
export const extensionTheme = { background: gInk, text: gText, muted: gMuted, accent: gText } as const;

function gHash(text: string) {
  let hash = 7;
  for (let i = 0; i < text.length; i++)
    hash = (hash * 31 + text.charCodeAt(i)) >>> 0;
  return (hash ^ (hash >>> 13)) >>> 0;
}

function gJoin(parts: readonly string[], separator = "  ·  ") {
  return parts.filter(Boolean).join(separator);
}

// A frame can be replaced before its first layout.
function gReveal(focused: boolean) {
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

function gPill(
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

function gControl(id: string, control: Control, fallback: string, suffix = "") {
  const label = control.label || (control.run ? fallback : "");
  return gPill(id, label && label + suffix, control.run, control, label);
}

function gStep(id: string, label: string, run?: Command, name = label) {
  return run ? gPill(id, label, run, undefined, name) : null;
}

// The one Back button: a round chevron at the top left of every page, where the
// Sports hub has its own. Patina decides where Back goes, Escape included.
const backSize = 48;
const backLeft = 20;
const backTop = 16;
function backChevron(id: string, run?: Command) {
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

function gLine(text: string, size = 13, color = gMuted) {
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

function gTile(row: Guide["rows"][number], width: number, height: number) {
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

// A guide gap still has a cursor interval and can tune live.
// Only a visible programme has displayable airtime.
function gListing(row?: Guide["rows"][number]) {
  return row?.state === "title" && row.title
    ? row
    : { title: "", timeSpan: "", live: false };
}

const onPhone = () => windowSize().width < 600 || windowSize().height < 450;
function gSummary(read: () => Guide, wide: boolean, beside: boolean, slotHeight: number) {
  const current = computed(() => read().rows.find((row) => row.focused));
  const listing = () => gListing(current());
  const short = !beside || windowSize().height < 590;
  const size = short ? 21 : wide ? 29 : 23;
  // A phone keeps its height for the channels: what is on, and what follows.
  if (beside && onPhone()) {
    const upright = windowSize().width < 600;
    return (
      <View testID="uhf-summary" style={{height:upright?slotHeight:46,flexShrink:0,overflow:"hidden",justifyContent:"center",gap:3}}>
        <Text style={{fontSize:13,lineHeight:17,color:"#D2D3DC",numberOfLines:1,textOverflow:"ellipsis"}}>
          {gJoin([listing().title ? read().channel : "", listing().timeSpan]) || " "}
        </Text>
        <Text accessible role="header" style={{color:gText,fontSize:18,lineHeight:23,
          fontWeight:"700",numberOfLines:upright?2:1,textOverflow:"ellipsis"}}>
          {listing().title || read().channel || read().groups.label}
        </Text>
        {upright ? <Text style={{fontSize:13,lineHeight:17,color:gMuted,numberOfLines:1,textOverflow:"ellipsis"}}>
          {read().next.title ? "Next  ·  " + read().next.title : " "}
        </Text> : null}
      </View>
    );
  }
  return (
    <View style={{height: short ? 108 : 168, flexShrink:0, overflow:"hidden", justifyContent:"center", gap:5}}>
      <Text style={{fontSize:14,color:"#D2D3DC",numberOfLines:1,textOverflow:"ellipsis"}}>
        {gJoin([listing().title ? read().channel : "", read().source, listing().timeSpan]) || " "}
      </Text>
      <Text accessible role="header" style={{color:gText,fontSize:size,height:size+8,
        fontWeight:"700",numberOfLines:1,textOverflow:"ellipsis"}}>
        {listing().title || read().channel || read().groups.label}
      </Text>
      <Text style={{color:"#C4C4CF",fontSize:short?14:16,lineHeight:21,height:short?21:42,
        numberOfLines:short?1:2,textOverflow:"ellipsis"}}>{(listing().title && read().description) || " "}</Text>
      <Text style={{fontSize:13,color:gMuted,numberOfLines:1,textOverflow:"ellipsis"}}>
        {read().next.title ? "Next  ·  " + gJoin([read().next.title, read().next.timeSpan]) : " "}
      </Text>
    </View>
  );
}

// Patina lays the one video surface out in a corner and never moves it for a
// page. Leave that rectangle clear and paint everything around it.
type Slot = Readonly<{ x: number; y: number; width: number; height: number; corner: boolean }>;
function pictureSlot(f: Guide): Slot {
  const { width, height } = windowSize();
  const { x, y, width: w, height: h } = f.preview;
  if (w > 0 && h > 0 && h < height * 0.75) return { x, y, width: w, height: h, corner: true };
  // An older host fills the window with the picture. Keep the same layout.
  const own = width < 600 ? width - 24 : Math.min(width * 0.32, (height * 0.33 - 24) * 16 / 9);
  return { x: 12, y: 12, width: Math.round(own), height: Math.round(own * 9 / 16), corner: false };
}
function readSlot(read: () => Guide) {
  return computed<Slot>((last) => {
    const next = pictureSlot(read());
    return last && last.x === next.x && last.y === next.y && last.width === next.width
      && last.height === next.height && last.corner === next.corner ? last : next;
  });
}
const slotBottom = (slot: Slot) => slot.y + slot.height + 12;
const besidePicture = (slot: Slot) => slot.width < windowSize().width * 0.6;

function aroundPicture(slot: () => Slot, playing: () => boolean, color: string, veil: string) {
  return () => {
    const { x, y, width, height, corner } = slot();
    if (!playing() || !corner) return <View style={{...mFill,pointerEvents:"none",backgroundColor:playing()?veil:color}} />;
    const fill = { position: "absolute", backgroundColor: color, pointerEvents: "none" } as const;
    return <>
      <View style={{...fill,top:0,left:0,right:0,height:y}} />
      <View style={{...fill,top:y,left:0,width:x,height}} />
      <View style={{...fill,top:y,left:x+width,right:0,height}} />
      <View style={{...fill,top:y+height,left:0,right:0,bottom:0}} />
    </>;
  };
}

function pictureButton(read: LiveGuide, slot: () => Slot) {
  const playing = computed(() => read().preview.playing);
  const focused = computed(() => read().preview.focused);
  return <View testID="uhf-picture" style={{position:"absolute",left:slot().x,top:slot().y,width:slot().width,height:slot().height,
    borderWidth:focused()?3:0,borderColor:gText,
    alignItems:"center",justifyContent:"center",backgroundColor:playing()?"transparent":"#1D1D26"}}>
    {() => playing() ? null : gLine("Nothing playing",15)}
    {offerHit("uhf-picture-open",() => read().preview.open,() => "Back to the player",0,
      () => ({disabled:!read().preview.open,selected:false}))}
  </View>;
}

// The ruler and every row share one column layout, so times line up.
const channelWidth = 106;
const menuWidth = 44;
const columnGap = 6;
const rowGap = 6;
const stationWidth = (wide: boolean) => (wide ? channelWidth : 82);
const rowHeight = (wide: boolean) => (wide ? 64 : 72);

function gHeading(read: () => Guide, wide: boolean, theme: TimelineTheme, drift: () => number, measure: (width: number) => void) {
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

type TimelineTheme = ReturnType<typeof createTheme>;

// Minutes since midnight. Across a date boundary the host prefixes the time.
function clockMinutes(label: string) {
  const match = /^(\d{1,2}):(\d{2})\s*(am|pm)?$/i.exec(label.slice(label.lastIndexOf("·") + 1).trim());
  if (!match) return;
  const hour = Number(match[1]), minute = Number(match[2]);
  const period = match[3]?.toLowerCase();
  if (minute > 59 || (period ? hour < 1 || hour > 12 : hour > 23)) return;
  return minute + 60 * (period ? hour % 12 + (period === "pm" ? 12 : 0) : hour);
}

// One scale for the ruler, the cells and the lines. Offsets count from the
// guide's time; an unknown clock keeps them but shows no invented times.
function airScale(time: string, wide: boolean) {
  const minutes = clockMinutes(time);
  const lead = (minutes ?? 0) % 30;
  const span = wide ? 90 : 60;
  const at = (value: number): `${number}%` => `${100 * value / span}%`;
  const label = (offset: number) => {
    if (minutes === undefined) return offset ? "" : time;
    const value = (minutes - lead + offset) % 1440;
    return String(Math.floor(value / 60)).padStart(2, "0") + ":" + String(value % 60).padStart(2, "0");
  };
  const clip = (part?: GuideItem["next"], floor = 0) => {
    const a = part?.startOffsetMinutes, b = part?.endOffsetMinutes;
    if (!part?.title.trim() || a === undefined || b === undefined || !Number.isFinite(a) || !Number.isFinite(b)) return;
    const start = Math.max(floor, a + lead), end = Math.min(span, b + lead);
    return end > start ? { start, end, title: part.title, time: part.timeSpan } : undefined;
  };
  return { lead, at, label, clip, halves: Array.from({ length: span / 30 }, (_, i) => i * 30) };
}

const nowColor = "#FF4767";
// Whole device pixels: the host rounds a frame's edges to them, so a line this
// wide has the same width and sharp edges wherever it falls.
const devicePixels = (points: number) => Math.max(1, Math.round(points * pixelRatio())) / pixelRatio();

function airRuler(time: () => string, wide: boolean, theme: TimelineTheme) {
  const scale = computed(() => airScale(time(), wide));
  const dot = 7, now = airNow(time, wide);
  return <View testID="uhf-ruler" style={{flex:1,minWidth:0,height:theme().bodySize+12,pointerEvents:"none",overflow:"hidden"}}>
    {() => scale().halves.map((offset, i) => <View testID={"uhf-ruler-tick-"+i}
      style={{position:"absolute",top:0,left:scale().at(offset),width:scale().at(30)}}>
      <Text style={{color:theme().text,fontSize:theme().bodySize,fontWeight:"600",numberOfLines:1,textOverflow:"ellipsis"}}>{scale().label(offset)}</Text>
    </View>)}
    {() => now() === undefined ? null : <View testID="uhf-ruler-now" style={{position:"absolute",bottom:0,height:dot,width:dot,borderRadius:dot/2,
      left:scale().at(now()!),marginLeft:now()?(devicePixels(2)-dot)/2:0,backgroundColor:nowColor}} />}
  </View>;
}

// Where the present is, in minutes from the ruler's start. The guide's time is
// not it: that moves as the viewer looks ahead. None on another day, whose
// label starts with its name.
function airNow(time: () => string, wide: boolean) {
  // Time passes also while the guide stays where it is.
  const beat = signal(0);
  const timer = setInterval(() => beat.set(untracked(beat) + 1), 15000);
  cleanup(() => clearInterval(timer));
  return computed(() => {
    beat();
    const label = time().trim(), minutes = /^\d/.test(label) ? clockMinutes(label) : undefined;
    if (minutes === undefined) return;
    const clock = new Date(), now = clock.getHours() * 60 + clock.getMinutes() - minutes + minutes % 30;
    return now >= 0 && now < (wide ? 90 : 60) ? now : undefined;
  });
}

// The lines run over every row and the gaps between them, above the cells.
function airLines(time: () => string, wide: boolean, drift: () => number) {
  const scale = computed(() => airScale(time(), wide));
  const now = airNow(time, wide);
  // A half hour this close to the present would look like a second line.
  const halves = computed(() => scale().halves.filter(offset => now() === undefined || Math.abs(offset - now()!) > 2));
  return <View testID="uhf-lines" accessibilityElementsHidden style={{position:"absolute",top:0,bottom:0,
    left:stationWidth(wide)+columnGap,right:menuWidth+columnGap,overflow:"hidden",pointerEvents:"none"}}>
    <View style={{flex:1,left:drift()}}>
      {() => halves().map(offset => <View testID={"uhf-line-"+offset} style={{position:"absolute",top:0,bottom:0,
        width:devicePixels(1),left:scale().at(offset),backgroundColor:"#FFFFFF2E"}} />)}
      {() => now() === undefined ? null : <View testID="uhf-now-line" style={{position:"absolute",top:0,bottom:0,
        width:devicePixels(2),left:scale().at(now()!),backgroundColor:nowColor}} />}
    </View>
  </View>;
}

// Visual only: the enclosing row owns the selection and its label.
function airCells(row: () => GuideItem | undefined, index: number, time: () => string, wide: boolean, theme: TimelineTheme) {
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
function timelineTheme(wide: boolean): TimelineTheme {
  return createTheme(
    () => ({ background: "#101015", text: gText, muted: "#C1C1CF", accent: gText }),
    () => ({ mode: "extend", tokens: { onAccent: gInk, surface: "#252530", gap: wide ? 10 : 6, bodySize: wide ? 16 : 14 } }),
  );
}

const tones = ["#184959", "#4A365D", "#883E42", "#284574", "#255A50", "#87512B"];

// UHF's fixed palette: black canvas, smoked glass, white text and a white focus fill.
const mInk = "#000000";
const mText = "#FFFFFF";
const mSoft = "#E6E2E2";
const mDim = "#A8A4A6";
const mGlass = "#2A272ABF";
const mPicked = "#5A5659E6";
const mCaption = "#1D1C20";
const mBlank = "#3A3336";
const mLine = "#FFFFFF1F";
const mRed = "#FF9C93";

const mFill = {
  position: "absolute",
  top: 0,
  right: 0,
  bottom: 0,
  left: 0,
} as const;
const mRow = {
  flexDirection: "row",
  flexWrap: "wrap",
  alignItems: "center",
  gap: 6,
} as const;

// A frame can be replaced before its first layout.
function mReveal(focused?: boolean) {
  let node: ViewRef | null = null;
  return {
    ref: focused
      ? (current: ViewRef | null) => {
          node = current;
        }
      : undefined,
    onLayout: focused
      ? () => {
          node?.reveal({
            horizontal: "nearest",
            vertical: "nearest",
            animated: false,
          });
          node = null;
        }
      : undefined,
  };
}

/** Decorative only: hidden from accessibility and never a press target. */
function mPhoto(index: number, shades: readonly string[]) {
  const tint = tones[index % tones.length] ?? tones[0];
  return (
    <View
      accessible={false}
      style={{ ...mFill, overflow: "hidden", pointerEvents: "none" }}
    >
      <View accessible={false} style={{ ...mFill, backgroundImage: `linear-gradient(to right, ${mInk} 0%, ${tint} 100%)` }} />
      {shades.map((shade) => (
        <View accessible={false} style={{ ...mFill, backgroundImage: shade }} />
      ))}
    </View>
  );
}

function mBackdrop() {
  return mPhoto(0, [
    `linear-gradient(to right, ${mInk}CC 0%, ${mInk}8C 36%, ${mInk}1A 70%, ${mInk}00 100%)`,
    `linear-gradient(to bottom, ${mInk}73 0%, ${mInk}00 20%, ${mInk}33 42%, ${mInk}D9 68%, ${mInk} 88%)`,
  ]);
}

// Picture on top, progress along its lower edge, as on UHF's shelf cards.
function mCardArt(index: number, value: number) {
  return (
    <View
      style={{
        width: "100%",
        aspectRatio: 2.1,
        overflow: "hidden",
        backgroundColor: mBlank,
      }}
    >
      {mPhoto(1 + (index % 6), [
        `linear-gradient(to bottom, ${mInk}00 60%, ${mInk}59 100%)`,
      ])}
      {value ? (
        <View
          style={{
            position: "absolute",
            right: 0,
            bottom: 0,
            left: 0,
            height: 4,
            backgroundColor: "#FFFFFF59",
          }}
        >
          <View
            style={{ height: 4, width: `${value}%`, backgroundColor: mText }}
          />
        </View>
      ) : null}
    </View>
  );
}

function mCardText(
  title: string,
  value: number,
  focused: boolean,
  compact = false,
) {
  return (
    <View
      style={{
        paddingHorizontal: compact ? 6 : 14,
        paddingVertical: compact ? 7 : 10,
        gap: 2,
        minHeight: 62,
      }}
    >
      <Text
        style={{
          color: focused ? mInk : mText,
          fontSize: compact ? 15 : 17,
          fontWeight: "600",
          numberOfLines: 2,
          textOverflow: "ellipsis",
        }}
      >
        {title}
      </Text>
      {value ? (
        <Text
          style={{
            color: focused ? "#4A4648" : mDim,
            fontSize: compact ? 12 : 14,
            fontWeight: "500",
            numberOfLines: 1,
            textOverflow: "ellipsis",
          }}
        >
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
function mPill({
  id,
  label,
  name,
  run,
  focused,
  selected,
  destructive,
  large,
  wide,
}: mPillProps) {
  if (!run && !label) return null;
  const reveal = mReveal(focused);
  return (
    <View
      testID={id}
      accessible
      role="button"
      accessibilityLabel={name ?? label}
      accessibilityState={{ disabled: !run, selected: !!selected }}
      onPress={run}
      hoverStyle={run ? { opacity: 0.84 } : undefined}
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
        backgroundColor: focused ? mText : selected ? mPicked : mGlass,
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      <Text
        style={{
          color: focused
            ? destructive
              ? "#9E1B12"
              : mInk
            : !run
              ? mDim
              : destructive
                ? mRed
                : mText,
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

function mAction(
  id: string,
  control?: Control,
  fallback?: string,
  large?: boolean,
  wide?: boolean,
) {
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
      style={{
        color: mText,
        fontSize: size,
        fontWeight: size > 40 ? "800" : "600",
        numberOfLines: lines,
        textOverflow: "ellipsis",
      }}
    >
      {text}
    </Text>
  );
}

// UHF's shelf headings are bold and grey, not white.
function mShelf(text: string) {
  return (
    <Text
      accessible
      role="header"
      style={{ color: mDim, fontSize: 21, fontWeight: "600", numberOfLines: 1 }}
    >
      {text}
    </Text>
  );
}

function mNote(text: string) {
  return text ? (
    <Text style={{ color: mSoft, fontSize: 17, fontWeight: "500" }}>
      {text}
    </Text>
  ) : null;
}

function mBody(text: string) {
  return text ? (
    <Text style={{ color: mText, fontSize: 17 }}>{text}</Text>
  ) : null;
}

function mTop(id: string, label: string, close: Control) {
  return (
    <>
      {backChevron(id + "-close", close.run)}
      <View style={{ marginHorizontal: 8 }}>{mTitle(label, 24)}</View>
    </>
  );
}

function mPercent(
  completed: boolean,
  position?: number | null,
  duration?: number | null,
) {
  if (completed) return 100;
  if (
    typeof position !== "number" ||
    typeof duration !== "number" ||
    !Number.isFinite(position) ||
    !Number.isFinite(duration) ||
    position <= 0 ||
    duration <= 0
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
      <Text
        style={{
          color: mSoft,
          fontSize: 13,
          fontWeight: "600",
          numberOfLines: 1,
        }}
      >
        {mWatched(value)}
      </Text>
      <View
        style={{
          height: 3,
          borderRadius: 2,
          overflow: "hidden",
          backgroundColor: "#FFFFFF4D",
        }}
      >
        <View
          style={{ height: 3, width: `${value}%`, backgroundColor: mText }}
        />
      </View>
    </View>
  ) : null;
}

function mCard(
  id: string,
  card: Browse["cards"][number],
  index: number,
  art: number,
  compact: boolean,
) {
  const value = mPercent(card.completed, card.positionSecs, card.durationSecs);
  const reveal = mReveal(card.focused);
  return (
    <View
      testID={id + "-" + index}
      accessible
      role={card.select ? "button" : undefined}
      accessibilityLabel={[card.title, mWatched(value)]
        .filter(Boolean)
        .join(", ")}
      onPress={card.select}
      hoverStyle={card.select ? { opacity: 0.84 } : undefined}
      ref={reveal.ref}
      onLayout={reveal.onLayout}
      style={{
        flex: 1,
        minWidth: 0,
        borderWidth: 3,
        borderRadius: 18,
        borderColor: card.focused ? mText : "#00000000",
        backgroundColor: card.focused ? mText : mCaption,
        overflow: "hidden",
      }}
    >
      {mCardArt(art, value)}
      {mCardText(card.title, value, card.focused, compact)}
    </View>
  );
}

function mBrowse(f: Browse) {
  const id = "uhf-" + f.kind;
  const columns =
    f.columns > 0 && Number.isFinite(f.columns)
      ? Math.max(1, Math.floor(f.columns))
      : 1;
  // The guide supplies windowSize through the shared composer imports.
  const { width, height } = windowSize();
  const compact = width < 680 || height < 540;
  const gutter = compact ? 12 : 32;
  const gap = compact ? 8 : 20;
  const smallCards = (width - 2 * gutter - (columns - 1) * gap) / columns < 175;
  const pinPager = width >= 1000 && height >= 540;
  const pager = mPager(id, f.previousPage, f.nextPage);
  const range = f.cards.length
    ? `${f.offset + 1}–${f.offset + f.cards.length}`
    : "";
  const count = [range, f.hasMore ? "More available" : ""]
    .filter(Boolean)
    .join(" · ");
  const empty = f.empty || !f.cards.length;
  return (
    <View testID={id} style={{width: windowSize().width,height:windowSize().height,minHeight:0,backgroundColor:mInk}}>
      {mBackdrop()}
      {/* Keep browse navigation mounted above the scrolling shelf. */}
      <View
        style={{
          ...mRow,
          justifyContent: "space-between",
          paddingLeft: backLeft,
          paddingRight: compact ? 12 : 24,
          paddingTop: backTop,
          paddingBottom: 8,
        }}
      >
        <View style={mRow}>
          {mTop(id, f.kind === "movies" ? "Movies" : "Shows", f.close)}
        </View>
        {f.tabs.length || f.tools.length ? (
          <View style={{ ...mRow, maxWidth: "100%" }}>
            {f.tabs.map((tab, index) => mAction(id + "-tab-" + index, tab))}
            {f.tools.map((tool, index) => mAction(id + "-tool-" + index, tool))}
          </View>
        ) : null}
        {pinPager ? pager : null}
      </View>
      <Scroll
        style={{ flex: 1, minHeight: 0 }}
        contentStyle={{
          paddingHorizontal: gutter,
          paddingTop: compact ? 10 : 20,
          paddingBottom: 32,
          gap: compact ? 10 : 14,
        }}
      >
        {f.searchVisible ? mNote("Search is open") : null}
        {f.heroTitle || f.heroMetadata || f.status ? (
          <View
            style={{
              width: "100%",
              maxWidth: 680,
              paddingTop: compact ? 18 : 110,
              paddingBottom: 14,
              gap: 10,
            }}
          >
            {f.heroTitle ? mTitle(f.heroTitle, compact ? 34 : 60, 2) : null}
            {mNote(f.heroMetadata)}
            {mBody(f.status)}
          </View>
        ) : null}
        <View style={mRow}>
          {mAction(id + "-source", f.source, "Source")}
          {mStep(id + "-category-previous", "‹ Category", f.previousCategory)}
          {mAction(id + "-category", f.category, "Categories")}
          {mStep(id + "-category-next", "Category ›", f.nextCategory)}
        </View>
        {count || (!pinPager && pager) ? (
          <View
            style={{ ...mRow, justifyContent: "space-between", paddingTop: 8 }}
          >
            {count ? mShelf(count) : <View />}
            {pinPager ? null : pager}
          </View>
        ) : null}
        {Array.from(
          { length: Math.ceil(f.cards.length / columns) },
          (_, row) => (
            <View
              style={{ flexDirection: "row", alignItems: "flex-start", gap }}
            >
              {Array.from({ length: columns }, (_, column) => {
                const index = row * columns + column;
                const card = f.cards[index];
                return card ? (
                  mCard(id, card, index, f.offset + index, smallCards)
                ) : (
                  <View style={{ flex: 1, minWidth: 0 }} />
                );
              })}
            </View>
          ),
        )}
        {empty
          ? mBody(
              f.emptyText ||
                (f.loading ? "Loading titles…" : "No titles in this view"),
            )
          : null}
        <View style={mRow}>
          {mAction(id + "-empty-action", f.emptyAction)}
          {f.retry?.run ? mAction(id + "-retry", f.retry, "Retry") : null}
          {f.loadMore?.run ? mAction(id + "-load-more", f.loadMore, "Load more") : null}
        </View>
      </Scroll>
    </View>
  );
}

function mEpisode(
  id: string,
  episode: Detail["episodes"][number],
  index: number,
  width: number,
) {
  const reveal = mReveal(episode.focused);
  const value = mPercent(
    episode.completed,
    episode.positionSecs,
    episode.durationSecs,
  );
  return (
    <View
      ref={reveal.ref}
      onLayout={reveal.onLayout}
      style={{
        width,
        flexShrink: 0,
        borderWidth: 3,
        borderRadius: 18,
        borderColor: episode.focused
          ? mText
          : episode.selected
            ? "#FFFFFF80"
            : "#00000000",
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
        onPress={episode.select ?? episode.run}
        hoverStyle={
          (episode.select ?? episode.run) ? { opacity: 0.84 } : undefined
        }
      >
        {mCardArt(index, value)}
        {mCardText(episode.label, value, episode.focused)}
      </View>
      {episode.select && episode.run ? (
        <View
          style={{
            paddingHorizontal: 12,
            paddingBottom: 12,
            alignItems: "flex-start",
          }}
        >
          {mPill({
            id: id + "-play",
            label: "Play",
            name: "Play " + episode.label,
            run: episode.run,
          })}
        </View>
      ) : null}
    </View>
  );
}

function mDetail(f: Detail) {
  const id = "uhf-" + f.kind;
  const { width, height } = windowSize();
  const compact = width < 680 || height < 540;
  const gutter = compact ? 12 : 32;
  const episodeWidth = Math.max(1, Math.min(272, width - gutter * 2));
  const strip = {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: compact ? 10 : 20,
    paddingVertical: 3,
  } as const;
  return (
    <View
      testID={id + "-detail"}
      style={{ flex: 1, minHeight: 0, backgroundColor: mInk }}
    >
      {mBackdrop()}
      <View style={{ ...mRow, paddingLeft: backLeft, paddingRight: gutter, paddingTop: backTop, paddingBottom: 8 }}>
        {mTop(id, f.kind === "movies" ? "Movies" : "Shows", f.close)}
      </View>
      <Scroll
        style={{ flex: 1, minHeight: 0 }}
        contentStyle={{
          paddingHorizontal: gutter,
          paddingTop: compact ? 8 : 20,
          paddingBottom: 32,
          gap: compact ? 12 : 20,
        }}
      >
        <View
          style={{
            width: "100%",
            maxWidth: 560,
            paddingTop: compact ? 16 : f.kind === "movies" ? 150 : 60,
            gap: 12,
          }}
        >
          {mTitle(f.title, compact ? 36 : 64, 3)}
          {mNote(f.metadata)}
          {compact ? null : mBody(f.plot)}
          {mBody(f.status)}
          {mProgress(mPercent(f.completed, f.positionSecs, f.durationSecs))}
        </View>
        {f.actions.length ? (
          <View style={{ ...mRow, gap: 12, width: "100%", maxWidth: 520 }}>
            {f.actions.map((control, index) =>
              mAction(
                id + "-action-" + index,
                control,
                undefined,
                true,
                index === 0,
              ),
            )}
          </View>
        ) : null}
        {compact ? mBody(f.plot) : null}
        {f.seasons.length || f.previousSeason || f.nextSeason ? (
          <View
            style={{
              gap: 12,
              borderTopWidth: 1,
              borderColor: mLine,
              paddingTop: 18,
            }}
          >
            {mShelf("Seasons")}
            {mPager(id + "-season", f.previousSeason, f.nextSeason)}
            <Scroll horizontal contentStyle={strip}>
              {f.seasons.map((season, index) =>
                mAction(id + "-season-" + index, season),
              )}
            </Scroll>
          </View>
        ) : null}
        {f.episodes.length || f.previousPage || f.nextPage ? (
          <View style={{ gap: 8 }}>
            {f.kind === "shows" ? mShelf("Episodes") : null}
            {mPager(id, f.previousPage, f.nextPage)}
            {f.episodes.length ? (
              <Scroll horizontal contentStyle={strip}>
                {f.episodes.map((episode, index) =>
                  mEpisode(
                    id + "-episode-" + index,
                    episode,
                    index,
                    episodeWidth,
                  ),
                )}
              </Scroll>
            ) : null}
          </View>
        ) : null}
      </Scroll>
    </View>
  );
}

// Movies and Shows on a computer: every poster in one list, under one bar.
// The types are here because the released kit has no `Browse.grid` yet.
type BrowseTitle = KitBrowse["cards"][number] & Readonly<{ note: string; poster: number }>;
type Browse = Omit<KitBrowse, "tabs"> & Readonly<{
  tabs: readonly (Control & { readonly id?: string })[];
  grid?: Readonly<{
    count: number;
    columns: number;
    focus?: number;
    at: (place: number) => BrowseTitle | undefined;
    show: (first: number) => void;
    poster: (place: () => number, poster: () => number) => ReturnType<typeof View>;
    categories: readonly Control[];
  }>;
}>;
const posterGap = 20;
const posterEdge = 32;
const posterCaption = 54;

function mCategoryLabel(f: Browse) {
  return f.grid?.categories.find((entry) => entry.selected)?.label || f.category.label;
}

// The two pages are the title. The app's other pages show while a key is among them.
function mPages(f: Browse) {
  const id = "uhf-" + f.kind;
  if (f.tabs.some((tab) => tab.focused))
    return <View style={mRow}>{f.tabs.map((tab, index) => mAction(id + "-tab-" + index, tab))}</View>;
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
      {f.tabs.map((tab, index) => tab.id ? (
        <View testID={id + "-tab-" + index} accessible role="button" accessibilityLabel={tab.label}
          accessibilityState={{ selected: tab.selected, disabled: !tab.run }}
          onPress={tab.selected ? undefined : tab.run} hoverStyle={tab.selected ? undefined : { opacity: 0.76 }}
          style={{ minHeight: 44, paddingHorizontal: 8, justifyContent: "center" }}>
          <Text style={{ color: tab.selected ? mText : "#8A868A", fontSize: 26, fontWeight: "700" }}>{tab.label}</Text>
        </View>
      ) : null)}
    </View>
  );
}

function mTitleCell(read: () => Browse, place: () => number, offer: () => string, width: () => number, poster: ReturnType<typeof View>) {
  const title = computed((): BrowseTitle | undefined => read().grid?.at(place()));
  const focused = computed(() => !!title()?.focused);
  const watched = computed(() => {
    const t = title();
    return t ? mPercent(t.completed, t.positionSecs, t.durationSecs) : 0;
  });
  return (
    <View style={{ width: width(), height: Math.round(width() * 1.5) + posterCaption }}>
      <View testID={focused() ? "uhf-title-focus" : undefined} style={{ width: width(), height: Math.round(width() * 1.5), borderRadius: 14, overflow: "hidden", backgroundColor: "#1D1C22" }}>
        {/* The name stands in until the poster covers it, and where there is none. */}
        <View accessibilityElementsHidden style={{ ...mFill, alignItems: "center", justifyContent: "center", padding: 14 }}>
          <Text style={{ color: "#8F8B92", fontSize: 16, fontWeight: "600", textAlign: "center", numberOfLines: 4, textOverflow: "ellipsis" }}>
            {title()?.title ?? ""}
          </Text>
        </View>
        <View accessibilityElementsHidden style={{ ...mFill, pointerEvents: "none" }}>{poster}</View>
        <View accessibilityElementsHidden style={{ position: "absolute", left: 0, right: 0, bottom: 0, height: watched() ? 5 : 0, backgroundColor: "#00000099", pointerEvents: "none" }}>
          <View style={{ height: 5, width: `${watched()}%`, backgroundColor: "#F03255" }} />
        </View>
        <View style={{ ...mFill, borderRadius: 14, borderWidth: focused() ? 4 : 0, borderColor: mText, pointerEvents: "none" }} />
      </View>
      <View accessibilityElementsHidden style={{ height: posterCaption, paddingTop: 8, paddingHorizontal: 2, gap: 2 }}>
        <Text style={{ color: focused() ? mText : mSoft, fontSize: 15, fontWeight: "600", numberOfLines: 1, textOverflow: "ellipsis" }}>
          {title()?.title ?? ""}
        </Text>
        <Text style={{ color: mDim, fontSize: 13, numberOfLines: 1, textOverflow: "ellipsis" }}>
          {gJoin([title()?.note ?? "", watched() === 100 ? mWatched(100) : ""])}
        </Text>
      </View>
      {/* The cell goes on to another title as it scrolls. Its hit node must not. */}
      <Each of={[offer()]} key={(o: string) => o}>{() => {
        const t = untracked(title);
        if (!t) return null;
        return <View testID={"uhf-title-" + untracked(place)} accessible role="button"
          accessibilityLabel={gJoin([t.title, t.note, mWatched(untracked(watched))], ", ")} accessibilityState={{ selected: t.focused, disabled: !t.select }}
          onPress={t.select} hoverStyle={t.select ? { backgroundColor: "#FFFFFF1F" } : undefined}
          style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: posterCaption, borderRadius: 14 }} />;
      }}</Each>
    </View>
  );
}

function mCategories(read: () => Browse, close: () => void, left: number) {
  const count = computed(() => read().grid?.categories.length ?? 0);
  const at = (place: number) => read().grid?.categories[place];
  const selected = computed(() => read().grid?.categories.findIndex((entry) => entry.selected) ?? -1);
  let list: ListRef | null = null;
  effect(() => {
    const place = selected();
    if (place >= 0) list?.scrollToIndex({ index: place, viewPosition: 0.5, animated: false });
  });
  return (
    <View style={mFill}>
      <View testID="uhf-categories-away" onPress={close} style={{ ...mFill, backgroundColor: "#00000099" }} />
      <View testID="uhf-categories" style={{ position: "absolute", left: Math.max(12, Math.min(left, windowSize().width - 352)), top: 4, width: 340,
        height: Math.min(windowSize().height - 110, count() * 46 + 16), borderRadius: 20, borderWidth: 1,
        borderColor: mLine, backgroundColor: "#1B1A1F", overflow: "hidden", padding: 8 }}>
        <List ref={(node: ListRef | null) => { list = node; }} each={Array.from({ length: count() }, (_, place) => place)}
          keyExtractor={(place) => String(place)} estimatedItemSize={46} initialScrollIndex={Math.max(0, untracked(selected) - 4)} style={{ flex: 1 }}>
          {(place) => {
            const on = computed(() => selected() === place());
            return (
              <View testID={"uhf-category-" + place()} accessible role="button" accessibilityLabel={at(place())?.label ?? ""} accessibilityState={{ selected: on() }}
                onPress={() => { at(place())?.run?.(); close(); }} hoverStyle={{ backgroundColor: on() ? mText : "#FFFFFF1A" }}
                style={{ height: 46, borderRadius: 13, paddingHorizontal: 14, justifyContent: "center", backgroundColor: on() ? mText : "transparent" }}>
                <Text style={{ color: on() ? mInk : mText, fontSize: 16, fontWeight: on() ? "700" : "500", numberOfLines: 1, textOverflow: "ellipsis" }}>
                  {at(place())?.label ?? ""}
                </Text>
              </View>
            );
          }}
        </List>
      </View>
    </View>
  );
}

function mPosters(read: () => Browse) {
  const id = "uhf-" + untracked(read).kind;
  const grid = () => read().grid;
  const columns = computed(() => Math.max(1, grid()?.columns ?? 1));
  const count = computed(() => grid()?.count ?? 0);
  const width = computed(() => Math.floor((windowSize().width - 2 * posterEdge - (columns() - 1) * posterGap) / columns()));
  const pitch = computed(() => Math.round(width() * 1.5) + posterCaption + 14);
  const rows = computed(() => Array.from({ length: Math.ceil(count() / columns()) }, (_, row) => row));
  const poster = untracked(() => grid()!.poster);
  let serial = 0;
  const offer = computed(() => { read(); return ++serial; });
  const height = signal(0);
  const top = signal(0);
  const picking = signal(false);
  const opens = signal(24);
  let list: ListRef | null = null;

  // Ask before the last held row comes into view, and for more titles near the end.
  let asked = "";
  effect(() => {
    const g = grid();
    if (!g || !height() || !g.count) return;
    const across = columns(), from = Math.max(0, Math.floor(top() / pitch()) - 1) * across;
    const to = Math.ceil((top() + height()) / pitch() + 1) * across;
    const held = (place: number) => place >= g.count || !!g.at(place);
    const more = read().hasMore && to + across >= g.count && !read().loading;
    if (held(from) && held(Math.min(to, g.count - 1)) && !more) return;
    const want = Math.max(0, from - 2 * across), ask = want + "/" + g.count + "/" + across;
    if (ask === asked) return;
    asked = ask;
    untracked(() => g.show(want));
  });
  // Another list starts at its top. The keys bring their title into view.
  const shown = computed(() => [mCategoryLabel(read()), read().source.label, read().tools.map((tool) => tool.label).join()].join("/"));
  let seen = untracked(() => ({ list: shown(), focus: grid()?.focus, across: columns() }));
  effect(() => {
    const now = { list: shown(), focus: grid()?.focus, across: columns() }, room = height();
    if (!room) return;
    const last = seen;
    seen = now;
    if (now.list !== last.list) { list?.scrollToOffset({ offset: 0, animated: false }); return; }
    if (now.focus === undefined || (now.focus === last.focus && now.across === last.across)) return;
    const row = Math.floor(now.focus / now.across), start = row * pitch(), at = untracked(top);
    if (start < at) list?.scrollToIndex({ index: row, animated: false });
    else if (start + pitch() > at + room) list?.scrollToIndex({ index: row, viewPosition: 1, animated: false });
  });
  // Opened by a press, or by keys that walk the categories. A page starts closed.
  let chosen = false;
  let walked = untracked(() => ({ on: read().category.focused, label: mCategoryLabel(read()) }));
  effect(() => {
    const now = { on: read().category.focused, label: mCategoryLabel(read()) }, last = walked;
    walked = now;
    if (!now.on) picking.set(false);
    else if ((!last.on || now.label !== last.label) && !chosen) picking.set(true);
    chosen = false;
  });
  const close = () => { chosen = true; picking.set(false); };

  const first = computed(() => !count());
  return (
    // Patina gives this page no height of its own. The search field stands above it.
    <View testID={id} style={{ width: windowSize().width, height: windowSize().height - (read().searchVisible ? 56 : 0),
      minHeight: 0, backgroundColor: "#0B0A0D" }}>
      <View style={{ ...mRow, paddingLeft: backLeft, paddingRight: 24, paddingTop: backTop, paddingBottom: 12, gap: 12 }}>
        {() => backChevron(id + "-close", read().close.run)}
        {() => mPages(read())}
        <View style={{ width: 1, height: 24, backgroundColor: mLine }} />
        <View onLayout={(e) => opens.set(e.bounds.origin.x)}>{() => mPill({ id: id + "-category", label: mCategoryLabel(read()) + "  ▾", name: mCategoryLabel(read()),
          focused: read().category.focused, selected: picking(),
          run: read().category.run && (() => { const f = untracked(read); if (untracked(picking)) return close(); f.category.run?.(); picking.set(true); }) })}</View>
        {() => mAction(id + "-source", read().source, "Source")}
        <View style={{ flex: 1 }} />
        {() => read().retry.run ? mAction(id + "-retry", read().retry, "Retry") : null}
        {() => <View style={mRow}>{read().tools.map((tool, index) => mAction(id + "-tool-" + index, tool))}</View>}
      </View>
      <View style={{ flex: 1, minHeight: 0 }}>
        <View onLayout={(e) => height.set(e.bounds.size.height)} style={{ flex: 1, minHeight: 0 }}>
          <List testID="uhf-posters" ref={(node: ListRef | null) => { list = node; }} each={rows()} keyExtractor={(row) => String(row)}
            estimatedItemSize={pitch()} contentStyle={{ paddingHorizontal: posterEdge, paddingTop: 6, paddingBottom: 24 }}
            onScroll={(e) => top.set(Math.max(0, e.offset.y))} style={{ flex: 1 }}>
            {(row) => (
              <View style={{ height: pitch(), flexDirection: "row", gap: posterGap }}>
                <Each of={Array.from({ length: columns() }, (_, column) => column)} key={(column: number) => column}>{(item) => {
                  const place = computed(() => row() * columns() + item());
                  return mTitleCell(read, place, () => offer() + "/" + place(), width,
                    poster(place, () => grid()?.at(place())?.poster ?? 0));
                }}</Each>
              </View>
            )}
          </List>
        </View>
        {() => first() ? (
          <View style={{ ...mFill, alignItems: "center", justifyContent: "center", gap: 16, padding: 32 }}>
            {mNote(read().emptyText || read().status || (read().loading ? "Loading titles…" : "No titles in this view"))}
            {mAction(id + "-empty-action", read().emptyAction)}
          </View>
        ) : null}
        {() => picking() && grid() ? mCategories(read, close, untracked(opens)) : null}
      </View>
    </View>
  );
}

const mWide = platform.idiom === "desktop";
/** The app then offers every title with its poster to the pages below. */
export const mediaGrid = mWide ? "posters" : undefined;
const mountedMedia = (read: () => Browse | Detail) => {
  const browse = () => read() as Browse;
  const scrolls = computed(() => { const f = read(); return f.page === "browse" && !!f.grid; });
  return <View style={{ width: "100%", height: "100%", minHeight: 0 }}>{() => scrolls() ? untracked(() => mPosters(browse)) : renderMedia(read())}</View>;
};
export const mountedViews = mWide ? { movies: mountedMedia, shows: mountedMedia } : {};

function renderMedia(f: Browse | Detail) {
  return f.page === "detail" ? mDetail(f) : mBrowse(f);
}

const rColors = {
  bg: "#000000",
  surface: "#161618",
  card: "#1C1C1E",
  cardFocused: "#FFFFFF",
  cardFocusedText: "#000000",
  cardFocusedSub: "#3A3A3C",
  border: "#2C2C2E",
  borderSubtle: "#1F1F22",
  pillResting: "#2C2C2E",
  pillActive: "#FFFFFF",
  pillActiveInk: "#000000",
  danger: "#D9303E",
  dangerFocused: "#FF453A",
  text: "#FFFFFF",
  secondary: "#A1A1AA",
  muted: "#71717A",
  errorBg: "#2C1215",
  errorBorder: "#8F242F",
  errorText: "#FF9AA2",
  noticeBg: "#161618",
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

function rFormatMeta(
  durationSecs: number,
  capturedMib?: number | null,
): string {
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
  const active = Boolean(focused);
  const bg = destructive
    ? focused
      ? rColors.dangerFocused
      : rColors.danger
    : active
      ? rColors.pillActive
      : onLight
        ? "#E5E5EA"
        : selected
          ? "#57575E"
          : rColors.pillResting;
  const ink = destructive
    ? "#FFFFFF"
    : active
      ? rColors.pillActiveInk
      : onLight
        ? run
          ? "#000000"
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
      onPress={run}
      hoverStyle={run ? { opacity: 0.84 } : undefined}
      ref={reveal.ref}
      onLayout={reveal.onLayout}
      style={{
        minHeight: compact ? 44 : 46,
        minWidth: 44,
        maxWidth: "100%",
        flexShrink: 0,
        paddingHorizontal: compact ? 10 : 18,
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
          fontWeight: active || selected || destructive ? "700" : "600",
          numberOfLines: 1,
          textOverflow: "ellipsis",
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
  const id = "uhf-recordings";
  // The guide imports windowSize for the composed module.
  const { width, height } = windowSize();
  const compact = width < 720;
  const gutter = compact ? 12 : 28;
  const panel =
    f.focusedTitle || f.focusedStatus || f.actions.length ? (
      <View
        style={{
          backgroundColor: rColors.card,
          borderWidth: 1,
          borderColor: rColors.border,
          borderRadius: 20,
          padding: compact ? 12 : 20,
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
                  fontSize: compact ? 19 : 24,
                  fontWeight: "800",
                  numberOfLines: 2,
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
    ) : null;
  const sidePanel = !!panel && width >= 1080;
  const inlineIndex =
    panel && !sidePanel
      ? f.items.findIndex(
          (item) =>
            item.focused && (!f.focusedTitle || item.title === f.focusedTitle),
        )
      : -1;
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
      testID={"uhf-" + f.kind}
      style={{ height, flexShrink: 0, backgroundColor: rColors.bg }}
    >
      <View
        style={{
          flexDirection: "row",
          flexWrap: "wrap",
          alignItems: "flex-start",
          paddingLeft: backLeft,
          paddingRight: gutter,
          paddingTop: backTop,
          paddingBottom: compact || height < 540 ? 6 : 16,
          gap: compact ? 6 : 16,
          borderBottomWidth: 1,
          borderColor: rColors.borderSubtle,
          backgroundColor: rColors.bg,
        }}
      >
        {backChevron(id + "-close", f.close.run)}
        <View
          style={{
            flexGrow: 1,
            flexBasis: compact ? 120 : 200,
            minWidth: 0,
            gap: 3,
          }}
        >
          <Text
            accessible
            role="header"
            style={{
              color: rColors.text,
              fontSize: compact ? 23 : 34,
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
        {f.previousPage || f.nextPage || f.returnToPlayer ? (
          <View
            style={{
              width: compact ? "100%" : undefined,
              maxWidth: "100%",
              flexDirection: "row",
              flexWrap: "wrap",
              alignItems: "center",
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
        ) : null}
      </View>

      <View style={{ flex: 1, minHeight: 0, flexDirection: "row" }}>
        <Scroll
          style={{ flex: 1, minWidth: 0, minHeight: 0 }}
          contentStyle={{
            paddingHorizontal: gutter,
            paddingVertical: compact ? 10 : 20,
            gap: 16,
          }}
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

          {!sidePanel && inlineIndex < 0 ? panel : null}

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

              const inline = index === inlineIndex;
              const row = (
                <View
                  ref={inline ? undefined : reveal.ref}
                  onLayout={inline ? undefined : reveal.onLayout}
                  style={{
                    flexDirection: "row",
                    alignItems: "center",
                    gap: compact ? 6 : 14,
                    paddingHorizontal: compact ? 8 : 14,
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
                    onPress={item.select}
                    hoverStyle={item.select ? { opacity: 0.84 } : undefined}
                    style={{
                      flex: 1,
                      minWidth: 0,
                      minHeight: 56,
                      flexDirection: "row",
                      alignItems: "center",
                      gap: compact ? 8 : 16,
                    }}
                  >
                    <View
                      style={{
                        width: compact ? 42 : 64,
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
                    </View>

                    <View style={{ flex: 1, minWidth: 0, gap: 4 }}>
                      <View
                        style={{
                          flexDirection: compact ? "column" : "row",
                          alignItems: compact ? "flex-start" : "center",
                          gap: compact ? 4 : 10,
                        }}
                      >
                        <Text
                          style={{
                            flex: compact ? undefined : 1,
                            minWidth: 0,
                            maxWidth: "100%",
                            color: item.focused
                              ? rColors.cardFocusedText
                              : rColors.text,
                            fontSize: compact ? 17 : 19,
                            fontWeight: "700",
                            numberOfLines: compact ? 2 : 1,
                            textOverflow: "ellipsis",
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
                              maxWidth: compact ? "100%" : "48%",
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
                                flexShrink: 1,
                                textOverflow: "ellipsis",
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
                            numberOfLines: 1,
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
                        label: compact ? "•••" : "Options",
                        accessibleName: "Options for " + item.title,
                        run: item.options,
                        compact: true,
                        onLight: item.focused,
                      })
                    : null}
                </View>
              );
              return inline ? (
                <View
                  ref={reveal.ref}
                  onLayout={reveal.onLayout}
                  style={{ gap: 6 }}
                >
                  {row}
                  {panel}
                </View>
              ) : (
                row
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
        {sidePanel ? (
          <Scroll
            style={{ width: 340, flexShrink: 0, minHeight: 0 }}
            contentStyle={{ paddingVertical: 20, paddingRight: gutter }}
          >
            {panel}
          </Scroll>
        ) : null}
      </View>
    </View>
  );
}


// The lists that open over the guide. Patina holds their contents, keys and
// rules, and places its own rows of the reorder page on `popupLook.panel`.
// The types are here because the released kit has no `popups` yet.
type PopupEntry = Readonly<{ name: string; expanded?: boolean; selected: boolean; choose: Command; more?: Command }>;
type PopupGroups = Readonly<{ title: string; closeLabel: string; moreLabel: string; overPlayer: boolean; keys: boolean;
  focused: number; entries: readonly PopupEntry[]; close: Command }>;
type PopupMenu = Readonly<{ title: string; back: Command; rows: readonly Readonly<{ kind: "heading" | "info" | "item"; title: string;
  detail: string; focused: boolean; checked?: boolean; run?: Command; more?: Command }>[] }>;
const popupPanel = "#1B1A1F";
const popupLook = { panel: popupPanel, text: gText, muted: gMuted, button: "#2C2B31", focus: gText, focusText: gInk, accent: gText, radius: 14 } as const;
const popupCard = { borderRadius: 20, borderWidth: 1, borderColor: mLine, backgroundColor: popupPanel, overflow: "hidden" } as const;
const popupRow = 48;
// Under the button that opens it. Each page of the guide says where that is.
let groupsAt = { left: 22, top: 70 };

function popupGroups(read: () => PopupGroups) {
  const count = computed(() => read().entries.length);
  const at = (place: number) => read().entries[place];
  const place = untracked(() => read().overPlayer) ? { left: 22, top: 22 } : groupsAt;
  const width = () => Math.min(380, windowSize().width - 24);
  const top = () => Math.min(place.top, Math.max(12, windowSize().height - 420));
  let list: ListRef | null = null;
  effect(() => {
    const index = read().focused;
    if (read().keys) list?.scrollToIndex({ index, viewPosition: 0.5, animated: false });
  });
  return (
    <View style={{ flex: 1 }}>
      <View testID="uhf-groups-away" accessible role="button" accessibilityLabel={read().closeLabel} onPress={() => read().close()}
        style={{ ...mFill, backgroundColor: "#00000099" }} />
      <View testID="uhf-groups" style={{ ...popupCard, position: "absolute", width: width(), top: top(),
        left: Math.max(12, Math.min(place.left, windowSize().width - width() - 12)),
        height: Math.min(windowSize().height - top() - 16, count() * popupRow + 58), padding: 8 }}>
        <Text accessible role="header" style={{ height: 40, lineHeight: 40, paddingHorizontal: 12, color: gMuted, fontSize: 14, fontWeight: "600" }}>
          {read().title}
        </Text>
        <List ref={(node: ListRef | null) => { list = node; }} each={Array.from({ length: count() }, (_, index) => index)}
          keyExtractor={(index) => String(index)} estimatedItemSize={popupRow}
          initialScrollIndex={Math.max(0, untracked(() => read().focused) - 3)} style={{ flex: 1 }}>
          {(index) => {
            const entry = computed(() => at(index()));
            const focused = computed(() => read().keys && read().focused === index());
            const on = computed(() => !!entry()?.selected);
            const ink = () => focused() ? gInk : gText;
            return (
              <View style={{ height: popupRow, flexDirection: "row", alignItems: "center", borderRadius: 13,
                backgroundColor: focused() ? gText : on() ? "#FFFFFF24" : "transparent" }}>
                <View testID={"uhf-group-" + index()} accessible role="button" accessibilityLabel={entry()?.name ?? ""}
                  accessibilityState={entry()?.expanded === undefined ? { selected: on() } : { selected: on(), expanded: entry()!.expanded! }}
                  onPress={() => at(index())?.choose()} onLongPress={() => at(index())?.more?.()} onContextMenu={() => at(index())?.more?.()}
                  hoverStyle={{ backgroundColor: focused() ? gText : "#FFFFFF1A" }}
                  style={{ flex: 1, minWidth: 0, height: popupRow, borderRadius: 13, paddingHorizontal: 12, gap: 10, flexDirection: "row", alignItems: "center" }}>
                  {() => entry()?.expanded === undefined ? null
                    : <Text accessibilityElementsHidden style={{ width: 14, color: focused() ? gInk : gMuted, fontSize: 13 }}>{entry()?.expanded ? "▾" : "▸"}</Text>}
                  <Text style={{ flex: 1, minWidth: 0, color: ink(), fontSize: 16, fontWeight: on() || focused() ? "700" : "500",
                    numberOfLines: 1, textOverflow: "ellipsis" }}>{(entry()?.name ?? "").replace(/^[▸▾]\s*/, "")}</Text>
                </View>
                {() => entry()?.more ? <View testID={"uhf-group-more-" + index()} accessible role="button"
                  accessibilityLabel={read().moreLabel + " · " + (entry()?.name ?? "")} onPress={() => at(index())?.more?.()}
                  hoverStyle={{ backgroundColor: focused() ? "#0000001A" : "#FFFFFF1A" }}
                  style={{ width: 48, height: popupRow, borderRadius: 13, alignItems: "center", justifyContent: "center" }}>
                  <Text accessibilityElementsHidden style={{ color: focused() ? gInk : gMuted, fontSize: 14 }}>•••</Text>
                </View> : null}
              </View>
            );
          }}
        </List>
      </View>
    </View>
  );
}

function popupMenu(menu: PopupMenu) {
  return (
    <View style={{ flex: 1, minHeight: 0, justifyContent: "center" }}>
      <View testID="uhf-menu-away" accessibilityElementsHidden onPress={menu.back} style={mFill} />
      <View testID="uhf-menu" style={{ ...popupCard, flexShrink: 1, minHeight: 0, padding: 8 }}>
        {menu.title ? <Text testID="menu-title" accessible role="header" style={{ color: gText, fontSize: 19, fontWeight: "700",
          paddingHorizontal: 12, paddingVertical: 10, flexShrink: 0, numberOfLines: 2, textOverflow: "ellipsis" }}>{menu.title}</Text> : null}
        <Scroll style={{ flexShrink: 1, minHeight: 0 }}>
          {menu.rows.map((row) => {
            const color = row.focused ? gInk : row.kind !== "item" ? gMuted : row.run ? gText : "#FFFFFF66";
            const item = row.kind === "item";
            return (
              <View {...gReveal(row.focused)} accessible role={item ? row.checked === undefined ? "menuitem" : "checkbox" : row.kind === "heading" ? "header" : "text"}
                accessibilityLabel={gJoin([row.title, row.detail], " · ")} disabled={item && !row.run}
                accessibilityState={row.checked === undefined ? { selected: row.focused } : { selected: row.focused, checked: row.checked }}
                onPress={row.run} onLongPress={row.more} onContextMenu={row.more}
                hoverStyle={row.run && !row.focused ? { backgroundColor: "#FFFFFF1A" } : undefined}
                style={{ minHeight: item ? 46 : 34, borderRadius: 13, paddingHorizontal: 12, paddingVertical: item ? 7 : 5, flexDirection: "row",
                  alignItems: "center", gap: 12, backgroundColor: row.focused ? gText : "transparent" }}>
                {row.checked === undefined ? null : <View style={{ width: 20, height: 20, borderRadius: 6, borderWidth: 1.5, borderColor: color,
                  alignItems: "center", justifyContent: "center", backgroundColor: row.checked ? color : "transparent" }}>
                  <Text style={{ fontSize: 13, fontWeight: "700", color: row.focused ? gText : gInk }}>{row.checked ? "✓" : ""}</Text>
                </View>}
                <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                  <Text style={{ color, fontSize: item ? 16 : 13, fontWeight: item ? "500" : "600" }}>{row.title}</Text>
                  {row.detail ? <Text style={{ color: row.focused ? "#333333" : gMuted, fontSize: 13 }}>{row.detail}</Text> : null}
                </View>
              </View>
            );
          })}
        </Scroll>
      </View>
    </View>
  );
}

export const popups = { look: popupLook, groups: popupGroups, menu: popupMenu } as const;
export const guideLayout = "backdrop";
// Keep the picture in Patina's preview corner, as the Sports hub does. A host
// that does not know this option still lays the picture under the whole page.
export const guidePreview = "corner";
export const guideNavigation = "shelf";
export const guideReturn = "direct";
// Channels down to the bottom of the window, however tall it is.
export const guideRows = "fill";
// Keep the same navigation mounted for pointer and directional input.
function compactTab(id:string,label:string,icon:string | ReturnType<typeof Image>,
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
    {(command) => untracked(() => draw(command(), () => read().keys))}
  </Each>;
}

// Patina's mark, from art/icon/glyph.svg in patina-iptv.
const patinaMark = "data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 100'><rect x='16' y='30' width='68' height='54' rx='11' fill='none' stroke='%23E8EDF0' stroke-width='5'/><g fill='none' stroke='%23E8EDF0' stroke-width='5' stroke-linecap='round'><path d='M28 84L24 92'/><path d='M72 84L76 92'/></g><g fill='none' stroke='%239CCBEB' stroke-width='3.5' stroke-linecap='round'><path d='M50 27L37 10'/><path d='M50 27L65 6'/></g><circle cx='37' cy='10' r='2.8' fill='%239CCBEB'/><circle cx='65' cy='6' r='2.8' fill='%239CCBEB'/><path d='M44.5 27.5A5.5 5.5 0 0 1 55.5 27.5Z' fill='%23E8EDF0'/><g transform='translate(38.15 40.647) scale(0.237)' fill='none' stroke='%23E8EDF0' stroke-width='14'><circle cx='50' cy='50' r='43'/><path d='M7 0V145'/></g><circle cx='75' cy='75' r='3' fill='%239CCBEB'/></svg>";

// Settings stands at the foot of the menu, as on Patina's own panel.
const atFoot = (item: Section) => !!item.bottom;

function homeFacts(f: Guide) {
  const { width, height } = windowSize();
  const wide = width - f.columnsWidth >= 820;
  const current = f.rows.find((row) => row.focused);
  const nav = f.navigation ?? [];
  const cardWidth = wide ? Math.round(Math.min(270, Math.max(146, width * 0.14))) : 142;
  const short = height < 610;
  const heroHeight = short ? 148 : wide ? Math.max(240, height * 0.57) : Math.max(216, Math.min(540, height * 0.41));
  const listing = gListing(current);
  const title =
    current?.state === "unavailable"
      ? "Unavailable"
      : listing.title || current?.channel || f.groups.label;
  const openGuide = f.switchPage;
  const browsingMenu = !!(
    f.destinationFocus ||
    f.listFocus ||
    f.addPlaylist?.focused
  );
  const list = f.favorites?.run
    ? f.favorites
    : f.allChannels?.run
      ? f.allChannels
      : undefined;
  const listID = f.favorites?.run ? "uhf-home-favorites" : "uhf-home-all";
  const listRef = gReveal(!!f.listFocus);
  // Every entry fits when 44 pt rows can. A longer menu scrolls.
  const entries = 1 + nav.length + (list ? 1 : 0);
  const head = height < 860 ? 6 : 16;
  const room = height - 36 - 20 - 40 - 2 * head;
  const gap = room / entries >= 49 ? 5 : 2;
  const row = Math.max(44, Math.min(width * 0.03, room / entries - gap));
  const menu = {head, gap, row, text: Math.max(15, Math.min(17, row * 0.34))};
  return {menu,f,width,height,wide,current,nav,cardWidth,short,heroHeight,listing,title,openGuide,browsingMenu,list,listID,listRef};
}

// Android still presses a row when the finger that went down on it panned
// within it. A touch that moved is no choice, until the next touch. A key's or
// a screen reader's press has no clicks and stays one.
const panned = { x: 0, y: 0, moved: false };
const panWatch = {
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

const shelfGap = 16;
// Keep the page, shelf and route mounted. Cards still retire with each offer.
function mountedHome(read: LiveGuide) {
  const first = untracked(read);
  const { wide, short, heroHeight, cardWidth } = untracked(()=>homeFacts(first));
  let page: ScrollRef | null = null;
  let shelf: ScrollRef | null = null;
  // A touch repaint must neither reset the page nor reveal the shelf through it.
  const native = byTouch();
  const follow = (f: Guide) => !native || f.keys || f === first;
  // The shelf moves by whole cards, so its first card is never cut off beside
  // the menu. The room left after the last card lets the end stop there too.
  const pitch = cardWidth + 6 + shelfGap;
  const shelfWidth = signal(0);
  const cardsShown = () => Math.max(1, Math.floor((shelfWidth() + shelfGap) / pitch));
  const endRoom = () => Math.max(0, shelfWidth() + shelfGap - cardsShown() * pitch);
  const leading = (f: Guide) => Math.max(0, f.rows.findIndex(row => row.focused) + 1 - cardsShown());
  effect(() => {
    const f = read();
    const x = leading(f) * pitch;
    if (!follow(f)) return;
    page?.scrollTo({y:0,animated:false});
    shelf?.scrollTo({x,animated:false});
  });
  const glide = native ? createGlide(read, "x", () => pitch) : undefined;
  const wheel = shelfWheel(read);
  // Home has no picture: the page covers the player, so the menu has the whole
  // height. The one video surface stays where it is, playing behind the page.
  const navWidth = () => Math.max(208, Math.min(228, windowSize().width * 0.155));
  const shelfHeight = cardWidth * 0.48 + 80;
  // Only the drawing side differs: a finger drags the cards, a wheel steps them.
  const shelfFrame = (cards: any) => glide ? (
    <View testID="uhf-shelf" {...glide.pan} {...panWatch} panActivation={{ activeOffsetX: 10, failOffsetY: 10 }}
      onLayout={(e) => glide.measure(e.bounds.size.width)} style={{ height: shelfHeight, overflow: "hidden" }}>
      <View style={{ flexDirection: "row", gap: shelfGap, left: -glide.along() }}>{cards}</View>
      {glideStopper(glide)}
    </View>
  ) : (
    <View testID="uhf-shelf" onWheel={wheel} onLayout={(e) => shelfWidth.set(e.bounds.size.width)}>
      <Scroll horizontal scrollable={false} ref={(node) => { shelf = node; }} style={{ height: shelfHeight }}
        contentStyle={{ flexDirection: "row", gap: shelfGap, paddingRight: endRoom() }}>{cards}</Scroll>
    </View>
  );
  const part = (draw: (h: ReturnType<typeof homeFacts>) => any) => () => draw(homeFacts(read()));
  return (
    <View
      testID="uhf-guide"
      style={{
        flex: 1,
        minHeight: 0,
        marginLeft: first.columnsWidth,
      }}
    >
      <View style={{...mFill,pointerEvents:"none",backgroundColor:"#060508"}} />
{part(({current})=>
      mPhoto(current?.channel ? gHash(current.channel) % 7 : 0, [
        "linear-gradient(to bottom, #15090122 0%, #18080255 38%, #060508ED 77%, #060508 100%)",
        "linear-gradient(to right, #130909B0 0%, #29140B66 48%, #13050900 100%)",
      ])
)}
      <View style={{ flex: 1, minHeight: 0, flexDirection: "row" }}>
{part(({f,height,wide,nav,openGuide,list,listID,listRef,menu})=><>
          {wide && nav.length ? (
            <Scroll scrollbar={false}
              style={{ width: navWidth(), flexShrink: 0, marginLeft: 18, marginVertical: 18 }}>
            <View
              style={{
                minHeight: height - 36,
                backgroundColor: "#1F191ACC",
                borderColor: "#FFFFFF22",
                borderWidth: 1,
                borderRadius: 24,
                padding: 10,
                gap: menu.gap,
              }}
            >
              <View
                style={{
                  flexDirection: "row",
                  alignItems: "center",
                  justifyContent: "space-between",
                  paddingHorizontal: 12,
                  paddingVertical: menu.head,
                }}
              >
                <Image testID="uhf-home-logo" src={patinaMark} accessibilityLabel="Patina" style={{ width: 40, height: 40 }} />
                {gLine(f.time, 15)}
              </View>
              <View
                accessible
                role="button"
                accessibilityLabel="Home"
                testID="uhf-home-reset"
                onPress={f.home}
                hoverStyle={{ opacity: 0.84 }}
                style={{
                  height: menu.row,
                  minHeight: 44,
                  borderRadius: 34,
                  paddingHorizontal: 12,
                  backgroundColor: "#FFFFFF18",
                  flexDirection: "row",
                  gap: 13,
                  alignItems: "center",
                }}
              >
                {gLine("⌂", 23, gText)}
                {gLine(
                  "Home",
                  menu.text,
                  gText,
                )}
              </View>
              {[...nav.keys()].sort((a, b) => Number(atFoot(nav[a]!)) - Number(atFoot(nav[b]!))).map((n, place, all) => {
                const item = nav[n]!;
                const foot = atFoot(item) && (!place || !atFoot(nav[all[place - 1]!]!));
                const active = f.destinationFocus === n + 1;
                const reveal = gReveal(active);
                const color = active ? gInk : "#E1DCDB";
                const button = (
                  <View
                    accessible
                    role="button"
                    testID={"uhf-home-nav-" + n}
                    accessibilityLabel={item.label}
                    onPress={item.selected ? openGuide : item.run}
                    ref={reveal.ref}
                    onLayout={reveal.onLayout}
                    hoverStyle={{ opacity: 0.76 }}
                    style={{
                      backgroundColor: active ? gText : "transparent",
                      flexDirection: "row",
                      alignItems: "center",
                      gap: 10,
                      height: menu.row,
                      minHeight: 44,
                      borderRadius: 34,
                      paddingHorizontal: 12,
                    }}
                  >
                    <Image
                      src={item.icon}
                      style={{ width: 20, height: 20, tintColor: color }}
                    />
                    <View
                      testID={active ? "uhf-nav-focus" : undefined}
                      style={{ flex: 1, minWidth: 0 }}
                    >
                      {gLine(item.label, menu.text, color)}
                    </View>
                  </View>
                );
                return n === 0 ? (
                  <View style={{ gap: menu.gap }}>
                    {button}
                    {list ? (
                      <View
                        testID={listID}
                        accessible
                        role="button"
                        accessibilityLabel={list.label}
                        onPress={list.run}
                        ref={listRef.ref}
                        onLayout={listRef.onLayout}
                        hoverStyle={{ opacity: 0.76 }}
                        style={{
                          flexDirection: "row",
                          alignItems: "center",
                          gap: 10,
                          minHeight: 44,
                          height: menu.row,
                          paddingHorizontal: 12,
                          borderRadius: 28,
                          backgroundColor: f.listFocus ? gText : "transparent",
                        }}
                      >
                        {gLine(
                          f.favorites?.run ? "♥" : "☷",
                          21,
                          f.listFocus ? gInk : gText,
                        )}
                        {gLine(
                          list.label,
                          menu.text,
                          f.listFocus ? gInk : gText,
                        )}
                      </View>
                    ) : null}
                  </View>
                ) : foot ? <>
                  <View style={{ flex: 1 }} />
                  {button}
                </> : (
                  button
                );
              })}
            </View>
            </Scroll>
          ) : null}
</>)}
      <Scroll
        ref={(node) => { page = node; }}
        style={{ flex: 1, minWidth: 0, minHeight: 0 }}
        contentStyle={{ padding: wide ? 18 : 10, paddingLeft: wide ? 32 : 10 }}
      >
          <View style={{ flex: 1, minWidth: 0, gap: short ? 8 : 12 }}>
{part(({f,width,height,wide,current,nav,cardWidth,short,heroHeight,listing,title,openGuide,browsingMenu,list,listID,listRef})=><>
            {!wide ? (
              <View style={{height:48,flexDirection:"row",alignItems:"center",justifyContent:"space-between",paddingHorizontal:8}}>
                <Text accessible role="header" style={{fontSize:26,fontWeight:"800",color:gText}}>Home</Text>
                {gLine(f.time,15,gText)}
              </View>
            ) : null}
</>)}
            <View
              style={{
                minHeight: heroHeight,
                justifyContent: "flex-end",
                gap: short ? 4 : 12,
                paddingBottom: short ? 0 : 12,
                paddingLeft: 6,
              }}
            >
{part(({f,width,height,wide,current,nav,cardWidth,short,heroHeight,listing,title,openGuide,browsingMenu,list,listID,listRef})=><>
              <View
                style={{
                  alignSelf: "flex-start",
                  borderRadius: 9,
                  backgroundColor: "#150F0E99",
                  paddingHorizontal: 10,
                  paddingVertical: 5,
                }}
              >
                {gLine(
                  f.favorite && f.favorites
                    ? f.favorites.label
                    : listing.live
                      ? "Live"
                      : "TV",
                  16,
                  gText,
                )}
              </View>
              {title ? (
                <Text
                  style={{
                    color: gText,
                    fontSize: short ? 26 : wide ? Math.min(74, width * 0.046) : 32,
                    fontWeight: "900",
                    numberOfLines: 2,
                    textOverflow: "ellipsis",
                  }}
                >
                  {title}
                </Text>
              ) : null}
              {gLine(
                gJoin([
                  listing.title ? current?.channel || "" : "",
                  listing.timeSpan,
                  f.favorite && listing.live ? "Live" : "",
                ]),
                16,
                gText,
              )}
              {!short && listing.title && f.description ? (
                <Text
                  style={{
                    maxWidth: 620,
                    color: "#EEE9E9",
                    fontSize: 16,
                    numberOfLines: 3,
                    textOverflow: "ellipsis",
                  }}
                >
                  {f.description}
                </Text>
              ) : null}
</>)}
              <View
                style={{
                  flexDirection: "row",
                  flexWrap: "wrap",
                  gap: 7,
                  paddingTop: 8,
                }}
              >
{part(({f,width,height,wide,current,nav,cardWidth,short,heroHeight,listing,title,openGuide,browsingMenu,list,listID,listRef})=><>
                {current?.select ? (
                  <View
                    testID="uhf-home-primary"
                    accessible
                    role="button"
                    accessibilityLabel={
                      current.live ? "Watch live" : "Open program"
                    }
                    onPress={current.select}
                    onContextMenu={current.menu}
                    onLongPress={current.menu}
                    hoverStyle={{ opacity: 0.82 }}
                    style={{
                      backgroundColor: browsingMenu ? "#FFFFFF26" : "#F03255",
                      borderRadius: 32,
                      height: wide ? 56 : 46,
                      width: wide ? 220 : 154,
                      justifyContent: "center",
                      alignItems: "center",
                    }}
                  >
                    <Text
                      style={{
                        color: gText,
                        fontSize: wide ? 20 : 16,
                        fontWeight: "700",
                      }}
                    >
                      {current.live ? "▶   Watch live" : "More info"}
                    </Text>
                  </View>
                ) : null}
                {gStep("uhf-guide-preview", "Open player", f.preview.open)}
</>)}
                {routeButton(read, f => f.switchPage, (run, keys) => gPill("uhf-home-guide", "TV Guide", run, undefined, "TV Guide", 13, keys))}
{part(({f,width,height,wide,current,nav,cardWidth,short,heroHeight,listing,title,openGuide,browsingMenu,list,listID,listRef})=><>
                {gStep("uhf-home-menu", "•••", current?.menu, "Channel options")}
</>)}
              </View>
            </View>
{part(({f,width,height,wide,current,nav,cardWidth,short,heroHeight,listing,title,openGuide,browsingMenu,list,listID,listRef})=><>
            <View
              style={{
                alignSelf: "center",
                flexDirection: "row",
                backgroundColor: "#00000080",
                borderRadius: 12,
                gap: 8,
                padding: 7,
              }}
            >
              {nearby(f.rows).map((row) => (
                <View
                  testID="uhf-home-dot"
                  style={{
                    width: 7,
                    height: 7,
                    borderRadius: 4,
                    backgroundColor: row.focused ? gText : "#FFFFFF60",
                  }}
                />
              ))}
            </View>
            <View
              style={{
                flexDirection: "row",
                alignItems: "center",
                justifyContent: "space-between",
                paddingRight: wide ? 30 : 0,
                gap: 6,
              }}
            >
              <View accessible role="button" accessibilityLabel={f.groups.label || "Channels"}
                onPress={f.groups.run} hoverStyle={{opacity:0.76}}
                style={{ flex: 1, minWidth: 0, minHeight:44, justifyContent:"center" }}>
                {gLine(f.groups.label || "Channels", wide ? 22 : 17, "#D6D1D1")}
              </View>
              {gStep(
                "uhf-guide-groups",
                "View all",
                f.groups.run,
                "Channel groups",
              )}
            </View>
</>)}
            <View testID="uhf-shelf-pages" accessible role="adjustable" accessibilityLabel="Channels"
              accessibilityValue={{ text: read().channel }}
              accessibilityActions={[{ name: "increment", label: "More channels" }, { name: "decrement", label: "Previous channels" }]}
              onAccessibilityAction={(e) => (e.actionName === "increment" ? read().rowsDown : read().rowsUp)?.()}
              style={{ height: 1, marginBottom: -1 }} />
            {shelfFrame(<>
              {part(({f,browsingMenu}) => f.rows.map((row, n) => {
                const item = gListing(row);
                const focused = row.focused && !browsingMenu;
                let card: ViewRef | null = null;
                // New cards have no measured place yet, so the leading
                // one aligns itself once it is laid out. A finger moves them itself.
                const settle = () => {
                  if (!follow(f)) return;
                  if (native ? focused : n === untracked(() => leading(f)))
                    card?.reveal({horizontal:native?"nearest":"start",vertical:"nearest",animated:false});
                };
                return (
                  <View
                    testID={"uhf-guide-" + n}
                    accessible
                    role={row.select ? "button" : undefined}
                    accessibilityLabel={
                      gJoin([row.channel, item.title, item.timeSpan]) ||
                      "Unavailable"
                    }
                    onPress={unlessPanned(row.select)}
                    onContextMenu={row.menu}
                    onLongPress={unlessPanned(row.menu)}
                    hoverStyle={{ borderColor: "#FFFFFFBB" }}
                    ref={(node) => { card = node; }}
                    onLayout={settle}
                    style={{
                      width: cardWidth + 6,
                      borderRadius: 15,
                      borderWidth: 3,
                      borderColor:
                        row.focused && !browsingMenu ? gText : "transparent",
                      backgroundColor:
                        row.focused && !browsingMenu ? gText : "#242326",
                      overflow: "hidden",
                    }}
                  >
                    {gTile(row, cardWidth, cardWidth * 0.48)}
                    <View
                      testID={row.focused ? "uhf-home-focus" : undefined}
                      style={{ padding: 9, gap: 2 }}
                    >
                      {gLine(
                        row.state === "unavailable"
                          ? "Unavailable"
                          : item.title || row.channel,
                        15,
                        row.focused && !browsingMenu ? gInk : gText,
                      )}
                      {gLine(
                        item.title ? row.channel : "",
                        13,
                        row.focused && !browsingMenu ? "#464446" : gMuted,
                      )}
                    </View>
                  </View>
                );
              }))}
            </>)}
{part(({current})=><>
            {current?.next.title
              ? gLine(
                  gJoin(["Next", current.next.timeSpan, current.next.title]),
                  16,
                  gText,
                )
              : null}
</>)}
          </View>
      </Scroll>
      </View>
{part(({f,width,height,wide,current,nav,cardWidth,short,heroHeight,listing,title,openGuide,browsingMenu,list,listID,listRef})=><>
      {!wide && nav.length ? (
        <Scroll horizontal scrollbar={false} testID="uhf-home-tabs"
          style={{height:76,flexShrink:0,backgroundColor:"#141417F5",borderTopWidth:1,borderColor:"#FFFFFF1F"}}
          contentStyle={{paddingHorizontal:10,paddingVertical:8,gap:4,flexDirection:"row"}}>
          {compactTab("uhf-home-reset","Home","⌂",f.home,false,!browsingMenu)}
          {nav.map((item,n)=>{
            const tab = compactTab("uhf-home-nav-"+n,item.label,
              <Image src={item.icon} style={{width:21,height:21,tintColor:f.destinationFocus===n+1?gInk:gText}}/>,
              item.selected ? openGuide : item.run, f.destinationFocus===n+1);
            return n===0 && list ? (
              <View style={{flexDirection:"row",gap:4}}>
                {tab}
                {compactTab(listID,list.label,f.favorites?.run?"♥":"☷",list.run,!!f.listFocus)}
              </View>
            ) : tab;
          })}
        </Scroll>
      ) : null}
</>)}
    </View>
  );
}

function renderGuide(f: Guide) {
  return f.timeline || !f.rows.length || (!f.covered && !f.switchPage)
    ? renderSchedule(f)
    : mountedHome(() => f);
}

// Each schedule row has a single host-owned selection and an independent menu.
// Recycle only the visual rows. Only a newly constructed hit node gets
// the new commands. A pointer that went down on a retired node cannot retarget.
type LiveGuide = () => Guide;
type GuideItem = Guide["rows"][number];

function rowTarget(row: GuideItem | undefined, height: number) {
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

type MountedLogo = (row: () => GuideItem | undefined) => ReturnType<NonNullable<GuideItem["logo"]>>;
function tileLogo(read: LiveGuide) {
  return untracked(() => (read() as Guide & {mountedLogo?: MountedLogo}).mountedLogo);
}

function liveTile(row: () => GuideItem | undefined, width: number, height: number, logo?: MountedLogo) {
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

// Keys for visual rows only. Never look up an action, logo or permission by one.
// Host ids must be opaque and valid for one lease. A missing, empty or repeated
// id gets no identity: that row takes any free view and redraws, as today.
type RowId = string | undefined;

type Place = {view: number; offer: number | string; index: number; row: GuideItem | undefined};

function liveBands(read: LiveGuide, wide: boolean, theme: TimelineTheme, drift: () => number) {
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

// Every channel of the list, by its place. Missing from an older Patina.
type RowList = Readonly<{count: number; focus: number;
  at: (place: number) => GuideItem | undefined; show: (first: number) => void}>;
const rowList = (f: Guide) => platform.idiom === "desktop" ? (f as Guide & {list?: RowList}).list : undefined;

// On a computer the rows are a list that scrolls by itself, with a cell only for
// the channels on screen. Scrolling looks around: the selection stays, and the
// page follows it again as soon as it moves.
function scrolledRows(read: LiveGuide, wide: boolean, theme: TimelineTheme, lines: any) {
  const pitch = rowHeight(wide) + rowGap;
  const first = untracked(() => rowList(read()))!;
  const count = computed(() => rowList(read())?.count ?? 0);
  const places = computed(() => Array.from({length: count()}, (_, place) => place));
  const height = signal(0);
  const opening = Math.max(0, first.focus - 3);
  const top = signal(opening * pitch);
  const logo = tileLogo(read);
  const time = computed(() => read().time || "");
  const input = createGuideInput(read);
  let serial = 0;
  const offer = computed(() => { read(); return ++serial; });
  let list: ListRef | null = null;
  let asked = -1;
  effect(() => {
    const rows = rowList(read());
    const from = Math.floor(top() / pitch), to = Math.ceil((top() + height()) / pitch);
    if (!rows || !height()) return;
    // Ask before the last held row comes into view.
    const held = (place: number) => place < 0 || place >= rows.count || !!rows.at(place);
    if (asked >= 0 && held(from) && held(from - 4) && held(to) && held(to + 3)) return;
    const want = Math.max(0, from - 10);
    if (want === asked) return;
    asked = want;
    untracked(() => rows.show(want));
  });
  let wheeled = 0;
  let seen = {focus: first.focus, time: untracked(time), name: untracked(() => read().groups.label)};
  effect(() => {
    const f = read(), rows = rowList(f), room = height();
    if (!rows || !room) return;
    const now = {focus: rows.focus, time: f.time, name: f.groups.label};
    const moved = now.focus !== seen.focus || now.name !== seen.name ||
      (now.time !== seen.time && f.keys && Date.now() - wheeled > 300);
    seen = now;
    if (!moved) return;
    const start = now.focus * pitch, at = untracked(top);
    if (start < at) list?.scrollToIndex({index: now.focus, animated: false});
    else if (start + pitch - rowGap > at + room) list?.scrollToIndex({index: now.focus, viewPosition: 1, animated: false});
  });
  // A list scrolls up and down. Sideways the wheel moves through time.
  const wheel = (e: WheelEvent) => {
    if (!e.modifiers.shift && Math.abs(e.delta.x) <= Math.abs(e.delta.y)) return;
    wheeled = Date.now();
    input.wheel()?.(e);
  };
  return <View onWheel={wheel} onLayout={(e) => {
    const room = e.bounds.size.height;
    top.set(Math.max(0, Math.min(top(), count() * pitch - rowGap - room)));
    height.set(room);
  }} style={{flex:1,minHeight:0}}>
    <List testID="uhf-rows" ref={(node: ListRef | null) => { list = node; }} each={places()} keyExtractor={(place) => String(place)}
      estimatedItemSize={rowHeight(wide)} initialScrollIndex={opening} contentStyle={{gap: rowGap}}
      onScroll={(e) => top.set(Math.max(0, e.offset.y))} style={{flex: 1}}>
      {(place) => {
        // A cell goes on to another channel as it scrolls. Its hit node must not.
        const cell = computed((): Place => ({view: 0, offer: offer() + "/" + place(), index: place(), row: rowList(read())?.at(place())}));
        return liveRow(cell, wide, () => undefined, time, theme, () => 0, logo);
      }}
    </List>
    <View style={{position:"absolute",left:0,right:0,top:0,pointerEvents:"none",overflow:"hidden",
      height:Math.max(0,Math.min(height(),count()*pitch-rowGap-top()))}}>{lines}</View>
  </View>;
}

function liveRow(place: () => Place, wide: boolean, cursor: () => string | undefined,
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
          return item?.menu ? <View testID={"uhf-guide-"+index+"-menu"} accessible role="button"
            accessibilityLabel={"Options for "+item.channel} onPress={item.menu}
            hoverStyle={{backgroundColor:"#FFFFFF16"}}
            style={{position:"absolute",top:0,bottom:0,left:0,right:0,borderRadius:22}}/> : null;
        }}</Each>
      </View> : null}
    </View>
  </View>;
}

// Groups and the rail are modal drawers when they take no column of the guide.
// Pointers stop at the drawer. Assistive activation does not, so the guide
// behind it leaves the accessibility tree and its commands do nothing.
const behindDrawer = (f: Guide) => f.columnsOpen && !f.columnsWidth;
const idle: Command = () => {};
// The host draws a logo only for its own row object, so a quiet copy leads back to it.
const hostRow = new WeakMap<object, GuideItem>();
const quietRow = (row: GuideItem, hush: (run?: Command) => Command | undefined) => {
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
    rowUp: hush(f.rowUp), rowDown: hush(f.rowDown), rowsUp: hush(f.rowsUp), rowsDown: hush(f.rowsDown),
    earlier: hush(f.earlier), later: hush(f.later),
    navigation: f.navigation?.map(item => ({ ...item, run: idle })),
    addPlaylist: maybe(f.addPlaylist), favorites: maybe(f.favorites), allChannels: maybe(f.allChannels),
    emptyAction: calm(f.emptyAction), menu: calm(f.menu), now: calm(f.now), groups: calm(f.groups),
    preview: { ...f.preview, open: hush(f.preview.open) },
    ...(rowList(f) ? { list: quietList(rowList(f)!, hush) } : null),
    rows: f.rows.map(row => quietRow(row, hush)) };
}

function quietList(list: RowList, hush: (run?: Command) => Command | undefined): RowList {
  const quiet = new Map<number, GuideItem | undefined>();
  return { ...list, at: (place) => {
    if (!quiet.has(place)) { const row = list.at(place); quiet.set(place, row && quietRow(row, hush)); }
    return quiet.get(place);
  } };
}

function guideView(f: Guide) {
  return behindDrawer(f)
    ? <View accessibilityElementsHidden style={{flex:1,minHeight:0}}>{renderGuide(quietGuide(f))}</View>
    : renderGuide(f);
}

export function mountedGuide(live: LiveGuide) {
  const behind = computed(() => behindDrawer(live()));
  const read = computed(() => behind() ? quietGuide(live()) : live());
  const shape = computed(() => {
    const f = read();
    if (!f.timeline || !f.rows.length || f.emptyMessage || f.columnsWidth) return "";
    // Each already reconciles a shorter or longer nonempty window.
    return [!!rowList(f),windowSize().width>=740,windowSize().height<590,besidePicture(pictureSlot(f))].join("/");
  });
  // Whatever changes Home's frame, or withdraws TV Guide, mounts a new button.
  const home = computed(() => {
    const f = read();
    const { width, height } = windowSize();
    return !f.timeline && !f.covered && f.switchPage && f.rows.length
      ? ["home",f.columnsWidth,width,height].join("/") : "";
  });
  let guide: ViewRef | undefined;
  const tvPage = computed(() => {
    if (platform.idiom !== "tv") return "";
    const f = live();
    if (f.covered || f.columnsOpen || f.columnsWidth || !f.rows.length || f.emptyMessage) return "";
    return f.timeline ? "timeline" : f.switchPage ? "home" : "";
  });
  // Home's pressed node retires. Keep the first arrow on the native remote path.
  let fromHome = false;
  effect(() => {
    const page = tvPage();
    if (fromHome && page === "timeline") guide?.focus();
    fromHome = page === "home";
  });
  return <View ref={guide} accessibilityElementsHidden={behind()} focusable={tvPage() === "timeline"} style={{flex:1,minHeight:0}}>
    {()=>shape() ? untracked(()=>renderSchedule(read(),read))
      : home() ? untracked(()=>mountedHome(read)) : renderGuide(read())}
  </View>;
}

// Visuals stay mounted. Each offer still gets its own hit node, so a pointer
// that went down on a retired offer has nothing left to activate.
function offerHit(id: string, run: () => Command | undefined, name: () => string,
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

type LivePill = {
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
function livePill(p: LivePill) {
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

function liveControl(keys: () => boolean, id: string, control: () => Control | undefined, fallback: string, needsRun = false) {
  const run = () => control()?.run;
  return livePill({ keys, id, run, state: control, step: needsRun,
    label: () => control()?.label || (run() ? fallback : "") });
}

// The slim rail: Home's menu without its labels, on Live TV and in Sports while
// a key is among the sections. It takes the place of Patina's panel, so it lists
// every section of that panel.
type RailItem = Readonly<{ label: string; icon: any; selected: boolean; focused: boolean }>;
function railButton(item: () => RailItem | undefined, keys: () => boolean, hit: any) {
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

function railFrame(count: number, bottom: (n: number) => boolean, draw: (n: number) => any, gap: number) {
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
type SectionRail = Readonly<{
  width: number;
  items: readonly (RailItem & Readonly<{ bottom: boolean; run: Command }>)[];
}>;
type Section = NonNullable<Guide["navigation"]>[number] & Readonly<{ bottom?: boolean }>;
// Sports has no panel at rest either. Patina gives it no room then.
export const sectionRailAtRest = "hidden";
export function sectionRail({ items }: SectionRail) {
  return railFrame(items.length, (n) => items[n].bottom, (n) => {
    const item = items[n];
    return railButton(() => item, () => item.focused, <View testID={"uhf-rail-" + n} accessible role="tab"
      accessibilityLabel={item.label} accessibilityState={{ selected: item.selected }} onPress={item.run}
      style={{ position: "absolute", left: 0, right: 0, top: 0, bottom: 0, borderRadius: 25 }} />);
  }, 6);
}

function liveNavItem(read: LiveGuide, n: number, keys: () => boolean) {
  const item = () => {
    const f = read(), entry = f.navigation?.[n];
    return entry && { ...entry, focused: f.destinationFocus === n + 1 };
  };
  const selected = computed(() => !!item()?.selected);
  const run = () => selected() ? read().now.run : item()?.run;
  return railButton(item, keys, offerHit("uhf-schedule-nav-" + n, run, () => item()?.label || "", 25,
    () => ({ disabled: !run(), selected: selected() }), "tab"));
}

function scheduleNav(read: LiveGuide) {
  const count = computed(() => read().navigation?.length || 0);
  const last = computed(() => (read().navigation ?? []).map((item: Section) => item.bottom ? 1 : 0).join(""));
  const keys = computed(() => read().keys);
  // The page has no panel. A key that goes to the sections brings it, so the
  // focus is never out of sight, and leaving takes it away again.
  const shown = computed(() => count() > 0 && !!read().destinationFocus);
  return () => {
    const bottom = last();
    return shown() ? railFrame(count(), (n) => bottom[n] === "1", (n) => liveNavItem(read, n, keys), 6) : null;
  };
}

function scheduleTools(read: LiveGuide, wide: boolean) {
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

const byTouch = () => platform.idiom === "phone" || platform.idiom === "pad";

// Patina sends a window of rows around the focus and moves that window, or the time,
// one command at a time. Under a finger both follow the drag point by point:
// `along` scrolls the rows, `drift` slides the timeline. When the window moves,
// the offset moves with the same channels, found by key and never by position.
// A drag only looks. Each frame gives at most one command, always its own.
const middle = (f: Guide) => Math.floor(f.rows.length / 2);
// Home's dots: at most nine, however many rows the window's height brings.
const nearby = (rows: Guide["rows"]) => {
  const at = Math.max(0, rows.findIndex((row) => row.focused));
  const first = Math.max(0, Math.min(at - 4, rows.length - 9));
  return rows.slice(first, first + 9);
};
function createGlide(read: LiveGuide, axis: "x" | "y", pitch: () => number, halfHour?: () => number) {
  const along = signal(0);
  const drift = signal(0);
  const gliding = signal(false);
  let view = 0;
  let placed = false;
  let dragging: "rows" | "time" | "unset" | undefined;
  let from = { x: 0, y: 0 };
  let sent: Guide | undefined;
  let seen = untracked(read);
  let coast = 0;
  let movedAt = 0;
  // Past halfway, so what remains after a step cannot ask for the step back.
  const turn = () => (halfHour?.() ?? 0) * 0.6;
  const name = (row?: GuideItem) => row?.rowKey ?? row?.channel;
  const focusAt = (f: Guide) => f.rows.findIndex((row) => row.focused);
  const open = (f: Guide) => !f.covered && !f.columnsOpen && f.rows.length > 0 && !f.emptyMessage;

  // The window sits against an end of the list unless the focus is mid-window.
  function bound(f: Guide, want: number) {
    const most = Math.max(0, f.rows.length * pitch() - view);
    const at = focusAt(f);
    const low = at < middle(f) || !f.rowUp ? 0 : -view;
    const high = f.rows.length - 1 - at < middle(f) || !f.rowDown ? most : most + view;
    return Math.max(low, Math.min(high, want));
  }
  function reveal(f: Guide) {
    const at = focusAt(f);
    if (at < 0 || !view) return;
    const top = at * pitch();
    along.set(Math.max(0, Math.min(top, Math.max(along(), top + pitch() - view))));
  }
  function shifted(before: Guide, after: Guide) {
    for (let i = 0; i < before.rows.length; i++) {
      const j = after.rows.findIndex((row) => name(row) === name(before.rows[i]!));
      if (j >= 0) return j - i;
    }
  }
  function steer(f: Guide) {
    if (!open(f) || sent === f) return;
    if (turn() && Math.abs(drift()) >= turn()) {
      const run = drift() < 0 ? f.later : f.earlier;
      if (!run) return drift.set(0);
      sent = f;
      return run();
    }
    if (dragging !== "rows" && !gliding()) return;
    const at = focusAt(f);
    const centre = along() + Math.min(view, f.rows.length * pitch()) / 2;
    const steps = Math.max(0, Math.min(f.rows.length - 1, Math.floor(centre / pitch()))) - at;
    const run = steps > 0 ? f.rowDown : f.rowUp;
    if (at < 0 || !steps || !run) return;
    sent = f;
    if (f.wheelRows) f.wheelRows(steps);
    else run();
  }
  function stop() {
    if (coast) cancelAnimationFrame(coast);
    coast = 0;
    if (gliding()) gliding.set(false);
  }
  function release(speed = 0) {
    const rows = dragging === "rows";
    dragging = undefined;
    if (Math.abs(drift()) < turn() || !turn()) drift.set(0);
    if (!rows || Math.abs(speed) < 80) return;
    let last = 0;
    gliding.set(true);
    const step = (now: number) => {
      const elapsed = last ? Math.min(0.05, (now - last) / 1000) : 1 / 60;
      last = now;
      const f = read();
      const want = bound(f, along() - speed * elapsed);
      speed *= Math.exp(-3 * elapsed);
      if (!open(f) || want === along() || Math.abs(speed) < 40) return stop();
      along.set(want);
      steer(f);
      coast = requestAnimationFrame(step);
    };
    coast = requestAnimationFrame(step);
  }
  effect(() => {
    const f = read();
    untracked(() => {
      const before = seen;
      if (f === before) return;
      seen = f;
      const moved = shifted(before, f);
      if (!open(f)) { stop(); dragging = undefined; drift.set(0); return; }
      if (moved === undefined) { stop(); along.set(0); reveal(f); }
      else along.set(bound(f, along() + moved * pitch()));
      if (sent === before && drift() && f.time !== before.time)
        drift.set(drift() + (drift() < 0 ? 1 : -1) * (halfHour?.() ?? 0));
      // Another control or a screen reader moved the focus: show where it went.
      if (sent !== before && !dragging && !gliding() && name(before.rows[focusAt(before)]) !== name(f.rows[focusAt(f)])) {
        along.set(Math.max(0, Math.min(along(), f.rows.length * pitch() - view)));
        reveal(f);
      }
      if (f.keys && !dragging) { stop(); drift.set(0); reveal(f); return; }
      if (!dragging && Math.abs(drift()) < turn()) drift.set(0);
      steer(f);
    });
  });
  cleanup(stop);
  const pan = PanResponder.create({
    onPanResponderGrant: () => { stop(); sent = undefined; dragging = axis === "x" ? "rows" : "unset"; from = { x: 0, y: 0 }; },
    onPanResponderMove: (e, g) => {
      const f = read();
      movedAt = e.nativeEvent.timestamp;
      if (!dragging || !open(f)) return;
      if (!g.dx && !g.dy) return;
      if (dragging === "unset") dragging = halfHour && Math.abs(g.dx) > Math.abs(g.dy) ? "time" : "rows";
      const x = g.dx - from.x, y = g.dy - from.y;
      from = { x: g.dx, y: g.dy };
      if (dragging === "time") drift.set(drift() + x);
      else along.set(bound(f, along() - (axis === "x" ? x : y)));
      steer(f);
    },
    // The speed is that of the last move. A finger that rested first throws nothing.
    onPanResponderRelease: (e, g) =>
      release(e.nativeEvent.timestamp - movedAt > 80 ? 0 : axis === "x" ? g.vx : g.vy),
    onPanResponderTerminate: () => release(),
  });
  return {
    along, drift, gliding, stop, pan: pan.panHandlers,
    measure(size: number) {
      view = size;
      const f = untracked(read);
      untracked(() => { if (placed) along.set(bound(f, along())); else reveal(f); });
      placed = true;
    },
  };
}
type Glide = ReturnType<typeof createGlide>;

// A finger landing on moving rows stops them. It must not also press one.
function glideStopper(glide: Glide) {
  return () => glide.gliding() ? <View accessible={false} onTouchStart={glide.stop} onPress={() => {}} style={mFill} /> : null;
}

// Beside the cards a sideways wheel looks along the shelf. Up and down still
// scroll the page, because a listener around a Scroll only observes.
function shelfWheel(read: LiveGuide) {
  let carry = 0;
  let last = 0;
  return (e: WheelEvent) => {
    const { x, y } = e.delta;
    const f = read();
    if (e.modifiers.control || e.modifiers.platform || !(e.modifiers.shift || Math.abs(x) > Math.abs(y))) return;
    const distance = Math.abs(x) >= Math.abs(y) ? x : y;
    if (!Number.isFinite(distance) || f.covered || f.columnsOpen) return;
    const now = Date.now();
    if (now - last > 220 || carry * distance < 0) carry = 0;
    last = now;
    const total = carry + distance / (e.deltaMode === "lines" ? 1 : 60);
    const steps = Math.max(-9, Math.min(9, Math.trunc(total)));
    carry = total - Math.trunc(total);
    const run = steps > 0 ? f.rowDown : f.rowUp;
    if (!steps || !run) return;
    if (f.wheelRows) f.wheelRows(steps);
    else run();
  };
}

function renderSchedule(f: Guide, live?: LiveGuide) {
  const read = live ?? (()=>f);
  const wide = windowSize().width - f.columnsWidth >= 740;

  if (
    !f.columnsOpen &&
    f.emptyMessage &&
    f.allChannels?.run &&
    !f.rows.length
  ) {
    return (
      <View testID="uhf-guide" style={{ flex: 1, flexDirection: "row", backgroundColor: "#121115" }}>
      {scheduleNav(read)}
      <View
        style={{
          flex: 1,
          minWidth: 0,
          justifyContent: "center",
          alignItems: "center",
          padding: 20,
        }}
      >
        {mPhoto(0, [
          "linear-gradient(to right,#08060AF5 0%,#161218EB 50%,#140C13B8 100%)",
        ])}
        <View style={{ maxWidth: 590, width: "100%", gap: 18 }}>
          <Text
            accessible
            role="header"
            style={{
              color: gText,
              fontSize: wide ? 46 : 30,
              fontWeight: "800",
            }}
          >
            {f.groups.label}
          </Text>
          <Text
            style={{
              color: "#DFDCE1",
              fontSize: wide ? 19 : 16,
              lineHeight: wide ? 28 : 23,
            }}
          >
            {f.emptyMessage}
          </Text>
          {gControl("uhf-guide-empty-action", f.emptyAction, "Open")}
          <View style={mRow}>
            {gPill("uhf-schedule-all", f.allChannels.label, f.allChannels.run, {
              selected: true,
            })}
            {gStep("uhf-guide-groups", "Channel groups", f.groups.run)}
          </View>
        </View>
      </View>
      </View>
    );
  }
  const slot = readSlot(read);
  const beside = untracked(() => besidePicture(slot()));
  const playing = computed(() => read().preview.playing);
  const theme = timelineTheme(wide);
  const touch = byTouch();
  const track = signal(0);
  const pitch = rowHeight(wide) + rowGap;
  const glide = touch ? createGlide(read, "y", () => pitch, () => track() / (wide ? 3 : 2)) : undefined;
  const drift = () => glide?.drift() ?? 0;
  const input = createGuideInput(read);
  const scrolls = !!live && f.rows.length > 0 && !!rowList(f);
  const bands = scrolls ? null : liveBands(read, wide, theme, drift);
  const lines = f.rows.length ? airLines(() => read().time || "", wide, drift) : null;
  const back = () => { const f: Routed = read(); return f.home && (f.pageRoute ?? f.home); };
  const canGoBack = computed(() => !!back());
  const notes = <>
    {f.emptyMessage ? (
      <Text style={{ fontSize: 17, color: gText, lineHeight: 24 }}>{f.emptyMessage}</Text>
    ) : null}
    {!f.rows.length && f.addPlaylist ? gControl("uhf-add-playlist", f.addPlaylist, "Add playlist") : null}
    {gControl("uhf-guide-empty-action", f.emptyAction, "Open")}
  </>;
  const summary = gSummary(read, wide, beside, untracked(slot).height);
  const tools = scheduleTools(read, wide);
  // Beside a phone's small picture there is no room for the buttons.
  const below = beside && !wide;
  untracked(() => {
    const { x, width } = slot(), phone = beside && onPhone();
    groupsAt = below ? { left: 10, top: slotBottom(slot()) + 50 }
      : { left: beside ? x + width + (wide ? 22 : 10) : 10,
        top: (beside ? 12 : slotBottom(slot())) + (phone ? 46 : !beside || windowSize().height < 590 ? 108 : 168) + 60 };
  });
  return (
    <View testID="uhf-guide" style={{ flex: 1, minHeight: 0 }}>
      {aroundPicture(slot, playing, "#101015", "#090910DF")}
      <View style={{minHeight:slotBottom(slot()),flexShrink:0,flexDirection:"row"}}>
        <View style={{width:slot().x+slot().width}} />
        {beside ? <View style={{flex:1,minWidth:0,paddingTop:12,paddingHorizontal:wide?22:10,gap:8}}>{summary}{below ? null : tools}</View> : null}
      </View>
      {beside && !below ? null : <View style={{paddingHorizontal:10,gap:8,flexShrink:0}}>{beside ? null : summary}{tools}</View>}
      <View style={{flex:1,minHeight:0,flexDirection:"row"}}>
        {f.columnsWidth > 0 ? <View style={{width:f.columnsWidth,flexShrink:0,pointerEvents:"none"}} /> : null}
        {scheduleNav(read)}
        <View style={{flex:1,minWidth:0,paddingHorizontal:wide?22:10,gap:8}}>
          {f.rows.length ? gHeading(read, wide, theme, drift, (size) => track.set(size)) : null}
          {scrolls ? scrolledRows(read, wide, theme, lines) : glide && f.rows.length ? (
            <View testID="uhf-rows" {...glide.pan} {...panWatch} panActivation={{}} onLayout={(e) => glide.measure(e.bounds.size.height)}
              style={{flex:1,minHeight:0,overflow:"hidden"}}>
              <View style={{gap:rowGap,flexShrink:0,top:-glide.along()}}>{bands}{lines}</View>
              {glideStopper(glide)}
            </View>
          ) : (
            <Scroll testID="uhf-rows" scrollable={input.scrollable()} style={{flex:1,minHeight:0}} contentStyle={{gap:rowGap,paddingBottom:14}}>
              <View onWheel={input.wheel()} style={{gap:rowGap,flexShrink:0}}>{bands}{lines}</View>
              {notes}
            </Scroll>
          )}
        </View>
      </View>
      {pictureButton(read, slot)}
      {() => canGoBack() ? <View style={{position:"absolute",left:backLeft,top:backTop,width:backSize,height:backSize,
        borderRadius:backSize/2,backgroundColor:"#19191CE0",alignItems:"center",justifyContent:"center"}}>
        <Text accessibilityElementsHidden style={{color:gText,fontSize:30,lineHeight:34,fontWeight:"600"}}>‹</Text>
        {offerHit("uhf-home-open", back, () => "Back", backSize / 2)}
      </View> : null}
    </View>
  );
}

export const views={guide:guideView,movies:renderMedia,shows:renderMedia,recordings:renderRecordings} satisfies Views;
