import type { ImageAsset } from "nsh";
export interface SportsBodyStyle {
  scale: number;
  titleSize: number;
  controlSize: number;
  controlHeight: number;
  fontFamily: string;
  controlBackground: string;
  controlColor: string;
}

export interface SportsFrame {
  surface: number;
  mount: number;
  version: number;
  visible: boolean;
  agenda: boolean;
  title: string;
  league: string;
  focusedTitle: string;
  eventTime: string;
  watchState: string;
  okHint: string;
  fixtureStatus: string;
  emptyMessage: string;
  nextSchedule?: SportsScheduleLine | null;
  /** Set only when the existing Sports renderer is placed above the native grid. */
  bodyStyle?: SportsBodyStyle | null;
  spotlight?: SportsSpotlight | null;
  tabsFocused: boolean;
  cardsFocused: boolean;
  hourLabels: string[];
  scoresVisible: boolean;
  back: number;
  preview: SportsPreview;
  rail: SportsRail;
  groups: SportsItem[];
  controls: SportsItem[];
  events: SportsItem[];
  dialog?: DialogFrame | null;
  dialogWatch: boolean;
}

export interface SportsItem {
  sides: SportsSide[];
  followed: boolean;
  feedCount: number;
  startsIn?: number | null;
  endsIn?: number | null;
  startLabel: string;
  slotRow: number;
  slotCol: number;
  focusAction: number;
  live: boolean;
  competition: string;
  phase: string;
  id: string;
  title: string;
  subtitle: string;
  score: string;
  active: boolean;
  isSwitch: boolean;
  checked: boolean;
  action: number;
  detailsAction: number;
}

export interface SportsPreview {
  width: number;
  height: number;
  playing: boolean;
  canOpen: boolean;
  openLabel: string;
  openAction: number;
  idleLabel: string;
  idleBackground: string;
  caption: string;
  captionFontFamily: string;
  captionFontSize: number;
  captionPadX: number;
  captionPadY: number;
  backShown: boolean;
  backLabel: string;
  backAction: number;
  backBackground: string;
  backIcon: string | ImageAsset;
  backLeft: number;
  backTop: number;
  backSize: number;
}

export interface SportsRail {
  visible: boolean;
  expanded: boolean;
  width: number;
  background: string;
  gap: number;
  margin: number;
  padding: number;
  radius: number;
  iconSize: number;
  textSize: number;
  fontFamily: string;
  rows: SportsRailItem[];
}

export interface SportsRailItem {
  action: number;
  label: string;
  icon: string | ImageAsset;
  bottom: boolean;
  selected: boolean;
  color: string;
  background: string;
  height: number;
  sideMargin: number;
}

export interface SportsScheduleLine {
  label: string;
  action: number;
  selected: boolean;
}

export interface SportsSide {
  name: string;
  initials: string;
  badge?: string | ImageAsset | null;
  identity: string;
}

export interface SportsSpotlight {
  columns: number;
  matchday: boolean;
  timeline: boolean;
  board: string;
  inset: number;
  width: number;
  height: number;
  scale: number;
  accent: string;
  main: string;
  window: string;
  panel: string;
  alt: string;
  fontFamily: string;
}
export interface DialogButton {
  id: string;
  label: string;
  background: string;
  color: string;
  focused: boolean;
  disabled: boolean;
}
export interface DialogFrame {
  mount: number;
  version: number;
  title: string;
  body: string;
  fontFamily: string;
  titleSize: number;
  titleColor: string;
  titleMedium: boolean;
  bodySize: number;
  bodyColor: string;
  buttonSize: number;
  buttonHeight: number;
  buttonPadding: number;
  buttonRadius: number;
  gap: number;
  actionGap: number;
  actionTop: number;
  buttons: (DialogButton)[];
}
