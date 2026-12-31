import { afterEach, describe, expect, it, vi } from "vitest";

/** The answers as a build with `phone` on or off gives them, on a device with these hints. */
async function answersOn(phone: boolean, mobile: boolean) {
  vi.resetModules();
  vi.stubGlobal("__OFFCUT_FEATURES__", { phone });
  vi.stubGlobal("navigator", { userAgentData: { mobile, platform: mobile ? "Android" : "Windows" } });
  const { hevcClipOk, hdrBrollOk, HDR_ROUTE } = await import("./phone-hevc");
  return { hevc: hevcClipOk(), hdr: hdrBrollOk(), refused: hdrBrollOk("refused"), HDR_ROUTE };
}
afterEach(() => {
  vi.unstubAllGlobals();
});

describe("a phone's own recordings, in the workers", () => {
  it("are taken on a phone; the route's constant is the founder's", async () => {
    expect(await answersOn(true, true)).toEqual({ hevc: true, hdr: true, refused: false, HDR_ROUTE: "accepted" });
  });
  it.each([
    ["a computer", true, false],
    ["a phone, the flag off", false, true],
    ["a computer, the flag off", false, false],
  ])("%s: today's refusals", async (_what, phone, mobile) => {
    expect(await answersOn(phone, mobile)).toMatchObject({ hevc: false, hdr: false });
  });
});

describe("an own clip too large for this phone (P501, TE-80)", () => {
  /** What `isConfigSupported` answers to the question about the phone's own hardware; in general it always says yes. */
  async function asked(phone: boolean, hardware: boolean | "throws", width: number, height: number) {
    vi.resetModules();
    vi.stubGlobal("__OFFCUT_FEATURES__", { phone: true });
    vi.stubGlobal("navigator", { userAgentData: { mobile: phone, platform: phone ? "Android" : "Windows" } });
    const ask = vi.fn((config: VideoDecoderConfig) =>
      hardware === "throws" ? Promise.reject(new TypeError("no")) : Promise.resolve({ supported: config.hardwareAcceleration !== "prefer-hardware" || hardware }),
    );
    vi.stubGlobal("VideoDecoder", { isConfigSupported: ask });
    const { tooLargeForBroll } = await import("./phone-hevc");
    return [await tooLargeForBroll("hvc1.1.6.L150.B0", width, height), ask.mock.calls.length];
  }
  it("is refused only where the phone's hardware says no", async () => {
    expect(await asked(true, false, 2160, 3840)).toEqual([true, 1]);
    expect(await asked(true, true, 2160, 3840)).toEqual([false, 1]);
    expect(await asked(true, "throws", 3840, 2160)).toEqual([false, 1]);
  });
  it("Full HD is not asked, and a computer never", async () => {
    expect(await asked(true, false, 1080, 1920)).toEqual([false, 0]);
    expect(await asked(false, false, 2160, 3840)).toEqual([false, 0]);
  });
});
