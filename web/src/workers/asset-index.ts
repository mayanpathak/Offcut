// V6.8 (QT1, D-885): a film saved in pieces (a "fragmented" MP4: Pixabay's newer
// clips, many screen recorders), made one the app reads. Such a film has its
// index in parts, one before each piece of the picture; `offcut-mp4` reads films
// with one index only. Here the stored copy gets that one index.
//
// **The picture is not touched, and no byte of it moves:** one index is written
// after the end of the file, and the old index's box is renamed and lengthened so
// that everything from it to the old end is plain data. Eight bytes change.
//
// Only the film's picture is in the new index: a B-roll has no sound (D-856).
// Whatever this file does not understand it leaves exactly as it was, and the
// film is then refused as before.

/** What is used of the stored copy's handle. */
export type StoredFile = Pick<FileSystemSyncAccessHandle, "getSize" | "read" | "write">;

/** As `offcut-mp4` allows for a short film: more frames than this are never read. */
const MOST_FRAMES = 20_000;
/** And more than this, of all its tracks, are never looked through: a few bytes can claim any number. */
const MOST_CLAIMED = 200_000;
/** The largest index taken into memory, and the most boxes looked at: a real film of 2 minutes has far less. */
const MOST_INDEX_BYTES = 8_388_608;
const MOST_BOXES = 50_000;
/** Places in the file are written in 32 bits. */
const MOST_BYTES = 0xffff_ffff;

/** `sample_is_non_sync_sample`: this frame needs an earlier one. */
const NEEDS_ANOTHER = 0x1_0000;

/** The file is not one this can rewrite. Never seen outside. */
class NotOurs extends Error {}

type Box = { readonly kind: string; readonly at: number; readonly body: number; readonly end: number };
type Frame = { readonly at: number; readonly size: number; length: number; readonly shift: number; readonly key: boolean };
/** What a piece says of its frames when it does not say it of each. */
type Defaults = { readonly entry: number; readonly length: number; readonly size: number; readonly flags: number };
type Found = { readonly frames: Frame[]; /** The first frame of each run that lies in one stretch of the file. */ readonly runs: number[]; time: number; /** Frames read, of every track. */ claimed: number };

const viewOf = (bytes: Uint8Array): DataView => new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
const kindAt = (view: DataView, at: number): string => String.fromCharCode(view.getUint8(at), view.getUint8(at + 1), view.getUint8(at + 2), view.getUint8(at + 3));

function sure(good: boolean): asserts good {
  if (!good) {
    throw new NotOurs();
  }
}

/** The head of the box at `at`, of which `view` holds the first bytes; `limit` is the end of what holds it. */
function boxIn(view: DataView, inView: number, at: number, limit: number): Box {
  const short = view.getUint32(inView);
  const head = short === 1 ? 16 : 8;
  const size = short === 1 ? Number(view.getBigUint64(inView + 8)) : short === 0 ? limit - at : short;
  sure(size >= head && at + size <= limit);
  return { kind: kindAt(view, inView + 4), at, body: at + head, end: at + size };
}

function boxesIn(view: DataView, from: number, until: number): Box[] {
  const boxes: Box[] = [];
  for (let at = from; until - at >= 8; ) {
    const box = boxIn(view, at, at, until);
    boxes.push(box);
    at = box.end;
  }
  return boxes;
}

function childOf(view: DataView, parent: Box, ...path: string[]): Box {
  let box = parent;
  for (const kind of path) {
    const next = boxesIn(view, box.body, box.end).find((child) => child.kind === kind);
    sure(next !== undefined);
    box = next;
  }
  return box;
}

/** The file's own boxes: its index, and the parts of it that stand before the pieces. */
function outline(file: StoredFile): { index: Box; pieces: Box[] } | undefined {
  const size = file.getSize();
  const head = new Uint8Array(16);
  let index: Box | undefined;
  const pieces: Box[] = [];
  let at = 0;
  for (let n = 0; size - at >= 8; n += 1) {
    sure(n < MOST_BOXES);
    head.fill(0);
    file.read(head, { at });
    const box = boxIn(viewOf(head), 0, at, size);
    if (box.kind === "moov") {
      // Two films joined end to end: the second one's pieces have an index of their own.
      sure(index === undefined);
      index = box;
    } else if (box.kind === "moof") {
      pieces.push(box);
    }
    at = box.end;
  }
  return index === undefined || pieces.length === 0 ? undefined : { index, pieces };
}

