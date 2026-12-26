// App (docs/app §6.8, §10; D-1039, D-1087, AP-23): a phone's own recordings, on the page's side. Whether HDR is taken, and
// whether this phone's video hardware can play the file, asked before anything is paid for. On a computer: never.

import type { ClipInfo, RejectReason, SourceReject } from "../gen/domain";
import { phoneState } from "../state/phone-store";
import { HDR_ROUTE, type HdrRoute, narrowBrowser } from "../workers/media/phone-hevc";
import { pool } from "../workers/pool";

/** HDR is taken: in phone mode only. */
export function hdrOk(route: HdrRoute = HDR_ROUTE): boolean {
  return phoneState().phone && route === "accepted";
}

/** What a file says of its picture; a clip's facts and a long video's both have it. */
export type Filmed = Pick<ClipInfo, "video_codec_string" | "display_width" | "display_height" | "rotation">;

/** The long side of Full HD: every phone plays its own recordings of that size. */
const FULL_HD = 1920;
/** HEVC Main 10, as `hvc1.2.…` or `hev1.2.…`: what phones film HDR in. */
const TEN_BIT = /^(hvc1|hev1)\.2\./;
const HEVC = /^(hvc1|hev1)\./;
/** An upright Full HD recording in it. */
const TEN_BIT_FULL_HD = { codec: "hvc1.2.4.L123.B0", codedWidth: 1080, codedHeight: 1920 };

/**
 * Asked in general, Chrome says a phone can play 4K when it cannot; asked for the phone's own video hardware and the file's
 * size, it says the truth (TE-74). A question that cannot be asked refuses nothing.
 */
async function plays(picture: { codec: string; codedWidth: number; codedHeight: number }): Promise<boolean> {
  try {
    return (await VideoDecoder.isConfigSupported({ ...picture, hardwareAcceleration: "prefer-hardware" })).supported !== false;
  } catch {
    return true;
  }
}

/**
 * On a 32-bit phone the sound engine is made before anything else (D-1085): a mix needs up to 310 MB of addresses in one
 * piece, and once a page was loaded again there are 376 to 440 at its start, which the work on a video soon breaks up. So
 * the phone's boot asks on `/app`, and a video that is taken asks again, for whoever came from another page.
 * `mixVersion` only makes the engine. If it cannot be made now, the work makes it later, as everywhere else.
 */
export async function soundFirst(narrow: () => boolean = narrowBrowser): Promise<void> {
  if (narrow()) {
    await pool.audio.mixVersion().catch(() => undefined);
  }
}

/** Why this phone cannot play the video it was given, or `undefined`: then its work begins, with the sound engine's room taken. */
export async function phoneRefusal(file: Filmed, narrow: () => boolean = narrowBrowser): Promise<RejectReason | SourceReject | undefined> {
  if (!phoneState().phone) {
    return undefined;
  }
  const refusal = await unplayable(file);
  if (refusal === undefined) {
    await soundFirst(narrow);
  }
  return refusal;
}

async function unplayable(file: Filmed): Promise<RejectReason | SourceReject | undefined> {
  const { video_codec_string: codec, display_width: width, display_height: height, rotation } = file;
  const large = Math.max(width, height) > FULL_HD;
  if (!large && !HEVC.test(codec)) {
    // H.264 up to Full HD: the start's own check of this phone has asked it.
    return undefined;
  }
  const turned = rotation === "r90" || rotation === "r270";
  if (await plays({ codec, codedWidth: turned ? height : width, codedHeight: turned ? width : height })) {
    return undefined;
  }
  if (TEN_BIT.test(codec) && !(large && (await plays(TEN_BIT_FULL_HD)))) {
    return "REJECT_HDR";
  }
  return large ? "REJECT_RESOLUTION" : "REJECT_HEVC";
}
