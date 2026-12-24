import { computed, effect, fontScale, Scroll, signal, Text, View, windowSize, type JSX } from "nsh";
import { createGuide, OfferButton, revealRow, type Command, type Control, type Guide } from "patina-sdk";

/** Afterlight answers one question: what follows the programme on each channel?
 * The current programme fades out in amber, the next one is the bright part.
 * It never tunes, times or dispatches anything by itself. */
export const api = 5;
/** Keep the host's picture behind the page and tune only on an explicit press. */
export const guideLayout = "backdrop";

export const views = {
  // Older API 5 hosts supply one immutable frame per render.
  guide(snapshot: Guide) {
    return mountedGuide(() => snapshot);
  },
};

type Row = Guide["rows"][number];
const SLOTS = 9;
const C = {
  night: "#0d0b1f", card: "#17142ff2", lit: "#2b2458f7", edge: "#3b3468",
  ember: "#ffb27a", emberSoft: "#dcb9a4", sky: "#f4f1ff", quiet: "#b9b2dc", focus: "#ffd9a8",
};

/** Only the difference between two offered offsets is used. They count from
 * the guide cursor, so alone they do not say how long from now anything is. */
export function handover(row?: Row): string {
  if (!row?.next.title) return "Next not listed";
  const end = row.endOffsetMinutes, start = row.next.startOffsetMinutes;
  if (!row.title || end === undefined || start === undefined) return "Then";
  const gap = Math.round(start - end);
  if (gap === 0) return "Straight after";
  return gap > 0 ? gap + " min gap" : "Times overlap";
}

