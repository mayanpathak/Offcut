import { afterEach, describe, expect, it, vi } from "vitest";

/** The detector's runtime as a build with `phone` on or off loads it, on a device with these hints. */
async function filesOn(phone: boolean, hints: { mobile: boolean; platform: string }) {
  vi.resetModules();
  vi.stubGlobal("__OFFCUT_FEATURES__", { phone });
  vi.stubGlobal("navigator", { userAgentData: hints });
  return (await import("./vision-runtime")).runtimeFiles("https://x");
}
const PHONE = { mobile: true, platform: "Android" };

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("the face detector's runtime (D-1085)", () => {
  it("is the processor-only build on an Android phone", async () => {
    const files = await filesOn(true, PHONE);
    expect(files.mjs).toMatch(/\/ort-wasm-simd-threaded\.mjs$/);
    expect(files.wasm).toMatch(/\/ort-wasm-simd-threaded\.wasm$/);
  });

  it("is today's build on a computer, and with the flag off", async () => {
    const today = /\/ort-wasm-simd-threaded\.asyncify\.wasm$/;
    expect((await filesOn(true, { mobile: false, platform: "Windows" })).wasm).toMatch(today);
    expect((await filesOn(false, PHONE)).wasm).toMatch(today);
  });
});
