// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from "vitest";

const hints = vi.hoisted<{ mobile: boolean | undefined; platform: string | undefined }>(() => ({ mobile: true, platform: "Android" }));
vi.mock("../platform/capability", () => ({
  browserProbe: { mobileHint: () => hints.mobile, platformHint: () => hints.platform },
}));

/** Every import is new: what the module keeps is set once a visit. */
async function visit(mode = "browser") {
  vi.resetModules();
  window.matchMedia = ((query: string) => ({ matches: query === `(display-mode: ${mode})` })) as typeof window.matchMedia;
  const start = await import("./start-phone");
  const { phoneState } = await import("../state/phone-store");
  const { phoneAllowed } = await import("../platform/phone");
  return { ...start, phoneState, phoneAllowed };
}

beforeEach(() => {
  window.sessionStorage.clear();
  hints.mobile = true;
  hints.platform = "Android";
});

describe("decidePhone", () => {
  it("an Android phone's Chrome: a phone, outside the app, let in, no price", async () => {
    const v = await visit();
    expect(v.phoneState()).toBe(v.PHONE_OFF);
    expect(v.decidePhone()).toEqual({ phone: true, inApp: false });
    expect(v.phoneState()).toEqual({ phone: true, inApp: false });
    expect([v.phoneAllowed(), v.pricesHidden(), v.landingPricesHidden()]).toEqual([true, true, false]);
  });
  it("inside the app when a test says so before the page loads", async () => {
    window.__offcutDev = { phoneSeed: { inApp: true } } as unknown as NonNullable<Window["__offcutDev"]>;
    const v = await visit();
    expect(v.decidePhone()).toEqual({ phone: true, inApp: true });
    delete window.__offcutDev;
  });
  it("inside the app, and still inside it when a later page of the visit gives no sign", async () => {
    const first = await visit("fullscreen");
    expect(first.decidePhone()).toEqual({ phone: true, inApp: true });
    expect(first.landingPricesHidden()).toBe(true);
    const later = await visit();
    expect(later.decidePhone()).toEqual({ phone: true, inApp: true });
  });
  it.each([
    ["a computer", false, "Windows"],
    ["a tablet", false, "Android"],
    ["an iPhone", undefined, undefined],
  ])("%s: nothing is set", async (_name, mobile, platform) => {
    hints.mobile = mobile;
    hints.platform = platform;
    const v = await visit("standalone");
    expect(v.decidePhone()).toBe(v.PHONE_OFF);
    expect(v.phoneState()).toBe(v.PHONE_OFF);
    expect([v.phoneAllowed(), v.pricesHidden(), v.landingPricesHidden()]).toEqual([false, false, false]);
    expect(window.sessionStorage.length).toBe(0);
  });
  it("a phone with the denied mark is none, and sees no price all the same", async () => {
    const before = await visit();
    before.mark(before.DENIED_MARK);
    const v = await visit();
    expect(v.decidePhone()).toBe(v.PHONE_OFF);
    expect([v.phoneAllowed(), v.pricesHidden()]).toEqual([false, true]);
  });
  it("storage that throws is no mark and no failure", async () => {
    const closed = vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new DOMException("closed", "SecurityError");
    });
    const v = await visit();
    expect(v.decidePhone()).toEqual({ phone: true, inApp: false });
    closed.mockRestore();
  });
});

describe("denyPhone", () => {
  it("takes the phone back before the app starts: the gate, the store, the root; the prices stay hidden", async () => {
    const v = await visit();
    v.decidePhone();
    v.setPhoneRoot(() => null as never);
    expect(v.phoneRoot()).not.toBeNull();
    v.denyPhone();
    expect([v.phoneState(), v.phoneRoot(), v.phoneAllowed(), v.pricesHidden()]).toEqual([v.PHONE_OFF, null, false, true]);
  });
});
