import { Scroll, Text, View, windowSize, type ViewRef } from "nsh";
import type { Command, Control, Recordings } from "patina-sdk";
import { backLeft, backTop } from "./theme";
import { backChevron } from "./controls";

export const rColors = {
  bg: "#000000",
  surface: "#161618",
  card: "#1C1C1E",
  cardFocused: "#FFFFFF",
  cardFocusedText: "#000000",
  cardFocusedSub: "#3A3A3C",
  border: "#2C2C2E",
  borderSubtle: "#1F1F22",
  pillResting: "#2C2C2E",
  pillActive: "#FFFFFF",
  pillActiveInk: "#000000",
  danger: "#D9303E",
  dangerFocused: "#FF453A",
  text: "#FFFFFF",
  secondary: "#A1A1AA",
  muted: "#71717A",
  errorBg: "#2C1215",
  errorBorder: "#8F242F",
  errorText: "#FF9AA2",
  noticeBg: "#161618",
  noticeAccent: "#FFFFFF",
} as const;

export const rJewels = [
  "#1B7F6E",
  "#2B63D9",
  "#D96B27",
  "#26A65B",
  "#8A4FD3",
  "#C83E4D",
] as const;

export type rButtonProps = {
  id: string;
  label: string;
  accessibleName?: string;
  run?: Command;
  focused?: boolean;
  selected?: boolean;
  destructive?: boolean;
  compact?: boolean;
  onLight?: boolean;
};

export function rAfterLayout(focused?: boolean) {
  let node: ViewRef | null = null;
  return {
    ref: focused
      ? (current: ViewRef | null) => {
          node = current;
        }
      : undefined,
    onLayout: focused
      ? () => {
          node?.reveal({ vertical: "nearest", animated: false });
          node = null;
        }
      : undefined,
  };
}

export function rInitials(source: string): string {
  const words = source
    .replace(/[^A-Za-z0-9\s]/g, " ")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (words.length >= 2) {
    return (words[0][0] + words[1][0]).toUpperCase();
  }
  if (words.length === 1) {
    return words[0].slice(0, 3).toUpperCase();
  }
  return "TV";
}

export function rJewelColor(seed: string): string {
  let hash = 0;
  for (let i = 0; i < seed.length; i += 1) {
    hash = (hash * 31 + seed.charCodeAt(i)) >>> 0;
  }
  return rJewels[hash % rJewels.length];
}

export function rStatusTone(
  kind: string,
  playing: boolean,
  busy: boolean,
  onLight: boolean,
): { bg: string; ink: string; dot: string } {
  if (playing) {
    return onLight
      ? { bg: "#E6F4F1", ink: "#0F5E50", dot: "#16A34A" }
      : { bg: "#132E27", ink: "#5EEAD4", dot: "#34D399" };
  }
  if (busy) {
    return onLight
      ? { bg: "#FEF3C7", ink: "#92400E", dot: "#D97706" }
      : { bg: "#2E220D", ink: "#FCD34D", dot: "#FBBF24" };
  }
  const k = kind.toLowerCase();
  if (k.includes("record") || k.includes("active") || k.includes("live")) {
    return onLight
      ? { bg: "#FEE2E2", ink: "#991B1B", dot: "#DC2626" }
      : { bg: "#331419", ink: "#FDA4AF", dot: "#FF453A" };
  }
  if (k.includes("fail") || k.includes("error")) {
    return onLight
      ? { bg: "#FEE2E2", ink: "#991B1B", dot: "#DC2626" }
      : { bg: "#331419", ink: "#FCA5A5", dot: "#FF453A" };
  }
  if (k.includes("complete") || k.includes("ready") || k.includes("done")) {
    return onLight
      ? { bg: "#DCFCE7", ink: "#166534", dot: "#16A34A" }
      : { bg: "#122B22", ink: "#86EFAC", dot: "#34D399" };
  }
  return onLight
    ? { bg: "#E4E4E7", ink: "#27272A", dot: "" }
    : { bg: "#27272A", ink: "#D4D4D8", dot: "" };
}

