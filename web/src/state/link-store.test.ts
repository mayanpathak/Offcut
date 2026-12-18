import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { createLinkStore, LINK_HEIGHT_KEY, LINK_MACHINE, type LinkDetails, type LinkEvent, type LinkStatus, nextLinkStatus } from "./link-store";

const STATUSES = Object.keys(LINK_MACHINE) as LinkStatus[];
const EVENTS: LinkEvent[] = ["find", "absent", "denied", "outdated", "found", "probed", "start", "downloaded", "stored", "handed", "fail", "cancel", "reset"];
const DETAILS: LinkDetails = { title: "An episode", channel: "A channel", durationMs: 720_000, heights: [{ height: 720, bytes: 5 }], limitMs: 2_700_000, trimmed: false };
const PICTURE = "blob:picture";

const revoked: string[] = [];
let kept: Map<string, string>;

beforeEach(() => {
  revoked.length = 0;
  kept = new Map();
  vi.spyOn(URL, "revokeObjectURL").mockImplementation((url) => void revoked.push(url));
  vi.stubGlobal("localStorage", { getItem: (key: string) => kept.get(key) ?? null, setItem: (key: string, value: string) => void kept.set(key, value) });
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

/** A store in `details`, with everything held. */
function inDetails(): ReturnType<typeof createLinkStore> {
  const store = createLinkStore();
  for (const event of ["find", "found"] as const) {
    store.getState().send(event);
  }
  store.getState().send("probed", { details: DETAILS, freeBytes: 9, replaces: { count: 3, since: 1 } });
  store.getState().patch({ thumbnail: PICTURE, check: { reason: "signed_out" } });
  return store;
}

describe("the link's states (D-791)", () => {
  it("go from a pasted text to the hand-over", () => {
    const path: LinkEvent[] = ["find", "found", "probed", "start", "downloaded", "stored", "handed"];
    let status: LinkStatus = "idle";
    expect(path.map((event) => (status = nextLinkStatus(status, event)))).toEqual(["finding", "probing", "details", "downloading", "storing", "handing", "handed"]);
  });

  it("every pair is a listed change or is ignored; none throws", () => {
    for (const status of STATUSES) {
      for (const event of EVENTS) {
        const listed = LINK_MACHINE[status][event];
        expect(nextLinkStatus(status, event), `${status} + ${event}`).toBe(listed ?? status);
      }
      expect(nextLinkStatus(status, "cancel")).toBe("idle");
      expect(nextLinkStatus(status, "reset")).toBe("idle");
      expect(nextLinkStatus(status, "fail")).toBe("failed");
    }
  });

  it("an event that comes late changes nothing", () => {
    const store = createLinkStore();
    store.getState().send("handed");
    store.getState().send("probed", { details: DETAILS, thumbnail: PICTURE });
    expect(store.getState()).toMatchObject({ status: "idle", details: null, thumbnail: null });
    expect(revoked).toEqual([PICTURE]);
  });
});

describe("what a state holds", () => {
  it("the picture's address is let go on every way out of `details`, once", () => {
    const out = Object.keys(LINK_MACHINE.details) as LinkEvent[];
    expect(out).toContain("start");
    for (const event of out) {
      revoked.length = 0;
      const store = inDetails();
      store.getState().send(event, event === "fail" ? { failure: { code: "internal" } } : {});
      expect(store.getState().thumbnail, event).toBeNull();
      store.getState().send("reset");
      expect(revoked, event).toEqual([PICTURE]);
    }
  });

  it("a picture that comes after `details` was left is let go and not shown", () => {
    const store = inDetails();
    store.getState().send("start");
    store.getState().patch({ thumbnail: "blob:late" });
    expect(store.getState().thumbnail).toBeNull();
    expect(revoked).toEqual([PICTURE, "blob:late"]);
  });

  it("the title stays under the bars and is gone afterwards", () => {
    const store = inDetails();
    store.getState().send("start");
    expect(store.getState()).toMatchObject({ details: DETAILS, check: null, freeBytes: null, replaces: null });
    store.getState().patch({ progress: { done: 1, total: 2, speedBps: 3, etaMs: 4 } });
    store.getState().send("downloaded");
    expect(store.getState().progress?.done).toBe(1);
    store.getState().send("stored");
    store.getState().send("handed");
    expect(store.getState()).toMatchObject({ status: "handed", details: null, progress: null });
    const failed = inDetails();
    failed.getState().send("fail", { failure: { code: "private" } });
    expect(failed.getState()).toMatchObject({ status: "failed", failure: { code: "private" }, details: null });
  });
});

describe("the quality (D-793)", () => {
  it("is 1080p the first time, and then the last choice", () => {
    const store = createLinkStore();
    expect(store.getState().height).toBe(1080);
    store.getState().chooseHeight(720);
    expect(store.getState().height).toBe(720);
    expect(kept.get(LINK_HEIGHT_KEY)).toBe("720");
    expect(createLinkStore().getState().height).toBe(720);
    store.getState().chooseHeight(1080);
    expect(createLinkStore().getState().height).toBe(1080);
  });

  it("is the default where the browser keeps nothing", () => {
    const refuse = (): never => {
      throw new DOMException("no storage", "SecurityError");
    };
    vi.stubGlobal("localStorage", { getItem: refuse, setItem: refuse });
    const store = createLinkStore();
    expect(store.getState().height).toBe(1080);
    store.getState().chooseHeight(720);
    expect(store.getState().height).toBe(720);
  });
});
