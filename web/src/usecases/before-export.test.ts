// What a click on Export does first (v6.11implementation D-1177, D-1212, §12 P590): the short that is open is the one
// its plan calls for, or it is opened again, or nothing is exported. The stores and the export's own blockers are the
// real ones; the opening, the last change and the token's answer are stand-ins.

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { ClipId } from "../gen/domain";
import type { Opened } from "./control-preview";

type Stood = { swaps: number; swap: () => Promise<Opened>; changes: () => Promise<void>; claims: () => Promise<unknown>; asks: number };
const m = vi.hoisted<Stood>(() => ({ swaps: 0, swap: () => Promise.resolve("open"), changes: () => Promise.resolve(), claims: () => Promise.resolve(null), asks: 0 }));
vi.mock("../config/features", async (original) => {
  const real = await original<typeof import("../config/features")>();
  return { ...real, FEATURES: { ...real.FEATURES, new_background: true, brand_kit: false } };
});
vi.mock("./control-preview", () => ({
  swapSession: () => {
    m.swaps += 1;
    return m.swap();
  },
}));
vi.mock("./one-heavy-thing", () => ({ changesDone: () => m.changes() }));
vi.mock("./drawn-media", () => ({
  freshClaims: () => {
    m.asks += 1;
    return m.claims();
  },
  isCreatorNow: (claims: { plan?: string } | null) => claims?.plan === "creator",
}));

const { show, useBackgroundStore } = await import("../state/background-store");
const { useClipStore } = await import("../state/clip-store");
const { useEntitlementStore } = await import("../state/entitlement-store");
const { useAuthStore } = await import("../state/auth-store");
const { useExportStore } = await import("../state/export-store");
const { usePreviewStore } = await import("../state/preview-store");
const { beforeExport } = await import("./before-export");
const { afterBrand } = await import("./after-brand");

const clipOf = (name: string): ClipId => ({ id: name } as unknown as { id: ClipId }).id;
const CLIP = clipOf("a");
const ROOM = { id: "00112233445566ff" };
const claims = (plan: "creator" | "free", exp = 9e9) => ({ v: 1, sub: "a", plan, free_exports_remaining: 2, period_end: 9e9, iat: 0, exp }) as never;
/** The device's token: what the page holds, and what asking anew gives. */
const plan = (kind: "creator" | "free", exp?: number): void => {
  m.claims = () => {
    useEntitlementStore.setState({ claims: claims(kind, exp), token: "t" });
    return Promise.resolve(claims(kind, exp));
  };
};
/** An opening that ends as it should: the store says what is open, and the player has its canvas. */
const opens = (owed?: "plan" | "gone") => () => {
  show({ clipId: CLIP, background: ROOM, ...(owed === undefined ? {} : { owed }) });
  usePreviewStore.setState({ status: "stopped" });
  return Promise.resolve("open" as const);
};
const settle = async (): Promise<void> => {
  for (let i = 0; i < 10; i += 1) {
    await Promise.resolve();
  }
};

beforeEach(() => {
  for (const store of [useBackgroundStore, useClipStore, useEntitlementStore, useExportStore, usePreviewStore, useAuthStore]) {
    (store as { setState(s: unknown, replace: true): void; getInitialState(): unknown }).setState(store.getInitialState(), true);
  }
  Object.assign(m, { swaps: 0, asks: 0, swap: opens(), changes: () => Promise.resolve() });
  useAuthStore.setState({ status: "signed_in" });
  useClipStore.setState({ clipId: CLIP, status: "ready" });
  usePreviewStore.setState({ status: "stopped" });
  useEntitlementStore.setState({ claims: claims("creator"), token: "t" });
  plan("creator");
});
afterEach(() => {
  vi.useRealTimers();
});