export function rFormatMeta(
  durationSecs: number,
  capturedMib?: number | null,
): string {
  const parts: string[] = [];
  if (durationSecs > 0) {
    const mins = Math.max(1, Math.round(durationSecs / 60));
    parts.push(
      mins >= 60 ? `${Math.floor(mins / 60)}h ${mins % 60}m` : `${mins}m`,
    );
  }
  if (typeof capturedMib === "number" && capturedMib > 0) {
    parts.push(
      capturedMib >= 1024
        ? `${(capturedMib / 1024).toFixed(1)} GB`
        : `${Math.round(capturedMib)} MB`,
    );
  }
  return parts.join(" · ");
}

export function rPill({
  id,
  label,
  accessibleName,
  run,
  focused,
  selected,
  destructive,
  compact,
  onLight,
}: rButtonProps) {
  if (!run && !label) return null;
  const reveal = rAfterLayout(focused);
  const active = Boolean(focused);
  const bg = destructive
    ? focused
      ? rColors.dangerFocused
      : rColors.danger
    : active
      ? rColors.pillActive
      : onLight
        ? "#E5E5EA"
        : selected
          ? "#57575E"
          : rColors.pillResting;
  const ink = destructive
    ? "#FFFFFF"
    : active
      ? rColors.pillActiveInk
      : onLight
        ? run
          ? "#000000"
          : "#71717A"
        : run
          ? rColors.text
          : rColors.muted;
  const borderColor = destructive
    ? focused
      ? "#FFFFFF"
      : rColors.danger
    : active
      ? rColors.pillActive
      : onLight
        ? "#D1D1D6"
        : rColors.border;

  return (
    <View
      testID={id}
      accessible
      role="button"
      accessibilityLabel={accessibleName ?? label}
      accessibilityState={{ disabled: !run, selected: !!selected }}
      onPress={run}
      hoverStyle={run ? { opacity: 0.84 } : undefined}
      ref={reveal.ref}
      onLayout={reveal.onLayout}
      style={{
        minHeight: compact ? 44 : 46,
        minWidth: 44,
        maxWidth: "100%",
        flexShrink: 0,
        paddingHorizontal: compact ? 10 : 18,
        paddingVertical: compact ? 6 : 9,
        borderWidth: 2,
        borderRadius: 999,
        borderColor,
        backgroundColor: bg,
        justifyContent: "center",
        alignItems: "center",
      }}
    >
      <Text
        style={{
          color: ink,
          fontSize: compact ? 14 : 16,
          fontWeight: active || selected || destructive ? "700" : "600",
          numberOfLines: 1,
          textOverflow: "ellipsis",
        }}
      >
        {destructive ? "! " + label : label}
      </Text>
    </View>
  );
}

export function rControl(id: string, control?: Control, fallback?: string) {
  if (!control) return null;
  return rPill({
    id,
    label: control.label || (control.run ? fallback || "Action" : ""),
    run: control.run,
    focused: control.focused,
    selected: control.selected,
    destructive: control.destructive,
  });
}

