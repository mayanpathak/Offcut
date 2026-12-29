// V6.11 (§6.3; P572): grey planes packed as runs of equal values, one file for
// many frames: the repair planes of a cut (`.fix`) and, later, the title's
// cutouts. "OFR1", then little-endian `u32 count, u32 width, u32 height, u32
// files`; per file `u32 length` and its path in UTF-8; per frame `i32 part, f64
// timeUs, u32 bytes` and its data: pairs of a value (u8) and how often it comes
// (u16), over the rows. A file that is damaged in any way is `null`, whole.

export type PlaneFrame = { part: number; timeUs: number; data: Uint8Array };
export type Planes = { width: number; height: number; files: string[]; frames: PlaneFrame[] };

const MARK = [0x4f, 0x46, 0x52, 0x31];
const HEAD = 20;
const FRAME_HEAD = 16;
const PAIR = 3;
const RUN_MAX = 0xffff;
/** A side, a frame's count and a path that no real file passes. */
const SIDE_MAX = 4_096;
const COUNT_MAX = 1_000_000;
const PATH_MAX = 1_024;

/** One plane as pairs. */
export function packPlane(plane: Uint8Array): Uint8Array {
  const out = new Uint8Array(countRuns(plane) * PAIR);
  let at = 0;
  for (let i = 0; i < plane.length; ) {
    const value = plane[i] ?? 0;
    let end = i + 1;
    while (end < plane.length && plane[end] === value && end - i < RUN_MAX) {
      end += 1;
    }
    out[at] = value;
    out[at + 1] = (end - i) & 0xff;
    out[at + 2] = (end - i) >> 8;
    at += PAIR;
    i = end;
  }
  return out;
}

function countRuns(plane: Uint8Array): number {
  let runs = 0;
  let long = 0;
  for (let i = 0; i < plane.length; i += 1) {
    if (i === 0 || plane[i] !== plane[i - 1] || long === RUN_MAX) {
      runs += 1;
      long = 0;
    }
    long += 1;
  }
  return runs;
}

/** The plane of `data`, written into `into`; `false` when it does not fill it exactly. */
export function unpackPlane(data: Uint8Array, into: Uint8Array): boolean {
  if (data.length % PAIR !== 0) {
    return false;
  }
  let at = 0;
  for (let i = 0; i < data.length; i += PAIR) {
    const long = (data[i + 1] ?? 0) | ((data[i + 2] ?? 0) << 8);
    if (long === 0 || at + long > into.length) {
      return false;
    }
    into.fill(data[i] ?? 0, at, at + long);
    at += long;
  }
  return at === into.length;
}

/** The whole file. The data of a frame is `packPlane`'s. */
export function packPlanes({ width, height, files, frames }: Planes): Uint8Array<ArrayBuffer> {
  const paths = files.map((path) => new TextEncoder().encode(path));
  const length = HEAD + paths.reduce((sum, p) => sum + 4 + p.length, 0) + frames.reduce((sum, f) => sum + FRAME_HEAD + f.data.length, 0);
  const out = new Uint8Array(length);
  const view = new DataView(out.buffer);
  out.set(MARK);
  [frames.length, width, height, paths.length].forEach((n, i) => view.setUint32(4 + i * 4, n, true));
  let at = HEAD;
  for (const path of paths) {
    view.setUint32(at, path.length, true);
    out.set(path, at + 4);
    at += 4 + path.length;
  }
  for (const { part, timeUs, data } of frames) {
    view.setInt32(at, part, true);
    view.setFloat64(at + 4, timeUs, true);
    view.setUint32(at + 12, data.length, true);
    out.set(data, at + FRAME_HEAD);
    at += FRAME_HEAD + data.length;
  }
  return out;
}

/** What `bytes` hold, every plane tried; `null` for anything that is not such a file, whole. Never throws. */
export function unpackPlanes(bytes: Uint8Array): Planes | null {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (bytes.length < HEAD || MARK.some((m, i) => bytes[i] !== m)) {
    return null;
  }
  const [count = 0, width = 0, height = 0, paths = 0] = [4, 8, 12, 16].map((at) => view.getUint32(at, true));
  if (count > COUNT_MAX || paths > COUNT_MAX || width === 0 || height === 0 || width > SIDE_MAX || height > SIDE_MAX) {
    return null;
  }
  const files: string[] = [];
  let at = HEAD;
  for (let i = 0; i < paths; i += 1) {
    const long = at + 4 <= bytes.length ? view.getUint32(at, true) : Infinity;
    if (long > PATH_MAX || at + 4 + long > bytes.length) {
      return null;
    }
    try {
      files.push(new TextDecoder("utf-8", { fatal: true }).decode(bytes.subarray(at + 4, at + 4 + long)));
    } catch {
      return null;
    }
    at += 4 + long;
  }
  const frames: PlaneFrame[] = [];
  const plane = new Uint8Array(width * height);
  for (let i = 0; i < count; i += 1) {
    if (at + FRAME_HEAD > bytes.length) {
      return null;
    }
    const part = view.getInt32(at, true);
    const timeUs = view.getFloat64(at + 4, true);
    const end = at + FRAME_HEAD + view.getUint32(at + 12, true);
    if (end > bytes.length || !Number.isFinite(timeUs)) {
      return null;
    }
    const data = bytes.subarray(at + FRAME_HEAD, end);
    if (!unpackPlane(data, plane)) {
      return null;
    }
    frames.push({ part, timeUs, data });
    at = end;
  }
  return at === bytes.length ? { width, height, files, frames } : null;
}
