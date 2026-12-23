# Sports layout starter

Build your own Sports screen for Patina without Patina's source. You write one `render(screen)` function. Patina supplies the games, the arrow keys, playback and the side menu.

**Prototype.** The SDK is API 2 and may change. The app must support the geometry you choose.

## Set up

You need Node 22.18 or later and the NSH command line (tested with 0.9.0).

```sh
npm ci                        # once; installs TypeScript
export NSH_CLI=/path/to/nsh   # not needed if nsh is on your PATH
node cli.mjs all
```

After `npm ci`, nothing uses the network.

## Make a layout

1. Edit [`src/Plugin.tsx`](src/Plugin.tsx). It is a working example. [`src/sdk.ts`](src/sdk.ts) describes everything you receive.
2. Set `id` and `geometry` in `src/plugin.json`.
3. Run `node cli.mjs all`, then open the preview file it names.

| Command | What it does |
|---|---|
| `check` | Checks types, exports and imports |
| `build` | Runs `check`, then writes `dist/<id>/Plugin.js` and `manifest.json` |
| `test` | Runs the built package in NSH, without a window, on made-up games |
| `preview` | Writes `dist/<id>.preview.html`, which opens in any browser |
| `all` | `build`, `test` and `preview` |

Each takes a folder, `src` by default: `node cli.mjs all examples/tickets`.

Hand over the `dist/<id>` folder.

## Choose a geometry

The geometry decides where the arrow keys go, so your drawing has to match it. Draw each game at its `slotRow` and `slotCol`.

| `plugin.json` | `Plugin.tsx` exports | Columns |
|---|---|---|
| `"list"` | `geometry = "list"` | 1 |
| `"cards"` | `geometry = "cards"` | 1, 2 from 620 wide, 3 from 1030 |
| `"rows:0\|0,2\|0,1,2"` | `geometry = "rows"` | 1 below 600 wide, then the highest column in the pattern plus 1 |

In JSON the pattern has plain bars: `"rows:0|0,2|0,1,2"`.

**Patterns.** Bars separate rows, and commas separate the columns that hold a game. The example puts one game in the first row, games at columns 0 and 2 in the second, and three in the third. It then repeats until the games run out, so the last row can be short.

- Use 1 to 8 rows and columns 0 to 7, left to right, without spaces.
- At least one row must use column 0.
- Up to 4 columns stays readable. At 600 wide, 8 columns leave under 60 points each.
- Below 600 wide the pattern folds into one column: each game gets its own `slotRow`, and `slotCol` is 0. If you always draw from `slotRow`, `slotCol` and `columns`, this needs no extra code.

**Arrows.** Left and Right stay in the row. Up and Down go to the closest row that way, then the closest column. A tie goes to the earlier game.

## Rules

- Export `api = 2`, `geometry` and `render`.
- Import only `View`, `Text` and `Scroll` from `nsh`, plus your own files. Make lists with `games.map()`.
- Give your outermost view the testID Patina's tests look for: `sports-centre` for list, `sports-desk` for cards, `sports-mosaic` for rows.
- Draw every game once, in order, with `testID={game.id}`, `onPress={game.watch}` and `onLongPress={game.details}`.
- Show `game.title` word for word. Let long titles wrap.
- Inside the active game, put `testID="sports-focused-event"` on a view that contains its title.
- Scroll to the active game yourself, with `node.reveal(...)` as in the example. The host doesn't.
- Draw one Back button with `testID="sports-corner-back"` and `onPress={screen.back}`.
- Make press targets at least 44 by 44 points.
- Handle an empty `games` list.

## Good to know

- `render` runs again with a new `screen` whenever something changes. Don't keep state between calls.
- `width` and `height` are the area to fill. Top and bottom safe areas are already taken off; the sides are not.
- There are no text colors yet. Light text suits `background`, `panel` and `main`; dark text suits `accent`.
- `startLabel` is the start time, also for live games. It can be empty.
- `feedCount` is 0 for games that aren't live. A live game can have 0 too.
- The host draws the side menu itself.

## What the checks don't cover

- **This is not a sandbox.** A plugin runs with the app's full access. The import check catches mistakes, not bad intent, and `sha256` isn't a signature. Install only code you trust.
- **The preview uses browser CSS.** Fonts, wrapping and scrolling can differ in the app. It lists any style or property it can't show.
- **The smoke test has no pixels, app or device.** It copies the host's rules in `tools/host.ts`, which must change if the host does.

## Test the starter

`npm test` checks the starter itself, including that the smoke test catches broken plugins. `examples/` holds two layouts by other authors.
