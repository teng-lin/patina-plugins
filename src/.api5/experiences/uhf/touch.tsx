import { PanResponder, platform, cleanup, effect, signal, untracked, View, type GestureResponderEvent, type PressEvent, type WheelEvent } from "nsh";
import type { Command, Guide } from "patina-sdk";
import { mFill } from "./theme";
import { type LiveGuide, type GuideItem, middle } from "./data";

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

export const byTouch = () => platform.idiom === "phone" || platform.idiom === "pad";

export function createGlide(read: LiveGuide, axis: "x" | "y", pitch: () => number, halfHour?: () => number) {
  const along = signal(0);
  const drift = signal(0);
  const gliding = signal(false);
  let view = 0;
  let placed = false;
  let dragging: "rows" | "time" | "unset" | undefined;
  let from = { x: 0, y: 0 };
  let sent: Guide | undefined;
  let seen = untracked(read);
  let coast = 0;
  let movedAt = 0;
  // Past halfway, so what remains after a step cannot ask for the step back.
  const turn = () => (halfHour?.() ?? 0) * 0.6;
  const name = (row?: GuideItem) => row?.rowKey ?? row?.channel;
  const focusAt = (f: Guide) => f.rows.findIndex((row) => row.focused);
  const open = (f: Guide) => !f.covered && !f.columnsOpen && f.rows.length > 0 && !f.emptyMessage;

  // The window sits against an end of the list unless the focus is mid-window.
  function bound(f: Guide, want: number) {
    const most = Math.max(0, f.rows.length * pitch() - view);
    const at = focusAt(f);
    const low = at < middle(f) || !f.rowUp ? 0 : -view;
    const high = f.rows.length - 1 - at < middle(f) || !f.rowDown ? most : most + view;
    return Math.max(low, Math.min(high, want));
  }
  function reveal(f: Guide) {
    const at = focusAt(f);
    if (at < 0 || !view) return;
    const top = at * pitch();
    along.set(Math.max(0, Math.min(top, Math.max(along(), top + pitch() - view))));
  }
  function shifted(before: Guide, after: Guide) {
    for (let i = 0; i < before.rows.length; i++) {
      const j = after.rows.findIndex((row) => name(row) === name(before.rows[i]!));
      if (j >= 0) return j - i;
    }
  }
  function steer(f: Guide) {
    if (!open(f) || sent === f) return;
    if (turn() && Math.abs(drift()) >= turn()) {
      const run = drift() < 0 ? f.later : f.earlier;
      if (!run) return drift.set(0);
      sent = f;
      return run();
    }
    if (dragging !== "rows" && !gliding()) return;
    const at = focusAt(f);
    const centre = along() + Math.min(view, f.rows.length * pitch()) / 2;
    const steps = Math.max(0, Math.min(f.rows.length - 1, Math.floor(centre / pitch()))) - at;
    const run = steps > 0 ? f.rowDown : f.rowUp;
    if (at < 0 || !steps || !run) return;
    sent = f;
    if (f.wheelRows) f.wheelRows(steps);
    else run();
  }
  function stop() {
    if (coast) cancelAnimationFrame(coast);
    coast = 0;
    if (gliding()) gliding.set(false);
  }
  function release(speed = 0) {
    const rows = dragging === "rows";
    dragging = undefined;
    if (Math.abs(drift()) < turn() || !turn()) drift.set(0);
    if (!rows || Math.abs(speed) < 80) return;
    let last = 0;
    gliding.set(true);
    const step = (now: number) => {
      const elapsed = last ? Math.min(0.05, (now - last) / 1000) : 1 / 60;
      last = now;
      const f = read();
      const want = bound(f, along() - speed * elapsed);
      speed *= Math.exp(-3 * elapsed);
      if (!open(f) || want === along() || Math.abs(speed) < 40) return stop();
      along.set(want);
      steer(f);
      coast = requestAnimationFrame(step);
    };
    coast = requestAnimationFrame(step);
  }
  effect(() => {
    const f = read();
    untracked(() => {
      const before = seen;
      if (f === before) return;
      seen = f;
      const moved = shifted(before, f);
      if (!open(f)) { stop(); dragging = undefined; drift.set(0); return; }
      if (moved === undefined) { stop(); along.set(0); reveal(f); }
      else along.set(bound(f, along() + moved * pitch()));
      if (sent === before && drift() && f.time !== before.time)
        drift.set(drift() + (drift() < 0 ? 1 : -1) * (halfHour?.() ?? 0));
      // Another control or a screen reader moved the focus: show where it went.
      if (sent !== before && !dragging && !gliding() && name(before.rows[focusAt(before)]) !== name(f.rows[focusAt(f)])) {
        along.set(Math.max(0, Math.min(along(), f.rows.length * pitch() - view)));
        reveal(f);
      }
      if (f.keys && !dragging) { stop(); drift.set(0); reveal(f); return; }
      if (!dragging && Math.abs(drift()) < turn()) drift.set(0);
      steer(f);
    });
  });
  cleanup(stop);
  const pan = PanResponder.create({
    onPanResponderGrant: () => { stop(); sent = undefined; dragging = axis === "x" ? "rows" : "unset"; from = { x: 0, y: 0 }; },
    onPanResponderMove: (e, g) => {
      const f = read();
      movedAt = e.nativeEvent.timestamp;
      if (!dragging || !open(f)) return;
      if (!g.dx && !g.dy) return;
      if (dragging === "unset") dragging = halfHour && Math.abs(g.dx) > Math.abs(g.dy) ? "time" : "rows";
      const x = g.dx - from.x, y = g.dy - from.y;
      from = { x: g.dx, y: g.dy };
      if (dragging === "time") drift.set(drift() + x);
      else along.set(bound(f, along() - (axis === "x" ? x : y)));
      steer(f);
    },
    // The speed is that of the last move. A finger that rested first throws nothing.
    onPanResponderRelease: (e, g) =>
      release(e.nativeEvent.timestamp - movedAt > 80 ? 0 : axis === "x" ? g.vx : g.vy),
    onPanResponderTerminate: () => release(),
  });
  return {
    along, drift, gliding, stop, pan: pan.panHandlers,
    measure(size: number) {
      view = size;
      const f = untracked(read);
      untracked(() => { if (placed) along.set(bound(f, along())); else reveal(f); });
      placed = true;
    },
  };
}

