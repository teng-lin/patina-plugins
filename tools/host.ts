// What the host does around a plugin, copied closely enough to test one offline.
// Shared by the command line, the headless tests and the preview.

export type Cell = readonly [row: number, col: number];
export type Arrow = "Up" | "Down" | "Left" | "Right";
export type Plan = { base: "list" } | { base: "cards" } | { base: "rows"; rows: number[][] };

/** Reads a manifest geometry. Only the exact written form counts: no spaces, no repairs. */
export function parseGeometry(text: unknown): Plan {
  if (text === "list" || text === "cards") return { base: text };
  if (typeof text !== "string" || !text.startsWith("rows:")) throw new Error('geometry must be "list", "cards" or a pattern such as "rows:0|0,2|0,1,2"');
  const parts = text.slice(5).split("|");
  if (parts.length > 8) throw new Error("a pattern can have at most 8 rows");
  const rows = parts.map((part, i) => {
    if (!/^[0-7](,[0-7])*$/.test(part)) throw new Error(`pattern row ${i + 1} must be columns 0 to 7 separated by commas, without spaces`);
    const cols = part.split(",").map(Number);
    if (cols.some((col, n) => n > 0 && col <= cols[n - 1]!)) throw new Error(`pattern row ${i + 1} must list its columns from left to right, each once`);
    return cols;
  });
  if (!rows.some(row => row[0] === 0)) throw new Error("at least one pattern row must start at column 0");
  return { base: "rows", rows };
}

export function columnsFor(plan: Plan, width: number): number {
  if (plan.base === "list") return 1;
  if (plan.base === "cards") return 1 + [620, 1030].filter(from => width >= from).length;
  return width < 600 ? 1 : 1 + Math.max(...plan.rows.flat());
}

/** Each game's place, in the games' order. A pattern repeats until the games run out. In one column it is a plain list. */
export function cellsFor(plan: Plan, count: number, columns: number): Cell[] {
  const cells: Cell[] = [];
  for (let row = 0; cells.length < count; row++) {
    const cols = plan.base === "rows" && columns > 1 ? plan.rows[row % plan.rows.length]! : Array.from({ length: columns }, (_, col) => col);
    for (const col of cols) if (cells.length < count) cells.push([row, col]);
  }
  return cells;
}

/** The game an arrow leads to: the closest row, then the closest column, then the first. undefined leaves the games or stays put. */
export function step(cells: readonly Cell[], current: number, arrow: Arrow): number | undefined {
  const [row, col] = cells[current]!;
  let best: number | undefined, bestRow = 0, bestCol = 0;
  cells.forEach(([y, x], i) => {
    if (!(arrow === "Up" ? y < row : arrow === "Down" ? y > row : y === row && (arrow === "Left" ? x < col : x > col))) return;
    const dy = Math.abs(y - row), dx = Math.abs(x - col);
    if (best === undefined || dy < bestRow || (dy === bestRow && dx < bestCol)) [best, bestRow, bestCol] = [i, dy, dx];
  });
  return best;
}

export type Fact = { title: string; competition: string; live: boolean; followed: boolean; feedCount: number; startLabel: string };

export function screenFor(plan: Plan, facts: readonly Fact[], active: number, width: number, height: number, call: (what: string) => void) {
  const columns = columnsFor(plan, width);
  const cells = cellsFor(plan, facts.length, columns);
  return Object.freeze({
    games: Object.freeze(facts.map((fact, i) => Object.freeze({
      ...fact, id: "sports-event-0-" + i, active: i === active, slotRow: cells[i]![0], slotCol: cells[i]![1],
      watch: () => call("watch " + i), details: () => call("details " + i),
    }))),
    width, height, columns, accent: "#9ccbeb", main: "#285575", background: "#141c21", panel: "#1c262d", back: () => call("back"),
  });
}
