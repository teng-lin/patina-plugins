# Preview screen lifetimes

This TypeScript host is a reference implementation for trusted contributions. The Patina desktop app currently loads a packaged renderer at launch. An app renderer and a preview contribution are different contracts. There is no live installation service.

## Writing a list

Use [defineList](sdk/list.ts) for a single paged read with a synchronous presentation transform. See [Cinema](samples/fresh-cinema/index.ts) and [Sports favorites](samples/fresh-watch/index.ts). The helper requests the declared action only when the selected reference exists in both the source page and the visible result. A matching, single-use user intent and broker approval are still required.

The helper assumes stable references for a still-visible selection across a validation read. A broker that rotates every reference on every read is incompatible. Do not use display text, row indexes or provider IDs as substitutes. For custom selection ordering or a separate response to approval, use definePlugin. An unsuccessful request is not a reason to retry automatically.

## Integrating a trusted host

1. Create one [screen host](sdk/host.ts) per authorization domain. Call open with a window ID, surface ID, plugin descriptor, contribution ID, current approved grants and a host-owned broker. Invalid candidates leave the existing owner in place. A valid replacement retires its predecessor even when all IDs match.
2. Call show for each request. Its synchronous publish callback runs only for the current request. The Boolean says whether publication occurred. It cannot undo a completed effect. Do not reuse a previous user intent for a retry.
3. Supply read and fetch through host policy. Use run.onEnd for request-scoped cancellation, timers and subscriptions. It fires also on normal completion. Persistent playback belongs to the native playback owner. Never hand its teardown to a transient read.
4. In prepare, resolve and consume the matching opaque reference once. Await any checks, then return a synchronous function that rechecks the real target, authorization and current publication before starting playback or writing. Return null on refusal. The SDK suppresses the returned function after suspension, disposal, replacement or a newer request. Starting the effect inside prepare defeats this guarantee.
5. On cover, suspend. On return, resume and issue a fresh show. Dispose on removal. closeWindow retires all its surfaces. reset before a profile, permissions, installation or origin change. Both teardown operations block synchronous reopening of the closing scope. They do not authenticate future open calls. The real host must refuse a later request from a dead window or revoked source.

Each run drains cleanup callbacks in reverse order. A throwing callback cannot prevent the rest. Report failures through createScreenHost's diagnostic callback without logging private inputs. Cancellation stops publication immediately. Actual network cancellation requires the adapter to register its transport handle.

## Evidence

[Window replay](tests/window-replay.test.ts) exercises traces exported from the P79 model. [Host tests](tests/window-host.test.ts) cover teardown and reentry. [QuickJS checks](quick/lifecycle.ts) use controlled requests and resource counters in the same code as the Node checks. These are lifetime and dispatch checks. They do not establish a sandbox or a heap bound.
