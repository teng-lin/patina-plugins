# Patina guide gallery

These eight API 5 examples run in the screen SDK playground with generated channels. A compatible **desktop development host** can also load one reviewed package. Released players have no API 5 installer. For the existing Sports starter and catalog, see the [repository guide](../README.md).

| Example | What to try | Headless cases |
| --- | --- | ---: |
| [UHF](.api5/experiences/uhf/Plugin.tsx) | Shelf navigation, a timeline guide moved by wheel, keys or touch, a corner preview, library and recordings | 59 |
| [Cinema](.api5/experiences/cinema/Plugin.tsx) | Full-width timeline guide, library, recordings and an optional Sports cards renderer requiring separate host configuration | 50 |
| [Pressroom](.api5/guides/pressroom/Plugin.tsx) | Channel logos and a timeline for the selected group. Choose a news group in the host. | 16 |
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

## Verify a guide ZIP

From a trusted checkout of the matching guide release tag, verify the downloaded ZIP against the [reviewed catalog](guides.json). Use Python 3.11+ and a new output directory. This step needs no compiler or SDK and executes no plugin code.

```sh
digest=$(python3 -B src/verify_guide.py src/guides.json harbor ~/Downloads/harbor.zip ./harbor-view) &&
  printf '%s\n' "$digest"
```

The verifier checks archive size and digest, member names and types, the manifest and the compiled module digest. If verification fails, stop. A catalog from the same untrusted sender as the ZIP cannot establish trust. To run the verified package, skip the build step and follow the desktop launch instructions below.

## Build one package

```sh
digest=$(python3 src/guides.py build harbor ./harbor-view) &&
  printf '%s\n' "$digest"
```

Use a fresh output path. The command checks the pinned SDK, checks types, runs tests and writes `Plugin.js` and `manifest.json`. A sibling file records the SDK inputs. Compare the printed digest with the reviewed module digest before launch. A matching hash identifies bytes. It cannot authenticate the publisher or isolate JavaScript.

## Launch in a development host