export type Glide = ReturnType<typeof createGlide>;

// A finger landing on moving rows stops them. It must not also press one.
export function glideStopper(glide: Glide) {
  return () => glide.gliding() ? <View accessible={false} onTouchStart={glide.stop} onPress={() => {}} style={mFill} /> : null;
}

// Beside the cards a sideways wheel looks along the shelf. Up and down still
// scroll the page, because a listener around a Scroll only observes.
export function shelfWheel(read: LiveGuide) {
  let carry = 0;
  let last = 0;
  return (e: WheelEvent) => {
    const { x, y } = e.delta;
    const f = read();
    if (e.modifiers.control || e.modifiers.platform || !(e.modifiers.shift || Math.abs(x) > Math.abs(y))) return;
    const distance = Math.abs(x) >= Math.abs(y) ? x : y;
    if (!Number.isFinite(distance) || f.covered || f.columnsOpen) return;
    const now = Date.now();
    if (now - last > 220 || carry * distance < 0) carry = 0;
    last = now;
    const total = carry + distance / (e.deltaMode === "lines" ? 1 : 60);
    const steps = Math.max(-9, Math.min(9, Math.trunc(total)));
    carry = total - Math.trunc(total);
    const run = steps > 0 ? f.rowDown : f.rowUp;
    if (!steps || !run) return;
    if (f.wheelRows) f.wheelRows(steps);
    else run();
  };
}
