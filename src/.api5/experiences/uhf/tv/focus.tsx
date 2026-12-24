// Where each key of a remote goes on UHF's TV pages, as data. Patina's TV focus
// layer is to run this map. Until then Patina moves the focus itself, and
// nothing here listens for a key: a screen has one owner of its focus.

export type TvKey = "up" | "down" | "left" | "right" | "ok" | "menu" | "back";
export type TvPlace = "programme" | "name" | "group" | "group-more" | "section" | "card" | "options" | "way-out"
  | "title" | "category" | "source" | "tool" | "action" | "season" | "episode" | "recording" | "sheet";
/** What a move asks Patina to do. None of them moves the focus. */
export type TvAct = "preview" | "fullscreen" | "details" | "channel-options" | "group-options"
  | "open-group" | "open-section" | "way-out" | "all-channels" | "open-home" | "close-groups" | "leave"
  | "open-title" | "change-source" | "run" | "choose-season" | "play-episode" | "play-recording" | "recording-options" | "close-sheet" | "close-page";

/** The facts a move can depend on. */
export type TvFacts = Readonly<{
  airing: "live" | "past" | "upcoming" | "none"; playing: boolean;
  /** An earlier programme of this channel is on, to come, or can be replayed. */
  earlier: boolean; later: boolean;
  /** Something of the same kind lies before or after this one. */
  before: boolean; after: boolean;
  /** A row of titles above or below this one. */
  above: boolean; below: boolean;
  /** The page has seasons, or episodes. */
  seasons: boolean; episodes: boolean;
}>;

export type TvMove = Readonly<{
  when?: "playing" | "earlier" | "later" | "before" | "after" | "above" | "below" | "seasons" | "episodes" | TvFacts["airing"];
  to?: TvPlace;
  /** The next or previous one of the same kind, or programme of the same row. */
  step?: -1 | 1; time?: -1 | 1; row?: -1 | 1;
  act?: TvAct;
}>;

// The first move whose condition holds is made. None: the key does nothing, as
// at an end. A list never wraps.
const up: TvMove = { when: "before", step: -1 }, down: TvMove = { when: "after", step: 1 };
const watch: readonly TvMove[] = [{ when: "past", act: "details" }, { when: "upcoming", act: "details" },
  { when: "playing", act: "fullscreen" }, { act: "preview" }];
const close: readonly TvMove[] = [{ act: "close-page" }];
type Keys = Readonly<Record<TvKey, readonly TvMove[]>>;

export const tvFocusMap: Readonly<Record<"guide" | "home" | "empty" | "titles" | "detail" | "recordings", Partial<Record<TvPlace, Keys>>>> = {
  guide: {
    programme: { up: [up], down: [down], left: [{ when: "earlier", time: -1 }, { to: "name" }], right: [{ when: "later", time: 1 }],
      ok: watch, menu: [{ act: "channel-options" }], back: [{ act: "open-home" }] },
    name: { up: [up], down: [down], left: [{ to: "group" }], right: [{ to: "programme" }],
      ok: [{ act: "channel-options" }], menu: [{ act: "channel-options" }], back: [{ act: "open-home" }] },
    group: { up: [up], down: [down], left: [{ to: "section" }], right: [{ to: "group-more" }],
      ok: [{ to: "programme", act: "open-group" }], menu: [{ act: "group-options" }], back: [{ to: "programme", act: "close-groups" }] },
    "group-more": { up: [up], down: [down], left: [{ to: "group" }], right: [{ to: "programme", act: "close-groups" }],
      ok: [{ act: "group-options" }], menu: [{ act: "group-options" }], back: [{ to: "programme", act: "close-groups" }] },
    section: { up: [up], down: [down], left: [], right: [{ to: "group" }],
      ok: [{ act: "open-section" }], menu: [], back: [{ act: "open-home" }] },
  },
  home: {
    card: { up: [{ to: "section" }], down: [{ to: "options" }], left: [up, { to: "section" }], right: [down],
      ok: [{ when: "playing", act: "fullscreen" }, { act: "preview" }], menu: [{ act: "channel-options" }], back: [{ to: "section" }] },
    options: { up: [{ to: "card" }], down: [], left: [up, { to: "section" }], right: [down],
      ok: [{ act: "channel-options" }], menu: [{ act: "channel-options" }], back: [{ to: "section" }] },
    section: { up: [up], down: [down], left: [], right: [{ to: "card" }],
      ok: [{ act: "open-section" }], menu: [], back: [{ act: "leave" }] },
  },
  empty: {
    "way-out": { up: [], down: [], left: [{ to: "group" }], right: [],
      ok: [{ act: "way-out" }], menu: [], back: [{ act: "all-channels" }] },
    group: { up: [up], down: [down], left: [{ to: "section" }], right: [{ to: "group-more" }],
      ok: [{ to: "way-out", act: "open-group" }], menu: [{ act: "group-options" }], back: [{ to: "way-out", act: "close-groups" }] },
    "group-more": { up: [up], down: [down], left: [{ to: "group" }], right: [{ to: "way-out", act: "close-groups" }],
      ok: [{ act: "group-options" }], menu: [{ act: "group-options" }], back: [{ to: "way-out", act: "close-groups" }] },
    section: { up: [up], down: [down], left: [], right: [{ to: "group" }],
      ok: [{ act: "open-section" }], menu: [], back: [{ act: "open-home" }] },
  },
  // Up and Down on the category change it at once, as they do in Patina.
  titles: {
    title: { up: [{ when: "above", row: -1 }, { to: "tool" }], down: [{ when: "below", row: 1 }], left: [up, { to: "category" }], right: [down],
      ok: [{ act: "open-title" }], menu: [], back: close },
    category: { up: [up, { to: "source" }], down: [down], left: [], right: [{ to: "title" }], ok: [{ to: "title" }], menu: [], back: close },
    source: { up: [], down: [{ to: "category" }], left: [], right: [{ to: "title" }], ok: [{ act: "change-source" }], menu: [], back: close },
    tool: { up: [], down: [{ to: "title" }], left: [up, { to: "source" }], right: [down], ok: [{ act: "run" }], menu: [], back: close },
  },
  detail: {
    action: { up: [], down: [{ when: "seasons", to: "season" }, { when: "episodes", to: "episode" }], left: [up], right: [down],
      ok: [{ act: "run" }], menu: [], back: close },
    season: { up: [{ to: "action" }], down: [{ when: "episodes", to: "episode" }], left: [up], right: [down],
      ok: [{ act: "choose-season" }], menu: [], back: close },
    episode: { up: [{ when: "seasons", to: "season" }, { to: "action" }], down: [], left: [up], right: [down],
      ok: [{ act: "play-episode" }], menu: [], back: close },
  },
  recordings: {
    recording: { up: [up], down: [down], left: [], right: [{ to: "sheet", act: "recording-options" }],
      ok: [{ act: "play-recording" }], menu: [{ to: "sheet", act: "recording-options" }], back: close },
    sheet: { up: [up], down: [down], left: [{ to: "recording", act: "close-sheet" }], right: [], ok: [{ act: "run" }], menu: [],
      back: [{ to: "recording", act: "close-sheet" }] },
  },
};

/** The one move a key makes from a place, or nothing. */
export function tvMove(page: keyof typeof tvFocusMap, at: TvPlace, key: TvKey, facts: TvFacts): TvMove | undefined {
  return tvFocusMap[page][at]?.[key].find(({ when }) =>
    !when || when === facts.airing || (when in facts && facts[when as "playing"]));
}
