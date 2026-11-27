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
};
