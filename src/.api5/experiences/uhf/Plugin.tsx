import { platform, computed, effect, untracked, View, windowSize } from "nsh";
import type { ViewRef } from "nsh";
import type { Guide, Views } from "patina-sdk";
import { type LiveGuide, behindDrawer, quietGuide } from "../../shared/guide";
import { mountedHome } from "./home";
import { renderMedia } from "./media";
import { pictureSlot, besidePicture } from "./picture";
import { railButton, railFrame, type SectionRail } from "./rail";
import { renderRecordings } from "./recordings";
import { renderSchedule } from "./schedule";
import { gInk, gText, gMuted } from "./theme";

export const api = 5;
export const extensionTheme = { background: gInk, text: gText, muted: gMuted, accent: gText } as const;
export const guideLayout = "backdrop";

// Keep the picture in Patina's preview corner, as the Sports hub does. A host
// that does not know this option still lays the picture under the whole page.
export const guidePreview = "corner";

export const guideNavigation = "shelf";
export const guideReturn = "direct";

// Channels down to the bottom of the window, however tall it is.
export const guideRows = "fill";

function renderGuide(f: Guide) {
  return f.timeline || !f.rows.length || (!f.covered && !f.switchPage)
    ? renderSchedule(f)
    : mountedHome(() => f);
}

function guideView(f: Guide) {
  return behindDrawer(f)
    ? <View accessibilityElementsHidden style={{flex:1,minHeight:0}}>{renderGuide(quietGuide(f))}</View>
    : renderGuide(f);
}

export function mountedGuide(live: LiveGuide) {
  const behind = computed(() => behindDrawer(live()));
  const read = computed(() => behind() ? quietGuide(live()) : live());
  const shape = computed(() => {
    const f = read();
    if (!f.timeline || !f.rows.length || f.emptyMessage || f.columnsWidth) return "";
    // Each already reconciles a shorter or longer nonempty window.
    return [windowSize().width>=740,windowSize().height<590,besidePicture(pictureSlot(f))].join("/");
  });
  // Whatever changes Home's frame, or withdraws TV Guide, mounts a new button.
  const home = computed(() => {
    const f = read();
    const { width, height } = windowSize();
    return !f.timeline && !f.covered && f.switchPage && f.rows.length
      ? ["home",f.columnsWidth,width,height].join("/") : "";
  });
  let guide: ViewRef | undefined;
  const tvPage = computed(() => {
    if (platform.idiom !== "tv") return "";
    const f = live();
    if (f.covered || f.columnsOpen || f.columnsWidth || !f.rows.length || f.emptyMessage) return "";
    return f.timeline ? "timeline" : f.switchPage ? "home" : "";
  });
  // Home's pressed node retires. Keep the first arrow on the native remote path.
  let fromHome = false;
  effect(() => {
    const page = tvPage();
    if (fromHome && page === "timeline") guide?.focus();
    fromHome = page === "home";
  });
  return <View ref={guide} accessibilityElementsHidden={behind()} focusable={tvPage() === "timeline"} style={{flex:1,minHeight:0}}>
    {()=>shape() ? untracked(()=>renderSchedule(read(),read))
      : home() ? untracked(()=>mountedHome(read)) : renderGuide(read())}
  </View>;
}

export function sectionRail({ items }: SectionRail) {
  return railFrame(items.length, (n) => items[n].bottom, (n) => {
    const item = items[n];
    return railButton(() => item, () => item.focused, <View testID={"uhf-rail-" + n} accessible role="tab"
      accessibilityLabel={item.label} accessibilityState={{ selected: item.selected }} onPress={item.run}
      style={{ position: "absolute", left: 0, right: 0, top: 0, bottom: 0, borderRadius: 25 }} />);
  }, 6);
}

export const views={guide:guideView,movies:renderMedia,shows:renderMedia,recordings:renderRecordings} satisfies Views;
