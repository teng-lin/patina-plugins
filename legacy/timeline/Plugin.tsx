import { Text, View } from "nsh";
import type { SportsFrame } from "../common/native";
import { context } from "../common/context";
import { shell } from "../common/shell";
import { schedule } from "../common/schedule";
export const api = 1;
export const geometry = "lanes";
export function render(
  panel: SportsFrame,
  send: (action: number) => void,
  preview: () => ReturnType<typeof View> | null,
  navigation: () => ReturnType<typeof View> | null,
) {
  const c = context(panel, send, preview, navigation);
  if (!c) return null;
  const {
    w,
    accent,
    u,
    pad,
    font,
    raw,
    event,
    cardGap,
    columns,
    cardWidth,
    cardHeight,
    card,
    muted,
  } = c;
  return shell(c, (height) => {
    const lanes: number[][] = [];
    raw.forEach((item, i) => {
      const lane = lanes[item.slotRow] ?? (lanes[item.slotRow] = []);
      lane[item.slotCol] = i;
    });
    const headers =
      columns === 1
        ? ["Schedule"]
        : columns === 2
          ? ["Now & earlier", "Upcoming"]
          : columns === 3
            ? ["Now & earlier", "Next hour", "Later"]
            : ["Now & earlier", "Next hour", "+1 – 2 h", "Later"];
    const tracks = Array.from({ length: columns }, (_, i) => i);
    const axisHeight = columns > 1 ? Math.max(30, u(36)) : 0;
    return schedule(
      c,
      height,
      event?.slotRow ?? 0,
      <View
        testID="sports-timeline"
        style={{ width: w - 2 * pad, gap: cardGap }}
      >
        {lanes.map((lane) => (
          <View style={{ flexDirection: "row", gap: cardGap }}>
            {tracks.map((i) => {
              const idx = lane[i];
              return idx !== undefined && raw[idx] ? (
                card(raw[idx], idx)
              ) : (
                <View
                  accessible={false}
                  style={{
                    width: cardWidth,
                    height: cardHeight,
                    backgroundColor: "#FFFFFF06",
                    borderRadius: u(12),
                    borderLeftWidth: 1,
                    borderLeftColor: "#FFFFFF14",
                  }}
                />
              );
            })}
          </View>
        ))}
      </View>,
      axisHeight,
      axisHeight && raw.length ? (
        <View
          testID="sports-timeline-axis"
          style={{
            height: axisHeight,
            flexDirection: "row",
            alignItems: "center",
            gap: cardGap,
          }}
        >
          {headers.map((label, i) => (
            <View
              style={{
                width: cardWidth,
                flexDirection: "row",
                alignItems: "center",
                gap: u(9),
              }}
            >
              <View
                style={{
                  width: 6,
                  height: 6,
                  borderRadius: 3,
                  backgroundColor: i === 0 ? accent : "#FFFFFF50",
                }}
              />
              <Text
                style={{
                  fontFamily: font,
                  fontSize: Math.max(13, u(16)),
                  color: i === 0 ? accent : muted,
                  fontWeight: 600,
                }}
              >
                {label}
              </Text>
              <View
                style={{
                  height: 1,
                  backgroundColor: "#FFFFFF26",
                  flex: 1,
                }}
              />
            </View>
          ))}
        </View>
      ) : null,
    );
  });
}
