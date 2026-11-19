// V6.3's cuts, in words (v6.3implementation §13), kept out of messages.ts,
// which is near its line limit; messages.ts holds them as `messages.cuts`, as
// it holds copy/plan.ts. Drafts the founder approves at checkpoint 3: the
// "What we changed" line (P236) and the cuts list's words (P237).

/** Seconds with one decimal, as the cuts' lines show a length. */
function seconds(ms: number): string {
  return (ms / 1000).toFixed(1);
}

/** What each kind of cut is called in its row. */
const kind = {
  gap: "Pause shortened",
  lead: "Silence at the start",
  trail: "Silence at the end",
  words: "Filler word",
} as const;

export const cutsCopy = {
  /** The tab and the list's title. */
  title: "Cuts",
  /** Under the title: the time the cuts removed and how many there are. */
  total: (removedMs: number, count: number): string =>
    `−${seconds(removedMs)} s · ${String(count)} ${count === 1 ? "cut" : "cuts"}`,
  kind,
  /** A row's length: what the cut removes. */
  removed: (ms: number): string => `−${seconds(ms)} s`,
  /** A cut row's button; the row's kind names the group it is in. */
  restore: "Keep this",
  /** A kept (restored) row's button. */
  remove: "Cut this",
  /** A kept row says so. */
  kept: "Kept",
  fillers: "Remove filler words",
  fillersHelp: "Takes out “um”, “uh” and false starts. You can keep any of them.",
  empty: "Nothing to cut. Your pauses are already tight.",
  /**
   * "What we changed" when the map removed time (`ChangeSummary.time_removed > 0`):
   * the pauses shortened, then the time removed.
   */
  summary: (pauses: number, removedMs: number): string => {
    const removed = `${seconds(removedMs)} s removed`;
    if (pauses === 0) {
      return removed;
    }
    return `Shortened ${String(pauses)} ${pauses === 1 ? "pause" : "pauses"}, ${removed}`;
  },
} as const;
