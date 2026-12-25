// @vitest-environment jsdom
// V6.9 P438 (plan §14.1's row; D-923, D-937): the wish kept on the device, and the one rule that reads it. The two
// places that ask the rule have their test beside them (`usecases/wish-wait.test.ts`).

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { AskNote } from "./more-store";
import {
  askWish,
  clearWaitingWish,
  editWish,
  goesOnByItself,
  makeWish,
  newDraft,
  removeWish,
  restoreWish,
  type SavedWish,
  savedWish,
  shownWish,
  startOverWish,
  storedWish,
  touchWish,
  useWishStore,
  WISH_KEY,
} from "./wish-store";

/** What a reload leaves: the device as it is, and nothing in memory. */
const reload = (): void => useWishStore.setState({ sourceId: null, saved: null, waiting: null });
const onDevice = (sourceId: string): SavedWish | null => {
  const text = localStorage.getItem(WISH_KEY + sourceId);
  return text === null ? null : (JSON.parse(text) as SavedWish);
};
const UNTOUCHED: SavedWish = { draft: newDraft(), askId: null, askedBody: null, asked: false, note: null };
const NOTE: AskNote = { asked: 5, got: 3, leftOutLength: 1, leftOutHave: 1, topic: "pricing", why: "answered" };

beforeEach(() => {
  localStorage.clear();
  reload();
});
afterEach(() => {
  vi.restoreAllMocks();
});

describe("the entry of a source", () => {
  it("is made with the source, untouched: Best moments, 8 shorts", () => {
    makeWish("s1", false);
    expect(savedWish("s1")).toEqual(UNTOUCHED);
    expect(onDevice("s1")).toEqual(UNTOUCHED);
    expect(UNTOUCHED.draft).toMatchObject({ way: "best", kind: "moments", count: 8, part: null, length: null, topic: "", text: "", touched: false });
  });

  it("the draft survives a reload", () => {
    makeWish("s1", false);
    editWish("s1", { way: "tell", count: 3, topic: "the launch week", length: { kind: "under_30" }, part: { fromMs: 60_000, toMs: 600_000 } });
    const before = savedWish("s1");
    reload();
    expect(savedWish("s1")).toBeNull();
    expect(restoreWish("s1")).toEqual(before);
    expect(savedWish("s1")?.draft).toMatchObject({ way: "tell", count: 3, topic: "the launch week", touched: true });
  });

  it("a card that shows never writes over it, and never writes an entry where none is", () => {
    makeWish("s1", false);
    editWish("s1", { way: "tell", count: 2 });
    reload();
    restoreWish("s1");
    expect(shownWish(useWishStore.getState(), "s1")?.draft.count).toBe(2);
    expect(onDevice("s1")?.draft).toMatchObject({ way: "tell", count: 2, touched: true });
    // A source with no entry: the card shows the first draft and nothing is written until a click or a key.
    restoreWish("s2");
    expect(shownWish(useWishStore.getState(), "s2")).toBeNull();
    expect(onDevice("s2")).toBeNull();
    touchWish("s2");
    expect(onDevice("s2")?.draft).toEqual({ ...newDraft(), touched: true });
  });

  it("a click or a key makes it touched, once", () => {
    makeWish("s1", false);
    touchWish("s1");
    const first = savedWish("s1");
    expect(first?.draft.touched).toBe(true);
    touchWish("s1");
    expect(savedWish("s1")).toBe(first);
  });

  it("what is on the device and is no entry is read as none", () => {
    localStorage.setItem(`${WISH_KEY}s1`, "{not json");
    expect(restoreWish("s1")).toBeNull();
    localStorage.setItem(`${WISH_KEY}s1`, JSON.stringify({ draft: { way: "best" }, asked: "yes" }));
    expect(restoreWish("s1")).toBeNull();
    expect(goesOnByItself(savedWish("s1"))).toBe(false);
  });
});

describe("goesOnByItself (D-923)", () => {
  it("no entry: waits", () => {
    expect(goesOnByItself(null)).toBe(false);
    expect(goesOnByItself(restoreWish("never-made"))).toBe(false);
    makeWish("s1", false);
    expect(goesOnByItself(savedWish("another-source"))).toBe(false);
  });

  it("Best moments, untouched: goes on", () => {
    makeWish("s1", false);
    expect(goesOnByItself(savedWish("s1"))).toBe(true);
  });

  it("touched: waits, whatever the way", () => {
    makeWish("s1", false);
    touchWish("s1");
    expect(goesOnByItself(savedWish("s1"))).toBe(false);
    editWish("s1", { way: "tell" });
    expect(goesOnByItself(savedWish("s1"))).toBe(false);
    expect(goesOnByItself({ ...UNTOUCHED, draft: { ...newDraft(), way: "tell" } })).toBe(false);
    expect(goesOnByItself({ ...UNTOUCHED, draft: { ...newDraft(), way: "pick" } })).toBe(false);
  });

  it("'Make shorts' was pressed: goes on, with a new ask id each time", () => {
    makeWish("s1", false);
    editWish("s1", { way: "tell", topic: "hiring" });
    askWish("s1");
    const first = savedWish("s1");
    expect(goesOnByItself(first)).toBe(true);
    expect(first?.askId).toMatch(/^[0-9a-f]{64}$/u);
    expect(onDevice("s1")?.asked).toBe(true);
    askWish("s1");
    expect(savedWish("s1")?.askId).not.toBe(first?.askId);
  });

  it("Start over, then a restore: waits", () => {
    makeWish("s1", false);
    expect(goesOnByItself(savedWish("s1"))).toBe(true);
    startOverWish("s1");
    reload();
    const back = restoreWish("s1");
    expect(back?.draft.touched).toBe(true);
    expect(back?.asked).toBe(false);
    expect(goesOnByItself(back)).toBe(false);
  });

  it("Start over after 'Make shorts': not asked any more, and no ask id", () => {
    makeWish("s1", false);
    askWish("s1");
    startOverWish("s1");
    expect(savedWish("s1")).toMatchObject({ asked: false, askId: null, askedBody: null });
    expect(goesOnByItself(savedWish("s1"))).toBe(false);
  });

  it("Start over on a source that has no entry leaves one that waits", () => {
    restoreWish("s1");
    startOverWish("s1");
    reload();
    expect(goesOnByItself(restoreWish("s1"))).toBe(false);
    expect(onDevice("s1")?.draft.touched).toBe(true);
  });
});

