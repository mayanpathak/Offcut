// App (docs/app D-1021, D-1022, §6.8a; P497): "B-roll" under the video means the word that is being said right now. The
// video is stopped, the word is found from where it stands, and today's `brollHere` offers that word's part of its
// sentence, as if the word had been tapped. Nothing closed is changed; the words for each answer are the screen's.

import type { TimeMap, Transcript, WordIdx } from "../gen/domain";
import { useBrollStore } from "../state/broll-store";
import { programAt, programLength, useClipStore } from "../state/clip-store";
import { usePreviewStore } from "../state/preview-store";
import type { BrollRefusal } from "../workers/protocol";
import { pause } from "./control-preview";
import { brollHere } from "./edit-broll";
import { wordAt } from "./replace-all";

/** `no_word`: on the end card. `busy`: the picker is open already, or nobody can say now. Else why nothing may stand there. */
export type AtWatch = "opened" | "no_word" | "busy" | BrollRefusal;

/** The words of which nothing is played, by their place in the transcript. */
export function cutWords(timeMap: TimeMap, transcript: Transcript): ReadonlySet<number> {
  const plays = timeMap.segments.flatMap((s) => (s.kind === "source" ? [s.src] : []));
  return new Set(transcript.words.flatMap((word, i) => (plays.some((src) => word.start_ms < src.end && src.start < word.end_ms) ? [] : [i])));
}

/** Where the end card begins: a shown one ends the program in its hold (D-685). */
function endCardFrom(timeMap: TimeMap): number {
  const last = timeMap.segments.at(-1);
  return last?.kind === "hold" ? programLength(timeMap) - last.dur : Number.POSITIVE_INFINITY;
}

/** Stops the video: the last played word that began, or the first one before any did; `null` on the end card. A hidden word counts, a cut one does not. */
export async function wordAtWatch(): Promise<WordIdx | null> {
  await pause();
  const { transcript, timeMap } = useClipStore.getState();
  const position = usePreviewStore.getState().position ?? 0;
  if (transcript === undefined || timeMap === undefined || position >= endCardFrom(timeMap)) {
    return null;
  }
  const cut = cutWords(timeMap, transcript);
  let found: number | undefined;
  for (const [i, word] of transcript.words.entries()) {
    if (cut.has(i)) {
      continue;
    }
    if (found !== undefined && programAt(timeMap, word.start_ms) > position) {
      break;
    }
    found = i;
  }
  return found === undefined ? null : wordAt(found);
}

/** The tap on "B-roll": the picker for the words being said, or why not. It always has an answer. */
export async function brollAtWatch(): Promise<AtWatch> {
  const clip = useClipStore.getState();
  if (useBrollStore.getState().picking !== null || clip.status !== "ready" || clip.timeMap === undefined || usePreviewStore.getState().status === "locked") {
    return "busy";
  }
  const word = await wordAtWatch();
  if (word === null) {
    return "no_word";
  }
  const refused = await brollHere(word);
  return refused ?? (useBrollStore.getState().picking === null ? "busy" : "opened");
}
