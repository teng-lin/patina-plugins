import type { WheelEvent } from "nsh";
import { platform, cleanup, computed, effect, untracked, Image, Scroll, Text, View, type ViewRef, type ScrollRef, windowSize } from "nsh";
import { recycledKeys } from "patina-sdk";
import type { Browse, Command, Control, Detail, Guide, Recordings, Views } from "patina-sdk";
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

function gSummary(read: () => Guide, wide: boolean) {
  const current = computed(() => read().rows.find((row) => row.focused));
  const listing = () => gListing(current());
  const hasCurrent = computed(() => !!current());
  const short = windowSize().height < 590;
  const size = short ? 21 : wide ? 29 : 23;
  return (
    <View style={{height: short ? 108 : 168, flexShrink:0, overflow:"hidden",
      flexDirection:"row", alignItems:"center", gap:22}}>
      {wide ? <View style={{width:short?118:156}}>
        {hasCurrent() ? liveTile(current, short ? 118 : 156, short ? 72 : 96, tileLogo(read)) : null}
      </View> : null}
      <View style={{flex:1,minWidth:0,gap:5}}>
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
    </View>
  );
}

// Match the header and every programme pair, including gaps in the EPG.
const channelWidth = 106;
const menuWidth = 44;
const columnGap = 6;

function gHeading(read: () => Guide, wide: boolean) {
  return (
    <View style={{height:26,flexShrink:0,flexDirection:"row",alignItems:"center",gap:columnGap}}>
      <View style={{width:wide?channelWidth:82}}>{gLine("Channel",14)}</View>
      <View style={{flex:1,minWidth:0,paddingHorizontal:12}}>
        <Text style={{fontSize:14,color:gText,numberOfLines:1,textOverflow:"ellipsis"}}>{read().time || "Programme"}</Text>
      </View>
      {wide ? <View style={{flex:1,minWidth:0,paddingHorizontal:12}}>
        {gLine("Up next",14)}
      </View> : null}
      <View style={{width:menuWidth}} />
    </View>
  );
}

