// Exercise only our own compiled chunks. This synchronous tree recorder is
// not an NSH runtime, a native focus model or a security sandbox.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import vm from "node:vm";
const layouts = {
  spotlight: ["rail", "tsx-sports-spotlight"],
  matchday: ["grid", "tsx-sports-matchday"],
  timeline: ["lanes", "sports-timeline"],
  desk: ["cards", "sports-desk"],
  centre: ["list", "sports-centre"],
};
const runtime = {
  element: (tag) => ({ tag, children: [] }),
  text: (s) => s,
  prop: (node, key, value) => {
    node[key] = value;
  },
  bindProp: (node, key, get) => {
    node[key] = get();
  },
  append: (node, child) => {
    node.children.push(child);
  },
  insert(node, value) {
    if (typeof value === "function") runtime.insert(node, value());
    else if (Array.isArray(value))
      value.forEach((child) => runtime.insert(node, child));
    else if (value != null) node.children.push(value);
  },
};
for (const [name, [geometry, marker]] of Object.entries(layouts)) {
  const read = (file) =>
    readFileSync(new URL("dist/" + name + "/" + file, import.meta.url), "utf8");
  const manifest = JSON.parse(read("manifest.json"));
  const source = read("Plugin.js");
  assert.deepEqual(manifest, {
    id: name,
    geometry,
    api: 1,
    sha256: createHash("sha256").update(source).digest("hex"),
  });
  const context = vm.createContext({});
  const chunk = new vm.SourceTextModule(source, { context });
  await chunk.link((spec) => {
    const lib =
      spec === "nsh:rt"
        ? runtime
        : spec === "nsh"
          ? { registerFont: async () => {} }
          : null;
    assert(lib, spec);
    return new vm.SyntheticModule(
      Object.keys(lib),
      function () {
        for (const [k, v] of Object.entries(lib)) this.setExport(k, v);
      },
      { context },
    );
  });
  await chunk.evaluate();
  const plugin = chunk.namespace;
  assert.equal(plugin.api, 1);
  assert.equal(plugin.geometry, geometry);
  const item = {
    title: "Bay vs Hill",
    id: "fixture",
    active: true,
    competition: "Cup",
    live: true,
    phase: "Live · Q2",
    score: "431–982",
    sides: ["Bay", "Hill"].map((name) => ({ name, initials: name[0] })),
    slotRow: 0,
    slotCol: 0,
    action: 17,
    detailsAction: 18,
    focusAction: 19,
    feedCount: 2,
    startsIn: -30,
    endsIn: 50,
    followed: true,
  };
  const panel = {
    visible: true,
    events: [item],
    rail: {
      visible: true,
      expanded: false,
      width: 70,
      textSize: 17,
      rows: [{ selected: true, action: 21 }],
    },
    preview: { width: 300, height: 180 },
    groups: [{ ...item, id: "group", action: 45 }],
    controls: [],
    title: "Cup",
    hourLabels: ["Now", "1", "2", "3", "4"],
    okHint: "OK: watch",
    scoresVisible: false,
    spotlight: {
      width: 1366,
      height: 768,
      matchday: geometry !== "rail",
      timeline: geometry === "lanes",
      board: ["cards", "list"].includes(geometry) ? geometry : "",
      columns: geometry === "rail" ? 0 : geometry === "list" ? 1 : 3,
      scale: 1,
      inset: 14,
      window: "#112233",
      panel: "#334455",
      accent: "#88ccff",
    },
  };
  const sent = [];
  function render() {
    const root = plugin.render(
      panel,
      (a) => sent.push(a),
      () => "preview-slot",
      () => "drawer-slot",
    );
    const ids = new Map(),
      labels = [];
    function visit(node) {
      if (typeof node === "string") labels.push(node);
      if (node?.testID) ids.set(node.testID, node);
      if (node?.accessibilityLabel) labels.push(node.accessibilityLabel);
      node?.children?.forEach(visit);
    }
    visit(root);
    return { ids, labels: labels.join(" ") };
  }
  const first = render();
  assert(first.ids.has(marker), name);
  assert.equal(first.ids.has("sports-timeline"), geometry === "lanes");
  assert.doesNotMatch(first.labels, /431|982/);
  first.ids.get("fixture").onPress();
  first.ids.get("fixture").onLongPress();
  assert.deepEqual(sent, [17, 18]);
  panel.scoresVisible = true;
  assert.match(render().labels, /431/);
  if (geometry !== "rail") {
    panel.rail.expanded = true;
    const drawer = render();
    assert.match(drawer.labels, /drawer-slot/);
    drawer.ids.get("sports-drawer-dismiss").onPress();
    assert.equal(sent.at(-1), 21);
  }
  panel.visible = false;
  assert.equal(
    plugin.render(
      panel,
      () => {},
      () => null,
      () => null,
    ),
    null,
  );
  console.log("PASS", name, geometry, marker);
}
