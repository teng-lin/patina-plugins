import { computed, untracked, View, windowSize, Text, signal, Scroll } from "nsh";
import { createGuideInput } from "patina-sdk";
import type { Guide } from "patina-sdk";
import { type LiveGuide, type Routed } from "../../shared/guide";
import { panWatch } from "../../shared/touch";
import { gPill, gControl, gStep, offerHit } from "./controls";
import { gSummary } from "./data";
import { mRow, mPhoto } from "./media";
import { readSlot, slotBottom, besidePicture, aroundPicture, pictureButton } from "./picture";
import { scheduleNav, scheduleTools } from "./rail";
import { gText, backSize, backLeft, backTop, rowGap, rowHeight, timelineTheme } from "./theme";
import { gHeading, airLines, liveBands } from "./timeline";
import { byTouch, createGlide, glideStopper } from "./touch";

export function renderSchedule(f: Guide, live?: LiveGuide) {
  const read = live ?? (()=>f);
  const wide = windowSize().width - f.columnsWidth >= 740;

  if (
    !f.columnsOpen &&
    f.emptyMessage &&
    f.allChannels?.run &&
    !f.rows.length
  ) {
    return (
      <View testID="uhf-guide" style={{ flex: 1, flexDirection: "row", backgroundColor: "#121115" }}>
      {scheduleNav(read, wide)}
      <View
        style={{
          flex: 1,
          minWidth: 0,
          justifyContent: "center",
          alignItems: "center",
          padding: 20,
        }}
      >
        {mPhoto(0, [
          "linear-gradient(to right,#08060AF5 0%,#161218EB 50%,#140C13B8 100%)",
        ])}
        <View style={{ maxWidth: 590, width: "100%", gap: 18 }}>
          <Text
            accessible
            role="header"
            style={{
              color: gText,
              fontSize: wide ? 46 : 30,
              fontWeight: "800",
            }}
          >
            {f.groups.label}
          </Text>
          <Text
            style={{
              color: "#DFDCE1",
              fontSize: wide ? 19 : 16,
              lineHeight: wide ? 28 : 23,
            }}
          >
            {f.emptyMessage}
          </Text>
          {gControl("uhf-guide-empty-action", f.emptyAction, "Open")}
          <View style={mRow}>
            {gPill("uhf-schedule-all", f.allChannels.label, f.allChannels.run, {
              selected: true,
            })}
            {gStep("uhf-guide-groups", "Channel groups", f.groups.run)}
          </View>
        </View>
      </View>
      </View>
    );
  }
  const slot = readSlot(read);
  const beside = untracked(() => besidePicture(slot()));
  const playing = computed(() => read().preview.playing);
  const theme = timelineTheme(wide);
  const touch = byTouch();
  const track = signal(0);
  const pitch = rowHeight(wide) + rowGap;
  const glide = touch ? createGlide(read, "y", () => pitch, () => track() / (wide ? 3 : 2)) : undefined;
  const drift = () => glide?.drift() ?? 0;
  const input = createGuideInput(read);
  const bands = liveBands(read, wide, theme, drift);
  const lines = f.rows.length ? airLines(() => read().time || "", wide, drift) : null;
  const back = () => { const f: Routed = read(); return f.home && (f.pageRoute ?? f.home); };
  const canGoBack = computed(() => !!back());
  const notes = <>
    {f.emptyMessage ? (
      <Text style={{ fontSize: 17, color: gText, lineHeight: 24 }}>{f.emptyMessage}</Text>
    ) : null}
    {!f.rows.length && f.addPlaylist ? gControl("uhf-add-playlist", f.addPlaylist, "Add playlist") : null}
    {gControl("uhf-guide-empty-action", f.emptyAction, "Open")}
  </>;
  const about = <>
    {gSummary(read, wide, beside)}
    {scheduleTools(read, wide)}
  </>;
  return (
    <View testID="uhf-guide" style={{ flex: 1, minHeight: 0 }}>
      {aroundPicture(slot, playing, "#101015", "#090910DF")}
      <View style={{minHeight:slotBottom(slot()),flexShrink:0,flexDirection:"row"}}>
        <View style={{width:slot().x+slot().width}} />
        {beside ? <View style={{flex:1,minWidth:0,paddingTop:12,paddingHorizontal:wide?22:10,gap:8}}>{about}</View> : null}
      </View>
      {beside ? null : <View style={{paddingHorizontal:10,gap:8,flexShrink:0}}>{about}</View>}
      <View style={{flex:1,minHeight:0,flexDirection:"row"}}>
        {f.columnsWidth > 0 ? <View style={{width:f.columnsWidth,flexShrink:0,pointerEvents:"none"}} /> : null}
        {scheduleNav(read,wide)}
        <View style={{flex:1,minWidth:0,paddingHorizontal:wide?22:10,gap:8}}>
          {f.rows.length ? gHeading(read, wide, theme, drift, (size) => track.set(size)) : null}
          {glide && f.rows.length ? (
            <View testID="uhf-rows" {...glide.pan} {...panWatch} panActivation={{}} onLayout={(e) => glide.measure(e.bounds.size.height)}
              style={{flex:1,minHeight:0,overflow:"hidden"}}>
              <View style={{gap:rowGap,flexShrink:0,top:-glide.along()}}>{bands}{lines}</View>
              {glideStopper(glide)}
            </View>
          ) : (
            <Scroll testID="uhf-rows" scrollable={input.scrollable()} style={{flex:1,minHeight:0}} contentStyle={{gap:rowGap,paddingBottom:14}}>
              <View onWheel={input.wheel()} style={{gap:rowGap,flexShrink:0}}>{bands}{lines}</View>
              {notes}
            </Scroll>
          )}
        </View>
      </View>
      {pictureButton(read, slot)}
      {() => canGoBack() ? <View style={{position:"absolute",left:backLeft,top:backTop,width:backSize,height:backSize,
        borderRadius:backSize/2,backgroundColor:"#19191CE0",alignItems:"center",justifyContent:"center"}}>
        <Text accessibilityElementsHidden style={{color:gText,fontSize:30,lineHeight:34,fontWeight:"600"}}>‹</Text>
        {offerHit("uhf-home-open", back, () => "Back", backSize / 2)}
      </View> : null}
    </View>
  );
}
