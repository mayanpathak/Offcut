// V6.9 (v6.9implementation §6.4 "The wait", D-923, D-937): what a person asks of one long video. It is kept on
// the device per source, in `localStorage` under the source's id and outside the source's record (the running
// job writes that record every few seconds with no lock). One rule, `goesOnByItself`, says whether the job goes
// on after the transcript: both places that ask it read this store, never the record. Loaded only with
// `shorts_control` on: an old file reaches it by `await import()` under the flag.

import { create } from "zustand";

import type { WishKind, WishLength } from "../gen/domain";
import type { AskNote } from "./more-store";

/** What the free-text line can be read for (`usecases/wish-text.ts`): each is one label on the card. */
export type WishLabelKey = "count" | "length" | "part" | "summary";

/**
 * The card's state. `way` is the choice at its head: "best" is today's list, "tell" a wish, "pick" by hand.
 * `part` is in the source's own milliseconds, `count` is 1 to 10 and starts at 8, `length` `null` is "Any".
 * `topic` is the topic box and `text` the free-text line, both as typed. `unread` names the kinds whose label
 * the person took away: the line is not read for them, and their words stay in the topic text. `touched` is
 * false until a click or a key inside the card.
 */
export type WishDraft = {
  way: "best" | "tell" | "pick";
  kind: WishKind;
  part: { fromMs: number; toMs: number } | null;
  count: number;
  length: WishLength | null;
  topic: string;
  text: string;
  unread: WishLabelKey[];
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

/** One entry a source: `offcut.wish.<source id>`. */
export const WISH_KEY = "offcut.wish.";

export const newDraft = (): WishDraft => ({ way: "best", kind: "moments", part: null, count: WISH_COUNT_START, length: null, topic: "", text: "", unread: [], touched: false });

const untouched = (): SavedWish => ({ draft: newDraft(), askId: null, askedBody: null, asked: false, note: null });

/** 32 random bytes as 64 lower-case hex characters (plan §6.4, "The ask id"). */
export function newAskId(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
}

/**
 * D-923, the one rule: the job goes on by itself when the draft is "Best moments" and untouched, or when
 * "Make shorts" was pressed. **No entry means wait.**
 */
export function goesOnByItself(saved: SavedWish | null): boolean {
  return saved !== null && (saved.asked || (saved.draft.way === "best" && !saved.draft.touched));
}

type WishState = {
  /** The source whose entry is in memory, and the entry. `saved` is `null` when that source has none. */
  sourceId: string | null;
  saved: SavedWish | null;
  /** A link's draft while it downloads: there is no source yet, so it is in memory only (D-937). */
  waiting: SavedWish | null;
};

export const useWishStore = create<WishState>(() => ({ sourceId: null, saved: null, waiting: null }));

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null;
const isText = (value: unknown): value is string | null => value === null || typeof value === "string";

/** An entry as this file writes it; anything else on the device is read as no entry. */
function isSaved(value: unknown): value is SavedWish {
  if (!isRecord(value) || !isRecord(value.draft)) return false;
  const draft = value.draft;
  return (
    typeof value.asked === "boolean" &&
    isText(value.askId) &&
    isText(value.askedBody) &&
    (value.note === null || isRecord(value.note)) &&
    (draft.way === "best" || draft.way === "tell" || draft.way === "pick") &&
    (draft.kind === "moments" || draft.kind === "summary") &&
    (draft.part === null || isRecord(draft.part)) &&
    typeof draft.count === "number" &&
    (draft.length === null || isRecord(draft.length)) &&
    typeof draft.topic === "string" &&
    typeof draft.text === "string" &&
    Array.isArray(draft.unread) &&
    typeof draft.touched === "boolean"
  );
}

function read(sourceId: string): SavedWish | null {
  try {
    const text = localStorage.getItem(WISH_KEY + sourceId);
    const value: unknown = text === null ? null : JSON.parse(text);
    return isSaved(value) ? value : null;
  } catch {
    // Storage is switched off, or what is there is not an entry: no entry, which means wait.
    return null;
  }
}

function forget(key: string): void {
  try {
    localStorage.removeItem(key);
  } catch {
    // Storage is switched off: nothing is there to remove.
    return;
  }
}

/** Every change is written at once. A write that fails removes the entry from the device; the draft lives on in memory. */
function keep(sourceId: string, saved: SavedWish): void {
  useWishStore.setState({ sourceId, saved });
  try {
    localStorage.setItem(WISH_KEY + sourceId, JSON.stringify(saved));
  } catch {
    forget(WISH_KEY + sourceId);
  }
}

/** Every other source's entry goes when another video is taken. */
function forgetOthers(sourceId: string): void {
  try {
    const keys = Array.from({ length: localStorage.length }, (_, index) => localStorage.key(index));
    for (const key of keys) {
      if (key !== null && key.startsWith(WISH_KEY) && key !== WISH_KEY + sourceId) {
        localStorage.removeItem(key);
      }
    }
  } catch {
    // Storage is switched off: there are no entries.
    return;
  }
}

/** The entry of `sourceId` in memory, or `null`: the job's own step asks this (it never reads the device). */
export function savedWish(sourceId: string): SavedWish | null {
  const state = useWishStore.getState();
  return state.sourceId === sourceId ? state.saved : null;
}

/** What the card shows and changes: the source's entry, or a link's waiting draft while there is no source. */
export function shownWish(state: WishState, sourceId: string | null): SavedWish | null {
  if (sourceId === null) return state.waiting;
  return state.sourceId === sourceId ? state.saved : null;
}

/**
 * `startSource()`, the one place an entry is made: untouched, or a link's waiting draft when the file in hand
 * came from that link (a dropped file never takes it). Every other source's entry is removed.
 */
export function makeWish(sourceId: string, fromLink: boolean): void {
  const waiting = useWishStore.getState().waiting;
  useWishStore.setState({ waiting: null });
  forgetOthers(sourceId);
  keep(sourceId, fromLink && waiting !== null ? waiting : untouched());
}

/** `restoreSource()`, before either of its paths: the store is filled from the device. No entry there is `null`. */
export function restoreWish(sourceId: string): SavedWish | null {
  const saved = read(sourceId);
  useWishStore.setState({ sourceId, saved });
  return saved;
}

function change(sourceId: string | null, next: (saved: SavedWish) => SavedWish): void {
  const now = shownWish(useWishStore.getState(), sourceId) ?? untouched();
  if (sourceId === null) {
    useWishStore.setState({ waiting: next(now) });
  } else {
    keep(sourceId, next(now));
  }
}

/** Any click or key inside the card: the draft is touched, and an untouched one no longer starts by itself. */
export function touchWish(sourceId: string | null): void {
  const shown = shownWish(useWishStore.getState(), sourceId);
  if (shown?.draft.touched !== true) {
    change(sourceId, (saved) => ({ ...saved, draft: { ...saved.draft, touched: true } }));
  }
}

/** A control or a key changed the draft. */
export function editWish(sourceId: string | null, patch: Partial<Omit<WishDraft, "touched">>): void {
  change(sourceId, (saved) => ({ ...saved, draft: { ...saved.draft, ...patch, touched: true } }));
}

/** "Make shorts": asked, with a new ask id. The caller starts the job where it has ended. */
export function askWish(sourceId: string | null): void {
  change(sourceId, (saved) => ({ ...saved, draft: { ...saved.draft, touched: true }, asked: true, askId: newAskId(), askedBody: null }));
}

/** "Start over" on the waiting screen: touched and not asked, so the next visit shows the card and waits. */
export function startOverWish(sourceId: string): void {
  change(sourceId, (saved) => ({ ...saved, draft: { ...saved.draft, touched: true }, asked: false, askId: null, askedBody: null }));
}

/** The shorts are stored: the entry stays, not asked, with the last note. */
export function storedWish(sourceId: string, note: AskNote | null): void {
  change(sourceId, (saved) => ({ ...saved, asked: false, askId: null, askedBody: null, note }));
}

/**
 * P454 (D-957; §6.4 "The ask id"): the first request ended with no answer the page could use (the list is empty,
 * with the reason). Not asked any more, with the note; **the id and the body's hash stay**, so the same request
 * asked again from the list sends the same id, and a request the server had already counted is not counted twice.
 */
export function unansweredWish(sourceId: string, note: AskNote | null): void {
  change(sourceId, (saved) => ({ ...saved, asked: false, note }));
}

/**
 * P444 (§6.4 "The ask id"): a later request the AI did not answer leaves its note, and keeps its id with the body's
 * hash, so the same request asked again sends the same id. With no entry nothing is written.
 */
export function notedWish(sourceId: string, note: AskNote | null): void {
  const saved = savedWish(sourceId);
  if (saved !== null) {
    keep(sourceId, { ...saved, note });
  }
}

/**
 * P440 (D-912, plan §6.4 "The ask id"): the id of the request about to leave. The saved one while the body is the
 * one it was made for (`bodyHash`; `null` for a request with no wish, whose body is the video's own), so a retry
 * sends it again; a body that is not the same gets a new one. Kept with the hash. With no entry: `given`, or a new one.
 */
export function askIdFor(sourceId: string, bodyHash: string | null, given?: string): string {
  const saved = savedWish(sourceId);
  if (saved === null) {
    return given ?? newAskId();
  }
  const same = saved.askId !== null && (saved.askedBody === null || saved.askedBody === bodyHash);
  const askId = same && saved.askId !== null ? saved.askId : newAskId();
  if (askId !== saved.askId || saved.askedBody !== bodyHash) {
    keep(sourceId, { ...saved, askId, askedBody: bodyHash });
  }
  return askId;
}

/** A link ended without a source (it failed, was cancelled or was reset): its waiting draft goes. */
export function clearWaitingWish(): void {
  if (useWishStore.getState().waiting !== null) {
    useWishStore.setState({ waiting: null });
  }
}

/** The source was deleted: its entry goes from the device and from memory. */
export function removeWish(sourceId: string): void {
  forget(WISH_KEY + sourceId);
  if (useWishStore.getState().sourceId === sourceId) {
    useWishStore.setState({ sourceId: null, saved: null });
  }
}
