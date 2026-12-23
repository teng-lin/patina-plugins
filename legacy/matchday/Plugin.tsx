import { View } from "nsh";
import type { SportsFrame } from "../common/native";
import { context } from "../common/context";
import { shell } from "../common/shell";
import { schedule } from "../common/schedule";
export const api = 1;
export const geometry = "grid";
export function render(
  panel: SportsFrame,
  send: (action: number) => void,
  preview: () => ReturnType<typeof View> | null,
  navigation: () => ReturnType<typeof View> | null,
) {
  const c = context(panel, send, preview, navigation);
  if (!c) return null;
  const { w, pad, raw, at, cardGap, columns, card } = c;
  return shell(c, (height) =>
    schedule(
      c,
      height,
      Math.floor(at / columns),
      <View
        style={{
          flexDirection: "row",
          flexWrap: "wrap",
          width: w - 2 * pad,
          gap: cardGap,
        }}
      >
        {raw.map(card)}
      </View>,
    ),
  );
}
