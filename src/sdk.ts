// Sports screen SDK, API 2. The host gives you a Screen; you return NSH JSX.

/** How the host arranges games, and so where the arrow keys lead. */
export type Geometry = "list" | "cards" | "rows";

export type Game = Readonly<{
  /** Use it as the press target's testID. */
  id: string;
  /** Show it word for word. */
  title: string;
  competition: string;
  /** The game the remote is on. At most one is active. */
  active: boolean;
  live: boolean;
  followed: boolean;
  /** Ways to watch now. Always 0 for a game that isn't live. */
  feedCount: number;
  /** Local start time, also for a live game. "" when unknown. */
  startLabel: string;
  /** This game's row, from 0. */
  slotRow: number;
  /** This game's column, from 0 to columns - 1. A row can skip columns. */
  slotCol: number;
  /** Plays a live game. Opens the details of any other. */
  watch: () => void;
  details: () => void;
}>;

export type Screen = Readonly<{
  /** Already in order. Can be empty. */
  games: readonly Game[];
  /** The area to fill, in points. Top and bottom safe areas are already taken off; the sides are not. */
  width: number;
  height: number;
  /** Columns of the geometry in this window. "rows" has 1 below 600 wide, and the pattern's own number from there up. */
  columns: number;
  /** Colors as #rrggbb. All four suit light text, except accent, which suits dark text. */
  accent: string;
  main: string;
  background: string;
  panel: string;
  back: () => void;
}>;
