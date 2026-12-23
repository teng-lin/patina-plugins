# Patina Sports layouts

Build a Sports view on a computer and try it in a compatible Patina development host. The host supplies synthetic games in the SDK and owns focus, navigation, playback and score privacy in the app.

**Experimental.** The released Patina player does not include this installer. Only load reviewed code. TSX modules share the app runtime. A digest confirms the expected bytes, it cannot make arbitrary code safe.

## Make a layout

Use Node 22.18+ and NSH 0.9.0. On Linux, from a clean checkout, run

```sh
bash tools/install-nsh.sh
export NSH_CLI="$HOME/.cache/nsh-0.9.0/bin/nsh"
npm ci --ignore-scripts
node cli.mjs all
```

Edit [src/Plugin.tsx](src/Plugin.tsx) and [src/plugin.json](src/plugin.json). The CLI writes a package and an interactive browser preview in `dist/`. See the [author guide](AUTHORING.md) for fixtures, keyboard controls and the API. Run `node cli.mjs all examples/watch-planner` to try another layout. The regression suite uses a separate reference fixture.

## Try a reviewed package

Use a checkout of the release tag you trust and the GitHub CLI. Fetch two layouts to a new folder, or omit both keys for the whole catalog.

```sh
python3 tools/gallery.py fetch installed departures tickets
```

The downloader compares the remote index against the [checked-in catalog](catalog/index.json) and checks every module's length and digest before publishing the local directory. It never executes the modules. Use [the development transfer guide](tools/TRANSFER.md) for an already provisioned Android lab app. It accepts cards and list layouts. Changes take effect after restarting the app. An interrupted transfer may require restoring the previous files.

The sample catalog offers alternatives. A host can keep its own built-in layout available offline. Catalog keys identify choices independently from the renderer ID, so Compact List and Pine List can share a renderer.

## Reproduce the release

Run `bash tools/check.sh` with Node, Python 3.11+, npm dependencies and the pinned NSH binary installed. This builds the SDK examples, reproduces the five original API 1 layouts, tests the style renderer and checks local package transfer. Native Mosaic uses NSH controls outside the browser preview subset. The [API 2 types](src/sdk.ts) describe the stable portion of this experiment. The legacy frame is an implementation snapshot.

Run `python3 tools/gallery.py assemble v0.1.0-alpha.1` to reproduce the pinned assets. Maintainers can use `--refresh` to prepare a new index for independent source and digest review before publishing. Changing the index changes the trust decision.

## License

Derived from [Patina IPTV](https://github.com/teng-lin/patina-iptv) and its Sports development prototypes. Code is distributed under [AGPL-3.0](LICENSE). The stadium photograph and Barlow Condensed font retain their [respective licenses and credits](legacy/common/assets/sports/README.md).
