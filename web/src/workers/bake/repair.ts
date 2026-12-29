// V6.11 (D-1186, §7.2; P572): the clean-up of the cutout, on small planes (480
// on the long side), as the approved script does it: loose patches go, and the
// inside is solid where the cutter saw it solid a moment before or after AND the
// picture there has not changed since. The model's own edge is never moved.
//
// Frames come one at a time and go out in blocks of 60, each block once the 60
// frames after it are there, so that the look ahead costs two steps a frame and
// at most 120 small planes are held.

// Black and white planes are rows of 32-bit words: a word holds 32 pixels, so
// that widening, shrinking and finding the patches cost a tenth of a millisecond
// each and not two. The ellipses are the ones of the approved script.

/** `rows` of `words` words each; pixel x is bit `x & 31` of word `x >> 5`. */
export type Bits = { w: number; h: number; words: number; of: Uint32Array };

export function emptyBits(w: number, h: number): Bits {
  const words = Math.ceil(w / 32);
  return { w, h, words, of: new Uint32Array(words * h) };
}

/** Half the width of an ellipse of `size` in each of its rows, from the top. */
export function ellipse(size: 9 | 13): number[] {
  const r = (size - 1) / 2;
  return Array.from({ length: size }, (_, i) => Math.round(r * Math.sqrt((r * r - (i - r) ** 2) / (r * r))));
}

/** The words of `bits`, widened by one pixel to the left and right. */
function wider({ w, h, words, of }: Bits, into: Uint32Array): void {
  const last = w % 32 === 0 ? 0xffffffff : 2 ** (w % 32) - 1;
  for (let y = 0; y < h; y += 1) {
    const row = y * words;
    for (let i = 0; i < words; i += 1) {
      const now = of[row + i] ?? 0;
      const before = i > 0 ? (of[row + i - 1] ?? 0) : 0;
      const after = i + 1 < words ? (of[row + i + 1] ?? 0) : 0;
      const wide = now | (now << 1) | (before >>> 31) | (now >>> 1) | (after << 31);
      into[row + i] = i + 1 === words ? wide & last : wide;
    }
  }
}

/** Every pixel that an ellipse around a set pixel reaches. */
export function widen(bits: Bits, shape: readonly number[]): Bits {
  const { h, words } = bits;
  const out = emptyBits(bits.w, h);
  const r = (shape.length - 1) / 2;
  let now: Bits = bits;
  for (let half = 0; half <= r; half += 1) {
    for (const [row, reach] of shape.entries()) {
      if (reach === half) {
        const dy = row - r;
        const from = Math.max(0, -dy) * words;
        const to = Math.min(h, h - dy) * words;
        for (let i = from; i < to; i += 1) {
          out.of[i + dy * words] = (out.of[i + dy * words] ?? 0) | (now.of[i] ?? 0);
        }
      }
    }
    if (half < r) {
      const next = emptyBits(bits.w, h);
      wider(now, next.of);
      now = next;
    }
  }
  return out;
}

function turned(bits: Bits): Bits {
  const { w, h, words, of } = bits;
  const last = w % 32 === 0 ? 0xffffffff : 2 ** (w % 32) - 1;
  const out = emptyBits(w, h);
  for (let i = 0; i < of.length; i += 1) {
    out.of[i] = ~(of[i] ?? 0) & (i % words === words - 1 ? last : 0xffffffff);
  }
  return out;
}

/** Every pixel whose ellipse lies on set pixels only; what is outside the plane does not count. */
export const shrink = (bits: Bits, shape: readonly number[]): Bits => turned(widen(turned(bits), shape));
/** Holes and gaps smaller than the ellipse filled. */
export const close = (bits: Bits, shape: readonly number[]): Bits => shrink(widen(bits, shape), shape);

