// The account and its brand before the first short (v6.10implementation D-1148, §6.7), and where the start asks.

import { beforeEach, describe, expect, it, vi } from "vitest";

import type { BrandKit } from "../state/brand-store";

const m = vi.hoisted(() => ({
  flags: { brand_kit: true, long_video: true, ai_plan: false },
  token: vi.fn<() => Promise<unknown>>(),
  kit: vi.fn<(sub: string) => Promise<unknown>>(),
  sweep: vi.fn<() => Promise<void>>(),
  order: [] as string[],
}));

vi.mock("../config/features", () => ({ FEATURES: m.flags }));
vi.mock("../persistence/entitlement-repo", () => ({ get: m.token, put: vi.fn(), clear: vi.fn() }));
vi.mock("../persistence/brand-repo", () => ({ readKit: m.kit, sweepLogos: m.sweep }));

const KIT: BrandKit = { main: "#0a1f5c", font: "modern", logoOn: true, corner: "top_left" };

/** A token as the server makes one: its claims are read, its signature is not. */
function tokenOf(sub: string): { token: string; storedAt: number } {
  const claims = { v: 1, sub, plan: "creator", free_exports_remaining: 3, period_end: 2, iat: 0, exp: 1 };
  return { token: `${btoa(JSON.stringify(claims))}.signature`, storedAt: 0 };
}

const never = (): Promise<never> => new Promise(() => undefined);

/** The module as a page just loaded has it: its one promise not yet made. */
async function page() {
  vi.resetModules();
  const { useBrandStore } = await import("../state/brand-store");
  return { ...(await import("./device-account")), brand: () => useBrandStore.getState(), useBrandStore };
}

beforeEach(() => {
  vi.useRealTimers();
  m.token.mockReset().mockResolvedValue(tokenOf("a"));
  m.kit.mockReset().mockResolvedValue(KIT);
  m.sweep.mockReset().mockResolvedValue(undefined);
  m.flags["brand_kit"] = true;
  m.flags["long_video"] = true;
  m.order.length = 0;
});