function gRow(row: Guide["rows"][number], index: number, wide: boolean) {
  const id = "uhf-guide-" + index;
  const reveal = gReveal(row.focused);
  const height = wide ? 64 : 72;
  const next = gJoin([row.next.title, row.next.timeSpan]);
  const ink = row.focused ? gInk : gText;
  const muted = row.focused ? "#51515D" : "#C1C1CF";
  const listing = gListing(row);
  const label = gJoin([row.channel, listing.title, listing.timeSpan,
    row.playing ? "Playing" : listing.live ? "Live" : "", next && "Next " + next], ", ");
  return (
    <View ref={reveal.ref} onLayout={reveal.onLayout}
      style={{height,flexShrink:0,flexDirection:"row",alignItems:"center",gap:columnGap}}>
      {/* One hit region includes the logo, gutters and programme cells. The
          future label never owns a separate command. Options stays a sibling. */}
      <View testID={id} accessible role={row.select ? "button" : undefined}
        accessibilityLabel={label || "Unavailable"} accessibilityState={{disabled:!row.select}}
        onPress={row.select} onContextMenu={row.menu} onLongPress={row.menu}
        hoverStyle={row.select ? {opacity:0.86} : undefined}
        style={{flex:1,minWidth:0,height,flexDirection:"row",alignItems:"center",gap:columnGap}}>
        {gTile(row, wide ? channelWidth : 82, height)}
        <View style={{flex:1,minWidth:0,height,paddingHorizontal:12,justifyContent:"center",
          gap:2,borderRadius:10,overflow:"hidden",backgroundColor:row.focused?gText:"#252530"}}>
          {gLine(gJoin([listing.live ? "LIVE" : "", listing.timeSpan, listing.title ? row.channel : ""]) || " ",12,muted)}
          {gLine(listing.title || row.channel || "Unavailable",wide?18:16,ink)}
          {!wide ? gLine(next ? "Next  ·  " + next : " ",13,muted) : null}
        </View>
        {wide ? (
          <View style={{flex:1,minWidth:0,height,paddingHorizontal:12,justifyContent:"center",
            gap:2,borderRadius:10,overflow:"hidden",backgroundColor:"#1D1D26"}}>
            {gLine(row.next.timeSpan || " ",12)}
            {gLine(row.next.title || "—",17,row.next.title?gText:gMuted)}
          </View>
        ) : null}
      </View>
      <View style={{width:menuWidth}}>
        {gStep(id+"-menu", "•••", row.menu, "Options for " + row.channel)}
      </View>
    </View>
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
  const text = close.label || (close.run ? "‹ Back" : "");
  return (
    <>
      {mPill({
        ...close,
        id: id + "-close",
        label: text,
        name: text === "‹" ? "Back" : text,
      })}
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
          paddingHorizontal: compact ? 12 : 24,
          paddingTop: compact ? 6 : 12,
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
      <View style={{ ...mRow, paddingHorizontal: gutter, paddingVertical: 8 }}>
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
          alignItems: "center",
          paddingHorizontal: gutter,
          paddingTop: compact || height < 540 ? 6 : 22,
          paddingBottom: compact || height < 540 ? 6 : 16,
          gap: compact ? 6 : 16,
          borderBottomWidth: 1,
          borderColor: rColors.borderSubtle,
          backgroundColor: rColors.bg,
        }}
      >
        {rControl(id + "-close", f.close, "‹ Back")}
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


export const guideLayout = "backdrop";
export const guideNavigation = "shelf";
export const guideReturn = "direct";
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

// The list is only a window into the schedule. Scroll the host cursor
// past that window, keeping the wheel accumulator local to this render.
function gWheelRows(f: Guide) {
  let carry = 0, last = 0, timeAxis = false;
  return (e: WheelEvent) => {
    if (f.covered || e.modifiers.control || e.modifiers.platform) return;
    const horizontal = e.modifiers.shift || Math.abs(e.delta.x) > Math.abs(e.delta.y);
    const distance = horizontal && e.delta.x ? e.delta.x : e.delta.y;
    if (!distance) return;
    const now = Date.now();
    if (now-last > 220 || horizontal !== timeAxis || carry * distance < 0) carry = 0;
    last = now;
    timeAxis = horizontal;
    carry += distance;
    if (e.deltaMode === "points" && Math.abs(carry) < (horizontal ? 50 : 28)) return;
    const forward = carry > 0;
    carry = 0;
    const next = horizontal ? (forward ? f.later : f.earlier)
      : forward ? (f.rowDown ?? f.rowsDown) : (f.rowUp ?? f.rowsUp);
    next?.();
  };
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

function homeFacts(f: Guide) {
  const { width, height } = windowSize();
  const wide = width - f.columnsWidth >= 820;
  const current = f.rows.find((row) => row.focused);
  const nav = f.navigation ?? [];
  const cardWidth = wide ? Math.min(270, Math.max(146, width * 0.14)) : 142;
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
  const addRef = gReveal(!!f.addPlaylist?.focused);
  const listRef = gReveal(!!f.listFocus);
  return {f,width,height,wide,current,nav,cardWidth,short,heroHeight,listing,title,openGuide,browsingMenu,list,listID,addRef,listRef};
}

// The Home page with a fixed frame. Everything but the one button is still
// drawn anew from each offer.
function mountedHome(read: LiveGuide) {
  const first = untracked(read);
  const { wide, short, heroHeight } = untracked(()=>homeFacts(first));
  let page: ScrollRef | null = null;
  // Each update has always drawn Home from the top, then shown the focus.
  effect(() => { read(); page?.scrollTo({y:0,animated:false}); });
  const part = (draw: (h: ReturnType<typeof homeFacts>) => any) => () => draw(homeFacts(read()));
  return (
    <View
      testID="uhf-guide"
      style={{
        flex: 1,
        minHeight: 0,
        marginLeft: first.columnsWidth,
        backgroundColor: first.preview.playing ? "transparent" : gInk,
      }}
    >
{part(({f,width,height,wide,current,nav,cardWidth,short,heroHeight,listing,title,openGuide,browsingMenu,list,listID,addRef,listRef})=><>
      {f.preview.playing ? (
        <View
          style={{
            ...mFill,
            pointerEvents: "none",
            backgroundImage:
              wide ? "linear-gradient(to bottom, #00000045 0%, #00000096 32%, #040305E8 80%, #040305 100%)" : "linear-gradient(to bottom, #04030599 0%, #040305B8 24%, #040305B8 46%, #040305E8 80%, #040305 100%)",
          }}
        />
      ) : (
        mPhoto(current?.channel ? gHash(current.channel) % 7 : 0, [
          "linear-gradient(to bottom, #15090122 0%, #18080255 38%, #060508ED 77%, #060508 100%)",
          "linear-gradient(to right, #130909B0 0%, #29140B66 48%, #13050900 100%)",
        ])
      )}
</>)}
      <Scroll
        ref={(node) => { page = node; }}
        style={{ flex: 1, minHeight: 0 }}
        contentStyle={{ padding: wide ? 18 : 10 }}
      >
        <View
          style={{
            flexDirection: wide ? "row" : "column",
            gap: wide ? 32 : 10,
          }}
        >
{part(({f,width,height,wide,current,nav,cardWidth,short,heroHeight,listing,title,openGuide,browsingMenu,list,listID,addRef,listRef})=><>
          {wide && nav.length ? (
            <View
              style={{
                width: Math.max(220, Math.min(340, width * 0.22)),
                minHeight: height - 36,
                backgroundColor: "#1F191ACC",
                borderColor: "#FFFFFF22",
                borderWidth: 1,
                borderRadius: 26,
                padding: 12,
                gap: 5,
              }}
            >
              <View
                style={{
                  flexDirection: "row",
                  alignItems: "center",
                  justifyContent: "space-between",
                  padding: 18,
                  marginBottom: 14,
                }}
              >
                <Text style={{ fontSize: 24, fontWeight: "900", color: gText }}>
                  PATINA
                </Text>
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
                  height: width * 0.034,
                  minHeight: 44,
                  borderRadius: 34,
                  paddingHorizontal: 18,
                  backgroundColor: "#FFFFFF18",
                  flexDirection: "row",
                  gap: 16,
                  alignItems: "center",
                }}
              >
                {gLine("⌂", 23, gText)}
                {gLine(
                  "Home",
                  Math.max(16, width * 0.014),
                  gText,
                )}
              </View>
              {nav.map((item, n) => {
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
                      gap: 12,
                      height: width * 0.034,
                      minHeight: 44,
                      borderRadius: 34,
                      paddingHorizontal: 18,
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
                      {gLine(item.label, Math.max(16, width * 0.0137), color)}
                    </View>
                  </View>
                );
                return n === 0 ? (
                  <View style={{ gap: 5 }}>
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
                          gap: 12,
                          minHeight: 44,
                          height: width * 0.034,
                          paddingHorizontal: 18,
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
                          Math.max(16, width * 0.0137),
                          f.listFocus ? gInk : gText,
                        )}
                      </View>
                    ) : null}
                  </View>
                ) : (
                  button
                );
              })}
              {f.addPlaylist ? (
                <View
                  testID="uhf-add-playlist"
                  accessible
                  role="button"
                  accessibilityLabel={f.addPlaylist.label}
                  onPress={f.addPlaylist.run}
                  ref={addRef.ref}
                  onLayout={addRef.onLayout}
                  hoverStyle={{ opacity: 0.76 }}
                  style={{
                    flexDirection: "row",
                    alignItems: "center",
                    gap: 12,
                    minHeight: 44,
                    height: width * 0.034,
                    paddingHorizontal: 18,
                    borderRadius: 28,
                    backgroundColor: f.addPlaylist.focused
                      ? gText
                      : "transparent",
                  }}
                >
                  {gLine("＋", 20, f.addPlaylist.focused ? gInk : gText)}
                  {gLine(
                    f.addPlaylist.label,
                    Math.max(16, width * 0.0137),
                    f.addPlaylist.focused ? gInk : gText,
                  )}
                </View>
              ) : null}
            </View>
          ) : null}
