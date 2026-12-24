// A finger that pans over a row does not choose it.
import type { GestureResponderEvent, PressEvent } from "nsh";
import type { Command } from "patina-sdk";

// Android still presses a row when the finger that went down on it panned
// within it. A touch that moved is no choice, until the next touch. A key's or
// a screen reader's press has no clicks and stays one.
export const panned = { x: 0, y: 0, moved: false };

export const panWatch = {
  onTouchStartCapture: (e: GestureResponderEvent) => {
    if (e.touches.length === 1) Object.assign(panned, { x: e.pageX, y: e.pageY, moved: false });
  },
  onTouchMoveCapture: (e: GestureResponderEvent) => {
    if (Math.hypot(e.pageX - panned.x, e.pageY - panned.y) > 10) panned.moved = true;
  },
};

export const unlessPanned = (run?: Command) => run && ((e: PressEvent) => {
  if (!panned.moved || !e.clickCount) run();
});
