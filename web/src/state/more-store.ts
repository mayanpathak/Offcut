// V6.9 (v6.9implementation §6.4, D-939): what one request for shorts gave back, as numbers and one reason. The
// components word it (`copy/control.ts`); nothing here is a sentence. P444 adds the small store of a later
// batch ("Ask for more shorts", D-927): where it stands, and nothing of the source's machine.

import { create } from "zustand";

/**
 * `asked` shorts were wanted and `got` are in the list. `leftOutLength` were outside the length asked and
 * `leftOutHave` lay where the person already has a short. `topic` is the wish's topic box as typed, or `null`.
 * `why` is `answered` when the AI answered; every other value says why no request gave shorts.
 */
export type AskNote = {
  asked: number;
  got: number;
  leftOutLength: number;
  leftOutHave: number;
  topic: string | null;
  why: "answered" | "unreachable" | "limit" | "too_large" | "off" | "signed_out" | "offline" | "picking";
  /** P444 (D-939): the batch was the rules' own, with no request. With nothing new its one line is that the list has these moments. */
  rules?: true;
};

/** Why a later batch could not be cut (§12 "A later batch failed"): each has its words and a "Try again". */
export type MoreFailure = "copy" | "no_room" | "file";

/**
 * P444 (§6.4, D-927): where a later batch stands ("Ask for more shorts", "Best moments without AI", a pick).
 * `asking`: the AI answers. `need_file`: `rows` new shorts wait for the original video. `copying`: their parts
 * are cut from it. `done`: with what the batch brought (a pick brings no note). `failed`: its rows stay, for "Try again" or "Cancel".
 */
export type MorePhase =
  | { kind: "idle" }
  | { kind: "asking" }
  | { kind: "need_file"; rows: number }
  | { kind: "copying" }
  | { kind: "done"; note?: AskNote }
  | { kind: "failed"; why: MoreFailure };

export type MoreState = {
  phase: MorePhase;
  /** The batch waits for the short that is being prepared to end (D-938): the card says so. */
  waits: boolean;
  /** P445 (D-929): the video a person chose again in this visit, once it was checked against that source. Memory only, as a dropped file is. */
  given: { sourceId: string; file: File } | null;
};

/** A later batch runs beside the source's machine (D-927): this is all it keeps, and none of it is stored. */
export const useMoreStore = create<MoreState>(() => ({ phase: { kind: "idle" }, waits: false, given: null }));

/** Whether a later batch has the workers or the list's new rows: no other one starts, and the page holds back what would meet it. */
export function moreRuns(phase: MorePhase): boolean {
  return phase.kind !== "idle" && phase.kind !== "done";
}
