// V6.8 (v6.8implementation D-856 to D-858, D-879; P396): the worker that takes
// in one file: a video is copied into the private storage, described, asked of
// the browser, and one frame of it decoded by the very code that will show it;
// a picture is redrawn once. It answers with what the file is and a small JPEG
// of it, and it ends with its one job. It opens no graphics device and no
// session. It is never told the file's name.

import type { DurMs, Rotation, TimeMs } from "../gen/domain";
import { fileHandle, OpfsError, paths } from "../persistence/opfs";
import { type AssetDetail, loadRender } from "../wasm/load-render";
import { giveOneIndex } from "./asset-index";
import type { AssetWorkerAnswer, AssetWorkerRequest, TakeAsk, TakenAsset, TakeRefusal, TakeResult } from "./asset-protocol";
import { hdrBrollOk, tooLargeForBroll } from "./media/phone-hevc";
import { closeVideo, LONGEST_SIDE, openVideo } from "./render/asset-feed";
import { normalPicture, standInEngine } from "./render/phone-hdr";
import { WorkerFailure } from "./rpc-worker";

/** The longest video taken in (D-856). */
const LONGEST_MS = 120_000;
/** The long side of the small picture (D-858), and how it and a redrawn picture are written. */
const THUMB_PX = 320;
const THUMB_QUALITY = 0.8;
const PICTURE_QUALITY = 0.95;
/** A decoded frame may differ this much in shape from what the file says of itself. */
const SHAPE_TOLERANCE = 0.02;
/** The brightness curves of HDR, as the browser names them. */
const HDR_TRANSFERS = ["pq", "hlg"];

// `self` is typed as a window, because the app is compiled with both libraries.
type Scope = {
  postMessage(message: AssetWorkerAnswer): void;
  addEventListener(type: "message", listener: (event: MessageEvent<AssetWorkerRequest>) => void): void;
};
const scope: Scope = self;

class Refused extends Error {
  constructor(readonly why: TakeRefusal) {
    super(why);
  }
}
class Cancelled extends Error {}

let cancelled = false;
function goOn(): void {
  if (cancelled) {
    throw new Cancelled();
  }
}

/** Writes `file` as the item's, whole. */
async function store(id: string, file: Blob): Promise<void> {
  const handle = await (await fileHandle(paths.assetSource(id), { create: true })).createSyncAccessHandle();
  try {
    handle.truncate(0);
    let at = 0;
    const reader = file.stream().getReader();
    for (let piece = await reader.read(); !piece.done; piece = await reader.read()) {
      goOn();
      if (handle.write(piece.value, { at }) !== piece.value.length) {
        throw new OpfsError("quota", undefined);
      }
      at += piece.value.length;
    }
    handle.flush();
  } finally {
    handle.close();
  }
}

/** QT1 (D-885): a film saved in pieces becomes one the app reads. How large the stored copy is now. */
async function indexed(id: string): Promise<number> {
  const handle = await (await fileHandle(paths.assetSource(id), { create: false })).createSyncAccessHandle();
  try {
    if (giveOneIndex(handle)) {
      handle.flush();
    }
    return handle.getSize();
  } finally {
    handle.close();
  }
}

async function describe(id: string): Promise<AssetDetail> {
  const api = await loadRender();
  const file = await fileHandle(paths.assetSource(id), { create: false });
  const handle = await file.createSyncAccessHandle();
  try {
    return api.describeAsset(handle);
  } finally {
    handle.close();
  }
}

const turned = (rotation: Rotation): boolean => rotation === "r90" || rotation === "r270";
const QUARTERS: Record<Rotation, number> = { r0: 0, r90: 1, r180: 2, r270: 3 };

/** The size of a picture whose long side is at most `longest`: never larger than it was. */
export function fitted(width: number, height: number, longest: number): { width: number; height: number } {
  const scale = Math.min(1, longest / Math.max(width, height));
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) };
}

/** `image`, shown upright at `width` x `height` on white, as a JPEG. */
async function drawn(
  image: CanvasImageSource,
  { width, height }: { width: number; height: number },
  quality: number,
  rotation: Rotation = "r0",
): Promise<Blob> {
  const canvas = new OffscreenCanvas(width, height);
  const context = canvas.getContext("2d");
  if (context === null) {
    throw new Refused("failed");
  }
  context.fillStyle = "#ffffff";
  context.fillRect(0, 0, width, height);
  context.translate(width / 2, height / 2);
  context.rotate((QUARTERS[rotation] * Math.PI) / 2);
  const [w, h] = turned(rotation) ? [height, width] : [width, height];
  context.drawImage(image, -w / 2, -h / 2, w, h);
  return canvas.convertToBlob({ type: "image/jpeg", quality });
}