</>)}
          <View style={{ flex: 1, minWidth: 0, gap: short ? 8 : 12 }}>
{part(({f,width,height,wide,current,nav,cardWidth,short,heroHeight,listing,title,openGuide,browsingMenu,list,listID,addRef,listRef})=><>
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
{part(({f,width,height,wide,current,nav,cardWidth,short,heroHeight,listing,title,openGuide,browsingMenu,list,listID,addRef,listRef})=><>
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
{part(({f,width,height,wide,current,nav,cardWidth,short,heroHeight,listing,title,openGuide,browsingMenu,list,listID,addRef,listRef})=><>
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
{part(({f,width,height,wide,current,nav,cardWidth,short,heroHeight,listing,title,openGuide,browsingMenu,list,listID,addRef,listRef})=><>
                {gStep("uhf-home-menu", "•••", current?.menu, "Channel options")}
</>)}
              </View>
            </View>
{part(({f,width,height,wide,current,nav,cardWidth,short,heroHeight,listing,title,openGuide,browsingMenu,list,listID,addRef,listRef})=><>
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
              {f.rows.map((row) => (
                <View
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
              {gStep("uhf-home-prev", "‹", f.rowsUp, "Previous channels")}
              {gStep("uhf-home-next", "›", f.rowsDown, "More channels")}
              {gStep(
                "uhf-guide-groups",
                "View all",
                f.groups.run,
                "Channel groups",
              )}
            </View>
            <Scroll
              horizontal
              style={{ height: cardWidth * 0.48 + 80 }}
              contentStyle={{ flexDirection: "row", gap: 16 }}
            >
              {f.rows.map((row, n) => {
                const item = gListing(row);
                const focus = gReveal(row.focused && !browsingMenu);
                return (
                  <View
                    testID={"uhf-guide-" + n}
                    accessible
                    role={row.select ? "button" : undefined}
                    accessibilityLabel={
                      gJoin([row.channel, item.title, item.timeSpan]) ||
                      "Unavailable"
                    }
                    onPress={row.select}
                    onContextMenu={row.menu}
                    onLongPress={row.menu}
                    hoverStyle={{ borderColor: "#FFFFFFBB" }}
                    ref={focus.ref}
                    onLayout={focus.onLayout}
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
              })}
            </Scroll>
            {current?.next.title
              ? gLine(
                  gJoin(["Next", current.next.timeSpan, current.next.title]),
                  16,
                  gText,
                )
              : null}
</>)}
          </View>
        </View>
      </Scroll>
{part(({f,width,height,wide,current,nav,cardWidth,short,heroHeight,listing,title,openGuide,browsingMenu,list,listID,addRef,listRef})=><>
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
          {f.addPlaylist ? compactTab("uhf-add-playlist",f.addPlaylist.label || "Add playlist",
            "＋",f.addPlaylist.run,!!f.addPlaylist.focused) : null}
        </Scroll>
      ) : null}
</>)}
    </View>
  );
}

function renderGuide(f: Guide) {
  if (
    f.timeline ||
    !f.rows.length ||
    (!f.covered && !f.switchPage)
  )
    return renderSchedule(f);
  const { width, height } = windowSize();
  const wide = width - f.columnsWidth >= 820;
  const current = f.rows.find((row) => row.focused);
  const nav = f.navigation ?? [];
  const cardWidth = wide ? Math.min(270, Math.max(146, width * 0.14)) : 142;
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
  const addRef = gReveal(!!f.addPlaylist?.focused);
  const listRef = gReveal(!!f.listFocus);
  return (
    <View
      testID="uhf-guide"
      style={{
        flex: 1,
        minHeight: 0,
        marginLeft: f.columnsWidth,
        backgroundColor: f.preview.playing ? "transparent" : gInk,
      }}
    >
      {f.preview.playing ? (
        <View
          style={{
            ...mFill,
            pointerEvents: "none",
            backgroundImage:
              wide ? "linear-gradient(to bottom, #00000045 0%, #00000096 32%, #040305E8 80%, #040305 100%)" : "linear-gradient(to bottom, #04030599 0%, #040305B8 24%, #040305B8 46%, #040305E8 80%, #040305 100%)",
          }}
        />
      ) : (
        mPhoto(current?.channel ? gHash(current.channel) % 7 : 0, [
          "linear-gradient(to bottom, #15090122 0%, #18080255 38%, #060508ED 77%, #060508 100%)",
          "linear-gradient(to right, #130909B0 0%, #29140B66 48%, #13050900 100%)",
        ])
      )}
      <Scroll
        style={{ flex: 1, minHeight: 0 }}
        contentStyle={{ padding: wide ? 18 : 10 }}
      >
        <View
          style={{
            flexDirection: wide ? "row" : "column",
            gap: wide ? 32 : 10,
          }}
        >
          {wide && nav.length ? (
            <View
              style={{
                width: Math.max(220, Math.min(340, width * 0.22)),
                minHeight: height - 36,
                backgroundColor: "#1F191ACC",
                borderColor: "#FFFFFF22",
                borderWidth: 1,
                borderRadius: 26,
                padding: 12,
                gap: 5,
              }}
            >
              <View
                style={{
                  flexDirection: "row",
                  alignItems: "center",
                  justifyContent: "space-between",
                  padding: 18,
                  marginBottom: 14,
                }}
              >
                <Text style={{ fontSize: 24, fontWeight: "900", color: gText }}>
                  PATINA
                </Text>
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
                  height: width * 0.034,
                  minHeight: 44,
                  borderRadius: 34,
                  paddingHorizontal: 18,
                  backgroundColor: "#FFFFFF18",
                  flexDirection: "row",
                  gap: 16,
                  alignItems: "center",
                }}
              >
                {gLine("⌂", 23, gText)}
                {gLine(
                  "Home",
                  Math.max(16, width * 0.014),
                  gText,
                )}
              </View>
              {nav.map((item, n) => {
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
                      gap: 12,
                      height: width * 0.034,
                      minHeight: 44,
                      borderRadius: 34,
                      paddingHorizontal: 18,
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
                      {gLine(item.label, Math.max(16, width * 0.0137), color)}
                    </View>
                  </View>
                );
                return n === 0 ? (
                  <View style={{ gap: 5 }}>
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
                          gap: 12,
                          minHeight: 44,
                          height: width * 0.034,
                          paddingHorizontal: 18,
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
                          Math.max(16, width * 0.0137),
                          f.listFocus ? gInk : gText,
                        )}
                      </View>
                    ) : null}
                  </View>
                ) : (
                  button
                );
              })}
              {f.addPlaylist ? (
                <View
                  testID="uhf-add-playlist"
                  accessible
                  role="button"
                  accessibilityLabel={f.addPlaylist.label}
                  onPress={f.addPlaylist.run}
                  ref={addRef.ref}
                  onLayout={addRef.onLayout}
                  hoverStyle={{ opacity: 0.76 }}
                  style={{
                    flexDirection: "row",
                    alignItems: "center",
                    gap: 12,
                    minHeight: 44,
                    height: width * 0.034,
                    paddingHorizontal: 18,
                    borderRadius: 28,
                    backgroundColor: f.addPlaylist.focused
                      ? gText
                      : "transparent",
                  }}
                >
                  {gLine("＋", 20, f.addPlaylist.focused ? gInk : gText)}
                  {gLine(
                    f.addPlaylist.label,
                    Math.max(16, width * 0.0137),
                    f.addPlaylist.focused ? gInk : gText,
                  )}
                </View>
              ) : null}
            </View>
          ) : null}
          <View style={{ flex: 1, minWidth: 0, gap: short ? 8 : 12 }}>
            {!wide ? (
              <View style={{height:48,flexDirection:"row",alignItems:"center",justifyContent:"space-between",paddingHorizontal:8}}>
                <Text accessible role="header" style={{fontSize:26,fontWeight:"800",color:gText}}>Home</Text>
                {gLine(f.time,15,gText)}
              </View>
            ) : null}
            <View
              style={{
                minHeight: heroHeight,
                justifyContent: "flex-end",
                gap: short ? 4 : 12,
                paddingBottom: short ? 0 : 12,
                paddingLeft: 6,
              }}
            >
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
              <View
                style={{
                  flexDirection: "row",
                  flexWrap: "wrap",
                  gap: 7,
                  paddingTop: 8,
                }}
              >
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
                {gStep("uhf-home-guide", "TV Guide", openGuide)}

                {gStep(
                  "uhf-home-menu",
                  "•••",
                  current?.menu,
                  "Channel options",
                )}

              </View>
            </View>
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
              {f.rows.map((row) => (
                <View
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
              {gStep("uhf-home-prev", "‹", f.rowsUp, "Previous channels")}
              {gStep("uhf-home-next", "›", f.rowsDown, "More channels")}
              {gStep(
                "uhf-guide-groups",
                "View all",
                f.groups.run,
                "Channel groups",
              )}
            </View>
            <Scroll
              horizontal
              style={{ height: cardWidth * 0.48 + 80 }}
              contentStyle={{ flexDirection: "row", gap: 16 }}
            >
              {f.rows.map((row, n) => {
                const item = gListing(row);
                const focus = gReveal(row.focused && !browsingMenu);
                return (
                  <View
                    testID={"uhf-guide-" + n}
                    accessible
                    role={row.select ? "button" : undefined}
                    accessibilityLabel={
                      gJoin([row.channel, item.title, item.timeSpan]) ||
                      "Unavailable"
                    }
                    onPress={row.select}
                    onContextMenu={row.menu}
                    onLongPress={row.menu}
                    hoverStyle={{ borderColor: "#FFFFFFBB" }}
                    ref={focus.ref}
                    onLayout={focus.onLayout}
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
              })}
            </Scroll>
            {current?.next.title
              ? gLine(
                  gJoin(["Next", current.next.timeSpan, current.next.title]),
                  16,
                  gText,
                )
              : null}
          </View>
        </View>
      </Scroll>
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
          {f.addPlaylist ? compactTab("uhf-add-playlist",f.addPlaylist.label || "Add playlist",
            "＋",f.addPlaylist.run,!!f.addPlaylist.focused) : null}
        </Scroll>
      ) : null}
    </View>
  );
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
    onPress={row.select} onContextMenu={row.menu} onLongPress={row.menu}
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

type Place = {view: number; offer: number; index: number; row: GuideItem};

function liveBands(read: LiveGuide, wide: boolean) {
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
  const cursor = computed(() => read().time);
  return <Each of={places()} key={(p: Place)=>p.view}>{p=>liveRow(p,wide,cursor,logo)}</Each>;
}

function liveRow(place: () => Place, wide: boolean, cursor: () => string, logo?: MountedLogo) {
  const height = wide ? 64 : 72;
  const width = wide ? channelWidth : 82;
  const row = () => place().row;
  const focused = computed(() => !!row()?.focused);
  const hasMenu = computed(() => !!row()?.menu);
  const listing = () => gListing(row());
  const next = () => row()?.next;
  const muted = () => focused() ? "#51515D" : "#C1C1CF";
  let node: ViewRef | null = null;
  let laidOut = false;
  const reveal = () => {
    if (focused() && laidOut) node?.reveal({horizontal:"nearest",vertical:"nearest",animated:false});
  };
  // Horizontal navigation changes the guide cursor without changing the focused channel.
  effect(() => { if (focused()) cursor(); reveal(); });
  return <View ref={v=>{node=v}} onLayout={()=>{laidOut=true;reveal()}}
    style={{height,flexShrink:0,flexDirection:"row",alignItems:"center",gap:columnGap}}>
    <View testID={"uhf-guide-"+place().index} style={{flex:1,minWidth:0,height}}>
      <View accessibilityElementsHidden style={{flex:1,flexDirection:"row",alignItems:"center",gap:columnGap,pointerEvents:"none"}}>
        {liveTile(row,width,height,logo)}
        <View style={{flex:1,minWidth:0,height,paddingHorizontal:12,justifyContent:"center",gap:2,borderRadius:10,overflow:"hidden",backgroundColor:focused()?gText:"#252530"}}>
          <Text style={{fontSize:12,color:muted(),numberOfLines:1,textOverflow:"ellipsis"}}>
            {gJoin([listing().live?"LIVE":"",listing().timeSpan,listing().title?row()?.channel:""]) || " "}
          </Text>
          <Text style={{fontSize:wide?18:16,color:focused()?gInk:gText,numberOfLines:1,textOverflow:"ellipsis"}}>
            {listing().title || row()?.channel || "Unavailable"}
          </Text>
          {!wide ? <Text style={{fontSize:13,color:muted(),numberOfLines:1,textOverflow:"ellipsis"}}>
            {next()?.title || next()?.timeSpan ? "Next  ·  "+gJoin([next()?.title,next()?.timeSpan]) : " "}
          </Text> : null}
        </View>
        {wide ? <View style={{flex:1,minWidth:0,height,paddingHorizontal:12,justifyContent:"center",gap:2,borderRadius:10,overflow:"hidden",backgroundColor:"#1D1D26"}}>
          <Text style={{fontSize:12,color:gMuted,numberOfLines:1,textOverflow:"ellipsis"}}>{next()?.timeSpan || " "}</Text>
          <Text style={{fontSize:17,color:next()?.title?gText:gMuted,numberOfLines:1,textOverflow:"ellipsis"}}>{next()?.title || "—"}</Text>
        </View> : null}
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
    rows: f.rows.map(row => quietRow(row, hush)) };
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
    return [f.rows.length,windowSize().width>=740,windowSize().height<590].join("/");
  });
  // Whatever changes Home's frame, or withdraws TV Guide, mounts a new button.
  const home = computed(() => {
    const f = read();
    const { width, height } = windowSize();
    return !f.timeline && !f.covered && f.switchPage && f.rows.length
      ? ["home",f.columnsWidth,width,height,f.preview.playing].join("/") : "";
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
                  radius: number, state?: () => { disabled: boolean; selected: boolean }) {
  return <Each of={[run()]} key={(command) => command}>
    {(item) => {
      const offered = item();
      let live = true;
      cleanup(() => { live = false; });
      return <View testID={id} accessible role="button" accessibilityLabel={name()}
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

function liveNavItem(read: LiveGuide, n: number, keys: () => boolean) {
  const item = () => read().navigation?.[n];
  const selected = computed(() => !!item()?.selected);
  const icon = computed(() => item()?.icon);
  const label = computed(() => item()?.label || "");
  const run = () => selected() ? read().now.run : item()?.run;
  return <View hoverStyle={{ backgroundColor: !keys() ? "#FFFFFF44" : selected() ? "#F03255" : "#FFFFFF10" }}
    style={{
      height: 46,
      alignItems: "center",
      justifyContent: "center",
      borderRadius: 25,
      backgroundColor: selected() ? "#F03255" : "#FFFFFF10",
    }}>
    {() => { const src = icon(); return src
      ? <Image src={src} style={{ width: 19, height: 19, tintColor: gText }}/> : null; }}
    {offerHit("uhf-schedule-nav-" + n, run, label, 25)}
  </View>;
}

function scheduleNav(read: LiveGuide, wide: boolean) {
  const count = computed(() => read().navigation?.length || 0);
  const keys = computed(() => read().keys);
  return wide ? () => {
    const length = count();
    return length ? <Scroll
      style={{ width: 76, flexShrink: 0, backgroundColor: "#09090DE6" }}
      contentStyle={{ padding: 12, gap: 12 }}
    >
      {Array.from({ length }, (_, n) => liveNavItem(read, n, keys))}
    </Scroll> : null;
  } : null;
}

function scheduleTools(read: LiveGuide, wide: boolean) {
  const keys = computed(() => read().keys);
  const pill = (id: string, text: string, run: () => Command | undefined, name = text, step = false) =>
    livePill({ keys, id, label: () => text, run, name: () => name, step });
  return (
        <Scroll horizontal style={{height:50,flexShrink:0}}
          contentStyle={{flexDirection:"row",alignItems:"center",gap:7}}>
          {pill("uhf-home-open", "‹  Home", () => { const f: Routed = read(); return f.home && (f.pageRoute ?? f.home); }, "Home", true)}
          {livePill({ keys, id: "uhf-guide-groups", label: () => (read().groups.label || "Channels") + "  ▾",
            run: () => read().groups.run })}
          {liveControl(keys, "uhf-schedule-favorites", () => read().favorites, "Favorites", true)}
          {liveControl(keys, "uhf-schedule-all", () => read().allChannels, "All channels", true)}
          {pill("uhf-guide-preview", wide ? "▶   Player" : "▶", () => read().preview.open, "Player", true)}
          {livePill({ keys, id: "uhf-guide-now", label: () => "Now", run: () => read().now.run, state: () => read().now })}
          {pill("uhf-guide-earlier", "‹", () => read().earlier, "Earlier")}
          {pill("uhf-guide-later", "›", () => read().later, "Later")}
          {wide ? liveControl(keys, "uhf-guide-menu", () => read().menu, "Options")
            : livePill({ keys, id: "uhf-guide-menu", label: () => "•••", run: () => read().menu.run,
                name: () => read().menu.label || "Options", step: true })}
          {pill("uhf-guide-rows-up", "↑", () => read().rowsUp, "Previous channels")}
          {pill("uhf-guide-rows-down", "↓", () => read().rowsDown, "More channels")}
        </Scroll>
  );
}

// A clamped Scroll end has no direction or cancellation flag. Only a
// deliberate press on the current offer may change the channel window.
function touchPages(read: () => Guide) {
  if (platform.idiom !== "phone" && platform.idiom !== "pad") return null;
  const buttons = (f: Guide) => {
    if (f.covered || behindDrawer(f) || !f.rows.length || !(f.rowsUp || f.rowsDown)) return null;
    return <View style={{flexDirection:"row",justifyContent:"center",gap:10,flexShrink:0}}>
      {gStep("uhf-page-up","↑ Previous",f.rowsUp,"Previous channel page")}
      {gStep("uhf-page-down","↓ Next",f.rowsDown,"Next channel page")}
    </View>;
  };
  return <Each of={[read()]} key={f=>f}>{item=>buttons(item())}</Each>;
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
      <View
        testID="uhf-guide"
        style={{
          flex: 1,
          backgroundColor: "#121115",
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
    );
  }
  const bands = live ? liveBands(read,wide) : f.rows.map((row,index) => gRow(row,index,wide));
  return (
    <View
      testID="uhf-guide"
      style={{
        flex: 1,
        minHeight: 0,
        flexDirection: "row",
        backgroundColor: read().preview.playing ? "#090910DF" : "#101015",
      }}
    >
      {f.columnsWidth > 0 ? (
        <View
          style={{
            width: f.columnsWidth,
            flexShrink: 0,
            backgroundColor: "#18181FEE",
            pointerEvents: "none",
            padding: 16,
            gap: 6,
          }}
        >
          {f.columnsWidth > 144 ? gLine("Channel groups", 20, gText) : null}
          {f.columnsWidth > 144 ? gLine(f.groups.label, 15) : null}
        </View>
      ) : null}
      {scheduleNav(read,wide)}
      <View style={{flex:1,minWidth:0,paddingHorizontal:wide?22:10,gap:8}}>
        {gSummary(read,wide)}
        {scheduleTools(read,wide)}
        {f.rows.length ? gHeading(read,wide) : null}
        <Scroll style={{flex:1,minHeight:0}} contentStyle={{gap:6,paddingBottom:14}}>
          <View onWheel={gWheelRows(read())} style={{gap:6,flexShrink:0}}>{bands}</View>
          {touchPages(read)}
        {f.emptyMessage ? (
          <Text style={{ fontSize: 17, color: gText, lineHeight: 24 }}>
            {f.emptyMessage}
          </Text>
        ) : null}
        {!f.rows.length && f.addPlaylist
          ? gControl("uhf-add-playlist", f.addPlaylist, "Add playlist")
          : null}
        {gControl("uhf-guide-empty-action", f.emptyAction, "Open")}
        </Scroll>
      </View>
    </View>
  );
}

export const views={guide:guideView,movies:renderMedia,shows:renderMedia,recordings:renderRecordings} satisfies Views;
