# Patina guide gallery

These seven API 5 examples run in the screen SDK playground with generated channels. A compatible **desktop development host** can also load one reviewed package. Released players have no API 5 installer. For the existing Sports starter and catalog, see the [repository guide](../README.md).

| Example | What to try | Headless cases |
| --- | --- | ---: |
| [Cinema](.api5/experiences/cinema/Plugin.tsx) | Full-width guide, library, recordings and an optional Sports cards renderer | 11 |
| [UHF](.api5/experiences/uhf/Plugin.tsx) | Shelf navigation, guide, library and recordings | 11 |
| [Harbor](.api5/guides/harbor/Plugin.tsx) | Station preview, duplicate names and long press | 8 |
| [Dusk](.api5/guides/dusk/Plugin.tsx) | Current and next cells with a gold focus treatment | 8 |
| [Afterlight](.api5/guides/afterlight/Plugin.tsx) | What follows the current programme on a small display | 15 |
| [Cove](.api5/guides/cove/Plugin.tsx) | A feature panel following focus, logos and the host theme | 4 |
| [Finch](.api5/guides/finch/Plugin.tsx) | A clock, shared time ruler and separate station menus | 3 |

Patina owns playback and supplies the data and actions. A page plugin can leave other screens to the host. Cinema and UHF use decorative gradients in place of the lab photos. Harbor and Dusk are independent experiments inspired by [StreamVault](https://github.com/Davidona/StreamVault-IPTV) and [VesperTV](https://github.com/NoXqc/VesperTV) respectively. They approximate the layouts with the public guide data and actions.

## Try Harbor

Run from the repository root. Use Python 3.11+, Bash and the [pinned screen kit](https://github.com/teng-lin/patina-iptv/tree/835406c992232f2e0cd1185685b994ab873721dc/tools/screen-sdk/kit). The kit includes the SDK, starter and playground. Follow its instructions for local NSH 0.9.0, the matching runtime and TypeScript 7.0.2. Set NSH_CLI, NSH_RUNTIME and NSH_TSC to their absolute paths. Only run trusted code, including in the playground.

```sh
export PATINA_KIT=/absolute/path/to/patina-iptv/tools/screen-sdk/kit
python3 src/guides.py list
python3 src/guides.py check harbor
python3 -B "$PATINA_KIT/playground/launch.py" src/.api5/guides/harbor/Plugin.tsx --interactive
```

Use **Down** to change the preview, **Data** to try schedule gaps, and **Cover** to withdraw actions. Omit `--interactive` for a headless smoke test. The playground exercises the guide only.

## Build one package

```sh
digest=$(python3 src/guides.py build harbor ./harbor-view) &&
  printf '%s\n' "$digest"
```

Use a fresh output path. The command checks the pinned SDK, checks types, runs tests and writes `Plugin.js` and `manifest.json`. A sibling file records the SDK inputs. Compare the printed digest with the reviewed module digest before launch. A matching hash identifies bytes. It cannot authenticate the publisher or isolate JavaScript.

For a [configured desktop debug host](https://github.com/teng-lin/patina-iptv/tree/835406c992232f2e0cd1185685b994ab873721dc/tools/screen-sdk), use a disposable test profile and synthetic data. Set PATINA_HOST to that build. The following explicit opt-in runs the plugin with the host's access.

```sh
python3 -B "$PATINA_KIT/../launch_view.py" --package ./harbor-view \
  --expect-sha256 "$digest" --trust-local -- "$PATINA_HOST"
```

## Test and prepare a release

```sh
python3 -B src/test_guides.py
python3 src/guides.py check
python3 src/guides.py assemble ./release-guides
```

The separate [API 5 source tree](.api5/) keeps its SDK imports outside the Sports TypeScript project. Run these checks explicitly. The Sports workflow only covers the existing layouts. Each guide includes a synthetic app and tests. Cinema and UHF share [journeys](.api5/experiences/host/) covering guide focus, menus, movie resume, season selection and recording identity. These checks do not establish real playback, TV input or Sports coverage.

Assembly repeats verification and stages all seven archives before publishing the local directory. Use a new directory. For a reviewed tag, attach `guides.json` and the seven ZIPs to the same GitHub Release. Keep the corresponding source available at the tag. This command never uploads anything.

Each catalog entry names a sibling ZIP, the screens it offers, its byte length and archiveSha256. The sha256 field pins Plugin.js inside. Verify against a trusted catalog before extracting into a fresh directory. Each ZIP contains exactly the two package files. The Sports downloader and Android debug transfer tool accept different contracts.

## Proposed player support

Under **Settings → Appearance → Plugins**, offer a curated gallery, **Install from another device** and a permanent **Built-in** choice. On desktops, also offer **Install from file**. A TV or desktop could show a one-use pairing code and QR link. A phone, tablet or computer could send the chosen package. The receiving device should verify publisher, compatibility and contents, show requested access, and require confirmation before activation. Keep the last working selection available for recovery.

This is a proposed flow. Before accepting third-party executable plugins the player needs isolation and a permission boundary. A first version could accept user-authored declarative themes and independently authenticated official packages.
