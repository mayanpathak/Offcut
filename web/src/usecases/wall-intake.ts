// V6.11 (P582; D-1192, D-1193, §9.2): a picture from the person's computer
// becomes a wall: stood up as its data says, a JPEG no larger than the look can
// use, kept on this device by its hash. It is told by its first bytes, never by
// its name. Beside it the two ready walls, from our own address. The panel gets
// all walls from here. No picture leaves the computer.

import type { WallRef } from "../persistence/room-files";
import { keepWall, listWalls, openWall, removeWall } from "../persistence/walls-repo";
import type { WallAsk } from "../workers/bake/bake-protocol";
import { logoKind } from "./brand-logo-intake";

export { listWalls, openWall, removeWall };

export const WALL_MAX_BYTES = 20_000_000;
/** What the look can use at most: the short's picture and a half (§7.3). */
const MOST = { w: 1632, h: 2880 } as const;
/** No side is longer than this, whatever the picture's shape: every graphics chip takes it. */
const SIDE_MAX = 5_760;
const QUALITY = 0.88;
/** On its short side; a smaller one will look soft. */
const SMALL_UNDER = 720;
const HEAD_BYTES = 1_024;
const HEIC_BRANDS = ["heic", "heix", "hevc", "hevx", "heim", "heis", "mif1", "msf1"];

export type WallRefusal = "kind" | "heic" | "too_big" | "unreadable" | "no_room";
export type WallTaken = { sha16: string; small: boolean } | { refused: WallRefusal };
type Size = { w: number; h: number };
export type OpenedWall = Size & { jpeg: (size: Size) => Promise<Blob>; close: () => void };
export type IntakeDeps = { open: (file: Blob) => Promise<OpenedWall>; keep: typeof keepWall };

/** An iPhone's photo: a box "ftyp" with one of its brands. */
function isHeic(head: Uint8Array): boolean {
  const text = new TextDecoder("latin1").decode(head.subarray(4, 12));
  return text.startsWith("ftyp") && HEIC_BRANDS.includes(text.slice(4));
}

/** The size it is kept at: it still fills the largest wall, so a wide picture stays wide; it is never enlarged. */
export function wallSize({ w, h }: Size): Size {
  const scale = Math.min(1, Math.max(MOST.w / w, MOST.h / h), SIDE_MAX / Math.max(w, h));
  return { w: Math.max(1, Math.round(w * scale)), h: Math.max(1, Math.round(h * scale)) };
}

async function sha16Of(file: Blob): Promise<string> {
  const hash = new Uint8Array(await crypto.subtle.digest("SHA-256", await file.arrayBuffer()));
  return Array.from(hash.subarray(0, 8), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

export function createTakeWall({ open, keep }: IntakeDeps): (file: Blob) => Promise<WallTaken> {
  return async (file) => {
    const head = new Uint8Array(await file.slice(0, HEAD_BYTES).arrayBuffer().catch(() => new ArrayBuffer(0)));
    if (head.length === 0) {
      return { refused: "unreadable" };
    }
    if (logoKind(head) !== "picture") {
      return { refused: isHeic(head) ? "heic" : "kind" };
    }
    if (file.size > WALL_MAX_BYTES) {
      return { refused: "too_big" };
    }
    try {
      const picture = await open(file);
      try {
        const jpeg = await picture.jpeg(wallSize(picture));
        const sha16 = await sha16Of(jpeg);
        await keep(sha16, jpeg);
        return { sha16, small: Math.min(picture.w, picture.h) < SMALL_UNDER };
      } finally {
        picture.close();
      }
    } catch (thrown) {
      return { refused: thrown instanceof Error && "kind" in thrown && thrown.kind === "quota" ? "no_room" : "unreadable" };
    }
  };
}

/** The browser's own reading, which turns a photo as its data says. */
async function openPicture(file: Blob): Promise<OpenedWall> {
  const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  return {
    w: bitmap.width,
    h: bitmap.height,
    jpeg: ({ w, h }) => {
      const canvas = new OffscreenCanvas(w, h);
      const pen = canvas.getContext("2d");
      if (pen === null) {
        throw new Error("no 2d context");
      }
      // Where a picture is see-through a JPEG would be black.
      pen.fillStyle = "#ffffff";
      pen.fillRect(0, 0, w, h);
      pen.imageSmoothingQuality = "high";
      pen.drawImage(bitmap, 0, 0, w, h);
      return canvas.convertToBlob({ type: "image/jpeg", quality: QUALITY });
    },
    close: () => bitmap.close(),
  };
}

/** `file` as one of the person's walls, or why not. It never rejects. */
export const takeWall = createTakeWall({ open: openPicture, keep: keepWall });

// ── A wall to draw ───────────────────────────────────────────────────────────

/** Where each wall's own light is measured (§7.3): beside the person, away from its lamp. */
const OUTER_FIFTHS: WallAsk["area"] = [0, 0.8].map((x) => ({ x, y: 0.5, w: 0.2, h: 0.3 }));
const AREA: Record<"shelf" | "bright", WallAsk["area"]> = { shelf: OUTER_FIFTHS, bright: [{ x: 0.5, y: 1 / 12, w: 0.3, h: 19 / 60 }] };

export const readyWallUrl = (name: "shelf" | "bright"): string => `/walls/${name}.jpg`;

/** The wall `ref` names, as the drawing takes it; `null` when its picture is gone or does not come. */
export async function wallToDraw(ref: WallRef): Promise<WallAsk | null> {
  if (ref.kind === "own") {
    const picture = await openWall(ref.sha16);
    return picture === null ? null : { picture, area: OUTER_FIFTHS };
  }
  try {
    const answer = await fetch(readyWallUrl(ref.name), { credentials: "omit" });
    const picture = await answer.blob();
    // An address that is not there answers with the page.
    return answer.ok && picture.type.startsWith("image/") ? { picture, area: AREA[ref.name] } : null;
  } catch {
    return null;
  }
}
