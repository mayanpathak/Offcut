// The brand follows the account (v6.10implementation D-1124, D-1130, D-1131).

import { beforeEach, describe, expect, it, vi } from "vitest";

import type { BrandKit } from "../state/brand-store";

const m = vi.hoisted(() => ({ kits: new Map<string, unknown>(), waiting: null as null | (() => void), hold: false, fail: false }));

vi.mock("../persistence/brand-repo", () => ({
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
    const { brand, setToken, followAccount, settle } = await page();
    followAccount();
    setToken(tokenOf("a"));
    await settle();
    m.hold = true;
    setToken(tokenOf("b"));
    expect(brand()).toMatchObject({ sub: null, kit: null });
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