/** The patches (joined over corners too) that are over `share` of the biggest one. */
export function bigPatches(bits: Bits, share: number): Bits {
  const { w, h, words, of } = bits;
  // Runs of each row: from, to, and the patch they belong to.
  const from: number[] = [];
  const to: number[] = [];
  const parent: number[] = [];
  const area: number[] = [];
  const top = (i: number): number => {
    let at = i;
    while (parent[at] !== at) {
      parent[at] = parent[parent[at] ?? 0] ?? 0;
      at = parent[at] ?? 0;
    }
    return at;
  };
  const rowStart: number[] = [];
  for (let y = 0; y < h; y += 1) {
    const above = rowStart[y - 1] ?? 0;
    const start = from.length;
    rowStart.push(start);
    let k = above;
    for (let x = 0; x < w; ) {
      const word = (of[y * words + (x >> 5)] ?? 0) >>> (x & 31);
      if (word === 0) {
        x = ((x >> 5) + 1) << 5;
        continue;
      }
      x += Math.clz32(word & -word) ^ 31;
      const begin = x;
      while (x < w && (((of[y * words + (x >> 5)] ?? 0) >>> (x & 31)) & 1) === 1) {
        x += 1;
      }
      const me = from.length;
      from.push(begin);
      to.push(x);
      parent.push(me);
      area.push(x - begin);
      while (k < start && (to[k] ?? 0) < begin) {
        k += 1;
      }
      for (let j = k; j < start && (from[j] ?? 0) <= x; j += 1) {
        const a = top(j);
        const b = top(me);
        if (a !== b) {
          parent[b] = a;
          area[a] = (area[a] ?? 0) + (area[b] ?? 0);
        }
      }
    }
  }
  let biggest = 0;
  for (let i = 0; i < from.length; i += 1) {
    if (parent[i] === i) {
      biggest = Math.max(biggest, area[i] ?? 0);
    }
  }
  const out = emptyBits(w, h);
  for (let y = 0; y < h; y += 1) {
    for (let i = rowStart[y] ?? 0; i < (rowStart[y + 1] ?? from.length); i += 1) {
      if ((area[top(i)] ?? 0) > share * biggest) {
        setRun(out, y, from[i] ?? 0, to[i] ?? 0);
      }
    }
  }
  return out;
}

export function setRun({ words, of }: Bits, y: number, from: number, to: number): void {
  for (let x = from; x < to; ) {
    const end = Math.min(to, ((x >> 5) + 1) << 5);
    const long = end - x;
    const mask = long === 32 ? 0xffffffff : (2 ** long - 1) << (x & 31);
    const i = y * words + (x >> 5);
    of[i] = (of[i] ?? 0) | mask;
    x = end;
  }
}

/** Whether pixel `x`, `y` is set. */
export const isSet = ({ words, of }: Bits, x: number, y: number): boolean => (((of[y * words + (x >> 5)] ?? 0) >>> (x & 31)) & 1) === 1;

/** Frames that go out together, and as many are looked ahead at least. */
export const BLOCK = 60;
/** A cutout over this is part of a patch (0.3 of 255, as the script's `> 76`). */
const PATCH_OVER = 76;
const PATCH_SHARE = 0.08;
/** The picture has not changed: no colour differs by this much. */
const SAME_UNDER = 14;
/** What is held loses this much a frame. */
const FADE = 0.985;
/** In a part's first and last frames one side in time is enough. */
const ENDS = 24;
/** At the start for longer (CP 1, D-1222): the cutter needs about two seconds to be sure of a thing that stands before a person. */
const START = 60;
const SEES = 0.02;
const SEES_SHARE = 0.9;
const SOLID_OVER = 0.2;
/**
 * The cutter's afterglow (D-1218): when something goes away its cutout fades over several frames, while the picture
 * already shows the wall. It has gone where the picture changes and the cutout falls by this much in the same frame; it
 * is back when the cutout has risen by `BACK` from its lowest.
 */
const FALLS = 20;
const BACK = 8;
const NEAR = ellipse(9);
const SHRINK = ellipse(13);
const BORDER = 12;

/** A small plane's three meanings (§6.3). */
export const LEAVE = 0;
export const LOOSE = 1;
export const INSIDE = 2;

/** One frame: the cutout with its loose patches and the afterglow at 0, and the blurred picture. */
type Held = { seen: Uint8Array; near: Bits; picture: Uint32Array };
/** What was seen solid, and the picture at that moment. */
type Hold = { solid: Float32Array; at: Uint32Array };

