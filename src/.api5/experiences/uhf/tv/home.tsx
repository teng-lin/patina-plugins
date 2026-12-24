// Home for a remote: the focused channel's programme over one shelf of what is
// on now. Down from a card reaches its options, so no Menu key is needed.
import { computed, View, Text } from "nsh";
import { recycledKeys } from "patina-sdk";
import { type LiveGuide, gJoin, gListing, onChannelName } from "../../../shared/guide";
import { gHash } from "../data";
import { gInk, gText, gMuted, tones, mFill } from "../theme";
import { type Place, rowTarget, tileLogo, type MountedLogo } from "../timeline";
import { tvLead } from "./guide";
import { airProgress, tvBar, tvFacts, tvOneLine, tvRailWidth, tvRight, tvText, tvTop } from "./parts";
import { offerHit } from "../controls";
import { tvMenu, tvRail } from "./rail";

export const tvHomeLeft = tvRailWidth + 16;
export const tvCard = 188;
export const tvCardPitch = 202;
export const tvCardHeight = 168;
export const tvShelfTop = 296;

export function tvHomeCard(place: () => Place, lit: () => boolean, logo?: MountedLogo) {
  const row = () => place().row;
  const focused = computed(() => !!row()?.focused);
  const white = computed(() => focused() && lit());
  const listing = computed(() => gListing(row()));
  const channel = computed(() => row()?.channel ?? "");
  const progress = computed(() => airProgress(row()));
  return <View testID={white() ? "uhf-tv-focus" : undefined} style={{ width: tvCard, height: tvCardHeight, marginRight: tvCardPitch - tvCard, borderRadius: 14, overflow: "hidden",
    borderWidth: 3, borderColor: white() ? gText : focused() ? "#FFFFFF66" : "transparent", backgroundColor: white() ? gText : "#222127" }}>
    <View style={{ height: 92, alignItems: "center", justifyContent: "center", backgroundColor: tones[gHash(channel()) % tones.length] }}>
      <View style={{ width: 120, height: 64, pointerEvents: "none" }}>{logo ? logo(row) : row()?.logo?.()}</View>
      {() => row()?.playing ? <View style={{ position: "absolute", left: 8, top: 8, height: 24, borderRadius: 12, paddingHorizontal: 10,
        justifyContent: "center", backgroundColor: "#000000BB" }}>{tvText(() => "▶ Playing", 14, gText, { fontWeight: "700" })}</View> : null}
      <View style={{ position: "absolute", left: 0, right: 0, bottom: 0 }}>
        {() => progress() ? tvBar(() => progress()?.done ?? 0, "100%") : null}</View>
    </View>
    <View style={{ paddingHorizontal: 10, paddingTop: 6 }}>
      {tvText(() => listing().title || channel() || "Unavailable", 16, () => white() ? gInk : gText, { fontWeight: "700" })}
      <Text style={{ fontSize: 14, lineHeight: 18, numberOfLines: 2, textOverflow: "ellipsis", color: white() ? "#464446" : gMuted }}>
        {listing().title ? channel() : "No information"}</Text>
    </View>
    <Each of={[place()]} key={(p: Place) => p.offer}>{(p) => rowTarget(p().row, tvCardHeight)}</Each>
  </View>;
}

export function tvHome(read: LiveGuide) {
  const current = computed(() => read().rows.find((row) => row.focused));
  const menu = computed(() => tvMenu(read()));
  const named = computed(() => onChannelName(read()) && !menu());
  const lead = computed(() => tvLead(read().rows, 4, 1));
  const place = computed(() => Math.max(0, read().rows.findIndex((row) => row.focused)) - lead());
  const logo = tileLogo(read);
  const assign = recycledKeys();
  let serial = 0;
  const places = computed((): Place[] => {
    const f = read(), offer = ++serial;
    const views = assign(f.rows.map((row) => !f.covered && row.rowKey?.trim() ? row.rowKey : undefined));
    return f.rows.map((row, index) => ({ view: views[index]!, offer, index, row }));
  });
  const next = () => {
    const after = current()?.next;
    return after?.title ? gJoin(["Next " + after.timeSpan, after.title]) : "";
  };
  return <View testID="uhf-guide" style={{ flex: 1, minHeight: 0 }}>
    <View style={{ ...mFill, pointerEvents: "none", backgroundImage: "linear-gradient(to right, #1B0B0D 0%, #0D0A10 50%, #0F2523 100%)" }} />
    <View style={{ position: "absolute", left: tvHomeLeft, top: tvTop + 12 }}>
      {tvFacts(current, () => ({ group: read().groups.label, description: read().description, next: next() }), 40, 640)}
    </View>
    <View style={{ position: "absolute", left: tvHomeLeft, top: tvShelfTop - 32, width: tvRight - tvHomeLeft }}>
      {tvText(() => "On now  ·  " + (read().groups.label || "Channels"), 18, "#D6D1D1", { fontWeight: "700" })}
    </View>
    {/* The next card shows past the safe edge: there is more to the right. */}
    <View testID="uhf-shelf" style={{ position: "absolute", left: tvHomeLeft, right: 0, top: tvShelfTop, height: tvCardHeight, overflow: "hidden" }}>
      <View style={{ position: "absolute", left: -lead() * tvCardPitch, top: 0, flexDirection: "row" }}>
        <Each of={places()} key={(p: Place) => p.view}>{(p) => tvHomeCard(p, () => !menu() && !named(), logo)}</Each>
      </View>
    </View>
    <View testID={named() ? "uhf-tv-name-focus" : undefined} style={{ position: "absolute", left: tvHomeLeft + place() * tvCardPitch, top: tvShelfTop + tvCardHeight + 6,
      height: 40, width: tvCard, borderRadius: 20, alignItems: "center", justifyContent: "center", backgroundColor: named() ? gText : "#FFFFFF1A" }}>
      {tvText(() => (named() ? "" : "▼ ") + "Channel options", 15, () => named() ? gInk : gText, { fontWeight: "600" })}
      {offerHit("uhf-tv-options", () => current()?.menu, () => "Channel options", 20)}
    </View>
    {tvRail(read)}
  </View>;
}
