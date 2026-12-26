// V6.10 (P547, v6.10implementation D-1126, §7.4): a picture from the person's computer becomes the logo's one form:
// its empty edges cut off, scaled to the size it has on a 1080p video, a PNG with 8 bits a channel and transparency,
// which is what the renderer reads. It is kept on this device under the first 16 hex digits of its SHA-256, and
// written before any kit names it. The picture is told by its first bytes, never by its name. An SVG is refused: it
// can carry scripts and links. Nothing here leaves the device.

import * as opfs from "../persistence/opfs";
import type { StoredLogo } from "../state/brand-store";

export const LOGO_MAX_BYTES = 5_000_000;
/** The box a logo is drawn in, in pixels of a 1080 × 1920 video (`LOGO_BOX` in the scene's `logo.rs`). */
export const LOGO_BOX = { w: 200, h: 72 } as const;
/** Under this alpha (of 255) a pixel is empty. */
const EMPTY_ALPHA = 8;
/** A larger picture is read at this size: its edges are found as well, and it does not fill the memory. */
const READ_MAX_SIDE = 2_000;
/** As much of a file as its kind is told by; an SVG may begin with a comment. */
const HEAD_BYTES = 1_024;

export type LogoRefusal = "not_a_picture" | "too_large" | "svg" | "no_room" | "failed";
/** `opaque`: the picture has no transparent place, so it shows as a box. */
export type LogoTaken = { logo: StoredLogo; opaque: boolean } | { refused: LogoRefusal };

type Box = { x: number; y: number; w: number; h: number };
type Size = { w: number; h: number };
/** An opened picture: `shrink` is the scale it was read at. */
export type OpenedLogo = Size & { rgba: Uint8ClampedArray; shrink: number; png(box: Box, size: Size): Promise<Blob>; close(): void };
export type IntakeDeps = { open(file: Blob): Promise<OpenedLogo>; write(path: string, png: Blob): Promise<void> };

const PNG_HEAD = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
const JPEG_HEAD = [0xff, 0xd8, 0xff];
const startsWith = (bytes: Uint8Array, head: readonly number[]): boolean => head.every((byte, i) => bytes[i] === byte);

/** What the first bytes say: a picture this takes, an SVG, or neither. */
export function logoKind(head: Uint8Array): "picture" | "svg" | undefined {
  const text = new TextDecoder("latin1").decode(head);
  if (startsWith(head, PNG_HEAD) || startsWith(head, JPEG_HEAD) || (text.startsWith("RIFF") && text.slice(8, 12) === "WEBP")) {
    return "picture";
  }
  return /<svg[\s>]/iu.test(text) ? "svg" : undefined;
}

/** The smallest box that holds every pixel that is not empty; `undefined` when all are. */
export function filledBox(rgba: Uint8ClampedArray, { w, h }: Size): Box | undefined {
  let [left, top, right, bottom] = [w, h, -1, -1];
  for (let i = 3; i < w * h * 4; i += 4) {
    if ((rgba[i] ?? 0) >= EMPTY_ALPHA) {
      const x = ((i - 3) / 4) % w;
      const y = Math.floor((i - 3) / 4 / w);
      left = Math.min(left, x);
      right = Math.max(right, x);
      top = Math.min(top, y);
      bottom = Math.max(bottom, y);
    }
  }
  return right < 0 ? undefined : { x: left, y: top, w: right - left + 1, h: bottom - top + 1 };
}

/** The size a logo is stored at: its own shape in the box, never enlarged beyond its own pixels. */
export function logoSize({ w, h }: Size): Size {
  const scale = Math.min(LOGO_BOX.w / w, LOGO_BOX.h / h, 1);
  return { w: Math.max(1, Math.round(w * scale)), h: Math.max(1, Math.round(h * scale)) };
}