/** The first frame, as the B-roll's own code decodes it (`asset-feed.ts`); its shape must be the file's. */
async function firstPicture(id: string, detail: AssetDetail): Promise<Blob> {
  const { width, height, rotation, duration } = detail;
  const video = await openVideo({ id, picture: false, width, height, rotation, duration, start: 0 as DurMs });
  try {
    const frame = await video.source.frameAtBlocking(video.firstMs as TimeMs);
    // A file may be HDR and not say so where `describe_asset` reads it: the picture itself does.
    if (HDR_TRANSFERS.includes(String(frame.colorSpace.transfer)) && !hdrBrollOk()) {
      throw new Refused("hdr");
    }
    const [w, h] = turned(rotation) ? [frame.displayHeight, frame.displayWidth] : [frame.displayWidth, frame.displayHeight];
    if (Math.abs((w * height) / (h * width) - 1) > SHAPE_TOLERANCE) {
      throw new Refused("unreadable");
    }
    return await drawn(normalPicture(frame), fitted(width, height, THUMB_PX), THUMB_QUALITY, rotation);
  } finally {
    closeVideo(video);
  }
}

async function takeVideo({ id, file }: TakeAsk): Promise<TakenAsset> {
  await store(id, file);
  const bytes = await indexed(id);
  scope.postMessage({ type: "written" });
  const detail = await describe(id);
  goOn();
  const { width, height, rotation, duration } = detail;
  if (duration > LONGEST_MS) {
    throw new Refused("too_long");
  }
  if (Math.max(width, height) > LONGEST_SIDE) {
    throw new Refused("too_many_pixels");
  }
  if (detail.is_hdr && !hdrBrollOk()) {
    throw new Refused("hdr");
  }
  const [codedWidth, codedHeight] = turned(rotation) ? [height, width] : [width, height];
  // App (P501, D-1249): only a phone is asked.
  if (await tooLargeForBroll(detail.video_codec_string, codedWidth, codedHeight)) {
    throw new Refused("too_many_pixels");
  }
  const { supported } = await VideoDecoder.isConfigSupported({ codec: detail.video_codec_string, codedWidth, codedHeight });
  if (supported !== true) {
    throw new Refused("unreadable");
  }
  standInEngine(detail.video_codec_string);
  const thumb = await firstPicture(id, detail);
  return { picture: false, width, height, rotation, duration, bytes, thumb };
}

/** A picture is redrawn once, and only that copy is kept: upright, on white, at most `LONGEST_SIDE` (D-857). */
async function takePicture({ id, file }: TakeAsk): Promise<TakenAsset> {
  // The browser turns it as its file says.
  const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  let copy: Blob;
  let thumb: Blob;
  const size = fitted(bitmap.width, bitmap.height, LONGEST_SIDE);
  try {
    goOn();
    copy = await drawn(bitmap, size, PICTURE_QUALITY);
    thumb = await drawn(bitmap, fitted(size.width, size.height, THUMB_PX), THUMB_QUALITY);
  } finally {
    bitmap.close();
  }
  await store(id, copy);
  scope.postMessage({ type: "written" });
  return { picture: true, width: size.width, height: size.height, rotation: "r0", duration: 0, bytes: copy.size, thumb } as TakenAsset;
}

/** What `thrown` says of the file or of the disk. */
function refusalOf(thrown: unknown, picture: boolean): TakeRefusal {
  if (thrown instanceof Refused) {
    return thrown.why;
  }
  if ((thrown instanceof OpfsError && thrown.kind === "quota") || (thrown instanceof DOMException && thrown.name === "QuotaExceededError")) {
    return "no_room";
  }
  const code = thrown instanceof WorkerFailure ? thrown.code : (thrown as { code?: unknown } | undefined)?.code;
  if (code === "E_DECODE_VIDEO") {
    return "unreadable";
  }
  // `createImageBitmap` of what is no picture, or of one that is damaged.
  if (picture && thrown instanceof DOMException && ["InvalidStateError", "EncodingError"].includes(thrown.name)) {
    return "unreadable_picture";
  }
  return "failed";
}

/** Takes the file of `ask` in. It rejects never. Exported for `asset.worker.test.ts`; nothing in the app imports a worker file. */
export async function take(ask: TakeAsk): Promise<TakeResult> {
  try {
    const taken = await (ask.picture ? takePicture(ask) : takeVideo(ask));
    goOn();
    return { taken };
  } catch (thrown) {
    return thrown instanceof Cancelled || cancelled ? { cancelled: true } : { refused: refusalOf(thrown, ask.picture) };
  }
}

scope.addEventListener("message", ({ data }) => {
  switch (data.type) {
    case "take":
      void take(data.ask).then((result) => scope.postMessage({ type: "done", result }));
      break;
    case "cancel":
      cancelled = true;
      break;
    default:
      break;
  }
});