function load(file: StoredFile, box: Box): DataView {
  const length = box.end - box.at;
  sure(length <= MOST_INDEX_BYTES);
  const bytes = new Uint8Array(length);
  sure(file.read(bytes, { at: box.at }) === length);
  return viewOf(bytes);
}

/** `mvhd`, `tkhd` and `mdhd` have wider times in their version 1. */
const isWide = (view: DataView, box: Box): boolean => view.getUint8(box.body) === 1;

function trackId(view: DataView, trak: Box): number {
  const tkhd = childOf(view, trak, "tkhd");
  return view.getUint32(tkhd.body + (isWide(view, tkhd) ? 20 : 12));
}

/** The track `offcut-mp4` would read: the first picture track that is switched on, or else the first. */
function pictureTrack(view: DataView, tracks: readonly Box[]): Box {
  const pictures = tracks.filter((trak) => kindAt(view, childOf(view, trak, "mdia", "hdlr").body + 8) === "vide");
  const chosen = pictures.find((trak) => (view.getUint32(childOf(view, trak, "tkhd").body) & 1) === 1) ?? pictures[0];
  sure(chosen !== undefined);
  return chosen;
}

function defaultsOf(view: DataView, index: Box): Map<number, Defaults> {
  const extends_ = childOf(view, index, "mvex");
  const defaults = new Map<number, Defaults>();
  for (const { kind, body } of boxesIn(view, extends_.body, extends_.end)) {
    if (kind === "trex") {
      defaults.set(view.getUint32(body + 4), {
        entry: view.getUint32(body + 8),
        length: view.getUint32(body + 12),
        size: view.getUint32(body + 16),
        flags: view.getUint32(body + 20),
      });
    }
  }
  return defaults;
}

/** A track's part of a piece: its `tfhd`. `base`: where its data is counted from. */
function headOf(view: DataView, tfhd: Box, piece: Box, after: number, defaults: ReadonlyMap<number, Defaults>): { track: number; base: number; own: Defaults } {
  const says = view.getUint32(tfhd.body) & 0xff_ffff;
  const track = view.getUint32(tfhd.body + 4);
  const usual = defaults.get(track);
  sure(usual !== undefined);
  let at = tfhd.body + 8;
  const next = (bit: number, otherwise: number): number => {
    if ((says & bit) === 0) {
      return otherwise;
    }
    at += 4;
    return view.getUint32(at - 4);
  };
  let base = (says & 0x2_0000) === 0 ? after : piece.at;
  if ((says & 1) !== 0) {
    base = Number(view.getBigUint64(at));
    at += 8;
  }
  return { track, base, own: { entry: next(2, usual.entry), length: next(8, usual.length), size: next(16, usual.size), flags: next(32, usual.flags) } };
}

/** The frames of one run, `trun`, whose data starts at `after` unless it says where; and where they end. */
function runOf(view: DataView, trun: Box, base: number, after: number, own: Defaults): { frames: Frame[]; end: number } {
  const says = view.getUint32(trun.body) & 0xff_ffff;
  const signed = view.getUint8(trun.body) !== 0;
  const count = view.getUint32(trun.body + 4);
  sure(count <= MOST_FRAMES);
  let at = trun.body + 8;
  const next = (bit: number, otherwise: number): number => {
    if ((says & bit) === 0) {
      return otherwise;
    }
    at += 4;
    return view.getUint32(at - 4);
  };
  let place = after;
  if ((says & 1) !== 0) {
    place = base + view.getInt32(at);
    at += 4;
  }
  const first = next(4, own.flags);
  const frames: Frame[] = [];
  for (let n = 0; n < count; n += 1) {
    const length = next(0x100, own.length);
    const size = next(0x200, own.size);
    const flags = next(0x400, n === 0 ? first : own.flags);
    const shift = next(0x800, 0);
    sure(at <= trun.end);
    frames.push({ at: place, size, length, shift: signed ? shift | 0 : shift, key: (flags & NEEDS_ANOTHER) === 0 });
    place += size;
  }
  return { frames, end: place };
}

