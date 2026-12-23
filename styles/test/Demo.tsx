// Synthetic frame for rendering checks. Every number is an action "the host" issued.
import { mount, signal, Text, View } from "nsh";
import { render } from "./Plugin";
import type { SportsFrame, SportsItem } from "./native";
import { size } from "./size";
const { w, h, drawer } = size;
const item = (n: number, id: string, title: string, more: Partial<SportsItem> = {}): SportsItem => ({ sides: [], followed: false, feedCount: 0, startLabel: "", slotRow: 0, slotCol: 0, focusAction: n + 2, live: false,
  competition: "", phase: "", id, title, subtitle: "", score: "", active: false, isSwitch: false, checked: false, action: n, detailsAction: 0, ...more });
const games: [string, string, string, boolean, string][] = [["Northport vs Eastmoor", "Coastal League", "Live · 34′", true, "1–0"], ["Red Valley vs Holt", "Coastal League", "Live · Half-time", true, "2–2"],
  ["Mira Solano vs June Avery, singles semi-final on the second court", "Meridian Open", "Live · Set 2", true, ""], ["Harbour Street Sprint", "Apex Series", "Today 20:30", false, ""], ["Westbrook vs Tarn", "Coastal League", "Today 21:00", false, ""], ["Rivermen vs Stags", "Union Hoops", "Today 21:30", false, ""], ["Comets vs Foundry", "Union Hoops", "Today 22:00", false, ""], ["Sable vs Penrow", "Coastal League", "Tomorrow 19:45", false, ""]];
const theme = { columns: 1, matchday: true, timeline: false, board: "list", inset: 12, width: w, height: h, scale: 1, accent: "#9CCBEB", main: "#285575", window: "#141C21", panel: "#1C262D", alt: "#24313A", fontFamily: "" };
const tabs = ["Following", "Live", "Today", "Coastal League"].map((t, i) => item(200 + i * 10, "sports-group-" + i, t, { active: i === 2, detailsAction: i === 3 ? 239 : 0 }));
const frame = { surface: 0, mount: 1, version: 1, visible: true, agenda: false, title: "Sports", focusedTitle: games[0]![0], emptyMessage: "", fixtureStatus: "", watchState: "", scoresVisible: size.scores, back: 100, spotlight: theme,
  tabsFocused: drawer, cardsFocused: true, groups: tabs, controls: [item(300, "sports-control-search", "Search"), item(310, "sports-scores-toggle", "Scores", { isSwitch: true, checked: size.scores }), item(320, "sports-control-refresh", "Refresh")],
  events: games.map(([t, c, p, live, score], i) => item(400 + i * 10, "sports-event-0-" + i, t, { competition: c, phase: p, live, score, active: i === 0, followed: i === 0, feedCount: live ? 2 - (i % 3) : 0, detailsAction: 401 + i * 10 })),
  preview: { width: Math.round(w * 0.32), height: Math.round(w * 0.18) }, rail: { visible: drawer, expanded: drawer, width: 180, textSize: 16, rows: [{ action: 500, label: "Sports", selected: true, bottom: false }] } } as unknown as SportsFrame;
const sent = signal("");
const box = (t: string) => () => <View style={{ flex: 1, backgroundColor: "#0B1013", alignItems: "center", justifyContent: "center" }}><Text style={{ color: "#FFFFFF" }}>{t}</Text></View>;
mount(() => <View style={{ width: w, height: h + 20 }}>{render(frame, n => sent.set(sent() + n + " "), box("Host preview"), box("Host navigation"))}<Text testID="sent">{() => "sent " + sent()}</Text></View>);
