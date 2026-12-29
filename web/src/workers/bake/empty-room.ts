// V6.11 (D-1195, AC-38; P583): the person's own room without them, taken out of
// the video: a picture for ChatGPT, never a wall. 24 pictures of the short, each
// cut out alone or with its stored cutout; every pixel is the middle one of those
// that surely showed the room; where nobody ever saw it, behind the body, it is
// filled softly from what lies around. Nothing is written; the recordings are read.

import type { CoreApi } from "../../wasm/load-core";
import type { BakeAsk, BakeResult } from "./bake-protocol";
import { matteOf, own as ownCompose, taking } from "./compose-short";
import { loadCutter, type LoadCutter, watch } from "./cut-frames";
import { matteSize, SMALL, takenOf } from "./cut-short";
import { type OpenCutter, Trouble } from "./cutter";
import { type From as LookFrom, type Read, readParts, spreadOver, storedPair } from "./look-job";
import { type Bits, ellipse, emptyBits, isSet, widen } from "./repair";

const PICTURES = 24;
/** A cutout over this (of 255) may be the person. */
const MAYBE = 13;
/** So many times 6 small pixels around the person are not the room: their shadow, and what moves with them. */
const WIDER = 2;

export type From = Pick<LookFrom, "getFile" | "takenOf" | "matteOf" | "openPart" | "sheet"> & { png: (rgba: Uint8ClampedArray<ArrayBuffer>, w: number, h: number) => Promise<Blob> };
const own = (): From => {
  const { getFile, openPart, sheet } = ownCompose();
  return {
    getFile,
    openPart,
    sheet,
    takenOf,
    matteOf,
    png: (rgba, w, h) => {
      const canvas = new OffscreenCanvas(w, h);
      canvas.getContext("2d")?.putImageData(new ImageData(rgba, w, h), 0, 0);
      return canvas.convertToBlob({ type: "image/png" });
    },
  };
};

/** Where a picture may show the person, on a plane `by` times smaller. `grey`: the cutout, four bytes a pixel. */
export function personIn(grey: Uint8Array, w: number, h: number, by: number): Bits {
  let bits = emptyBits(Math.ceil(w / by), Math.ceil(h / by));
  for (let y = 0; y < h; y += 1) {
    const row = Math.floor(y / by) * bits.words;
    for (let x = 0; x < w; x += 1) {
      if ((grey[(y * w + x) * 4] ?? 0) > MAYBE) {
        const u = Math.floor(x / by);
        bits.of[row + (u >> 5)] = (bits.of[row + (u >> 5)] ?? 0) | (1 << (u & 31));
      }
    }
  }
  for (let i = 0; i < WIDER; i += 1) {
    bits = widen(bits, ellipse(13));
  }
  return bits;
}

/**
 * The middle one of the pictures at every pixel, by its green, among those where the fourth byte says that it is the
 * room; the fourth byte of the answer is 0 where none is. A whole pixel is taken, so that no colour is made up.
 */
export function middlePicture(pictures: readonly Uint8Array[], size: number): Uint8ClampedArray<ArrayBuffer> {
  const out = new Uint8ClampedArray(size * 4);
  const order = new Int32Array(pictures.length);
  for (let i = 0; i < size * 4; i += 4) {
    let count = 0;
    for (const [n, picture] of pictures.entries()) {
      if (picture[i + 3] !== 0) {
        const green = picture[i + 1] ?? 0;
        let at = count;
        for (; at > 0 && (pictures[order[at - 1] ?? 0]?.[i + 1] ?? 0) > green; at -= 1) {
          order[at] = order[at - 1] ?? 0;
        }
        order[at] = n;
        count += 1;
      }
    }
    const middle = pictures[order[(count - 1) >> 1] ?? 0];
    if (count > 0 && middle !== undefined) {
      out[i] = middle[i] ?? 0;
      out[i + 1] = middle[i + 1] ?? 0;
      out[i + 2] = middle[i + 2] ?? 0;
      out[i + 3] = 255;
    }
  }
  return out;
}

type Plane = { w: number; h: number; of: Float32Array };
/** Half as large: the average of what is known of each four, with how much that is. */
function halved({ w, h, of }: Plane): Plane {
  const small: Plane = { w: Math.ceil(w / 2), h: Math.ceil(h / 2), of: new Float32Array(Math.ceil(w / 2) * Math.ceil(h / 2) * 4) };
  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      const i = (y * w + x) * 4;
      const to = ((y >> 1) * small.w + (x >> 1)) * 4;
      for (let c = 0; c < 4; c += 1) {
        small.of[to + c] = (small.of[to + c] ?? 0) + (of[i + c] ?? 0);
      }
    }
  }
  for (let i = 3; i < small.of.length; i += 4) {
    const known = small.of[i] ?? 0;
    const k = known > 1 ? 1 / known : 1;
    for (let c = i - 3; c <= i; c += 1) {
      small.of[c] = (small.of[c] ?? 0) * k;
    }
  }
  return small;
}