describe("deviceAccount", () => {
  it("reads the stored token's account and its kit, once a page", async () => {
    const { deviceAccount, brand } = await page();
    const first = deviceAccount();
    expect(deviceAccount()).toBe(first);
    await first;
    expect(brand()).toMatchObject({ sub: "a", kit: KIT });
    expect(m.kit.mock.calls).toEqual([["a"]]);
    expect(m.token).toHaveBeenCalledTimes(1);
  });

  it("P545: the kit is drawn from here on, but not under a clip that is already at work", async () => {
    const drawn = { main: "#7294dc" };
    const idle = await page();
    await idle.deviceAccount();
    expect(idle.brand().drawn).toEqual({ main: expect.stringMatching(/^#[0-9a-f]{6}$/) as string });
    expect(idle.brand().applied).toEqual(KIT);
    const busy = await page();
    busy.useBrandStore.setState({ drawn });
    (await import("../state/clip-store")).begin("one" as never, "user");
    await busy.deviceAccount();
    expect(busy.brand()).toMatchObject({ kit: KIT, drawn, applied: null });
  });

  it("knows an account without a kit, whose token has run out long ago", async () => {
    m.kit.mockResolvedValue(null);
    const { deviceAccount, brand } = await page();
    await deviceAccount();
    expect(brand()).toMatchObject({ sub: "a", kit: null });
  });

  it.each([
    ["no token", () => Promise.resolve(undefined)],
    ["a token that cannot be read", () => Promise.resolve({ token: "x.y", storedAt: 0 })],
    ["a storage that refuses", () => Promise.reject(new Error("no storage"))],
  ])("with %s: no account, no kit, no error", async (_, answer) => {
    m.token.mockImplementation(answer);
    const { deviceAccount, brand } = await page();
    await expect(deviceAccount()).resolves.toBeUndefined();
    expect(brand()).toMatchObject({ sub: null, kit: null });
    expect(m.kit).not.toHaveBeenCalled();
  });

  it("with a kit that cannot be read: no kit, no error", async () => {
    m.kit.mockRejectedValue(new Error("no storage"));
    const { deviceAccount, brand } = await page();
    await expect(deviceAccount()).resolves.toBeUndefined();
    expect(brand()).toMatchObject({ sub: null, kit: null });
  });

  it("waits two seconds for a storage that never answers, and not a moment longer", async () => {
    vi.useFakeTimers();
    m.token.mockImplementation(never);
    const { deviceAccount, DEVICE_ACCOUNT_MS } = await page();
    expect(DEVICE_ACCOUNT_MS).toBe(2000);
    const done = vi.fn();
    void deviceAccount().then(done);
    await vi.advanceTimersByTimeAsync(1999);
    expect(done).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    expect(done).toHaveBeenCalledTimes(1);
  });

  it("takes no answer that comes after the two seconds", async () => {
    vi.useFakeTimers();
    let answer: (kit: BrandKit) => void = () => undefined;
    m.kit.mockImplementation(() => new Promise((resolve) => (answer = resolve)));
    const { deviceAccount, brand } = await page();
    const done = deviceAccount();
    await vi.advanceTimersByTimeAsync(2000);
    await done;
    answer(KIT);
    await vi.advanceTimersByTimeAsync(0);
    expect(brand()).toMatchObject({ sub: null, kit: null });
  });

  it.each([
    ["an account and its kit", () => Promise.resolve(tokenOf("a"))],
    ["nobody", () => Promise.resolve(undefined)],
    ["a storage that refuses", () => Promise.reject(new Error("no storage"))],
  ])("P551: after its read, once a page, the logos that no kit names are swept: %s", async (_, answer) => {
    m.token.mockImplementation(answer);
    m.sweep.mockRejectedValue(new Error("no storage"));
    const { deviceAccount } = await page();
    await deviceAccount();
    await deviceAccount();
    await vi.waitFor(() => {
      expect(m.sweep).toHaveBeenCalledTimes(1);
    });
  });

  it("P551: the page does not wait for the sweep", async () => {
    m.sweep.mockImplementation(never);
    const { deviceAccount, brand } = await page();
    await deviceAccount();
    expect(brand().sub).toBe("a");
  });

  it("does not write over an account that was found meanwhile", async () => {
    const { deviceAccount, brand, useBrandStore } = await page();
    const done = deviceAccount();
    useBrandStore.setState({ sub: "b", kit: null });
    await done;
    expect(brand()).toMatchObject({ sub: "b", kit: null });
  });
});

// What the start of the page does beside it is not looked at: each is a stub.
const quiet = (): Promise<void> => Promise.resolve();
vi.mock("../analytics/client", () => ({ initAnalytics: vi.fn(), track: vi.fn() }));
vi.mock("../models/model-manager", () => ({ inspect: vi.fn(quiet) }));
vi.mock("../net/api-client", () => ({ checkHealth: () => Promise.resolve({ ok: false }) }));
vi.mock("../persistence/db", () => ({ metaGet: () => Promise.resolve(undefined), metaSet: () => Promise.resolve() }));
vi.mock("../persistence/prefs-repo", () => ({ getAiPlanSwitch: () => Promise.resolve(true), getTranscriptionChoice: () => Promise.resolve("cloud") }));
vi.mock("../platform/capability", () => ({ runCapabilityCheck: () => Promise.resolve({}) }));
vi.mock("../workers/pool", () => ({ preload: () => Promise.resolve({ ok: true }) }));
vi.mock("./restore-session", () => ({ connectAccount: vi.fn(), restoreSession: vi.fn(quiet) }));
vi.mock("./continue-source", () => ({
  restoreSource: () => {
    m.order.push("restoreSource");
    return Promise.resolve();
  },
}));

describe("the start of the page", () => {
  /** `start-app.ts` on a new page, with these two files watched: which of them it loads, and when. */
  async function start(account: () => Promise<void>): Promise<void> {
    vi.resetModules();
    vi.doMock("./device-account", () => {
      m.order.push("loaded");
      return { deviceAccount: account };
    });
    vi.doMock("./brand-account", () => ({ followAccount: () => void m.order.push("followAccount") }));
    const { startApp } = await import("./start-app");
    await startApp({ restoreSession: false });
    await vi.waitFor(() => {
      expect(m.order).toContain("restoreSource");
    });
    vi.doUnmock("./device-account");
    vi.doUnmock("./brand-account");
  }

  it("knows the account and its kit before a long video is restored", async () => {
    await start(async () => {
      await new Promise((resolve) => setTimeout(resolve, 20));
      m.order.push("known");
    });
    expect(m.order.filter((step) => step !== "followAccount")).toEqual(["loaded", "known", "restoreSource"]);
    await vi.waitFor(() => {
      expect(m.order).toContain("followAccount");
    });
  });

  it("restores the long video also when the brand's own file fails", async () => {
    await start(() => Promise.reject(new Error("no such file")));
    expect(m.order).toContain("restoreSource");
  });

  it("loads nothing of the brand with the flag off", async () => {
    m.flags["brand_kit"] = false;
    await start(quiet);
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(m.order).toEqual(["restoreSource"]);
  });
});
