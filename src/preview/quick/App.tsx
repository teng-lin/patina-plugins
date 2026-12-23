import { selfCheck } from "./lifecycle";
// Runs the shared cases inside NSH's own engine and shows what happened. The test beside it reads the screen.
import { mount, signal, Text, View } from "nsh";
import { engine, runCases, runFaults, type Result } from "./cases";
const lines = signal<string[]>([]);
const line = (kind: string, r: Result) => `${r.ok ? "PASS" : "FAIL"} ${kind}: ${r.name}${r.ok ? "" : " (" + r.detail + ")"}`;
async function run() {
  const cases = await runCases(), faults = await runFaults(), bad = [...cases, ...faults].filter((r) => !r.ok).length;
  const end = `PREVIEW ${engine()} cases=${cases.length} faults=${faults.length} failed=${bad}`;
  const all = [await selfCheck(), ...cases.map((r) => line("case", r)), ...faults.map((r) => line("fault noticed", r)), end];
  for (const text of all) console.log(text);
  lines.set(all);
}
run().catch((e) => lines.set(["PREVIEW crashed " + String(e)]));
mount(() => <View style={{ padding: 16, gap: 4 }}>{() => lines().map((text) => <Text>{text}</Text>)}<Text testID={lines().length ? "done" : "running"}>Preview SDK</Text></View>);
