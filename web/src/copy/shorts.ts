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
};
