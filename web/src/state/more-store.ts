// V6.9 (v6.9implementation §6.4, D-939): what one request for shorts gave back, as numbers and one reason. The
// components word it (`copy/control.ts`); nothing here is a sentence. P437 writes the type only: the store of a
// later batch ("Ask for more shorts") is P444's.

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
};