For a [configured desktop debug host](https://github.com/teng-lin/patina-iptv/tree/835406c992232f2e0cd1185685b994ab873721dc/tools/screen-sdk), use a disposable test profile and synthetic data. Set PATINA_HOST to that build. The following explicit opt-in runs the plugin with the host's access.

```sh
python3 -B "$PATINA_KIT/../launch_view.py" --package ./harbor-view \
  --expect-sha256 "$digest" --trust-local -- "$PATINA_HOST"
```

## Keep your guide and add News

Use the [desktop development host with channel destinations](https://github.com/teng-lin/patina-iptv/pull/1431) and its matching split shell. The [assembly step](#test-and-prepare-a-release) builds three combinations. Each ZIP contains one entry point because the host loads one package at a time.

| Default + Pressroom | UHF + Pressroom | Cinema + Pressroom |
|---|---|---|
| [![Default News](previews/default-news.png)](previews/default-news.png) | [![UHF News](previews/uhf-news.png)](previews/uhf-news.png) | [![Cinema News](previews/cinema-news.png)](previews/cinema-news.png) |
| `default-news` | `uhf-news` | `cinema-news` |

These previews use generated stations. Set `PATINA_HOST` to the development build and use a disposable profile. Only grant catalog access to trusted code. The following example uses a local assembly. Change `name` to try another combination.

```sh
name=uhf-news
digest=$(python3 -B src/verify_guide.py src/guides.json "$name" "./release-guides/$name.zip" "./$name-view") &&
  python3 -B "$PATINA_KIT/../launch_view.py" --package "./$name-view" \
    --expect-sha256 "$digest" --share-catalog --trust-local -- "$PATINA_HOST"
```

Expand the main window's navigation and open **News**. Choose a group from your playlist, then a station to watch. **Escape** or **Close** returns to the guide without tuning. The page follows the guide's colors. It shows current and next titles from the shared catalog. Group membership comes from your playlist, with no automatic news classification.

To use channel logos and a time ruler across the entire guide, choose standalone `pressroom.zip`. To remove the News entry, relaunch with the original guide or the built-in interface. Older shells can ignore News. The SDK playground previews standalone guides only.

## Test and prepare a release

```sh
python3 -B -m unittest discover -s src
python3 src/guides.py check
python3 src/guides.py assemble ./release-guides
cmp src/guides.json ./release-guides/guides.json
```

A layout is one package for every device, but may be written as several files. `join.py` puts the modules beside its
`Plugin.tsx`, and those in `.api5/shared`, into the one file that the kit packs. They share one scope, so each top-level
name is declared once and imported without renaming.

The separate [API 5 source tree](.api5/) keeps its SDK imports outside the Sports TypeScript project. The [guide workflow](../.github/workflows/guides.yml) runs separately from the Sports checks. Each guide includes a synthetic app and tests. UHF adds a [long lineup](.api5/experiences/uhf/live/) that moves under a drag and records every command. Cinema and UHF share [journeys](.api5/experiences/host/) covering guide focus, menus, movie resume, season selection and recording identity. These checks do not establish real playback, TV input or Sports coverage.
The separate [API 5 source tree](.api5/) keeps its SDK imports outside the Sports TypeScript project. The [guide workflow](../.github/workflows/guides.yml) runs separately from the Sports checks. Each guide includes a synthetic app and tests. Cinema and UHF share [journeys](.api5/experiences/host/) covering guide focus, menus, movie resume, season selection and recording identity. Cinema adds [its own](.api5/experiences/cinema/Guide.test.tsx) for its timeline and touch scrolling. These checks do not establish real playback, TV input or Sports coverage.

Assembly repeats verification and stages all eleven archives before publishing the local directory. Use a new directory. This command never uploads anything. When intentionally changing a plugin, review the generated catalog diff and update the checked-in catalog with the source change.

### Reproduce a versioned draft

The `guide-packages` CI artifact keeps the reviewed catalog and eleven ZIPs unchanged. Only a push creating a new guide tag in the upstream repository also stages `guide-release` and a **draft prerelease**. The workflow never publishes. Use protected tags and reviewed commits. Never move a tag or replace assets. Use a new version for a correction.

After assembly above, rehearse locally in a clean checkout. Substitute the intended tag name. No local tag or network access is needed.

```sh
tag=guides-v0.1.0-alpha.1
python3 -B src/guide_release.py ./release-guides ./release "$tag" "$(git rev-parse HEAD)"
wc -c release/guides.json
sha256sum release/guides.json
```

Use `guides-vX.Y.Z` with optional dot-separated lowercase alphanumeric prerelease identifiers after a dash. Numeric components have no leading zeroes. The generated schema 1 catalog adds the exact tag as `release` and its version without `guides-v` to every plugin. A version identifies a release even when some ZIPs are unchanged. The `provenance` object records the source repository, full commit and SHA-256 of the reviewed `src/guides.json`. These fields describe the build and provide no signature.

Before any manual publication, compare the tag commit, regenerated catalog and all eleven ZIPs byte for byte with the draft. After publication, verify the same bytes under `https://github.com/teng-lin/patina-plugins/releases/download/<tag>/`. Only then pin the exact tag, length and SHA-256 of **release/guides.json** in the reader and copy the reviewed Cinema and UHF entries including version. Other examples remain disabled in the app. A downloaded catalog alone cannot authorize new code.

Each catalog entry names a sibling ZIP, the screens it offers, its byte length and archiveSha256. The sha256 field pins Plugin.js inside. Verify against a trusted catalog before extracting into a fresh directory. Each ZIP contains exactly the two package files. The Sports downloader and Android debug transfer tool accept different contracts.

## Proposed player support

Under **Settings → Appearance → Plugins**, offer a curated gallery, **Install from another device** and a permanent **Built-in** choice. On desktops, also offer **Install from file**. A TV or desktop could show a one-use pairing code and QR link. A phone, tablet or computer could send the chosen package. The receiving device should verify publisher, compatibility and contents, show requested access, and require confirmation before activation. Keep the last working selection available for recovery.

This is a proposed flow. Before accepting third-party executable plugins the player needs isolation and a permission boundary. A first version could accept user-authored declarative themes and independently authenticated official packages.
