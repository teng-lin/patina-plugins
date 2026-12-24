import { platform, computed, effect, untracked, View, windowSize } from "nsh";
import type { ViewRef } from "nsh";
import type { Browse, Detail, Guide, Recordings, Views } from "patina-sdk";
import { type LiveGuide, behindDrawer, quietGuide } from "../../shared/guide";
import { mountedHome } from "./home";
import { renderMedia } from "./media";
import { pictureSlot, besidePicture } from "./picture";
import { railButton, railFrame, type SectionRail } from "./rail";
import { renderRecordings } from "./recordings";
import { renderSchedule } from "./schedule";
import { gInk, gText, gMuted } from "./theme";
import { tvEmpty, tvGuide } from "./tv/guide";
import { tvHome } from "./tv/home";
import { tvBrowse, tvDetail, tvRecordings } from "./tv/library";

export const api = 5;
export const extensionTheme = { background: gInk, text: gText, muted: gMuted, accent: gText } as const;
export const guideLayout = "backdrop";

// Keep the picture in Patina's preview corner, as the Sports hub does. A host
// that does not know this option still lays the picture under the whole page.
export const guidePreview = "corner";

export const guideNavigation = "shelf";
export const guideReturn = "direct";

// A TV has pages of its own (tv/), drawn for a remote. A keyboard elsewhere
// keeps the pages and keys of its device.
export const guideTv = "remote";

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

// Which TV page shows. Each stays mounted while Patina moves the focus in it.
function mountedTv(read: LiveGuide, behind: () => boolean) {
  const page = computed(() => {
    const f = read();
    return !f.rows.length ? "empty" : f.timeline || (!f.covered && !f.switchPage) ? "guide" : "home";
  });
  let node: ViewRef | undefined;
  // The pressed card retires with Home. Keep the first arrow on the remote's path.
  effect(() => { page(); if (!behind()) node?.focus(); });
  return <View ref={node} accessibilityElementsHidden={behind()} focusable style={{ flex: 1, minHeight: 0 }}>
    {() => { const now = page(); return untracked(() => now === "empty" ? tvEmpty(read) : now === "guide" ? tvGuide(read) : tvHome(read)); }}
  </View>;
}

export function mountedGuide(live: LiveGuide) {
  const behind = computed(() => behindDrawer(live()));
  const read = computed(() => behind() ? quietGuide(live()) : live());
  if (onTv()) return mountedTv(read, behind);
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
  return <View accessibilityElementsHidden={behind()} style={{flex:1,minHeight:0}}>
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

const onTv = () => platform.idiom === "tv";
const media = (f: Browse | Detail) => !onTv() ? renderMedia(f) : f.page === "detail" ? tvDetail(f) : tvBrowse(f);
const recordings = (f: Recordings) => onTv() ? tvRecordings(f) : renderRecordings(f);
export const views={guide:guideView,movies:media,shows:media,recordings} satisfies Views;
