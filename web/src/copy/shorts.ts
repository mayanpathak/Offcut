// V6.4: the words of the list of shorts (v6.4implementation §13: drafts the
// founder approves at CP 3). Each later prompt adds the keys it shows.

/** "26 Nov": the day a source was made, as the replace line says it. */
function day(at: number): string {
  return new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short" }).format(new Date(at));
}

export const shortsCopy = {
  /** At the gate, above Start, when a new video would replace the shorts on this device (D-581, F-11). */
  replace: (count: number, since: number): string => `This replaces your ${String(count)} shorts from ${day(since)}.`,
  /** No short came out of the directing stage (P258). */
  empty: "No short could be made from this video. Try a video with more speech.",
  // P263 (§13, CP 3): the list and its cards.
  title: "Your shorts",
  /** Above the list once every short is prepared: the shorts not deleted. */
  count: (count: number): string => (count === 1 ? "1 short from your video" : `${String(count)} shorts from your video`),
  card: {
    /** The short's length, to the second. */
    length: (seconds: number): string => `${String(seconds)} s`,
    parts: (n: number): string => (n === 1 ? "1 part" : `${String(n)} parts`),
    /** The rules' pick (D-595): the AI switch was off, or the Director did not answer. */
    rules: "Picked without AI",
    open: "Open",
    keep: "Keep",
    delete: "Delete",
    restore: "Restore",
    preparing: "Preparing…",
    failed: "This short could not be prepared.",
    retry: "Try again",
  },
  /** The editor's way back to the list, while a short of it is open (§12). */
  back: "Back to all shorts",
  /** F-5 A: the queue waits while a short is open. */
  paused: "Preparing the rest when you go back to all shorts.",
  // P264 (§13, CP 3 parts; the founder's B6 Q10: at the top of the Cuts tab).
  parts: {
    title: "Parts",
    remove: "Remove part",
    restore: "Restore part",
    /** Why the last part kept cannot be removed. */
    last: "A short keeps at least one part.",
    /** What each part does in the short (`PartRole`). */
    role: {
      whole: "Whole video",
      hook: "Hook",
      setup: "Setup",
      body: "Body",
      payoff: "Payoff",
      cta: "Call to action",
    },
    /** A row: the part's role and its length, to the second. */
    label: (role: string, seconds: number): string => `${role} · ${String(seconds)} s`,
    /** A removed part's row says so, in the place of its length. */
    removed: "Removed",
    /** Under the title: how many parts play of how many. */
    playing: (kept: number, total: number): string => `${String(kept)} of ${String(total)} playing`,
    /**
     * "What we changed" when parts were removed (§12): the parts, the pauses
     * shortened, then all the time removed (the map's, parts included).
     */
    changed: (parts: number, pauses: number, removedMs: number): string => {
      const what = `Removed ${String(parts)} ${parts === 1 ? "part" : "parts"}`;
      const shortened = pauses === 0 ? "" : `, shortened ${String(pauses)} ${pauses === 1 ? "pause" : "pauses"}`;
      return `${what}${shortened}: ${(removedMs / 1000).toFixed(1)} s in all`;
    },
  },
};
