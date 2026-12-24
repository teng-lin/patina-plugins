# Patina Plugins

Explore **eight TV guides** and **twelve Sports layouts** for [Patina IPTV](https://github.com/teng-lin/patina-iptv). Pick a design, preview it with generated channels, or use its source to build your own.

[Try a guide](src/README.md) · [Build a Sports layout](AUTHORING.md) · [Browse releases](https://github.com/teng-lin/patina-plugins/releases)

> **Experimental** · Guides require the screen SDK or a trusted desktop development build. The released player cannot install these ZIPs. Sports layouts use a separate development workflow.

## Guide gallery

The same generated lineup appears in each 1280 × 720 preview. Select a screenshot to inspect it at full size or a name to read the source.

| [![Cinema guide](src/previews/cinema.png)](src/previews/cinema.png)<br>**[Cinema](src/.api5/experiences/cinema/Plugin.tsx)** · Browse a featured programme and a strip of channels. | [![UHF guide](src/previews/uhf.png)](src/previews/uhf.png)<br>**[UHF](src/.api5/experiences/uhf/Plugin.tsx)** · Compare current and upcoming shows in a split guide. |
| --- | --- |
| [![Pressroom guide](src/previews/pressroom.png)](src/previews/pressroom.png)<br>**[Pressroom](src/.api5/guides/pressroom/Plugin.tsx)** · Scan stations against a shared time ruler. | [![Afterlight guide](src/previews/afterlight.png)](src/previews/afterlight.png)<br>**[Afterlight](src/.api5/guides/afterlight/Plugin.tsx)** · See what starts next and when to switch. |
| [![Harbor guide](src/previews/harbor.png)](src/previews/harbor.png)<br>**[Harbor](src/.api5/guides/harbor/Plugin.tsx)** · Keep the focused station above the list. | [![Dusk guide](src/previews/dusk.png)](src/previews/dusk.png)<br>**[Dusk](src/.api5/guides/dusk/Plugin.tsx)** · Follow the gold highlight across the schedule. |
| [![Cove guide](src/previews/cove.png)](src/previews/cove.png)<br>**[Cove](src/.api5/guides/cove/Plugin.tsx)** · Pair a compact programme summary with channel logos. | [![Finch guide](src/previews/finch.png)](src/previews/finch.png)<br>**[Finch](src/.api5/guides/finch/Plugin.tsx)** · Align programme lengths with the clock. |

### Choose a starting point

| I want to… | Start here |
| --- | --- |
| Keep my guide and add Pressroom | [News with UHF, Cinema or the default guide](src/README.md#keep-your-guide-and-add-news) |
| Preview a guide with sample channels | [SDK playground](src/README.md#try-harbor) |
| Check a downloaded ZIP without running it | [Package verification](src/README.md#verify-a-guide-zip) |
| Create or change a guide | [Build from TSX](src/README.md#build-one-package) |
| Reproduce all eleven ZIPs | [Release checks](src/README.md#test-and-prepare-a-release) |
| Try the original Sports catalog | [Sports packages](#try-a-reviewed-package) |

## Sports layouts

Build a Sports view on a computer and try it in a compatible Patina development host. The host supplies synthetic games in the SDK and owns focus, navigation, playback and score privacy in the app.

**Experimental.** The released Patina player does not include this installer. Only load reviewed code. TSX modules share the app runtime. A digest confirms the expected bytes, it cannot make arbitrary code safe.

### Make a layout

Use Node 22.18+ and NSH 0.9.0. On Linux, from a clean checkout, run

```sh
bash tools/install-nsh.sh
export NSH_CLI="$HOME/.cache/nsh-0.9.0/bin/nsh"
npm ci --ignore-scripts
node cli.mjs all
```

Edit [src/Plugin.tsx](src/Plugin.tsx) and [src/plugin.json](src/plugin.json). The CLI writes a package and an interactive browser preview in `dist/`. See the [author guide](AUTHORING.md) for fixtures, keyboard controls and the API. Run `node cli.mjs all examples/watch-planner` to try another layout. The regression suite uses a separate reference fixture.

### Try a reviewed package

Use a checkout of the release tag you trust and the GitHub CLI. Fetch two layouts to a new folder, or omit both keys for the whole catalog.

```sh
python3 tools/gallery.py fetch installed departures tickets
```

The downloader compares the remote index against the [checked-in catalog](catalog/index.json) and checks every module's length and digest before publishing the local directory. It never executes the modules. Use [the development transfer guide](tools/TRANSFER.md) for an already provisioned Android lab app. It accepts cards and list layouts. Changes take effect after restarting the app. An interrupted transfer may require restoring the previous files.

The sample catalog offers alternatives. A host can keep its own built-in layout available offline. Catalog keys identify choices independently from the renderer ID, so Compact List and Pine List can share a renderer.

### Reproduce the Sports release

Run `bash tools/check.sh` with Node, Python 3.11+, npm dependencies and the pinned NSH binary installed. This builds the SDK examples, reproduces the five original API 1 layouts, tests the style renderer and checks local package transfer. Native Mosaic uses NSH controls outside the browser preview subset. The [API 2 types](src/sdk.ts) describe the stable portion of this experiment. The legacy frame is an implementation snapshot.

Run `python3 tools/gallery.py assemble v0.1.0-alpha.1` to reproduce the pinned assets. Maintainers can use `--refresh` to prepare a new index for independent source and digest review before publishing. Changing the index changes the trust decision.

## License

Derived from [Patina IPTV](https://github.com/teng-lin/patina-iptv) and its Sports development prototypes. Code is distributed under [AGPL-3.0](LICENSE). The stadium photograph and Barlow Condensed font retain their [respective licenses and credits](legacy/common/assets/sports/README.md).
