import { createTheme } from "patina-sdk";

export const gInk = "#000000";
export const gSurface = "#19191C";
export const gText = "#FFFFFF";
export const gMuted = "#B4B4BE";
export const gLive = "#FF4D5E";

// The one Back button: a round chevron at the top left of every page, where the
// Sports hub has its own. Patina decides where Back goes, Escape included.
export const backSize = 48;

export const backLeft = 20;
export const backTop = 16;

// The ruler and every row share one column layout, so times line up.
export const channelWidth = 106;

export const menuWidth = 44;
export const columnGap = 6;
export const rowGap = 6;
export const stationWidth = (wide: boolean) => (wide ? channelWidth : 82);
export const rowHeight = (wide: boolean) => (wide ? 64 : 72);
export type TimelineTheme = ReturnType<typeof createTheme>;
export const nowColor = "#FF4767";

export function timelineTheme(wide: boolean): TimelineTheme {
  return createTheme(
    () => ({ background: "#101015", text: gText, muted: "#C1C1CF", accent: gText }),
    () => ({ mode: "extend", tokens: { onAccent: gInk, surface: "#252530", gap: wide ? 10 : 6, bodySize: wide ? 16 : 14 } }),
  );
}

export const tones = ["#184959", "#4A365D", "#883E42", "#284574", "#255A50", "#87512B"];

export const mFill = {
  position: "absolute",
  top: 0,
  right: 0,
  bottom: 0,
  left: 0,
} as const;

export const shelfGap = 16;