describe("nothing to do", () => {
  it.each([
    ["no short is open", () => useClipStore.setState({ clipId: undefined } as never)],
    ["the short has no background", () => show({ clipId: CLIP, background: null })],
    ["what is known is of another short", () => show({ clipId: clipOf("b"), background: ROOM })],
    ["its file is known to be gone: one opening, not one a click", () => show({ clipId: CLIP, background: ROOM, owed: "gone" })],
  ])("%s: the export goes on at once, and no token is asked for", async (_what, set) => {
    set();
    expect(await beforeExport()).toBe("go");
    expect([m.swaps, m.asks]).toEqual([0, 0]);
  });

  it.each([
    ["the new room, and Creator", "creator", undefined],
    ["the own room, and Free", "free", "plan"],
  ] as const)("%s: what is open is right", async (_what, kind, owed) => {
    show({ clipId: CLIP, background: ROOM, ...(owed === undefined ? {} : { owed }) });
    plan(kind);
    expect(await beforeExport()).toBe("go");
    expect([m.swaps, m.asks]).toEqual([0, 1]);
  });

  it("a token that could not be renewed, no plan, or an export that runs: the export's own gate says so", async () => {
    show({ clipId: CLIP, background: ROOM });
    plan("creator", 5);
    expect(await beforeExport()).toBe("go");
    m.claims = () => Promise.resolve(null);
    useEntitlementStore.setState({ claims: null, token: null });
    expect(await beforeExport()).toBe("go");
    plan("free");
    useExportStore.setState({ status: "rendering" });
    expect(await beforeExport()).toBe("go");
    expect(m.swaps).toBe(0);
  });
});

describe("the short is opened again", () => {
  it.each([
    ["the plan has ended: the own room", undefined, "free", "plan"],
    ["the plan has begun: the new one", "plan", "creator", undefined],
  ] as const)("%s", async (_what, owed, kind, after) => {
    show({ clipId: CLIP, background: ROOM, ...(owed === undefined ? {} : { owed }) });
    plan(kind);
    m.swap = opens(after);
    expect(await beforeExport()).toBe("go");
    expect(m.swaps).toBe(1);
    // The next click finds it right.
    expect(await beforeExport()).toBe("go");
    expect(m.swaps).toBe(1);
  });

  it("the last change is waited for first, and what is asked for is the short as it is then", async () => {
    show({ clipId: CLIP, background: ROOM });
    plan("free");
    let done: () => void = () => undefined;
    m.changes = () => new Promise((resolve) => (done = resolve));
    m.swap = opens("plan");
    const click = beforeExport();
    await settle();
    expect([m.asks, m.swaps]).toEqual([0, 0]);
    done();
    expect(await click).toBe("go");
    expect(m.swaps).toBe(1);
  });

  it("the export waits until the player has its new canvas", async () => {
    show({ clipId: CLIP, background: ROOM });
    plan("free");
    m.swap = () => {
      usePreviewStore.setState({ status: "detached" });
      return Promise.resolve("open");
    };
    let answer: string | undefined;
    const click = beforeExport().then((is) => (answer = is));
    await new Promise((resolve) => setTimeout(resolve, 5));
    expect(answer).toBeUndefined();
    usePreviewStore.setState({ status: "stopped" });
    await click;
    expect(answer).toBe("go");
  });

  it.each(["failed", "held", "another"] as const)("it ends '%s': nothing is exported", async (how) => {
    show({ clipId: CLIP, background: ROOM });
    plan("free");
    m.swap = () => Promise.resolve(how);
    expect(await beforeExport()).toBe("no");
  });

  it.each([
    ["the clip fails", () => useClipStore.setState({ status: "failed" })],
    ["another clip is open", () => useClipStore.setState({ clipId: clipOf("b") })],
  ])("while it waits for the canvas %s: nothing is exported", async (_what, happens) => {
    show({ clipId: CLIP, background: ROOM });
    plan("free");
    m.swap = () => {
      usePreviewStore.setState({ status: "detached" });
      return Promise.resolve("open");
    };
    const click = beforeExport();
    await new Promise((resolve) => setTimeout(resolve, 5));
    happens();
    expect(await click).toBe("no");
  });

  it("after 20 seconds the wait is over, also when the opening never ends", async () => {
    vi.useFakeTimers();
    show({ clipId: CLIP, background: ROOM });
    plan("free");
    m.swap = () => new Promise<Opened>(() => undefined);
    let answer: string | undefined;
    void beforeExport().then((is) => (answer = is));
    await vi.advanceTimersByTimeAsync(19_900);
    expect(answer).toBeUndefined();
    await vi.advanceTimersByTimeAsync(200);
    expect(answer).toBe("no");
  });

  it("a double click waits for the same opening", async () => {
    show({ clipId: CLIP, background: ROOM });
    plan("free");
    m.swap = opens("plan");
    expect(await Promise.all([beforeExport(), beforeExport()])).toEqual(["go", "go"]);
    expect([m.swaps, m.asks]).toEqual([1, 1]);
  });
});