/** Pixels over `limit`. */
function over(plane: Uint8Array, w: number, h: number, limit: number): Bits {
  const bits = emptyBits(w, h);
  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 32) {
      let word = 0;
      const from = y * w + x;
      const long = Math.min(32, w - x);
      for (let i = 0; i < long; i += 1) {
        word |= (plane[from + i] ?? 0) > limit ? 1 << i : 0;
      }
      bits.of[y * bits.words + (x >> 5)] = word;
    }
  }
  return bits;
}

/** The weights of a blur of 1.5, 256 in all: the middle and four to each side. */
const BLUR = [68, 54, 27, 10, 3] as const;
const REACH = BLUR.length - 1;
const RED_BLUE = 0xff00ff;

/** One line of the blur: `at` holds where the pixel's nine neighbours are read, from the fourth before to the fourth after. */
function blurLine(from: Uint32Array, at: readonly number[], to: Uint32Array, out: number, long: number): void {
  const [a4 = 0, a3 = 0, a2 = 0, a1 = 0, c0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0] = at;
  const [k0, k1, k2, k3, k4] = BLUR;
  // Two colours in one number: a sum of 256 weights stays within its 16 bits, so they never meet. Whole numbers of 32
  // bits all along (`| 0`): a sum may pass the sign, and only its bits are read.
  for (let i = 0; i < long; i += 1) {
    const c = (from[c0 + i] ?? 0) | 0;
    const p1 = (from[a1 + i] ?? 0) | 0, q1 = (from[b1 + i] ?? 0) | 0, p2 = (from[a2 + i] ?? 0) | 0, q2 = (from[b2 + i] ?? 0) | 0; // prettier-ignore
    const p3 = (from[a3 + i] ?? 0) | 0, q3 = (from[b3 + i] ?? 0) | 0, p4 = (from[a4 + i] ?? 0) | 0, q4 = (from[b4 + i] ?? 0) | 0; // prettier-ignore
    let rb = (Math.imul(c & RED_BLUE, k0) + 0x800080) | 0;
    rb = (rb + Math.imul((p1 & RED_BLUE) + (q1 & RED_BLUE), k1)) | 0;
    rb = (rb + Math.imul((p2 & RED_BLUE) + (q2 & RED_BLUE), k2)) | 0;
    rb = (rb + Math.imul((p3 & RED_BLUE) + (q3 & RED_BLUE), k3)) | 0;
    rb = (rb + Math.imul((p4 & RED_BLUE) + (q4 & RED_BLUE), k4)) | 0;
    let g = (Math.imul((c >>> 8) & 0xff, k0) + 128) | 0;
    g = (g + Math.imul(((p1 >>> 8) & 0xff) + ((q1 >>> 8) & 0xff), k1)) | 0;
    g = (g + Math.imul(((p2 >>> 8) & 0xff) + ((q2 >>> 8) & 0xff), k2)) | 0;
    g = (g + Math.imul(((p3 >>> 8) & 0xff) + ((q3 >>> 8) & 0xff), k3)) | 0;
    g = (g + Math.imul(((p4 >>> 8) & 0xff) + ((q4 >>> 8) & 0xff), k4)) | 0;
    to[out + i] = ((rb >>> 8) & RED_BLUE) | (g & 0xff00);
  }
}

/** A small picture (RGBA) blurred by 1.5, each pixel one number: red in the low byte, green, blue, nothing. */
export function blurred(rgba: Uint8ClampedArray | Uint8Array, w: number, h: number): Uint32Array {
  const source = new Uint32Array(rgba.buffer, rgba.byteOffset, w * h);
  const mid = new Uint32Array(w * h);
  const out = new Uint32Array(w * h);
  // Each row between copies of its first and last pixel.
  const line = new Uint32Array(w + 2 * REACH);
  const along = Array.from({ length: 2 * REACH + 1 }, (_, i) => i);
  for (let y = 0; y < h; y += 1) {
    line.set(source.subarray(y * w, (y + 1) * w), REACH);
    line.fill(line[REACH] ?? 0, 0, REACH);
    line.fill(line[w + REACH - 1] ?? 0, w + REACH);
    blurLine(line, along, mid, y * w, w);
  }
  for (let y = 0; y < h; y += 1) {
    blurLine(mid, along.map((i) => Math.min(h - 1, Math.max(0, y + i - REACH)) * w), out, y * w, w); // prettier-ignore
  }
  return out;
}

