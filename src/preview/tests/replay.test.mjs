// Concrete scenarios shared with the stale-action model. A host publication
// binds a logical card to a freshly minted reference, even after A → B → A.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createActionTokens } from "../sdk/actions.ts";

const { initial, traces } = JSON.parse(readFileSync(new URL("./traces.json", import.meta.url)));
assert.equal(traces.length, 5);
for (const { id, steps } of traces) test(id, () => {
  const host = createActionTokens(initial.profile);
  const plugin = "example.pin";
  const issued = new Map();
  let commits = 0;
  let epoch = initial.epoch;
  function publish() {
    const scope = host.publish(plugin, "home", epoch);
    const token = host.mint(scope, { purpose: "layout.write", layoutId: "card-1" });
    assert.ok(token.ok);
    issued.set(epoch, { scope, token: token.value });
  }
  host.install(plugin, initial.grants);
  publish();
  for (const step of steps) {
    if (step.op === "request") {
      const { scope, token } = issued.get(step.intent.epoch);
      assert.equal(scope.profileId, step.intent.profile);
      const result = host.consume(scope, step.intent.verb, token);
      assert.equal(result.ok, step.expectAccepted);
      if (result.ok) {
        assert.equal(result.value.layoutId, step.intent.ref);
        commits++;
      }
      assert.equal(commits, step.expectCommits);
      continue;
    }
    assert.equal(++epoch, step.expectEpoch);
    switch (step.op) {
      case "uninstall": host.uninstall(plugin); continue;
      case "revokeGrant": host.install(plugin, []); continue;
      case "profileChange": host.switchProfile(step.profile); break;
      case "restoreGrant":
      case "reinstall": host.install(plugin, initial.grants); break;
      default: assert.fail(step.op);
    }
    publish();
  }
});