export function mountedGuide(read: () => Guide) {
  const guide = createGuide(read);
  const size = signal(windowSize());
  const scale = computed(() => Math.max(1, fontScale()));
  // Large system text needs the compact arrangement sooner.
  const wide = computed(() => size().width / scale() >= 900 && size().height / scale() >= 480);
  // Too little height for a title row, a navigation row and a tall panel.
  const short = computed(() => size().height / scale() < 480);
  const list = signal({ width: 0, height: 0 });
  const rowHeight = computed(() => {
    const full = 104 * scale();
    return list().height > 0 ? Math.min(full, list().height) : full;
  });
  const titleLines = () => rowHeight() / scale() < 100 ? 1 : 2;

  const chosen = computed(() => {
    const f = read();
    const row = f.rows.find((r) => r.focused);
    // Offsets exist only on rows. Use them only if the row is the selected
    // programme, and never mix two channels in one panel.
    const same = !!row && (!f.channel || (row.channel === f.channel && row.title === f.title));
    return same
      ? { channel: row.channel, title: row.title, time: row.timeSpan, next: row.next, live: row.live, playing: !!row.playing, row }
      : { channel: f.channel, title: f.title, time: f.timeSpan, next: f.next, live: false, playing: false, row: undefined };
  });
  const join = () => {
    const c = chosen();
    return c.row ? handover(c.row) : c.next.title ? "Then" : "Next not listed";
  };

  function button(control: () => Control | undefined, id: string): () => JSX.Element {
    const shown = computed(() => !!control()?.run && !!control()?.label);
    return () => shown() ? action(() => control()?.label ?? "", () => control()?.run, id,
      () => !!control()?.focused, () => !!control()?.selected) : null;
  }
  function action(label: () => string, run: () => Command | undefined, id: string,
    focused = () => false, selected = () => false) {
    const reveal = revealRow(focused);
    effect(() => { size(); reveal.onLayout(); });
    return (
      <View ref={reveal.ref} onLayout={reveal.onLayout} style={{ height: 44 * scale(), flexShrink: 0 }}>
        <OfferButton label={label} command={() => read().covered ? undefined : run()} testID={id}>
          <View style={{
            flex: 1, justifyContent: "center", paddingHorizontal: 14, borderRadius: 22,
            borderWidth: focused() ? 3 : 1, borderColor: focused() ? C.focus : C.edge,
            backgroundColor: selected() || focused() ? C.lit : C.card,
          }}>
            <Text style={{ color: C.sky, fontSize: 15, numberOfLines: 1 }}>{label()}</Text>
          </View>
        </OfferButton>
      </View>
    );
  }

  function Position(props: { index: number }) {
    const slot = guide.row(props.index);
    const row = () => read().rows[props.index];
    const reveal = revealRow(slot.focused);
    // The viewport can shrink without moving this row.
    effect(() => { list(); reveal.onLayout(); });
    const hasMenu = computed(() => !!slot.menu());
    const label = () => {
      const r = row();
      if (!r) return "";
      return [r.channel, r.playing ? "playing" : "", r.title || "No current listing", r.timeSpan, handover(r),
        r.next.title, r.next.title ? r.next.timeSpan : ""].filter(Boolean).join(", ");
    };
    return (
      <View ref={reveal.ref} onLayout={reveal.onLayout} testID={"trial-row-" + props.index}
        style={{ height: rowHeight(), flexShrink: 0, flexDirection: "row", gap: 6 }}>
        <View style={{ flex: 1, minWidth: 0 }}>
          <OfferButton command={slot.select} label={label} testID={"trial-select-" + props.index}>
            <View style={{
              flex: 1, flexDirection: "row", alignItems: "center", gap: 12, overflow: "hidden",
              paddingHorizontal: 16, borderRadius: 14, borderWidth: 3,
              borderColor: slot.focused() ? C.focus : "transparent",
              backgroundColor: slot.focused() ? C.lit : C.card,
              backgroundImage: "linear-gradient(90deg, #a34f3a66 0%, #a34f3a00 48%)",
            }}>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={{ color: C.ember, fontSize: 15, lineHeight: 19, fontWeight: 700, numberOfLines: 1 }}>{slot.channel()}</Text>
                <Text style={{ color: C.emberSoft, fontSize: 17, lineHeight: 21, numberOfLines: titleLines() }}>{slot.title() || "No current listing"}</Text>
                <Text style={{ color: C.quiet, fontSize: 14, lineHeight: 18, numberOfLines: 1 }}>
                  {[slot.playing() ? "Playing" : "", row()?.timeSpan].filter(Boolean).join(" · ")}
                </Text>
              </View>
              {() => wide() ? (
                <View style={{ width: 124 * scale(), alignItems: "center", gap: 6 }}>
                  <View style={{ height: 2, width: "100%", backgroundColor: slot.nextTitle() ? C.ember : C.edge }} />
                  <Text testID={"trial-handover-" + props.index} style={{ color: C.sky, fontSize: 14, numberOfLines: 1 }}>{handover(row())}</Text>
                </View>
              ) : null}
              <View style={{ flex: 1.15, minWidth: 0 }}>
                <Text style={{ color: slot.nextTitle() ? C.sky : C.quiet, fontSize: 20, lineHeight: 25, fontWeight: 700, numberOfLines: titleLines() }}>
                  {slot.nextTitle() || "Nothing listed"}
                </Text>
                <Text style={{ color: C.quiet, fontSize: 14, lineHeight: 18, numberOfLines: 1 }}>
                  {slot.nextTitle() ? row()?.next.timeSpan ?? "" : ""}
                </Text>
              </View>
            </View>
          </OfferButton>
        </View>
        {() => hasMenu() ? (
          <View style={{ width: 52 }}>
            <OfferButton command={slot.menu} label={() => "Options for " + slot.channel()} testID={"trial-options-" + props.index}>
              <View style={{ flex: 1, alignItems: "center", justifyContent: "center", borderRadius: 14, backgroundColor: C.card }}>
                <Text style={{ color: C.sky, fontSize: 22 }}>⋯</Text>
              </View>
            </OfferButton>
          </View>
        ) : null}
      </View>
    );
  }

  function Selected() {
    return (
      <View testID="trial-focus" style={{
        width: wide() ? Math.min(380, size().width * 0.31) : "100%", flexShrink: 0, overflow: "hidden",
        paddingHorizontal: 22, paddingVertical: wide() ? 20 : short() ? 6 : 10, borderRadius: 18, backgroundColor: C.card,
        backgroundImage: "linear-gradient(180deg, #b0533c80 0%, #6a3a6e55 42%, #17142f00 60%)",
      }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
          <Text style={{ color: C.sky, fontSize: wide() ? 24 : 18, fontWeight: 700, flexShrink: 1, numberOfLines: wide() ? 2 : 1 }}>{chosen().channel}</Text>
          {() => short() ? <Text testID="trial-focus-handover" style={{ color: C.ember, fontSize: 15, fontWeight: 700, flexShrink: 0 }}>{join()}</Text> : null}
        </View>
        {() => wide() ? (
          <View style={{ marginTop: 10 }}>
            <Text style={{ color: C.ember, fontSize: 14, fontWeight: 700 }}>
              {chosen().playing ? "Playing" : chosen().live ? "On now" : "At the guide time"}
            </Text>
            <Text style={{ color: C.emberSoft, fontSize: 19, lineHeight: 24, numberOfLines: 2 }}>{chosen().title || "No current listing"}</Text>
            <Text style={{ color: C.quiet, fontSize: 15 }}>{chosen().time}</Text>
            <Text style={{ color: C.quiet, fontSize: 15, lineHeight: 20, marginTop: 6, numberOfLines: 3 }}>{read().description}</Text>
            <View style={{ height: 2, marginTop: 18, marginBottom: 12, backgroundColor: C.ember }} />
          </View>
        ) : null}
        {() => short() ? null : <Text testID="trial-focus-handover" style={{ color: C.ember, fontSize: 15, fontWeight: 700 }}>{join()}</Text>}
        <Text testID="trial-focus-next" style={{
          color: C.sky, fontSize: wide() ? 32 : 18, lineHeight: wide() ? 38 : 23, fontWeight: 700, numberOfLines: wide() ? 4 : 1,
        }}>{chosen().next.title || "Nothing listed"}</Text>
        {() => short() ? null : <Text style={{ color: C.quiet, fontSize: 16 }}>{chosen().next.title ? chosen().next.timeSpan : ""}</Text>}
      </View>
    );
  }

  const openRail = button(() => ({ label: "Navigation", run: read().openRail, focused: false, selected: false, destructive: false }), "trial-rail");
  const up = button(() => ({ label: "Earlier channels", run: read().rowsUp, focused: false, selected: false, destructive: false }), "trial-page-up");
  const down = button(() => ({ label: "More channels", run: read().rowsDown, focused: false, selected: false, destructive: false }), "trial-page-down");
  const groups = button(() => read().groups, "trial-groups");
  const now = button(() => read().now, "trial-now");
  const menu = button(() => read().menu, "trial-menu");
  const emptyAction = button(() => read().emptyAction, "trial-empty-action");
  const addPlaylist = button(() => read().addPlaylist, "trial-add-playlist");
  const places = computed(() => read().navigation?.length ?? 0);

  const placeButtons = () => Array.from({ length: places() }, (_, i) => {
    const place = () => read().navigation?.[i];
    return action(() => place()?.label ?? "", () => place()?.run, "trial-place-" + i,
      () => read().destinationFocus === i, () => !!place()?.selected);
  });

  function Page() {
    return (
      <View style={{ flex: 1, gap: short() ? 6 : 10 }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 12, flexShrink: 0, height: 44 * scale() }}>
          {() => short() ? null : <Text style={{ color: C.ember, fontSize: 24, fontWeight: 700, numberOfLines: 1, flexShrink: 0 }}>Afterlight</Text>}
          <Text style={{ color: C.sky, fontSize: 17, maxWidth: "30%", flexShrink: 0, numberOfLines: 1 }}>{guide.time()}</Text>
          <Scroll horizontal testID="trial-controls" style={{ flex: 1, minWidth: 0, height: 44 * scale() }}
            contentStyle={{ flexDirection: "row", gap: 8, flexGrow: 1, justifyContent: "flex-end" }}>
            {() => short() ? placeButtons() : null}
            {openRail}{up}{down}{groups}{now}{menu}
          </Scroll>
        </View>
        {() => places() && !short() ? (
          <Scroll horizontal style={{ flexGrow: 0, flexShrink: 0, height: 44 * scale() }} contentStyle={{ flexDirection: "row", gap: 8 }}>
            {placeButtons()}
          </Scroll>
        ) : null}
        {() => guide.count() ? (
          <View style={{ flex: 1, minHeight: 0, flexDirection: wide() ? "row" : "column", gap: short() ? 8 : 16 }}>
            <Selected />
            <Scroll testID="trial-list" onLayout={(e) => {
              const { width, height } = e.bounds.size;
              if (width !== list().width || height !== list().height) list.set({ width, height });
            }} style={{ flex: 1, minWidth: 0, minHeight: 0 }} contentStyle={{ gap: 8 }}>
              {Array.from({ length: SLOTS }, (_, index) => () => guide.row(index).visible() ? <Position index={index} /> : null)}
            </Scroll>
          </View>
        ) : (
          <Scroll testID="trial-empty" style={{ flex: 1, minHeight: 0 }}
            contentStyle={{ flexGrow: 1, alignItems: "center", justifyContent: "center", gap: 14 }}>
            <Text style={{ color: C.sky, fontSize: 24, textAlign: "center" }}>{read().emptyMessage || "No channels to show"}</Text>
            {emptyAction}{addPlaylist}
          </Scroll>
        )}
      </View>
    );
  }

  return (
    <View testID="trial-guide"
      onLayout={(e) => {
        const { width, height } = e.bounds.size;
        if (width !== size().width || height !== size().height) size.set({ width, height });
      }}
      style={{
        flex: 1, overflow: "hidden", paddingVertical: short() ? 8 : 20,
        paddingRight: wide() ? 32 : 12,
        paddingLeft: (wide() ? 32 : 12) + (read().columnsOpen ? Math.max(0, read().columnsWidth) : 0),
        // Leave the picture visible only when the host says there is one.
        backgroundColor: read().preview.playing ? C.night + "cc" : C.night,
      }}>
      {() => guide.covered() ? null : <Page />}
    </View>
  );
}
