// V6.9 (v6.9implementation §6.4, D-923, D-937): what a person asks of one long video, kept on the device per
// source. P437 writes the types only: the store, the saved entry and `goesOnByItself` are P438's.

import type { WishKind, WishLength } from "../gen/domain";
import type { AskNote } from "./more-store";

/**
 * The card's state. `way` is the choice at its head: "best" is today's list, "tell" a wish, "pick" by hand.
 * `part` is in the source's own milliseconds, `count` is 1 to 10 and starts at 8, `length` `null` is "Any".
 * `topic` is the topic box and `text` the free-text line, both as typed. `touched` is false until a click or
 * a key inside the card.
 */
export type WishDraft = {
  way: "best" | "tell" | "pick";
  kind: WishKind;
  part: { fromMs: number; toMs: number } | null;
  count: number;
  length: WishLength | null;
  topic: string;
  text: string;
  touched: boolean;
};

/**
 * One source's entry on the device. `askId` is the id of the request the person asked for, kept until its
 * shorts are stored; `askedBody` is a hash of the body that id was made for. `asked` is true from "Make
 * shorts" until the shorts are stored. `note` is the last note, kept over a reload.
 */
export type SavedWish = { draft: WishDraft; askId: string | null; askedBody: string | null; asked: boolean; note: AskNote | null };

/** Plan §8.1: the shorts of one request. The card starts at `WISH_COUNT_START`. */
export const WISH_COUNT_MIN = 1;
export const WISH_COUNT_MAX = 10;
export const WISH_COUNT_START = 8;
