// The one menu of a TV page: icons while the content has the focus, names over
// a dimmed page while the menu has it. It lists only what the remote can reach.
import { computed, View, Image, Text } from "nsh";
import type { Command, Guide } from "patina-sdk";
import { type LiveGuide } from "../../../shared/guide";
import { offerHit } from "../controls";
import { type Section } from "../rail";
import { gInk, gText, mFill } from "../theme";
import { tvEdge, tvRailWidth, tvTop, tvBottom, tvOneLine } from "./parts";

export type TvEntry = Readonly<{
  id: string; label: string; icon?: Section["icon"]; glyph?: string;
  focused: boolean; selected: boolean; bottom: boolean; run?: Command;
}>;

/** Whether the menu has the focus. */
export const tvMenu = (f: Guide) => !!(f.destinationFocus || f.listFocus || f.addPlaylist?.focused);

/** The menu in the order Patina moves through it. */
export function tvEntries(f: Guide): TvEntry[] {
  const entries: TvEntry[] = (f.navigation ?? []).map((item: Section, n) => ({
    id: "uhf-tv-nav-" + n, label: item.label, icon: item.icon, focused: f.destinationFocus === n + 1,
    selected: !!f.timeline && item.selected, bottom: !!item.bottom,
    run: item.selected ? (f.timeline ? f.now.run : f.switchPage) : item.run,
  }));
  if (f.timeline || !entries.length) return entries;
  const list = f.favorites?.run ? f.favorites : f.allChannels?.run ? f.allChannels : undefined;
  if (list) entries.splice(1, 0, { id: "uhf-tv-list", label: list.label, glyph: f.favorites?.run ? "♥" : "☷",
    focused: !!f.listFocus, selected: false, bottom: false, run: list.run });
  if (f.addPlaylist) entries.push({ id: "uhf-tv-add", label: f.addPlaylist.label || "Add playlist", glyph: "＋",
    focused: !!f.addPlaylist.focused, selected: false, bottom: true, run: f.addPlaylist.run });
  return entries;
}

export function tvRail(read: LiveGuide) {
  const entries = computed(() => tvEntries(read()));
  // A new list of entries, not each step of the focus, draws the menu again.
  const shape = computed(() => entries().map((entry) => entry.id + (entry.bottom ? "." : "")).join());
  const open = computed(() => entries().some((entry) => entry.focused));
  const item = (n: number, height: number) => {
    const entry = () => entries()[n];
    const focused = computed(() => !!entry()?.focused);
    const color = () => focused() ? gInk : gText;
    return <View testID={focused() ? "uhf-tv-rail-focus" : undefined} style={{ height, justifyContent: "center" }}>
      <View style={{ height: Math.min(44, height), width: open() ? 216 : 44, borderRadius: 22, flexDirection: "row", alignItems: "center",
        gap: 14, paddingHorizontal: 12, overflow: "hidden",
        backgroundColor: focused() ? gText : entry()?.selected ? "#FFFFFF33" : "transparent" }}>
        <View style={{ width: 20, height: 24, flexShrink: 0, alignItems: "center", justifyContent: "center" }}>
          {() => entry()?.icon ? <Image src={entry()!.icon!} style={{ width: 20, height: 20, tintColor: color() }} />
            : <Text style={{ fontSize: 18, lineHeight: 24, color: color() }}>{entry()?.glyph ?? ""}</Text>}
        </View>
        {() => open() ? <Text style={{ flex: 1, minWidth: 0, fontSize: 16, lineHeight: 22, fontWeight: focused() ? "700" : "400",
          color: color(), ...tvOneLine }}>{entry()?.label ?? ""}</Text> : null}
      </View>
      {offerHit(entry()?.id ?? "uhf-tv-nav", () => entry()?.run, () => entry()?.label ?? "", 22,
        () => ({ disabled: !entry()?.run, selected: !!entry()?.selected }), "tab")}
    </View>;
  };
  return <>
    {() => open() ? <View style={{ ...mFill, pointerEvents: "none", backgroundColor: "#000000A6" }} /> : null}
    {() => {
      const all = shape() ? shape().split(",") : [];
      if (!all.length) return null;
      const height = Math.min(48, Math.floor((tvBottom - tvTop) / all.length));
      const some = (bottom: boolean) => all.map((id, n) => id.endsWith(".") === bottom ? item(n, height) : null);
      return <View testID="uhf-tv-rail" style={{ position: "absolute", left: 0, top: 0, bottom: 0, width: open() ? 280 : tvRailWidth,
        paddingLeft: tvEdge, paddingTop: tvTop, paddingBottom: 540 - tvBottom, backgroundColor: open() ? "#121015" : "#09090D" }}>
        {some(false)}<View style={{ flex: 1 }} />{some(true)}
      </View>;
    }}
  </>;
}
