import { Scroll, Text, View } from "nsh";
import { createGuide, createGuideInput, createTheme, OfferButton, type Guide } from "patina-sdk";

export const api = 5;
export const views = {
  guide(frame: Guide) { return mountedGuide(() => frame); },
};

export function mountedGuide(read: () => Guide) {
  const guide = createGuide(read);
  const theme = createTheme(() => read().theme);
  const input = createGuideInput(read);
  const feature = () => read().rows[guide.focusIndex()] ?? read().rows[0];
  const line = { minWidth: 0, numberOfLines: 1, textOverflow: "ellipsis" } as const;
  const rows = Array.from({ length: 9 }, (_, i) => {
    const slot = guide.row(i);
    const current = () => guide.covered() ? undefined : read().rows[i];
    const label = () => [slot.channel(), slot.title(), slot.nextTitle() && "Next " + slot.nextTitle()]
      .filter(Boolean).join(" · ");
    const ink = () => slot.focused() ? theme().onAccent : theme().text;
    return () => slot.visible() && !guide.covered() ? (
      <View testID={"trial-row-" + i} hoverStyle={{ backgroundColor: theme().hover }}
        style={{ height: theme().target, flexShrink: 0, borderRadius: theme().radius,
          backgroundColor: slot.focused() ? theme().accent : theme().surface }}>
        <OfferButton command={slot.select} selected={slot.focused} label={label} testID={"tune-" + i}>
          <View style={{ flex: 1, flexDirection: "row", alignItems: "center", paddingHorizontal: 12, gap: 12,
            backgroundColor: slot.focused() ? theme().accent : undefined, borderRadius: theme().radius }}>
            <View style={{ flex: 3, minWidth: 0, flexDirection: "row", alignItems: "center", gap: 10 }}>
              <View style={{ width: 38, height: 32, alignItems: "center", justifyContent: "center" }}>
                {read().mountedLogo?.(current) ?? current()?.logo?.() ??
                  <Text style={{ color: ink(), fontWeight: "700" }}>{() => slot.channel().slice(0, 2).toUpperCase()}</Text>}
              </View>
              <View testID={slot.focused() ? "trial-focus" : "channel-" + i} style={{ flex: 1, minWidth: 0 }}>
                <Text style={{ ...line, color: ink(), fontSize: 15 }}>{slot.channel}</Text>
              </View>
            </View>
            <Text style={{ ...line, flex: 4, color: ink(), fontWeight: "700", fontSize: theme().bodySize }}>
              {() => slot.title() || "—"}
            </Text>
            <Text style={{ ...line, flex: 4, color: slot.focused() ? ink() : theme().muted, fontSize: 15 }}>
              {() => slot.nextTitle() || "—"}
            </Text>
          </View>
        </OfferButton>
      </View>
    ) : null;
  });
  return (
    <View testID="trial-guide" style={{ flex: 1, backgroundColor: theme().background, padding: theme().inset }}>
      {() => guide.covered() ? null : !guide.count() ?
        <Text style={{ color: theme().text }}>{() => read().emptyMessage || "No listings"}</Text> :
        <View style={{ flex: 1, gap: 10 }}>
          <View testID="feature" style={{ gap: 5, paddingHorizontal: 12 }}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 16 }}>
              <Text style={{ color: theme().accent, fontSize: 14, fontWeight: "700" }}>C O V E</Text>
              <Text style={{ ...line, flex: 1, color: theme().muted }}>
                {() => [feature()?.channel, feature()?.timeSpan].filter(Boolean).join("   /   ")}
              </Text>
              <Text style={{ color: theme().text, fontSize: 17 }}>{guide.time}</Text>
            </View>
            <Text style={{ ...line, fontSize: theme().titleSize * 2, fontWeight: "700", color: theme().text }}>
              {() => feature()?.title || feature()?.channel || ""}
            </Text>
            {() => read().description && guide.focusIndex() >= 0 ?
              <Text style={{ numberOfLines: 2, color: theme().muted, fontSize: 16 }}>{() => read().description}</Text> : null}
            <Text style={{ ...line, color: theme().text, fontSize: 15 }}>
              {() => feature()?.next.title ? ["Up next", feature()?.next.timeSpan, feature()?.next.title].filter(Boolean).join("   ·   ") : ""}
            </Text>
          </View>
          <View style={{ flexDirection: "row", gap: 12, paddingHorizontal: 12, paddingTop: 8 }}>
            <Text style={{ flex: 3, color: theme().muted, fontSize: 12 }}>CHANNEL</Text>
            <Text style={{ flex: 4, color: theme().accent, fontSize: 12 }}>NOW</Text>
            <Text style={{ flex: 4, color: theme().muted, fontSize: 12 }}>NEXT</Text>
          </View>
          <Scroll style={{ flex: 1 }} scrollable={input.scrollable()}>
            <View style={{ gap: 4 }} onWheel={input.wheel()}>{rows}</View>
          </Scroll>
        </View>}
    </View>
  );
}