const apart = (a: number, b: number): boolean =>
  Math.abs((a & 0xff) - (b & 0xff)) >= SAME_UNDER || Math.abs(((a >> 8) & 0xff) - ((b >> 8) & 0xff)) >= SAME_UNDER || Math.abs(((a >> 16) & 0xff) - ((b >> 16) & 0xff)) >= SAME_UNDER;

/** One step in time: what was solid fades, and goes where the picture changed; what is seen now takes over when it is more. */
function step(hold: Hold | undefined, { seen, picture }: Held): Hold {
  const { solid, at } = hold ?? { solid: new Float32Array(seen.length), at: picture.slice() };
  for (let i = 0; i < seen.length; i += 1) {
    const now = seen[i] ?? 0;
    let was = solid[i] ?? 0;
    if (was > 0 && was * FADE > now) {
      was = apart(picture[i] ?? 0, at[i] ?? 0) ? 0 : was * FADE;
    } else {
      was = 0;
    }
    if (now >= was) {
      solid[i] = now;
      at[i] = picture[i] ?? 0;
    } else {
      solid[i] = was;
    }
  }
  return hold ?? { solid, at };
}

/** Sets the afterglow to 0 in what is seen, for one frame of a part after the other. */
function dropGlow(size: number): (cutout: Uint8Array, picture: Uint32Array, seen: Uint8Array) => void {
  /** The picture since a pixel last changed, the cutout a frame before, and the lowest one of an afterglow. */
  let still: Uint32Array | undefined;
  const before = new Uint8Array(size);
  const lowest = new Uint8Array(size);
  const glows = new Uint8Array(size);
  return (cutout, picture, seen) => {
    const base = still ?? picture.slice();
    still = base;
    for (let i = 0; i < size; i += 1) {
      const now = cutout[i] ?? 0;
      const pixel = picture[i] ?? 0;
      if (apart(pixel, base[i] ?? 0)) {
        base[i] = pixel;
        glows[i] = (before[i] ?? 0) - now >= FALLS || (glows[i] === 1 && now <= (lowest[i] ?? 0)) ? 1 : 0;
        lowest[i] = now;
      } else if (glows[i] === 1) {
        lowest[i] = Math.min(lowest[i] ?? 0, now);
        glows[i] = now - (lowest[i] ?? 0) >= BACK ? 0 : 1;
      }
      if (glows[i] === 1) {
        seen[i] = 0;
      }
      before[i] = now;
    }
  };
}

export type Repair = {
  /**
   * The next frame of the part: its small cutout and its small picture (`blurred`; it is kept), both `w` x `h`.
   * Answers where the person is (loose patches out, 4 pixels wider): the camera's shift is measured beside it.
   */
  push: (cutout: Uint8Array, picture: Uint32Array) => Bits;
  /** The part has ended: what is held goes out. */
  end: () => void;
  /** How many small planes are held. */
  held: () => number;
};

