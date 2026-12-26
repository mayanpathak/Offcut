// The brand follows the account (v6.10implementation D-1124, D-1130, D-1131).

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { BrandKit } from "../state/brand-store";

const m = vi.hoisted(() => ({ kits: new Map<string, unknown>(), waiting: null as null | (() => void), hold: false, fail: false }));

vi.mock("../persistence/brand-repo", () => ({
  // This tab's own writes are over: what the record holds, and nothing is written.
  changeKit: async (sub: string, change: (kit: unknown) => unknown) => {
    if (m.hold) {
      await new Promise<void>((resolve) => (m.waiting = resolve));
    }
    const held = m.kits.get(sub) ?? null;
    expect(change(held)).toBe(held);
    return held;
  },
  readKit: async (sub: string) => {
    if (m.hold) {
      await new Promise<void>((resolve) => (m.waiting = resolve));
    }
    if (m.fail) {
      throw new Error("no storage");
    }
    return m.kits.get(sub) ?? null;
  },
}));

// No short is open and no list is shown: what draws them is not loaded at each new page.
vi.mock("./review-update", () => ({ update: vi.fn(), undoFailedChange: vi.fn() }));
vi.mock("./run-source-pipeline", () => ({ resumeShorts: vi.fn() }));
vi.mock("./brand-posters", () => ({ redrawPosters: () => Promise.resolve() }));

const OF_A: BrandKit = { main: "#0a1f5c", font: "modern", logoOn: true, corner: "top_left" };
const OF_B: BrandKit = { main: "#ff0000", font: "heavy", logoOn: true, corner: "top_right" };

function tokenOf(sub: string, exp = 1): string {
  const claims = { v: 1, sub, plan: "free", free_exports_remaining: 3, period_end: 2, iat: 0, exp };
  return `${btoa(JSON.stringify(claims))}.signature`;
}

/** The three files as a page just loaded has them. */
async function page() {
  vi.resetModules();
  const { useBrandStore } = await import("../state/brand-store");
  const { setToken } = await import("../state/entitlement-store");
  const { followAccount } = await import("./brand-account");
  const settle = async (): Promise<void> => {
    await new Promise((resolve) => setTimeout(resolve, 0));
  };
  return { useBrandStore, brand: () => useBrandStore.getState(), setToken, followAccount, settle };
}

beforeEach(() => {
  m.kits = new Map<string, unknown>([["a", OF_A], ["b", OF_B]]);
  m.hold = false;
  m.fail = false;
  m.waiting = null;
});

describe("followAccount", () => {
  it("does not take the empty first moment of a page for a sign-out", async () => {
    const { useBrandStore, brand, setToken, followAccount, settle } = await page();
    // `deviceAccount` has read the device; the session's own first read has not come yet.
    useBrandStore.setState({ sub: "a", kit: OF_A });
    followAccount();
    await settle();
    expect(brand()).toMatchObject({ sub: "a", kit: OF_A });
    // Nor a first read that found a token it cannot use.
    setToken(null);
    setToken("x.y");
    await settle();
    expect(brand()).toMatchObject({ sub: "a", kit: OF_A });
    // The token arrives: the same account, the same object.
    const { kit } = brand();
    setToken(tokenOf("a"));
    await settle();
    expect(brand().kit).toBe(kit);
  });

  it("takes the kit of an account that signs in, or that was there before it began", async () => {
    const first = await page();
    first.followAccount();
    first.setToken(tokenOf("a"));
    await first.settle();
    expect(first.brand()).toMatchObject({ sub: "a", kit: OF_A });

    const second = await page();
    second.setToken(tokenOf("b"));
    second.followAccount();
    await second.settle();
    expect(second.brand()).toMatchObject({ sub: "b", kit: OF_B });
  });

  it("hides the kit at sign-out and has it there again at sign-in", async () => {
    const { brand, setToken, followAccount, settle } = await page();
    followAccount();
    setToken(tokenOf("a"));
    await settle();
    setToken(null);
    expect(brand()).toMatchObject({ sub: null, kit: null });
    setToken(tokenOf("a"));
    await settle();
    expect(brand()).toMatchObject({ sub: "a", kit: OF_A });
  });

  it("gives another account its own kit or none, and never shows it the first one's meanwhile", async () => {
    const { brand, setToken, followAccount, settle, useBrandStore } = await page();
    followAccount();
    setToken(tokenOf("a"));
    await settle();
    m.hold = true;
    useBrandStore.setState({ applied: OF_A });
    setToken(tokenOf("b"));
    // Nor is the first one's a brand to go back to, should the second's not be drawn (P562).
    expect(brand()).toMatchObject({ sub: null, kit: null, applied: null });
    m.waiting?.();
    await settle();
    expect(brand()).toMatchObject({ sub: "b", kit: OF_B });
    m.hold = false;
    setToken(tokenOf("c"));
    await settle();
    expect(brand()).toMatchObject({ sub: "c", kit: null });
  });

  it("leaves a kit that is read too late: the account has gone", async () => {
    const { brand, setToken, followAccount, settle } = await page();
    followAccount();
    m.hold = true;
    setToken(tokenOf("a"));
    setToken(null);
    m.waiting?.();
    await settle();
    expect(brand()).toMatchObject({ sub: null, kit: null });
  });

  it("reads nothing again for a new token of the same account", async () => {
    const { useBrandStore, brand, setToken, followAccount, settle } = await page();
    followAccount();
    setToken(tokenOf("a"));
    await settle();
    // What the person set since is not on the device yet.
    const newer = { ...OF_A, main: "#00ff00" };
    useBrandStore.setState({ kit: newer });
    setToken(tokenOf("a", 99));
    await settle();
    expect(brand().kit).toBe(newer);
  });

  it("knows the account also when its record cannot be read", async () => {
    m.fail = true;
    const { brand, setToken, followAccount, settle } = await page();
    followAccount();
    setToken(tokenOf("a"));
    await settle();
    expect(brand()).toMatchObject({ sub: "a", kit: null });
  });
});

