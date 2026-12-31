// @vitest-environment jsdom
// App (P531, D-1274; the audit's 5.1): a lock let go while it was still being asked for is released when it comes.
import { afterEach, describe, expect, it, vi } from "vitest";

const phone = vi.hoisted(() => ({ allowed: true }));
vi.mock("./phone", () => ({ phoneAllowed: () => phone.allowed }));

import { holdAwake } from "./wake-lock";

type Sentinel = { released: boolean; release: () => Promise<void>; addEventListener: (type: "release", cb: () => void) => void };

/** A browser whose answer to "keep the screen on" comes when the test says. */
function slowBrowser() {
  const given: Sentinel[] = [];
  const waiting: Array<(s: Sentinel) => void> = [];
  const request = vi.fn(() => new Promise<Sentinel>((resolve) => { waiting.push(resolve); }));
  Object.defineProperty(navigator, "wakeLock", { value: { request }, configurable: true });
  const answer = (): Sentinel => {
    const sentinel: Sentinel = { released: false, release: vi.fn(() => { sentinel.released = true; return Promise.resolve(); }), addEventListener: vi.fn() };
    given.push(sentinel);
    waiting.shift()?.(sentinel);
    return sentinel;
  };
  return { request, answer, given };
}

const settle = async (): Promise<void> => { for (let i = 0; i < 5; i += 1) await Promise.resolve(); };

afterEach(() => {
  phone.allowed = true;
  Reflect.deleteProperty(navigator, "wakeLock");
});

describe("holdAwake, let go before the browser answered", () => {
  it("on a phone the lock that comes late is released, and nothing listens to it", async () => {
    const browser = slowBrowser();
    const onLost = vi.fn();
    const hold = holdAwake(onLost);
    expect(browser.request).toHaveBeenCalledTimes(1);
    hold.release();
    const sentinel = browser.answer();
    await settle();
    expect(sentinel.release).toHaveBeenCalledTimes(1);
    expect(sentinel.addEventListener).not.toHaveBeenCalled();
    expect(onLost).not.toHaveBeenCalled();
    // The page shown again takes nothing: the hold is over.
    document.dispatchEvent(new Event("visibilitychange"));
    expect(browser.request).toHaveBeenCalledTimes(1);
  });

  it("on a phone a lock that is kept is not touched", async () => {
    const browser = slowBrowser();
    const hold = holdAwake(() => undefined);
    const sentinel = browser.answer();
    await settle();
    expect(sentinel.release).not.toHaveBeenCalled();
    expect(sentinel.addEventListener).toHaveBeenCalledTimes(1);
    hold.release();
    expect(sentinel.release).toHaveBeenCalledTimes(1);
  });

  it("a computer is as it was: the late lock is not released by this line", async () => {
    phone.allowed = false;
    const browser = slowBrowser();
    const hold = holdAwake(() => undefined);
    hold.release();
    const sentinel = browser.answer();
    await settle();
    expect(sentinel.release).not.toHaveBeenCalled();
    expect(sentinel.addEventListener).toHaveBeenCalledTimes(1);
  });
});
