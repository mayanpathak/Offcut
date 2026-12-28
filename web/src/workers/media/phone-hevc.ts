// App (docs/app §6.8; D-1001, D-1039, D-1058, AP-23): which of a phone's own recordings the workers take. HEVC, HDR or not,
// is taken on an Android phone, on a build with `phone` on; a computer keeps today's refusals. A worker knows by itself that
// it is on a phone (D-1037), so no message carries it. HDR is made normal colour in `workers/render/phone-hdr.ts` (D-1086).

import { onPhone } from "../../wasm/phone-engine";

/** For the page's side, which may not read `wasm/` itself. */
export { narrowBrowser } from "../../wasm/phone-engine";

export type HdrRoute = "accepted" | "refused";
/** The founder, 2026-12-26 (AP-23): "I want the HDR video to be accepted." */
export const HDR_ROUTE: HdrRoute = "accepted";

/** A short HEVC clip is taken. */
export function hevcClipOk(): boolean {
  return onPhone();
}

/** An HDR video of one's own is taken as B-roll. The route is a parameter so that a test can ask both. */
export function hdrBrollOk(route: HdrRoute = HDR_ROUTE): boolean {
  return onPhone() && route === "accepted";
}

/** The long side of Full HD: every phone plays its own recordings of that size. */
const FULL_HD = 1920;

/**
 * P501 (TE-80, D-1249): an own clip over Full HD that this phone's video hardware cannot play. Asked in general, Chrome says
 * yes and the first picture then fails; asked for the hardware, it says the truth (TE-74). A question that cannot be asked
 * refuses nothing.
 */
export async function tooLargeForBroll(codec: string, codedWidth: number, codedHeight: number): Promise<boolean> {
  if (!onPhone() || Math.max(codedWidth, codedHeight) <= FULL_HD) {
    return false;
  }
  try {
    return (await VideoDecoder.isConfigSupported({ codec, codedWidth, codedHeight, hardwareAcceleration: "prefer-hardware" })).supported === false;
  } catch {
    return false;
  }
}