/** Adds the frames of `track` in one piece to `found`. */
function readPiece(view: DataView, piece: Box, track: number, defaults: ReadonlyMap<number, Defaults>, found: Found): void {
  const whole: Box = { ...piece, at: 0, body: piece.body - piece.at, end: piece.end - piece.at };
  // Without a place of its own, a track's data follows the one before it.
  let after = piece.at;
  for (const traf of boxesIn(view, whole.body, whole.end).filter((box) => box.kind === "traf")) {
    const parts = boxesIn(view, traf.body, traf.end);
    const head = headOf(view, childOf(view, traf, "tfhd"), piece, after, defaults);
    const isOurs = head.track === track;
    const tfdt = parts.find((box) => box.kind === "tfdt");
    if (isOurs && tfdt !== undefined) {
      const time = view.getUint8(tfdt.body) === 1 ? Number(view.getBigUint64(tfdt.body + 4)) : view.getUint32(tfdt.body + 4);
      const last = found.frames.at(-1);
      if (last !== undefined) {
        // The piece says when it starts: the frame before it is shown until then.
        last.length += time - found.time;
        sure(last.length > 0);
      }
      found.time = time;
    }
    after = head.base;
    for (const trun of parts.filter((box) => box.kind === "trun")) {
      const run = runOf(view, trun, head.base, after, head.own);
      after = run.end;
      found.claimed += run.frames.length;
      sure(found.claimed <= MOST_CLAIMED);
      if (isOurs && run.frames.length > 0) {
        sure(head.own.entry === 1);
        found.runs.push(found.frames.length);
        for (const frame of run.frames) {
          found.frames.push(frame);
          found.time += frame.length;
        }
        sure(found.frames.length <= MOST_FRAMES);
      }
    }
  }
}

// --- The new index -------------------------------------------------------------------

type Bytes = Uint8Array<ArrayBuffer>;

function joined(parts: readonly Uint8Array[]): Bytes {
  const bytes = new Uint8Array(parts.reduce((sum, part) => sum + part.length, 0));
  let at = 0;
  for (const part of parts) {
    bytes.set(part, at);
    at += part.length;
  }
  return bytes;
}

function numbers(values: readonly number[]): Bytes {
  const view = new DataView(new ArrayBuffer(values.length * 4));
  values.forEach((value, n) => {
    view.setUint32(n * 4, value);
  });
  return new Uint8Array(view.buffer);
}

function boxed(kind: string, ...parts: readonly Uint8Array[]): Bytes {
  const body = joined(parts);
  return joined([numbers([body.length + 8]), Uint8Array.from(kind, (letter) => letter.charCodeAt(0)), body]);
}

/** Runs of the same value: how many, and the value. */
function counted(values: readonly number[]): number[] {
  const runs: { many: number; value: number }[] = [];
  for (const value of values) {
    const last = runs.at(-1);
    if (last?.value === value) {
      last.many += 1;
    } else {
      runs.push({ many: 1, value });
    }
  }
  return [runs.length, ...runs.flatMap(({ many, value }) => [many, value])];
}

function tablesOf({ frames, runs }: Found): Uint8Array[] {
  const keys = frames.flatMap((frame, n) => (frame.key ? [n + 1] : []));
  const perRun = runs.map((first, n) => (runs[n + 1] ?? frames.length) - first);
  const changes = perRun.flatMap((many, n) => (many === perRun[n - 1] ? [] : [n + 1, many, 1]));
  const places = runs.map((first) => frames[first]?.at ?? 0);
  return [
    boxed("stts", numbers([0, ...counted(frames.map((frame) => frame.length))])),
    // Version 1: a frame may be shown before the time it is decoded at.
    ...(frames.some((frame) => frame.shift !== 0) ? [boxed("ctts", numbers([0x0100_0000, ...counted(frames.map((frame) => frame.shift))]))] : []),
    ...(keys.length === frames.length ? [] : [boxed("stss", numbers([0, keys.length, ...keys]))]),
    boxed("stsc", numbers([0, changes.length / 3, ...changes])),
    boxed("stsz", numbers([0, 0, frames.length, ...frames.map((frame) => frame.size)])),
    boxed("stco", numbers([0, places.length, ...places])),
  ];
}

const HEADS = { mvhd: [16, 24], tkhd: [20, 28], mdhd: [16, 24] } as const;