export function renderRecordings(f: Recordings) {
  const id = "uhf-recordings";
  // The guide imports windowSize for the composed module.
  const { width, height } = windowSize();
  const compact = width < 720;
  const gutter = compact ? 12 : 28;
  const panel =
    f.focusedTitle || f.focusedStatus || f.actions.length ? (
      <View
        style={{
          backgroundColor: rColors.card,
          borderWidth: 1,
          borderColor: rColors.border,
          borderRadius: 20,
          padding: compact ? 12 : 20,
          gap: 14,
        }}
      >
        {f.focusedTitle || f.focusedStatus ? (
          <View style={{ gap: 4 }}>
            {f.focusedTitle ? (
              <Text
                accessible
                role="header"
                style={{
                  color: rColors.text,
                  fontSize: compact ? 19 : 24,
                  fontWeight: "800",
                  numberOfLines: 2,
                }}
              >
                {f.focusedTitle}
              </Text>
            ) : null}
            {f.focusedStatus ? (
              <Text style={{ color: rColors.secondary, fontSize: 15 }}>
                {f.focusedStatus}
              </Text>
            ) : null}
          </View>
        ) : null}
        {f.actions.length ? (
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10 }}>
            {f.actions.map((action, index) =>
              rControl(id + "-action-" + index, action),
            )}
          </View>
        ) : null}
      </View>
    ) : null;
  const sidePanel = !!panel && width >= 1080;
  const inlineIndex =
    panel && !sidePanel
      ? f.items.findIndex(
          (item) =>
            item.focused && (!f.focusedTitle || item.title === f.focusedTitle),
        )
      : -1;
  const range = f.items.length
    ? `${f.offset + 1}–${f.offset + f.items.length}`
    : "";
  const countSummary = [
    range && f.total > 0 ? `${range} of ${f.total}` : range,
    f.active ? `${f.active} recording` : "",
  ]
    .filter(Boolean)
    .join(" · ");

  return (
    <View
      testID={"uhf-" + f.kind}
      style={{ height, flexShrink: 0, backgroundColor: rColors.bg }}
    >
      <View
        style={{
          flexDirection: "row",
          flexWrap: "wrap",
          alignItems: "flex-start",
          paddingLeft: backLeft,
          paddingRight: gutter,
          paddingTop: backTop,
          paddingBottom: compact || height < 540 ? 6 : 16,
          gap: compact ? 6 : 16,
          borderBottomWidth: 1,
          borderColor: rColors.borderSubtle,
          backgroundColor: rColors.bg,
        }}
      >
        {backChevron(id + "-close", f.close.run)}
        <View
          style={{
            flexGrow: 1,
            flexBasis: compact ? 120 : 200,
            minWidth: 0,
            gap: 3,
          }}
        >
          <Text
            accessible
            role="header"
            style={{
              color: rColors.text,
              fontSize: compact ? 23 : 34,
              fontWeight: "800",
              numberOfLines: 1,
            }}
          >
            {f.title || "Recordings"}
          </Text>
          {countSummary ? (
            <Text
              style={{
                color: rColors.secondary,
                fontSize: 15,
                fontWeight: "500",
                numberOfLines: 1,
              }}
            >
              {countSummary}
            </Text>
          ) : null}
        </View>
        {f.previousPage || f.nextPage || f.returnToPlayer ? (
          <View
            style={{
              width: compact ? "100%" : undefined,
              maxWidth: "100%",
              flexDirection: "row",
              flexWrap: "wrap",
              alignItems: "center",
              gap: 8,
            }}
          >
            {f.previousPage
              ? rPill({
                  id: id + "-previous",
                  label: "‹ Previous",
                  run: f.previousPage,
                  compact: true,
                })
              : null}
            {f.nextPage
              ? rPill({
                  id: id + "-next",
                  label: "Next ›",
                  run: f.nextPage,
                  compact: true,
                })
              : null}
            {rControl(id + "-return", f.returnToPlayer, "Return to player")}
          </View>
        ) : null}
      </View>

      <View style={{ flex: 1, minHeight: 0, flexDirection: "row" }}>
        <Scroll
          style={{ flex: 1, minWidth: 0, minHeight: 0 }}
          contentStyle={{
            paddingHorizontal: gutter,
            paddingVertical: compact ? 10 : 20,
            gap: 16,
          }}
        >
          {f.error ? (
            <View
              style={{
                backgroundColor: rColors.errorBg,
                borderWidth: 1,
                borderColor: rColors.errorBorder,
                borderRadius: 16,
                paddingHorizontal: 18,
                paddingVertical: 14,
              }}
            >
              <Text
                style={{
                  color: rColors.errorText,
                  fontSize: 15,
                  fontWeight: "600",
                }}
              >
                {f.error}
              </Text>
            </View>
          ) : null}

          {f.status || f.requirements ? (
            <View
              style={{
                backgroundColor: rColors.surface,
                borderWidth: 1,
                borderColor: rColors.borderSubtle,
                borderRadius: 16,
                paddingHorizontal: 18,
                paddingVertical: 14,
                gap: 4,
              }}
            >
              {f.status ? (
                <Text
                  style={{
                    color: rColors.text,
                    fontSize: 15,
                    fontWeight: "600",
                  }}
                >
                  {f.status}
                </Text>
              ) : null}
              {f.requirements ? (
                <Text style={{ color: rColors.secondary, fontSize: 14 }}>
                  {f.requirements}
                </Text>
              ) : null}
            </View>
          ) : null}

          {f.notice ? (
            <View
              style={{
                flexDirection: "row",
                gap: 14,
                backgroundColor: rColors.noticeBg,
                borderWidth: 1,
                borderColor: rColors.border,
                borderRadius: 18,
                padding: 18,
              }}
            >
              <View
                style={{
                  width: 4,
                  borderRadius: 999,
                  backgroundColor: rColors.noticeAccent,
                }}
              />
              <View style={{ flex: 1, minWidth: 0, gap: 6 }}>
                <Text
                  accessible
                  role="header"
                  style={{
                    color: rColors.text,
                    fontSize: 20,
                    fontWeight: "700",
                  }}
                >
                  {f.notice.title}
                </Text>
                {f.notice.description ? (
                  <Text style={{ color: rColors.secondary, fontSize: 15 }}>
                    {f.notice.description}
                  </Text>
                ) : null}
                {f.notice.lines.map((line) =>
                  line ? (
                    <Text style={{ color: rColors.text, fontSize: 14 }}>
                      {line}
                    </Text>
                  ) : null,
                )}
              </View>
            </View>
          ) : null}

          {!sidePanel && inlineIndex < 0 ? panel : null}

          <View style={{ gap: 10 }}>
            {f.items.map((item, index) => {
              const context = [
                item.statusLabel,
                item.channelName,
                item.dateLabel,
                item.timeSpan,
              ]
                .filter(Boolean)
                .join(" · ");
              const techMeta = rFormatMeta(item.durationSecs, item.capturedMib);
              const subtitle = [
                item.channelName,
                item.dateLabel,
                item.timeSpan,
                techMeta,
              ]
                .filter(Boolean)
                .join(" · ");
              const itemId = id + "-" + index;
              const reveal = rAfterLayout(item.focused);
              const tileBg = rJewelColor(item.channelName || item.title);
              const initials = rInitials(item.channelName || item.title);
              const tone = rStatusTone(
                item.statusKind,
                item.playing,
                item.busy,
                item.focused,
              );

              const inline = index === inlineIndex;
              const row = (
                <View
                  ref={inline ? undefined : reveal.ref}
                  onLayout={inline ? undefined : reveal.onLayout}
                  style={{
                    flexDirection: "row",
                    alignItems: "center",
                    gap: compact ? 6 : 14,
                    paddingHorizontal: compact ? 8 : 14,
                    paddingVertical: 12,
                    borderRadius: 16,
                    borderWidth: 2,
                    borderColor: item.focused
                      ? rColors.cardFocused
                      : rColors.borderSubtle,
                    backgroundColor: item.focused
                      ? rColors.cardFocused
                      : rColors.card,
                  }}
                >
                  <View
                    testID={itemId}
                    accessible
                    role={item.select ? "button" : undefined}
                    accessibilityLabel={
                      context ? item.title + ", " + context : item.title
                    }
                    onPress={item.select}
                    hoverStyle={item.select ? { opacity: 0.84 } : undefined}
                    style={{
                      flex: 1,
                      minWidth: 0,
                      minHeight: 56,
                      flexDirection: "row",
                      alignItems: "center",
                      gap: compact ? 8 : 16,
                    }}
                  >
                    <View
                      style={{
                        width: compact ? 42 : 64,
                        height: 46,
                        borderRadius: 11,
                        backgroundColor: tileBg,
                        justifyContent: "center",
                        alignItems: "center",
                        flexShrink: 0,
                      }}
                    >
                      <Text
                        style={{
                          color: "#FFFFFF",
                          fontSize: 16,
                          fontWeight: "800",
                          numberOfLines: 1,
                        }}
                      >
                        {initials}
                      </Text>
                    </View>

                    <View style={{ flex: 1, minWidth: 0, gap: 4 }}>
                      <View
                        style={{
                          flexDirection: compact ? "column" : "row",
                          alignItems: compact ? "flex-start" : "center",
                          gap: compact ? 4 : 10,
                        }}
                      >
                        <Text
                          style={{
                            flex: compact ? undefined : 1,
                            minWidth: 0,
                            maxWidth: "100%",
                            color: item.focused
                              ? rColors.cardFocusedText
                              : rColors.text,
                            fontSize: compact ? 17 : 19,
                            fontWeight: "700",
                            numberOfLines: compact ? 2 : 1,
                            textOverflow: "ellipsis",
                          }}
                        >
                          {item.title}
                        </Text>
                        {item.statusLabel ? (
                          <View
                            style={{
                              flexDirection: "row",
                              alignItems: "center",
                              gap: 6,
                              paddingHorizontal: 11,
                              paddingVertical: 4,
                              borderRadius: 999,
                              backgroundColor: tone.bg,
                              maxWidth: compact ? "100%" : "48%",
                              flexShrink: 0,
                            }}
                          >
                            {tone.dot ? (
                              <View
                                style={{
                                  width: 7,
                                  height: 7,
                                  borderRadius: 999,
                                  backgroundColor: tone.dot,
                                }}
                              />
                            ) : null}
                            <Text
                              style={{
                                color: tone.ink,
                                flexShrink: 1,
                                textOverflow: "ellipsis",
                                fontSize: 12,
                                fontWeight: "700",
                                numberOfLines: 1,
                              }}
                            >
                              {item.statusLabel}
                            </Text>
                          </View>
                        ) : null}
                      </View>
                      {subtitle ? (
                        <Text
                          style={{
                            color: item.focused
                              ? rColors.cardFocusedSub
                              : rColors.secondary,
                            fontSize: 14,
                            fontWeight: "500",
                            numberOfLines: 1,
                          }}
                        >
                          {subtitle}
                        </Text>
                      ) : null}
                      {item.reason ? (
                        <Text
                          style={{
                            color: item.focused
                              ? rColors.cardFocusedSub
                              : rColors.muted,
                            fontSize: 13,
                            numberOfLines: 1,
                          }}
                        >
                          {item.reason}
                        </Text>
                      ) : null}
                    </View>
                  </View>

                  {item.options
                    ? rPill({
                        id: itemId + "-options",
                        label: compact ? "•••" : "Options",
                        accessibleName: "Options for " + item.title,
                        run: item.options,
                        compact: true,
                        onLight: item.focused,
                      })
                    : null}
                </View>
              );
              return inline ? (
                <View
                  ref={reveal.ref}
                  onLayout={reveal.onLayout}
                  style={{ gap: 6 }}
                >
                  {row}
                  {panel}
                </View>
              ) : (
                row
              );
            })}
          </View>

          {!f.items.length ? (
            <View
              style={{
                backgroundColor: rColors.surface,
                borderWidth: 1,
                borderColor: rColors.borderSubtle,
                borderRadius: 20,
                padding: 36,
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <Text
                style={{
                  color: rColors.secondary,
                  fontSize: 17,
                  fontWeight: "500",
                }}
              >
                {f.emptyMessage || "No recordings in this view"}
              </Text>
            </View>
          ) : null}
        </Scroll>
        {sidePanel ? (
          <Scroll
            style={{ width: 340, flexShrink: 0, minHeight: 0 }}
            contentStyle={{ paddingVertical: 20, paddingRight: gutter }}
          >
            {panel}
          </Scroll>
        ) : null}
      </View>
    </View>
  );
}
