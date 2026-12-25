// V6.9 (v6.9implementation §12 "The list of shorts", D-930, D-939, P441): what
// the list says after a request, from the note's numbers. Pure, and without
// words: each line is a key with its numbers, and the component words it from
// `copy/control.ts`. Honest by construction: it says what came back, how many
// were left out and why, or why the AI was not asked. Reached only with
// `shorts_control` on.

import type { AskNote } from "../state/more-store";

/** One line of the note: a key for the words, with the numbers they hold. */
export type NoteLine =
  | { key: "fewer"; asked: number; got: number; topic: string | null }
  | { key: "none"; topic: string | null }
  | { key: "left_length"; count: number }
  | { key: "left_have"; count: number }
  | { key: "picking" }
  /** P444: the rules' batch found nothing the list does not have. */
  | { key: "have" }
  | { key: "unreachable" }
  | { key: "too_large" }
  | { key: "limit" }
  | { key: "off" }
  | { key: "signed_out" }
  | { key: "offline" };


/**
 * The lines of `note`, in the order they are read. Answered with all that was
 * asked: nothing to say. Answered with fewer: how many of how many, then what
 * was left out for its length and as already there. Answered with none: that
 * the video has nothing of it, then the same two. Not answered: the one
 * reason. After "I will pick them myself": what to do next.
 */
export function noteLines(note: AskNote): NoteLine[] {
  if (note.why === "picking") {
    return [{ key: "picking" }];
  }
  if (note.why !== "answered") {
    return [{ key: note.why }];
  }
  if (note.rules === true) {
    // P444 (D-939): "Best moments without AI" as a later batch: nothing to say unless the list has them all.
    return note.got === 0 ? [{ key: "have" }] : [];
  }
  if (note.got >= note.asked) {
    return [];
  }
  const lines: NoteLine[] = [note.got === 0 ? { key: "none", topic: note.topic } : { key: "fewer", asked: note.asked, got: note.got, topic: note.topic }];
  if (note.leftOutLength > 0) {
    lines.push({ key: "left_length", count: note.leftOutLength });
  }
  if (note.leftOutHave > 0) {
    lines.push({ key: "left_have", count: note.leftOutHave });
  }
  return lines;
}
