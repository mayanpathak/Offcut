import { afterEach, expect, it, vi } from "vitest";

import { canShareFile, SHARE_MAX_BYTES, shareFile } from "./phone-share";

/** A file that says it has this many bytes. */
const film = (size: number): File => Object.defineProperty(new File(["x"], "a.mp4", { type: "video/mp4" }), "size", { value: size });
const nav = (over: Partial<Navigator>) => { vi.stubGlobal("navigator", over); };
afterEach(() => { vi.unstubAllGlobals(); });

it("shares exactly 50 MiB and not one byte more", () => {
  nav({ canShare: () => true });
  expect(SHARE_MAX_BYTES).toBe(52_428_800);
  expect(canShareFile(film(SHARE_MAX_BYTES))).toBe(true);
  expect(canShareFile(film(SHARE_MAX_BYTES + 1))).toBe(false);
});

it("asks the browser too, and a browser that cannot be asked shares nothing", () => {
  const canShare = vi.fn(() => false);
  nav({ canShare });
  const file = film(10);
  expect(canShareFile(file)).toBe(false);
  expect(canShare).toHaveBeenCalledWith({ files: [file] });
  nav({});
  expect(canShareFile(film(10))).toBe(false);
});

it.each([
  ["shared", () => Promise.resolve()],
  ["cancelled", () => Promise.reject(new DOMException("closed", "AbortError"))],
  ["failed", () => Promise.reject(new DOMException("no tap", "NotAllowedError"))],
] as const)("answers %s", async (answer, share) => {
  nav({ share });
  expect(await shareFile(film(10))).toBe(answer);
});

it("begins inside the tap: Android's sheet is asked for before anything is waited for", () => {
  const share = vi.fn(() => Promise.resolve());
  nav({ share });
  void shareFile(film(10));
  expect(share).toHaveBeenCalledOnce();
});