/** Fills what is not known from the smaller planes, smoothly; what is known stays. The colours are held times their weight. */
function filledFrom({ w, h, of }: Plane, small: Plane): void {
  const at = (x: number, y: number, c: number): number => small.of[(Math.min(Math.max(y, 0), small.h - 1) * small.w + Math.min(Math.max(x, 0), small.w - 1)) * 4 + c] ?? 0;
  for (let y = 0; y < h; y += 1) {
    const v = (y - 0.5) / 2;
    const top = Math.floor(v);
    const low = v - top;
    for (let x = 0; x < w; x += 1) {
      const i = (y * w + x) * 4;
      const missing = 1 - (of[i + 3] ?? 0);
      if (missing > 0) {
        const u = (x - 0.5) / 2;
        const left = Math.floor(u);
        const right = u - left;
        for (let c = 0; c < 4; c += 1) {
          const above = at(left, top, c) * (1 - right) + at(left + 1, top, c) * right;
          const below = at(left, top + 1, c) * (1 - right) + at(left + 1, top + 1, c) * right;
          of[i + c] = (of[i + c] ?? 0) + missing * (above * (1 - low) + below * low);
        }
      }
    }
  }
}

/** The holes of `rgba` (its fourth byte 0) filled softly from around them; everything is whole after it. `false`: nothing at all was known. */
export function fillHoles(rgba: Uint8ClampedArray, w: number, h: number): boolean {
  const planes: Plane[] = [{ w, h, of: new Float32Array(w * h * 4) }];
  const [first] = planes as [Plane];
  let known = 0;
  for (let i = 0; i < rgba.length; i += 4) {
    if (rgba[i + 3] !== 0) {
      known += 1;
      first.of.set([rgba[i] ?? 0, rgba[i + 1] ?? 0, rgba[i + 2] ?? 0, 1], i);
    }
  }
  if (known === 0) {
    return false;
  }
  for (let last = first; last.w > 1 || last.h > 1; last = planes.at(-1) as Plane) {
    planes.push(halved(last));
  }
  for (let n = planes.length - 2; n >= 0; n -= 1) {
    filledFrom(planes[n] as Plane, planes[n + 1] as Plane);
  }
  for (let i = 0; i < rgba.length; i += 4) {
    if (rgba[i + 3] === 0) {
      rgba.set([first.of[i] ?? 0, first.of[i + 1] ?? 0, first.of[i + 2] ?? 0, 255], i);
    }
  }
  return true;
}

export async function emptyRoomJob(
  { parts, spans, cut }: Extract<BakeAsk, { job: "emptyRoom" }>,
  o: { signal: AbortSignal; core: () => Promise<CoreApi>; /** Asked for only without a stored cut. */ cutter: LoadCutter; onProgress: (done: number, total: number) => void; from?: From },
): Promise<Extract<BakeResult, { job: "emptyRoom" }>> {
  const { signal, core: load, onProgress, from = own() } = o;
  const { within, moved, end } = watch(signal);
  let cutter: OpenCutter | undefined;
  try {
    const core = await within(load());
    const all = await within(readParts(core, parts, from));
    // One picture has one shape: that of the first part.
    const { width = 0, height = 0 } = parts[0] ?? {};
    const moments = spreadOver(all, spans.filter(({ part }) => parts[part]?.width === width && parts[part].height === height), PICTURES); // prettier-ignore
    if (moments.length === 0) {
      throw new Trouble("decode", "no picture");
    }
    const { w, h } = matteSize(width, height);
    const by = Math.max(1, Math.ceil(Math.max(w, h) / SMALL));
    const sheet = from.sheet({ w, h });
    const pictures: Uint8Array[] = [];
    for (const { part: n, last } of moments) {
      const one = all[n] as Read;
      if (cut === undefined) {
        cutter ??= await loadCutter({ within, moved }, o.cutter);
        const reader = from.openPart(core, one.file, one.part, () => [last]);
        try {
          const found = await taking(within, reader.next());
          if (found === undefined) {
            throw new Trouble("failed", "no sample");
          }
          try {
            cutter.reset();
            sheet.put(0, found.frame);
            sheet.put(1, await within(cutter.cut(found.frame, { w, h })));
          } finally {
            found.frame.close();
          }
        } finally {
          reader.close();
        }
      } else {
        const { picture, matte } = await storedPair(core, one, cut.parts[n]?.matte ?? "", last, within, from);
        sheet.put(0, picture);
        sheet.put(1, matte);
        picture.close();
        matte.close();
      }
      const [rgba, grey] = await within(sheet.read());
      // A copy: what was read holds the cutout too.
      const picture = rgba.slice();
      const person = personIn(grey, w, h, by);
      for (let y = 0; y < h; y += 1) {
        for (let x = 0; x < w; x += 1) {
          picture[(y * w + x) * 4 + 3] = isSet(person, Math.floor(x / by), Math.floor(y / by)) ? 0 : 255;
        }
      }
      pictures.push(picture);
      moved();
      onProgress(pictures.length, moments.length);
    }
    cutter?.close();
    cutter = undefined;
    const room = middlePicture(pictures, w * h);
    if (!fillHoles(room, w, h)) {
      throw new Trouble("failed", "no room is seen");
    }
    return { job: "emptyRoom", png: await within(from.png(room, w, h)) };
  } finally {
    cutter?.close();
    end();
  }
}