/** The clean-up of one part. `onPlane` is given each frame's plane (`LEAVE`, `LOOSE`, `INSIDE`) in order. */
export function openRepair(w: number, h: number, onPlane: (plane: Uint8Array) => void): Repair {
  const size = w * h;
  const held: Held[] = [];
  /** The first frame that is held, and how far the look back has come. */
  let first = 0;
  let back: Hold | undefined;
  const withoutGlow = dropGlow(size);

  const put = (from: number, count: number, isLast: boolean): void => {
    const total = first + held.length;
    // From the last frame that is there back to this block: what is seen solid later. Kept in 1/64 of a step of 255.
    let ahead: Hold | undefined;
    const later: Uint16Array[] = [];
    for (let i = held.length - 1; i >= from; i -= 1) {
      const frame = held[i];
      if (frame !== undefined) {
        ahead = step(ahead, frame);
        if (i < from + count) {
          const kept = new Uint16Array(size);
          for (let p = 0; p < size; p += 1) {
            kept[p] = (ahead.solid[p] ?? 0) * 64 + 0.5;
          }
          later[i - from] = kept;
        }
      }
    }
    for (let i = from; i < from + count; i += 1) {
      const frame = held[i];
      const after = later[i - from];
      if (frame === undefined || after === undefined) {
        return;
      }
      back = step(back, frame);
      const n = first + i;
      onPlane(plane(frame, back.solid, after, n < START || (isLast && n >= total - ENDS)));
    }
  };

  /** Steps 3 and 4 of §7.2. */
  const plane = ({ seen, near }: Held, before: Float32Array, after: Uint16Array, oneIsEnough: boolean): Uint8Array => {
    const sees = SEES * 255;
    const solid = SOLID_OVER * 255;
    // With the border repeated outwards, so that the frame's own edge does not eat the inside.
    const wide = emptyBits(w + 2 * BORDER, h + 2 * BORDER);
    for (let y = 0; y < h; y += 1) {
      const row = (y + BORDER) * wide.words;
      for (let x = 0, i = y * w; x < w; x += 1, i += 1) {
        const a = before[i] ?? 0;
        const b = (after[i] ?? 0) / 64;
        const most = a > b ? a : b;
        const both = oneIsEnough ? most : a > b ? b : a;
        const m = (seen[i] ?? 0) > sees && most * SEES_SHARE > both ? most * SEES_SHARE : both;
        if (m > solid) {
          const at = x + BORDER;
          wide.of[row + (at >> 5)] = (wide.of[row + (at >> 5)] ?? 0) | (1 << (at & 31));
        }
      }
      repeatSides(wide, y + BORDER);
    }
    for (let y = 0; y < BORDER; y += 1) {
      wide.of.copyWithin(y * wide.words, BORDER * wide.words, (BORDER + 1) * wide.words);
      wide.of.copyWithin((h + BORDER + y) * wide.words, (h + BORDER - 1) * wide.words, (h + BORDER) * wide.words);
    }
    const inside = shrink(close(wide, NEAR), SHRINK);
    const out = new Uint8Array(size);
    for (let y = 0, i = 0; y < h; y += 1) {
      for (let x = 0; x < w; x += 1, i += 1) {
        out[i] = isSet(inside, x + BORDER, y + BORDER) ? INSIDE : isSet(near, x, y) ? LEAVE : LOOSE;
      }
    }
    return out;
  };

  return {
    push: (cutout, picture) => {
      const near = widen(bigPatches(over(cutout, w, h, PATCH_OVER), PATCH_SHARE), NEAR);
      const seen = new Uint8Array(size);
      for (let y = 0; y < h; y += 1) {
        for (let k = 0; k < near.words; k += 1) {
          const word = near.of[y * near.words + k] ?? 0;
          const from = y * w + k * 32;
          for (let x = 0; word !== 0 && x < Math.min(32, w - k * 32); x += 1) {
            seen[from + x] = ((word >>> x) & 1) * (cutout[from + x] ?? 0);
          }
        }
      }
      withoutGlow(cutout, picture, seen);
      held.push({ seen, near, picture });
      if (held.length === 2 * BLOCK) {
        put(0, BLOCK, false);
        held.splice(0, BLOCK);
        first += BLOCK;
      }
      return near;
    },
    end: () => {
      // At most two blocks are left; the second one's look back goes on where the first one's ended.
      for (let from = 0; from < held.length; from += BLOCK) {
        put(from, Math.min(BLOCK, held.length - from), true);
      }
      first += held.length;
      held.length = 0;
    },
    held: () => held.length,
  };
}

/** The first and the last pixel of a row, repeated outwards over the border. */
function repeatSides(bits: Bits, y: number): void {
  const right = bits.w - BORDER - 1;
  const row = y * bits.words;
  if (isSet(bits, BORDER, y)) {
    bits.of[row] = (bits.of[row] ?? 0) | (2 ** BORDER - 1);
  }
  if (isSet(bits, right, y)) {
    for (let x = right + 1; x < bits.w; x += 1) {
      bits.of[row + (x >> 5)] = (bits.of[row + (x >> 5)] ?? 0) | (1 << (x & 31));
    }
  }
}
