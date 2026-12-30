import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { isAndroidPhone, shownAsApp } from "./phone";

describe("isAndroidPhone", () => {
  it.each([
    [true, "Android", true],
    // A tablet, a computer, an iPhone (no hints at all), a phone of another system.
    [false, "Android", false],
    [false, "Windows", false],
    [true, "iOS", false],
    [true, "Windows", false],
    [undefined, "Android", false],
    [true, undefined, false],
    [undefined, undefined, false],
  ])("mobile %s on %s: %s", (mobile, platform, is) => {
    expect(isAndroidPhone({ mobile, platform })).toBe(is);
  });
});

describe("shownAsApp: each of its signs alone", () => {
  const none = () => false;
  it.each(["(display-mode: standalone)", "(display-mode: fullscreen)"])("%s", (mode) => {
    expect(shownAsApp((query) => query === mode, "", false)).toBe(true);
  });
  it("opened by the package or by the test package, and by no other app", () => {
    expect(shownAsApp(none, "android-app://com.offcut.app", false)).toBe(true);
    expect(shownAsApp(none, "android-app://com.offcut.app.debug/", false)).toBe(true);
    expect(shownAsApp(none, "android-app://com.google.android.gm/", false)).toBe(false);
    expect(shownAsApp(none, "https://com.offcut.app/", false)).toBe(false);
  });
  it("seen inside the app earlier in this visit", () => {
    expect(shownAsApp(none, "", true)).toBe(true);
    expect(shownAsApp(none, "", false)).toBe(false);
  });
});

describe("what a phone may do, and prices", () => {
  beforeEach(() => {
    vi.resetModules();
  });
  afterEach(() => {
    vi.resetModules();
  });

  it("starts as on a computer: not let in, prices shown", async () => {
    const phone = await import("./phone");
    expect([phone.phoneAllowed(), phone.pricesHidden(), phone.landingPricesHidden()]).toEqual([false, false, false]);
  });
  it("a phone that is withdrawn is refused again, and its prices stay hidden", async () => {
    const phone = await import("./phone");
    phone.allowPhone();
    phone.hidePrices(false);
    expect(phone.phoneAllowed()).toBe(true);
    phone.withdrawPhone();
    expect([phone.phoneAllowed(), phone.pricesHidden()]).toEqual([false, true]);
  });
  it("the landing page loses its prices only inside the app", async () => {
    const phone = await import("./phone");
    phone.hidePrices(false);
    expect(phone.landingPricesHidden()).toBe(false);
    phone.hidePrices(true);
    expect(phone.landingPricesHidden()).toBe(true);
  });
  it("paying is open on /plans alone, on a phone alone, and never inside the app (D-1236)", async () => {
    const phone = await import("./phone");
    const close = phone.openPaying();
    // A computer: its prices are not hidden, and nothing was ever closed to it.
    expect(phone.payingOpen()).toBe(false);
    phone.hidePrices(false);
    expect(phone.payingOpen()).toBe(true);
    phone.hidePrices(true);
    expect(phone.payingOpen()).toBe(false);
    phone.hidePrices(false);
    close();
    expect(phone.payingOpen()).toBe(false);
    // Ended twice, it does not end another page's.
    phone.openPaying();
    close();
    expect(phone.payingOpen()).toBe(true);
  });
});
