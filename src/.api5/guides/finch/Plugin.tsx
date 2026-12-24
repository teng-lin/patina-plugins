import { Scroll, Text, View } from "nsh";
import { createGuide, createTheme, OfferButton, TimelineRow, TimelineRuler, type Guide } from "patina-sdk";

export const api = 5;
export const views = {
  guide(frame: Guide) { return mountedGuide(() => frame); },
};

const stationWidth = 188;
const menuWidth = 56;
const single = { numberOfLines: 1, textOverflow: "ellipsis" } as const;

export function mountedGuide(read: () => Guide) {
  const guide = createGuide(read);
  const theme = createTheme(() => read().theme, () => ({ mode: "extend", tokens: { gap: 6 } }));
  const compact = () => true;
  const rows = Array.from({ length: 9 }, (_, i) => {
    const slot = guide.row(i);
    const row = () => guide.covered() ? undefined : read().rows[i];
    const name = () => slot.channel().trim() || "Channel " + (i + 1);
    const title = () => row()?.state === "title" && slot.title().trim() || "No listing";
    const ink = () => slot.focused() ? theme().onAccent : theme().text;
    const channel = () => <Text style={{ ...single, color: ink(), fontSize: 17, fontWeight: "700" }}>{name}</Text>;
    return () => guide.covered() || !slot.visible() ? null : (
      <View testID={"trial-row-" + i} style={{ flexDirection: "row", height: 58, flexShrink: 0 }}>
        <OfferButton testID={"select-" + i} command={slot.select} selected={slot.focused}
          label={() => name() + " · " + title()}>
          <View style={{ flex: 1, flexDirection: "row" }}>
            <View style={{ width: stationWidth, flexDirection: "row", alignItems: "center",
              backgroundColor: slot.focused() ? theme().accent : theme().surface,
              paddingHorizontal: 8, gap: 8, borderRadius: 8 }}>
              <View style={{ width: 36, height: 36, overflow: "hidden", borderRadius: 6,
                alignItems: "center", justifyContent: "center", backgroundColor: theme().background }}>
                {() => read().mountedLogo?.(row) ?? row()?.logo?.() ??
                  <Text style={{ color: theme().accent, fontWeight: "700" }}>{() => name().slice(0, 2).toUpperCase()}</Text>}
              </View>
              <View style={{ flex: 1, minWidth: 0 }}>
                {() => slot.focused() ? <View testID="trial-focus">{channel()}</View> : channel()}
                <Text style={{ ...single, fontSize: 14, color: slot.focused() ? ink() : theme().muted }}>{title}</Text>
              </View>
            </View>
            <TimelineRow theme={theme} time={guide.time} compact={compact} row={row} testID={"track-" + i} />
          </View>
        </OfferButton>
        <View style={{ width: menuWidth }}>
          {() => slot.menu() ? (
            <OfferButton testID={"menu-" + i} command={slot.menu} label={() => "Options for " + name()}>
              <View style={{ flex: 1, margin: 3, borderRadius: 8, alignItems: "center",
                justifyContent: "center", backgroundColor: theme().surface }}>
                <Text style={{ fontSize: 20, color: theme().text }}>•••</Text>
              </View>
            </OfferButton>
          ) : null}
        </View>
      </View>
    );
  });

  return <View testID="trial-guide" style={{ flex: 1 }}>
    {() => guide.covered() ? null : (
      <View style={{ flex: 1, backgroundColor: theme().background, padding: 12, gap: 6 }}>
        <View style={{ flexDirection: "row", alignItems: "center" }}>
          <Text style={{ fontSize: 18, fontWeight: "700", color: theme().accent, width: stationWidth }}>FINCH</Text>
          <Text testID="clock" style={{ ...single, flex: 1, color: theme().text, fontSize: 30, fontWeight: "700" }}>
            {() => guide.time().trim() || "– – : – –"}
          </Text>
        </View>
        <View style={{ flexDirection: "row", paddingLeft: stationWidth, paddingRight: menuWidth }}>
          <TimelineRuler theme={theme} time={guide.time} compact={compact} testID="ruler" />
        </View>
        {() => !guide.count() ? <Text style={{ color: theme().text, fontSize: 18 }}>
          {() => read().emptyMessage || "No channels available"}
        </Text> : null}
        <Scroll style={{ flex: 1 }}><View style={{ gap: 4 }}>{rows}</View></Scroll>
      </View>
    )}
  </View>;
}