/** `box` as it is, with its length set to `length`. */
function withLength(view: DataView, box: Box, length: number): Bytes {
  const [narrow, wide] = HEADS[box.kind as keyof typeof HEADS];
  const copy = new Uint8Array(view.buffer.slice(box.at, box.end) as ArrayBuffer);
  const isWideBox = isWide(view, box);
  const at = box.body - box.at + (isWideBox ? wide : narrow);
  if (isWideBox) {
    viewOf(copy).setBigUint64(at, BigInt(length));
  } else {
    viewOf(copy).setUint32(at, length);
  }
  return copy;
}

function newIndex(view: DataView, index: Box, trak: Box, found: Found): Bytes {
  const same = (box: Box): Uint8Array => new Uint8Array(view.buffer, box.at, box.end - box.at);
  const mvhd = childOf(view, index, "mvhd");
  const mdhd = childOf(view, trak, "mdia", "mdhd");
  const scaleOf = (box: Box): number => view.getUint32(box.body + (isWide(view, box) ? 20 : 12));
  const length = found.frames.reduce((sum, frame) => sum + frame.length, 0);
  sure(scaleOf(mdhd) > 0);
  const inFilm = Math.round((length * scaleOf(mvhd)) / scaleOf(mdhd));
  sure(length <= MOST_BYTES && inFilm <= MOST_BYTES);
  const minf = childOf(view, trak, "mdia", "minf");
  const stsd = childOf(view, minf, "stbl", "stsd");
  const inMinf = boxesIn(view, minf.body, minf.end).map((box) => (box.kind === "stbl" ? boxed("stbl", same(stsd), ...tablesOf(found)) : same(box)));
  const mdia = boxed("mdia", withLength(view, mdhd, length), same(childOf(view, trak, "mdia", "hdlr")), boxed("minf", ...inMinf));
  // No edit list: in these files it only says when the first frame shows, which the app counts from anyway.
  return boxed("moov", withLength(view, mvhd, inFilm), boxed("trak", withLength(view, childOf(view, trak, "tkhd"), inFilm), mdia));
}

/** The new index of `file`, and where its old one stands; `undefined`: this is no film in pieces, or not one this can rewrite. */
function planned(file: StoredFile): { index: Bytes; old: Box } | undefined {
  try {
    const size = file.getSize();
    const seen = outline(file);
    if (seen === undefined) {
      return undefined;
    }
    const view = load(file, seen.index);
    const { at } = seen.index;
    const index: Box = { ...seen.index, at: 0, body: seen.index.body - at, end: seen.index.end - at };
    const trak = pictureTrack(
      view,
      boxesIn(view, index.body, index.end).filter((box) => box.kind === "trak"),
    );
    // Frames that are in the first index already would be lost.
    sure(view.getUint32(childOf(view, trak, "mdia", "minf", "stbl", "stsz").body + 8) === 0);
    const found: Found = { frames: [], runs: [], time: 0, claimed: 0 };
    const defaults = defaultsOf(view, index);
    const track = trackId(view, trak);
    for (const piece of seen.pieces) {
      sure(piece.at > at);
      readPiece(load(file, piece), piece, track, defaults, found);
    }
    sure(found.frames[0]?.key === true && found.frames.every((frame) => frame.at > at && frame.at + frame.size <= size));
    const made = newIndex(view, index, trak, found);
    sure(size + made.length <= MOST_BYTES);
    return { index: made, old: seen.index };
  } catch (thrown) {
    // `RangeError`: a box says there is more than there is.
    if (thrown instanceof NotOurs || thrown instanceof RangeError) {
      return undefined;
    }
    throw thrown;
  }
}

/** Gives a film in pieces one index; whether it did. What it cannot rewrite it leaves as it is. Throws only as the disk does. */
export function giveOneIndex(file: StoredFile): boolean {
  const plan = planned(file);
  if (plan === undefined) {
    return false;
  }
  const { index, old } = plan;
  const size = file.getSize();
  if (file.write(index, { at: size }) !== index.length) {
    throw new DOMException("no room for the index", "QuotaExceededError");
  }
  // Last: until these eight bytes are written the file is what it was, with something after its end.
  file.write(joined([numbers([size - old.at]), Uint8Array.from("mdat", (letter) => letter.charCodeAt(0))]), { at: old.at });
  return true;
}
