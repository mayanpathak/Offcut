// YouTube's words in Offcut's own transcription windows (docs/link D-803).

import type { CloudWord } from "../gen/api";
import { SOURCE_LIMITS } from "../gen/domain";
import { windowCount, windowOffsetMs } from "./transcribe-source";

const WINDOW_MS = SOURCE_LIMITS.CLOUD_WINDOW_S * 1000;

/**
 * The words of each window the cloud path would send for a file of `durationMs`, as its answer would hold them:
 * times from the window's start. A word that starts where two windows overlap is in both, and the merge takes it
 * from one (plan section 8).
 */
export function cutWindows(words: readonly CloudWord[], durationMs: number): CloudWord[][] {
  return Array.from({ length: windowCount(durationMs) }, (_, k) => {
    const from = windowOffsetMs(k);
    const lengthMs = Math.min(WINDOW_MS, durationMs - from);
    return words
      .filter((word) => word.start_ms >= from && word.start_ms < from + lengthMs)
      .map((word) => ({ text: word.text, start_ms: word.start_ms - from, end_ms: Math.min(word.end_ms - from, lengthMs) }));
  });
}
