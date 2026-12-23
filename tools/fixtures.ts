import type { Fact } from "./host.ts";

// Every name here is made up.
const game = (title: string, competition: string, startLabel: string, more: Partial<Fact> = {}): Fact =>
  ({ title, competition, startLabel, live: false, followed: false, feedCount: 0, ...more });
const live = (feedCount: number, followed = false) => ({ live: true, feedCount, followed });

const evening: Fact[] = [
  game("Northport United vs City", "Coastal League", "7:30 PM", live(2, true)),
  game("Red Valley vs Holt", "Coastal League", "7:45 PM", live(1)),
  game("Mira Solano vs June Avery", "Meridian Open", "8:00 PM", live(3)),
  game("Harbour Street Sprint", "Apex Series", "8:30 PM"),
  game("Westbrook vs Tarn", "Coastal League", "9:00 PM", { followed: true }),
  game("Rivermen vs Stags", "Union Hoops", "9:30 PM"),
  game("Comets vs Foundry", "Union Hoops", "10:00 PM"),
];

export const fixtures: Record<string, Fact[]> = {
  evening,
  empty: [],
  one: evening.slice(0, 1),
  // Long and awkward text, no start time, and a live game with no feed.
  awkward: [
    game("Saint Aurelia-on-the-Marsh Wanderers Reserves vs The Old Quarrymen's Athletic Association of Upper Fennimore", "International Invitational Under-21 Friendship Trophy, Second Qualifying Round", "11:30 PM", live(12, true)),
    game("Đorđević–Åström vs Nuñez/O'Hara", "", "", live(0)),
    game("مدينة الشمال ضد الوادي", "دوري الساحل", "8:15 PM", live(1)),
    game("北港队 vs 红谷队", "海岸联赛", "8:20 PM"),
    game("A vs B", "Cup", "12:00 AM"),
  ],
  many: Array.from({ length: 40 }, (_, i) => game(`Club ${i + 1} vs Club ${i + 41}`, "Union Cup, group " + "ABCDEFGH"[i % 8], `${1 + (i % 12)}:00 PM`, i % 3 ? {} : live(1 + (i % 4)))),
};

export const windows: Record<string, [number, number]> = { phone: [390, 780], small: [600, 960], tablet: [800, 1180], desktop: [1440, 860], tv: [1920, 1080] };
