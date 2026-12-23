// A stand-in host for one packaged plugin. Synthetic games only.
import { mount, signal, Storage, Text, View } from "nsh";
import * as plugin from "./Plugin.js";
import { fixtures } from "../../tools/fixtures.ts";
import { cellsFor, columnsFor, parseGeometry, screenFor, step, type Arrow } from "../../tools/host.ts";
import { geometry } from "./case";

const { fixture, active: first, width, height } = JSON.parse((await Storage.getItem("case"))!);
const facts = fixtures[fixture]!, plan = parseGeometry(geometry);
const cells = cellsFor(plan, facts.length, columnsFor(plan, width));
const active = signal<number>(first), calls = signal("");
const { api, geometry: base, render } = plugin as unknown as { api: unknown; geometry: unknown; render: (screen: unknown) => JSX.Element };
const press = (arrow: Arrow) => () => { const next = step(cells, active(), arrow); if (next !== undefined) active.set(next); };
mount(() => (
  <View style={{ width, height: height + 40 }}>
    <View testID="host-area" style={{ width, height, overflow: "hidden" }}>
      {render(screenFor(plan, facts, active(), width, height, what => calls.set(calls() + what + ";")))}
    </View>
    <View style={{ flexDirection: "row", height: 40 }}>
      {(["Up", "Down", "Left", "Right"] as const).map(arrow => <View testID={"host-" + arrow} onPress={press(arrow)} style={{ width: 40, height: 40 }} />)}
      <Text>{`host api ${api} ${base}`}</Text>
      <Text>{() => "host calls " + calls()}</Text>
    </View>
  </View>
));