describe("P551: a second tab (D-1131)", () => {
  /** A page whose tab can be left and looked at again. */
  async function tab() {
    let look: () => void = () => undefined;
    const seen = { visibilityState: "visible", addEventListener: (type: string, on: () => void) => void (type === "visibilitychange" && (look = on)) };
    vi.stubGlobal("document", seen);
    const made = await page();
    made.followAccount();
    made.setToken(tokenOf("a"));
    await made.settle();
    const at = (visibilityState: string): void => {
      seen.visibilityState = visibilityState;
      look();
    };
    return { ...made, at };
  }
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });
  const drawnSoon = () => new Promise((resolve) => setTimeout(resolve, 260));

  it("what another tab set is taken when this one is looked at again, and drawn", async () => {
    const { brand, at, settle } = await tab();
    await drawnSoon();
    m.kits.set("a", OF_B);
    at("hidden");
    await settle();
    expect(brand().kit).toEqual(OF_A);
    at("visible");
    await settle();
    expect(brand().kit).toEqual(OF_B);
    await drawnSoon();
    expect(brand().drawn).toMatchObject({ font: "heavy" });
  });

  it("the same record is no change; a record that is gone is no brand; signed out nothing is read", async () => {
    const { brand, setToken, at, settle } = await tab();
    const { kit } = brand();
    at("visible");
    await settle();
    expect(brand().kit).toBe(kit);
    m.kits.delete("a");
    at("visible");
    await settle();
    expect(brand()).toMatchObject({ sub: "a", kit: null });
    setToken(null);
    m.kits.set("a", OF_A);
    at("visible");
    await settle();
    expect(brand()).toMatchObject({ sub: null, kit: null });
  });

  it("never over what the person does here meanwhile", async () => {
    const { useBrandStore, brand, at, settle } = await tab();
    m.kits.set("a", OF_B);
    m.hold = true;
    at("visible");
    const newer = { ...OF_A, main: "#00ff00" };
    useBrandStore.setState({ kit: newer });
    m.waiting?.();
    await settle();
    expect(brand().kit).toBe(newer);
  });

  it("another tab removes the logo while a batch runs here: the batch keeps it to its end, then it goes", async () => {
    const logo = { sha16: "00112233445566aa", w: 200, h: 60 };
    m.kits.set("a", { ...OF_A, logo });
    const { brand, at, settle } = await tab();
    await drawnSoon();
    expect(brand().drawn?.logo?.sha16).toBe(logo.sha16);
    const { useShortsStore } = await import("../state/shorts-store");
    const batch = { phase: "running", shortIds: [1, 2], skipped: 0, at: 2, done: 1, failed: [] };
    useShortsStore.setState({ exporting: batch as never });
    m.kits.set("a", OF_A);
    at("visible");
    await settle();
    await drawnSoon();
    expect([brand().kit, brand().drawn?.logo?.sha16]).toEqual([OF_A, logo.sha16]);
    useShortsStore.setState({ exporting: { ...batch, phase: "done" } as never });
    await settle();
    expect(brand().drawn?.logo).toBeUndefined();
  });
});

describe("P551: offline (AC-11)", () => {
  const inAnHour = (): number => Math.floor(Date.now() / 1000) + 3600;
  it.each([
    ["a good token: the brand is there and drawn, and an export may start", inAnHour, null],
    ["an old one: the brand is there and drawn, and the export asks to sign in, as today", () => 1, "B_NOT_SIGNED_IN"],
  ])("%s", async (_, exp, blocker) => {
    const { brand, setToken, followAccount, settle } = await page();
    const { refreshUnreachable } = await import("../state/auth-store");
    const { useClipStore } = await import("../state/clip-store");
    const { forExport } = await import("../state/blockers");
    refreshUnreachable();
    followAccount();
    setToken(tokenOf("a", exp()));
    await settle();
    await new Promise((resolve) => setTimeout(resolve, 260));
    expect([brand().kit, brand().drawn !== null]).toEqual([OF_A, true]);
    useClipStore.setState({ status: "ready" });
    expect(forExport()).toBe(blocker);
  });
});
