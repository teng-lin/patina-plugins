import { Scroll, Text, View, windowSize, type ViewRef } from "nsh";
import type { Browse, Command, Control, Detail } from "patina-sdk";
import { backLeft, backTop, tones, mFill } from "./theme";
import { backChevron } from "./controls";

// UHF's fixed palette: black canvas, smoked glass, white text and a white focus fill.
export const mInk = "#000000";

export const mText = "#FFFFFF";
export const mSoft = "#E6E2E2";
export const mDim = "#A8A4A6";
export const mGlass = "#2A272ABF";
export const mPicked = "#5A5659E6";
export const mCaption = "#1D1C20";
export const mBlank = "#3A3336";
export const mLine = "#FFFFFF1F";
export const mRed = "#FF9C93";

export const mRow = {
  flexDirection: "row",
  flexWrap: "wrap",
  alignItems: "center",
  gap: 6,
} as const;

// A frame can be replaced before its first layout.
export function mReveal(focused?: boolean) {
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

export function mPhoto(index: number, shades: readonly string[]) {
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

export function mBackdrop() {
  return mPhoto(0, [
    `linear-gradient(to right, ${mInk}CC 0%, ${mInk}8C 36%, ${mInk}1A 70%, ${mInk}00 100%)`,
    `linear-gradient(to bottom, ${mInk}73 0%, ${mInk}00 20%, ${mInk}33 42%, ${mInk}D9 68%, ${mInk} 88%)`,
  ]);
}

// Picture on top, progress along its lower edge, as on UHF's shelf cards.
export function mCardArt(index: number, value: number) {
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

export function mCardText(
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

export type mPillProps = {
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
export function mPill({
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

export function mAction(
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

export function mStep(id: string, label: string, run?: Command) {
  return run ? mPill({ id, label, run }) : null;
}

export function mPager(id: string, previous?: Command, next?: Command) {
  return previous || next ? (
    <View style={mRow}>
      {mStep(id + "-previous", "‹ Previous", previous)}
      {mStep(id + "-next", "Next ›", next)}
    </View>
  ) : null;
}

export function mTitle(text: string, size: number, lines = 1) {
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
export function mShelf(text: string) {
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

export function mNote(text: string) {
  return text ? (
    <Text style={{ color: mSoft, fontSize: 17, fontWeight: "500" }}>
      {text}
    </Text>
  ) : null;
}

export function mBody(text: string) {
  return text ? (
    <Text style={{ color: mText, fontSize: 17 }}>{text}</Text>
  ) : null;
}

export function mTop(id: string, label: string, close: Control) {
  return (
    <>
      {backChevron(id + "-close", close.run)}
      <View style={{ marginHorizontal: 8 }}>{mTitle(label, 24)}</View>
    </>
  );
}

export function mPercent(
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

export function mWatched(value: number) {
  return value === 100 ? "Watched" : value ? `${value}% watched` : "";
}

export function mProgress(value: number) {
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

export function mCard(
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

export function mBrowse(f: Browse) {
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

export function mEpisode(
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

export function mDetail(f: Detail) {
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

export function renderMedia(f: Browse | Detail) {
  return f.page === "detail" ? mDetail(f) : mBrowse(f);
}
