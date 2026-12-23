import { createScreenHost } from "../sdk/host.ts";
import { plugin } from "../samples/fresh-cinema/index.ts";

function gate() {
  let open!: () => void;
  const promise = new Promise<void>((resolve) => {
    open = resolve;
  });
  return { open, promise };
}

export async function selfCheck(): Promise<string> {
  let checks = 0;
  const check = (value: boolean, label: string) => {
    if (!value) throw Error(label);
    checks++;
  };
  let effects = 0,
    held = 0,
    cleaned = 0,
    errors = 0;
  const host = createScreenHost(() => {
    errors++;
  });
  let started = gate(),
    finish = gate();
  function mount(windowId: string) {
    return host.open({
      windowId,
      surfaceId: "library",
      plugin,
      approved: plugin.permissions,
      contributionId: "continue-watching",
      broker: {
        async read(_g, _q, run) {
          held++;
          run.onEnd(() => {
            held--;
            cleaned++;
          });
          return {
            title: "Films",
            cards: [{ id: "a", title: "Morning", action: "ref-a" }],
          };
        },
        async fetch() {
          throw Error("unexpected fetch");
        },
        async prepare(_verb, _ref, run) {
          const blocked = finish.promise;
          run.onEnd(() => {
            throw Error("cleanup fault");
          });
          started.open();
          await blocked;
          return () => {
            effects++;
            return true;
          };
        },
      },
    });
  }
  let a = mount("A");
  const b = mount("B");
  const show = () =>
    a.show({ query: "", item: "ref-a" }, () => undefined, {
      verb: "playback.request",
      ref: "ref-a",
    });
  for (const op of [
    "replace",
    "suspend",
    "supersede",
    "dispose",
    "close",
    "reset",
  ]) {
    started = gate();
    finish = gate();
    const old = show();
    await started.promise;
    if (op === "replace") a = mount("A");
    if (op === "suspend") {
      a.suspend();
      a.resume();
    }
    if (op === "supersede") await a.show({ query: "" }, () => undefined);
    if (op === "dispose") a.dispose();
    if (op === "close") host.closeWindow("A");
    if (op === "reset") host.reset();
    check(held === 0, op + " cleanup");
    check(!(await old), op + " publish");
    finish.open();
    await Promise.resolve();
    await Promise.resolve();
    check(effects === 0, op + " stale effect");
    check(
      (await b.show({ query: "" }, () => undefined)) === (op !== "reset"),
      op + " peer",
    );
    if (a.state() === "disposed") a = mount("A");
  }
  check(await show(), "fresh result");
  check(effects === 1 && errors === 7, "fresh effect and cleanup isolation");
  for (let i = 0; i < 100; i++) {
    const screen = mount("A");
    await screen.show({ query: "" }, () => undefined);
    screen.suspend();
    screen.resume();
    screen.dispose();
  }
  check(host.size() === 0 && held === 0 && cleaned === 113, "resource counts");
  return "lifecycle cases=" + checks + " cycles=100 failed=0";
}