function hasNoEmptyPlace(rgba: Uint8ClampedArray): boolean {
  for (let i = 3; i < rgba.length; i += 4) {
    if ((rgba[i] ?? 0) < EMPTY_ALPHA) {
      return false;
    }
  }
  return true;
}

async function sha16Of(png: Blob): Promise<string> {
  const hash = new Uint8Array(await crypto.subtle.digest("SHA-256", await png.arrayBuffer()));
  return Array.from(hash.subarray(0, 8), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

export function createTakeLogo(deps: IntakeDeps): (file: Blob) => Promise<LogoTaken> {
  async function made(file: Blob): Promise<{ png: Blob; size: Size; opaque: boolean } | undefined> {
    const picture = await deps.open(file);
    try {
      const box = filledBox(picture.rgba, picture);
      if (box === undefined) {
        return undefined;
      }
      // The size by the picture's own pixels, also when it was read smaller.
      const size = logoSize({ w: box.w / picture.shrink, h: box.h / picture.shrink });
      return { png: await picture.png(box, size), size, opaque: hasNoEmptyPlace(picture.rgba) };
    } finally {
      picture.close();
    }
  }

  return async (file) => {
    const kind = logoKind(new Uint8Array(await file.slice(0, HEAD_BYTES).arrayBuffer()));
    if (kind !== "picture") {
      return { refused: kind === "svg" ? "svg" : "not_a_picture" };
    }
    if (file.size > LOGO_MAX_BYTES) {
      return { refused: "too_large" };
    }
    // Bytes that begin like a picture and are none, or one this browser cannot open: the same answer.
    const logo = await made(file).catch(() => undefined);
    if (logo === undefined) {
      return { refused: "not_a_picture" };
    }
    const sha16 = await sha16Of(logo.png);
    try {
      await deps.write(opfs.brandLogoPath(sha16), logo.png);
    } catch (error) {
      return { refused: error instanceof opfs.OpfsError && error.kind === "quota" ? "no_room" : "failed" };
    }
    return { logo: { sha16, ...logo.size }, opaque: logo.opaque };
  };
}

function canvasOf({ w, h }: Size): { canvas: OffscreenCanvas; pen: OffscreenCanvasRenderingContext2D } {
  const canvas = new OffscreenCanvas(w, h);
  const pen = canvas.getContext("2d", { willReadFrequently: true });
  if (pen === null) {
    throw new Error("no 2d context");
  }
  pen.imageSmoothingQuality = "high";
  return { canvas, pen };
}

/** The browser's own reading and drawing. */
async function openLogo(file: Blob): Promise<OpenedLogo> {
  const bitmap = await createImageBitmap(file);
  const shrink = Math.min(1, READ_MAX_SIDE / Math.max(bitmap.width, bitmap.height));
  const read = { w: Math.max(1, Math.round(bitmap.width * shrink)), h: Math.max(1, Math.round(bitmap.height * shrink)) };
  const { pen } = canvasOf(read);
  pen.drawImage(bitmap, 0, 0, read.w, read.h);
  return {
    ...read,
    shrink,
    rgba: pen.getImageData(0, 0, read.w, read.h).data,
    png: async (box, size) => {
      const { canvas, pen: small } = canvasOf(size);
      // From the picture itself, not from the smaller reading.
      small.drawImage(bitmap, box.x / shrink, box.y / shrink, box.w / shrink, box.h / shrink, 0, 0, size.w, size.h);
      return canvas.convertToBlob({ type: "image/png" });
    },
    close: () => {
      bitmap.close();
    },
  };
}

/** The kept picture, for the form to show; `undefined` when its file cannot be read. */
export function logoPicture(sha16: string): Promise<Blob | undefined> {
  return opfs.getFile(opfs.brandLogoPath(sha16)).catch(() => undefined);
}

/** The page's: `file` as the person's logo, on this device, or why not. It never rejects. */
export const takeLogo = createTakeLogo({ open: openLogo, write: opfs.writePoster });
