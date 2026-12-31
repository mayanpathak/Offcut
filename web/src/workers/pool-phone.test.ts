// App (P476): how long a call waits for a busy worker. On a phone the first picture holds the render worker about 2 s.

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["setTimeout", "performance"] });
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("a call that meets a busy worker", () => {
  it.each([
    ["on a phone", true, true, true],
    ["on a computer", true, false, false],
    ["with the flag off", false, true, false],
  ])("%s: a worker busy for 4 seconds is waited for: %4$s", async (_what, phone, mobile, waits) => {
    vi.resetModules();
    vi.stubGlobal("__OFFCUT_FEATURES__", { phone });
    vi.stubGlobal("navigator", { userAgentData: { mobile, platform: mobile ? "Android" : "Windows" } });
    const { whenFree } = await import("./pool");
    const { WorkerCallError } = await import("./rpc");
    const free = performance.now() + 4_000;
    const answer = whenFree(() =>
      performance.now() < free ? Promise.reject(new WorkerCallError({ code: "E_INTERNAL", stage: "preview", retryable: false, detail: "Busy" })) : Promise.resolve("done"),
    ).catch(() => "refused");
    await vi.advanceTimersByTimeAsync(5_000);
    expect(await answer).toBe(waits ? "done" : "refused");
  });
});
