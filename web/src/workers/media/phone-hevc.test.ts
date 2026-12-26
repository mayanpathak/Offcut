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
