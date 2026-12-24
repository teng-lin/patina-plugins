import { computed, View, windowSize } from "nsh";
import type { Guide } from "patina-sdk";
import { type LiveGuide } from "../../shared/guide";
import { gLine, offerHit } from "./controls";
import { gText, mFill } from "./theme";

// Patina lays the one video surface out in a corner and never moves it for a
// page. Leave that rectangle clear and paint everything around it.
export type Slot = Readonly<{ x: number; y: number; width: number; height: number; corner: boolean }>;

export function pictureSlot(f: Guide): Slot {
  const { width, height } = windowSize();
  const { x, y, width: w, height: h } = f.preview;
  if (w > 0 && h > 0 && h < height * 0.75) return { x, y, width: w, height: h, corner: true };
  // An older host fills the window with the picture. Keep the same layout.
  const own = width < 600 ? width - 24 : Math.min(width * 0.32, (height * 0.33 - 24) * 16 / 9);
  return { x: 12, y: 12, width: Math.round(own), height: Math.round(own * 9 / 16), corner: false };
}

export function readSlot(read: () => Guide) {
  return computed<Slot>((last) => {
    const next = pictureSlot(read());
    return last && last.x === next.x && last.y === next.y && last.width === next.width
      && last.height === next.height && last.corner === next.corner ? last : next;
  });
}

export const slotBottom = (slot: Slot) => slot.y + slot.height + 12;
export const besidePicture = (slot: Slot) => slot.width < windowSize().width * 0.6;

export function aroundPicture(slot: () => Slot, playing: () => boolean, color: string, veil: string) {
  return () => {
    const { x, y, width, height, corner } = slot();
    if (!playing() || !corner) return <View style={{...mFill,pointerEvents:"none",backgroundColor:playing()?veil:color}} />;
    const fill = { position: "absolute", backgroundColor: color, pointerEvents: "none" } as const;
    return <>
      <View style={{...fill,top:0,left:0,right:0,height:y}} />
      <View style={{...fill,top:y,left:0,width:x,height}} />
      <View style={{...fill,top:y,left:x+width,right:0,height}} />
      <View style={{...fill,top:y+height,left:0,right:0,bottom:0}} />
    </>;
  };
}

export function pictureButton(read: LiveGuide, slot: () => Slot) {
  const playing = computed(() => read().preview.playing);
  const focused = computed(() => read().preview.focused);
  return <View testID="uhf-picture" style={{position:"absolute",left:slot().x,top:slot().y,width:slot().width,height:slot().height,
    borderWidth:focused()?3:0,borderColor:gText,
    alignItems:"center",justifyContent:"center",backgroundColor:playing()?"transparent":"#1D1D26"}}>
    {() => playing() ? null : gLine("Nothing playing",15)}
    {offerHit("uhf-picture-open",() => read().preview.open,() => "Back to the player",0,
      () => ({disabled:!read().preview.open,selected:false}))}
  </View>;
}
