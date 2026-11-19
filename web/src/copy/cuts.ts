// V6.3's cuts, in words (v6.3implementation §13), kept out of messages.ts,
// which is near its line limit; messages.ts holds them as `messages.cuts`, as
// it holds copy/plan.ts. Drafts the founder approves
// at checkpoint 3. P236 adds the "What we changed" line; the cuts list's
// words come with it (P237).

/** Seconds with one decimal, as the cuts' lines show a length. */
function seconds(ms: number): string {
  return (ms / 1000).toFixed(1);
}

export const cutsCopy = {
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