describe("a device that cannot save", () => {
  it("a write that fails removes the entry from the device and keeps the draft in memory", () => {
    makeWish("s1", false);
    expect(onDevice("s1")).not.toBeNull();
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new DOMException("full", "QuotaExceededError");
    });
    editWish("s1", { way: "tell", count: 4 });
    expect(onDevice("s1")).toBeNull();
    expect(savedWish("s1")?.draft).toMatchObject({ way: "tell", count: 4, touched: true });
    // Nothing is lost in this visit; after a reload the missing entry means wait.
    reload();
    expect(goesOnByItself(restoreWish("s1"))).toBe(false);
  });

  it("an entry that could never be written still starts by itself in this visit, and waits after a reload", () => {
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new DOMException("off", "SecurityError");
    });
    makeWish("s1", false);
    expect(goesOnByItself(savedWish("s1"))).toBe(true);
    reload();
    expect(goesOnByItself(restoreWish("s1"))).toBe(false);
  });

  it("storage that throws on every call breaks nothing", () => {
    for (const method of ["getItem", "setItem", "removeItem", "key"] as const) {
      vi.spyOn(Storage.prototype, method).mockImplementation(() => {
        throw new DOMException("off", "SecurityError");
      });
    }
    expect(() => {
      makeWish("s1", false);
      editWish("s1", { count: 2 });
      removeWish("s1");
    }).not.toThrow();
    expect(restoreWish("s1")).toBeNull();
  });
});

describe("a link's waiting draft (in memory only)", () => {
  it("is not on the device, and goes to that link's source", () => {
    editWish(null, { way: "tell", topic: "the demo", count: 2 });
    askWish(null);
    expect(localStorage.length).toBe(0);
    const waiting = useWishStore.getState().waiting;
    expect(shownWish(useWishStore.getState(), null)).toBe(waiting);
    makeWish("s1", true);
    expect(savedWish("s1")).toEqual(waiting);
    expect(onDevice("s1")).toEqual(waiting);
    expect(goesOnByItself(savedWish("s1"))).toBe(true);
    expect(useWishStore.getState().waiting).toBeNull();
  });

  it("a dropped file never takes it", () => {
    editWish(null, { way: "tell", topic: "the demo" });
    makeWish("s1", false);
    expect(savedWish("s1")).toEqual(UNTOUCHED);
    expect(useWishStore.getState().waiting).toBeNull();
  });

  it("a link with no waiting draft gives its source an untouched entry", () => {
    makeWish("s1", true);
    expect(savedWish("s1")).toEqual(UNTOUCHED);
  });

  it("a failed link clears it", () => {
    editWish(null, { way: "tell", topic: "the demo" });
    clearWaitingWish();
    expect(useWishStore.getState().waiting).toBeNull();
    makeWish("s1", true);
    expect(savedWish("s1")).toEqual(UNTOUCHED);
  });
});

describe("what ends an entry", () => {
  it("another video removes the old entry, and nothing else on the device", () => {
    localStorage.setItem("offcut.link.height", "720");
    makeWish("s1", false);
    editWish("s1", { way: "tell" });
    makeWish("s2", false);
    expect(onDevice("s1")).toBeNull();
    expect(onDevice("s2")).toEqual(UNTOUCHED);
    expect(savedWish("s1")).toBeNull();
    expect(localStorage.getItem("offcut.link.height")).toBe("720");
  });

  it("stored shorts leave the entry with asked false and its note", () => {
    makeWish("s1", false);
    editWish("s1", { way: "tell", topic: "pricing", count: 5 });
    askWish("s1");
    storedWish("s1", NOTE);
    expect(savedWish("s1")).toMatchObject({ asked: false, askId: null, askedBody: null, note: NOTE });
    expect(savedWish("s1")?.draft).toMatchObject({ way: "tell", topic: "pricing", count: 5 });
    reload();
    expect(restoreWish("s1")?.note).toEqual(NOTE);
  });

  it("a deleted source takes its entry with it", () => {
    makeWish("s1", false);
    removeWish("s1");
    expect(onDevice("s1")).toBeNull();
    expect(savedWish("s1")).toBeNull();
  });
});