// P601 (D-1204): a title that is switched on for the own room, and was in front because the plan had ended.
describe("a title behind the person that waits for the plan", () => {
  it("with Creator again the short is opened anew; on Free the title is in front in the file, and nothing is opened", async () => {
    show({ clipId: CLIP, background: null, titleOwed: true });
    expect([await beforeExport(), m.swaps]).toEqual(["go", 1]);
    show({ clipId: CLIP, background: null, titleOwed: true });
    plan("free");
    expect([await beforeExport(), m.swaps]).toEqual(["go", 1]);
  });

  it("beside a background whose file is gone it is opened for the title alone, not for the file again", async () => {
    show({ clipId: CLIP, background: ROOM, owed: "gone", titleOwed: true });
    expect([await beforeExport(), m.swaps]).toEqual(["go", 1]);
    show({ clipId: CLIP, background: ROOM, owed: "gone" });
    expect([await beforeExport(), m.swaps]).toEqual(["go", 1]);
  });

  it("the click asks for it; one that stands behind already is exported at once", async () => {
    show({ clipId: CLIP, background: null, titleOwed: true });
    const run = vi.fn();
    afterBrand(run);
    await vi.waitFor(() => expect(run).toHaveBeenCalledOnce());
    expect(m.swaps).toBe(1);
    show({ clipId: CLIP, background: null, behind: { path: "x", spans: [], grid: { w: 1, h: 1, at: [] } } });
    afterBrand(run);
    expect(run).toHaveBeenCalledTimes(2);
  });
});

describe("a finished file that is damaged inside (D-1212)", () => {
  it("its export has failed: 'Try again' opens the original; a newer background is not blamed", async () => {
    show({ clipId: CLIP, background: ROOM });
    useExportStore.setState({ status: "failed" });
    useBackgroundStore.setState({ broken: new Set([ROOM.id]) });
    m.swap = opens("gone");
    expect(await beforeExport()).toBe("go");
    expect(m.swaps).toBe(1);
    show({ clipId: CLIP, background: { id: "a newer one" } });
    expect(await beforeExport()).toBe("go");
    expect(m.swaps).toBe(1);
  });
});

describe("the click", () => {
  const click = (from?: "list") => {
    const run = vi.fn();
    afterBrand(run, from);
    return run;
  };

  it("exports after it, and not at all after a 'no'", async () => {
    show({ clipId: CLIP, background: ROOM });
    plan("free");
    m.swap = opens("plan");
    const run = click();
    expect(run).not.toHaveBeenCalled();
    await vi.waitFor(() => {
      expect(run).toHaveBeenCalledTimes(1);
    });
    show({ clipId: CLIP, background: ROOM });
    m.swap = () => Promise.resolve("failed");
    const no = click();
    await vi.waitFor(() => {
      expect(m.swaps).toBe(2);
    });
    await new Promise((resolve) => setTimeout(resolve, 10));
    expect(no).not.toHaveBeenCalled();
  });

  it("of a batch waits for nothing of this, with a short still mounted behind the list and a slow server", () => {
    show({ clipId: CLIP, background: ROOM });
    m.claims = () => new Promise(() => undefined);
    expect(click("list")).toHaveBeenCalledTimes(1);
    expect(m.asks).toBe(0);
  });

  it("on a short without a background runs at once, as today", () => {
    show({ clipId: CLIP, background: null });
    expect(click()).toHaveBeenCalledTimes(1);
    expect(m.asks).toBe(0);
  });

  it("of one export waits as long as the server takes", async () => {
    show({ clipId: CLIP, background: ROOM });
    let answer: () => void = () => undefined;
    m.claims = () => new Promise((resolve) => (answer = () => resolve(claims("creator"))));
    const run = click();
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(run).not.toHaveBeenCalled();
    answer();
    await vi.waitFor(() => {
      expect(run).toHaveBeenCalledTimes(1);
    });
  });
});
