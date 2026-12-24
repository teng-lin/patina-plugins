# Preview 1 for TypeScript contributors

Use this directory to try a page or action against a synthetic host. It is a separate experiment from the published Sports layout format. Patina does not load these source modules directly.

## Try an example

Start with [Cinema](samples/fresh-cinema/index.ts) for a destination, [Guide](samples/fresh-guide/index.ts) for read-only filtering, [Watch](samples/fresh-watch/index.ts) for sports, or [Pin](samples/fresh-widget/index.ts) for a widget. Copy a folder to a new samples/fresh-* directory and change its plugin ID. Export a named plugin, declare the smallest permission set and return a page with up to 100 cards. Keep the entry point free of Node and browser imports.

From the repository root on Linux, use Node 22.18+ and the pinned NSH CLI.

```sh
npm ci --ignore-scripts
node_modules/.bin/tsc -p src/preview
node src/preview/testing/matrix.mjs
node --test src/preview/tests/*.test.* src/preview/quick/cases.test.mjs
bash src/preview/quick/run.sh --prove
```

Set NSH_CLI to the executable if it is outside PATH. The matrix discovers fresh-* examples. It checks reads, pagination, closing and grant refusal with synthetic data. Adjust the fixtures for new behavior. The QuickJS replay explicitly imports the four examples. Add each additional example to quick/cases.ts to cover it on the target engine. The script runs debug and release builds. The optional --prove step introduces three faults in temporary copies and checks which assertions catch them.

## Host responsibilities

1. Validate a descriptor using sdk/manifest.ts before offering installation. Load only reviewed code. The in-process SDK cannot isolate arbitrary JavaScript or restrict ambient APIs.
2. Call mount with the reviewed contribution, approved grants and a host-owned broker. The broker resolves opaque references, enforces network routes, handles authentication and applies native playback and profile rules. The mock broker makes no network requests.
3. Use show for each request. A newer valid request expires earlier work. A malformed request leaves the current page alone. Dispose the mount on profile, grant, origin, visibility or installation changes. Cancellation prevents stale publication. It cannot undo a committed effect.
4. Create one intent per deliberate selection. Reuse that same object for duplicate deliveries. Only the matching verb and reference can be spent. The host must also validate current authorization. The SDK cannot distinguish two new objects created for one tap.
5. The separate host example in sdk/actions.ts uses crypto.randomUUID. Publish a fresh scope per page and retire it on withdrawal. Consume a reference before an asynchronous operation and recheck isCurrent immediately before committing. The replay tests exercise five concrete traces including switching back to a previous profile. They do not prove a native integration correct.

The TypeScript contract checks, Node fixtures and NSH rendering checks address different failure modes. A passing Node test alone cannot establish what a TV will display.
