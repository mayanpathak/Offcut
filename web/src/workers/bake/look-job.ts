// V6.11 (D-1182, D-1184, D-1188, D-1189, §6.1; P581): one still picture of the
// person in the new room, with what was found out on the way: the place, the old
// wall's light, the facts, and what a frame costs. Beside the paused preview: the
// recordings are only read, no file is written. Six places of the short are
// looked at. The model is let go as soon as they are cut; the drawing stays open,
// so that another wall or place is one more drawing and nothing else.

import type { CoreApi } from "../../wasm/load-core";
import type { BakePart, Fact, Light, Look, LookAsk, Place, WallAsk } from "./bake-protocol";
import { type From as ComposeFrom, matteOf, own as ownCompose, SAMPLES, taking } from "./compose-short";
import type { Compositor } from "./compositor";
import { cutFrames, loadCutter, type LoadCutter, type Watch, watch } from "./cut-frames";
import { matteSize, smallSize, takenOf } from "./cut-short";
import { type OpenCutter, openWithin, Trouble } from "./cutter";
import { findFacts, isAgainst } from "./facts";
import { BAKED, oldLight, recordingUnder } from "./look-numbers";
import { findPlace, middleOf, rowWidths, seenBits, type SmallCutout } from "./place";
import type { Taken } from "./read-part";
import { type Bits, blurred, emptyBits, LOOSE, openRepair } from "./repair";
import { unpackPlane, unpackPlanes } from "./runs";
import type { Room } from "./shift";

/** The cutter follows the pictures: a sample is this many of them, and the last one counts (D-1184). */
const RUN = 4;
/** The model's first pictures of a sample are slow and say nothing of a frame's cost (D-1182). */
const SLOW = 2;
/** The drawing is timed on so many. */
const DRAWINGS = 3;

/** What the browser and the disk give, replaced in the test. */
export type From = Pick<ComposeFrom, "getFile" | "openPart" | "sheet" | "openCompositor" | "bitmap" | "VideoFrame"> & {
  takenOf: (core: CoreApi, file: Blob) => Taken[];
  matteOf: typeof matteOf;
  /** The canvas as it is now. */
  still: (canvas: OffscreenCanvas) => Promise<ImageBitmap>;
  now: () => number;
};
const own = (): From => ({ ...ownCompose(), takenOf, matteOf, still: (canvas) => createImageBitmap(canvas), now: () => performance.now() });

/** One of the six: its picture and cutout are held until the still picture is chosen. */
type Sample = {
  part: number;
  atUs: number;
  picture: VideoFrame;
  matte: VideoFrame;
  plane: { w: number; h: number; data: Uint8Array };
  shift: readonly [number, number];
  rgba: Uint8Array;
  cutout: SmallCutout;
  room: Room;
};
/** A part with its file and the pictures that are taken of it. */
export type Read = { part: BakePart; file: Blob; taken: Taken[] };
/** One picture of the short: `n` is its number among the part's. */
export type Moment = { part: number; n: number; last: Taken };

export type OpenedLook = {
  look: Look;
  /** One more still; without a wall it stands before the same one. While one is drawn only the newest wish waits: the ones before it get its picture. */
  again: (o: { wall?: WallAsk; place: Place }) => Promise<ImageBitmap>;
  /** Lets go of the graphics device and of every picture. */
  close: () => void;
};

/** `count` pictures spread over the short's own seconds. */
export function spreadOver(all: readonly Pick<Read, "taken">[], spans: LookAsk["spans"], count: number): Moment[] {
  const inside = spans.flatMap(({ part, fromUs, toUs }) => (all[part]?.taken ?? []).flatMap((one, n) => (one.atUs >= fromUs && one.atUs < toUs ? [{ part, n, last: one }] : [])));
  return Array.from({ length: count }, (_, i) => inside[Math.floor(((i + 0.5) * inside.length) / count)]).filter((one) => one !== undefined);
}

export const readParts = (core: CoreApi, parts: readonly BakePart[], from: Pick<From, "getFile" | "takenOf">): Promise<Read[]> =>
  Promise.all(
    parts.map(async (part) => {
      const file = await from.getFile(part.path);
      return { part, file, taken: from.takenOf(core, file) };
    }),
  );

/** One picture and its cutout out of a stored cut. Both are the caller's to close. */
export async function storedPair(core: CoreApi, { part, file }: Read, path: string, last: Taken, within: Watch["within"], from: Pick<From, "getFile" | "openPart" | "matteOf">): Promise<{ picture: VideoFrame; matte: VideoFrame }> {
  const matte = await within(from.getFile(path));
  const only = (): Taken[] => [last];
  const readers = [from.openPart(core, file, part, only)];
  const both: VideoFrame[] = [];
  try {
    readers.push(from.openPart(core, matte, from.matteOf(core, matte, path, part), only));
    for (const reader of readers) {
      const found = await taking(within, reader.next());
      if (found !== undefined) {
        both.push(found.frame);
      }
    }
    const [picture, cutout] = both;
    if (picture === undefined || cutout === undefined) {
      throw new Trouble("failed", "no sample");
    }
    both.length = 0;
    return { picture, matte: cutout };
  } finally {
    both.forEach((frame) => frame.close());
    readers.forEach((reader) => reader.close());
  }
}

/** Where the clean-up's plane has no loose patch: beside the person the room is compared. */
function nearOf(plane: Sample["plane"]): Bits {
  const bits = emptyBits(plane.w, plane.h);
  for (let i = 0; i < plane.data.length; i += 1) {
    if (plane.data[i] !== LOOSE) {
      const at = Math.floor(i / plane.w) * bits.words + ((i % plane.w) >> 5);
      bits.of[at] = (bits.of[at] ?? 0) | (1 << (i % plane.w & 31));
    }
  }
  return bits;
}

/** The sample whose face lies nearest to the middle one; without a face, whose person is as large as the middle one's. */
function bestOf(samples: readonly Sample[], keys: LookAsk["keys"]): Sample | undefined {
  const about = samples.map((sample) => {
    const zones = keys.filter(({ part, key }) => part === sample.part && key.zone !== null);
    const zone = (zones.filter(({ atUs }) => atUs <= sample.atUs).at(-1) ?? zones[0])?.key.zone;
    return zone == null ? undefined : [zone.eyes_y, zone.mouth_y, zone.height];
  });
  const covers = ({ cutout }: Sample): number => rowWidths(seenBits(cutout)).reduce((sum, width) => sum + width, 0);
  const values = about.every((one) => one !== undefined) ? about : samples.map((one) => [covers(one)]);
  const middle = (values[0] ?? []).map((_, i) => middleOf(values.map((one) => one[i] ?? 0)) ?? 0);
  const far = values.map((one) => one.reduce((sum, value, i) => sum + Math.abs(value - (middle[i] ?? 0)), 0));
  const order = samples.map((sample, i) => ({ sample, far: far[i] ?? 0, bad: isAgainst(sample.cutout) ? 1 : 0 }));
  return order.sort((a, b) => a.bad - b.bad || a.far - b.far)[0]?.sample;
}

export async function openLookJob(
  { parts, spans, keys, textTop, cut, wall, place: given }: LookAsk,
  o: { signal: AbortSignal; core: () => Promise<CoreApi>; /** Asked for only without a stored cut. */ cutter: LoadCutter; from?: From },
): Promise<OpenedLook> {
  const { signal, core: load, from = own() } = o;
  const { within, moved, end } = watch(signal);
  const samples: Sample[] = [];
  let cutter: OpenCutter | undefined;
  let compositor: Compositor | undefined;
  const letGo = (): void => {
    samples.splice(0).forEach(({ picture, matte }) => {
      picture.close();
      matte.close();
    });
    cutter?.close();
    compositor?.close();
  };

  const smallOf = (part: BakePart): { w: number; h: number; sheet: ReturnType<From["sheet"]> } => {
    const size = smallSize(part.width, part.height);
    return { ...size, sheet: from.sheet(size) };
  };
  /** The small picture and the small cutout of a sample. `picture` and `matte` are held from here on. */
  const keep = async (o: { part: number; atUs: number; picture: VideoFrame; matte: VideoFrame; plane?: Sample["plane"]; shift?: Sample["shift"] }): Promise<void> => {
    const { part, atUs, picture, matte, shift = [0, 0] } = o;
    try {
      const { w, h, sheet } = smallOf(parts[part] as BakePart);
      sheet.put(0, picture);
      sheet.put(1, matte);
      const [rgba, grey] = await within(sheet.read());
      const cutout: SmallCutout = { w, h, data: Uint8Array.from({ length: w * h }, (_, i) => grey[i * 4] ?? 0) };
      const small = blurred(rgba, w, h);
      const plane = o.plane ?? { w, h, data: aloneOf(cutout, small) };
      samples.push({ part, atUs, picture, matte, plane, shift, rgba, cutout, room: { w, h, picture: small, near: nearOf(plane) } });
    } catch (thrown) {
      picture.close();
      matte.close();
      throw thrown;
    }
  };

  try {
    const core = await within(load());
    const all = await within(readParts(core, parts, from));
    const six = spreadOver(all, spans, SAMPLES);
    if (six.length === 0) {
      throw new Trouble("decode", "no picture");
    }

    const times: number[] = [];
    if (cut === undefined) {
      cutter = await loadCutter({ within, moved }, o.cutter);
      const open = cutter;
      for (const { part: n, n: at, last } of six) {
        const { part, file, taken } = all[n] as Read;
        const run = taken.slice(Math.max(0, at - RUN + 1), at + 1);
        const ms: number[] = [];
        const reader = from.openPart(core, file, part, () => run);
        try {
          await cutFrames(
            reader,
            {
              ...open,
              cut: async (frame, size) => {
                const began = from.now();
                const canvas = await open.cut(frame, size);
                await open.settled();
                ms.push(from.now() - began);
                return canvas;
              },
            },
            {
              size: matteSize(part.width, part.height),
              cuts: keys.filter((one) => one.part === n && one.key.cut && one.atUs > (run[0]?.atUs ?? 0)).map(({ atUs }) => atUs),
              signal,
              onCut: async ({ frame, cutout, n: done }) => {
                if (done === run.length - 1) {
                  await keep({ part: n, atUs: last.atUs, picture: frame.clone(), matte: new from.VideoFrame(cutout, { timestamp: last.atUs }) });
                }
              },
            },
          );
        } finally {
          reader.close();
        }
        times.push(...ms.slice(SLOW));
        moved();
      }
      // The model's graphics device goes before the drawing opens its own.
      open.close();
      cutter = undefined;
    } else {
      for (const { part: n, last, n: at } of six) {
        const stored = cut.parts[n];
        const packedFile = await within(from.getFile(stored?.fix ?? ""));
        const fix = unpackPlanes(new Uint8Array(await within(packedFile.arrayBuffer())));
        const packed = fix?.frames.find(({ timeUs }) => timeUs === last.atUs)?.data;
        const plane = { w: fix?.width ?? 0, h: fix?.height ?? 0, data: new Uint8Array((fix?.width ?? 0) * (fix?.height ?? 0)) };
        if (packed === undefined || !unpackPlane(packed, plane.data)) {
          throw new Trouble("failed", `no repair plane at ${String(last.atUs)}`);
        }
        const pair = await storedPair(core, all[n] as Read, stored?.matte ?? "", last, within, from);
        await keep({ part: n, atUs: last.atUs, ...pair, plane, shift: stored?.shift[at] ?? [0, 0] });
        moved();
      }
    }

    if (samples.length === 0) {
      throw new Trouble("decode", "no picture");
    }

    // The place is one for the whole short: of the size that most of it has, which is the first sample's.
    const { width, height } = parts[samples[0]?.part ?? 0] as BakePart;
    const alike = samples.filter(({ part }) => parts[part]?.width === width && parts[part]?.height === height);
    const stands = keys.map(({ key }) => key);
    const found = findPlace({ width, height, keys: stands, ...(textTop === undefined ? {} : { textTop }), cutouts: alike.map(({ cutout }) => cutout) });
    const facts: Fact[] = findFacts(samples, { keys: stands, desk: found.desk, isWide: width > height });
    const place = given ?? found.place;
    const under = recordingUnder(place, BAKED);
    const light: Light = oldLight(
      samples.map(({ rgba, cutout }) => ({ rgba, cutout: cutout.data, w: cutout.w, h: cutout.h })),
      { from: under.x / width, to: (under.x + under.step * BAKED.w) / width },
    );

    // One picture is enough from here on.
    const chosen = bestOf(samples, keys) as Sample;
    samples.splice(0).forEach((one) => {
      if (one === chosen) {
        samples.push(one);
      } else {
        one.picture.close();
        one.matte.close();
      }
    });

    const on = (compositor = await openWithin(within, from.openCompositor(BAKED)));
    const setWall = async ({ picture, area }: WallAsk): Promise<void> => {
      const bitmap = await within(from.bitmap(picture));
      on.setWall(bitmap, area, light);
      bitmap.close();
    };
    const { picture, matte, plane, shift } = chosen;
    const draw = (at: Place, n: number): void => on.draw({ picture, matte, plane, shift, place: at, n });
    await setWall(wall);
    // The first one makes what the chip draws with, and is not counted.
    const drawn: number[] = [];
    for (let i = 0; i <= DRAWINGS; i += 1) {
      const began = from.now();
      draw(place, 0);
      await within(on.settled());
      drawn.push(from.now() - began);
    }
    const still = await within(from.still(on.canvas));
    const look: Look = {
      still,
      place,
      light,
      facts,
      cutMs: middleOf(times) ?? 0,
      composeMs: middleOf(drawn.slice(1)) ?? 0,
      frames: all.reduce((sum, { taken }) => sum + taken.length, 0),
    };
    end();

    // ── Another wall or place ────────────────────────────────────────────────
    type Wish = { wall?: WallAsk; place: Place };
    let wish: Wish | undefined;
    let waiting: { resolve: (still: ImageBitmap) => void; reject: (why: unknown) => void }[] = [];
    let isDrawing = false;
    const drawAll = async (): Promise<void> => {
      isDrawing = true;
      while (wish !== undefined) {
        const { wall: other, place: at } = wish;
        const all = waiting;
        [wish, waiting] = [undefined, []];
        try {
          if (other !== undefined) {
            const bitmap = await from.bitmap(other.picture);
            on.setWall(bitmap, other.area, light);
            bitmap.close();
          }
          draw(at, 0);
          const made = await Promise.all(all.map(() => from.still(on.canvas)));
          await on.settled();
          all.forEach(({ resolve }, i) => resolve(made[i] as ImageBitmap));
        } catch (thrown) {
          all.forEach(({ reject }) => reject(thrown));
        }
      }
      isDrawing = false;
    };
    return {
      look,
      again: ({ wall: other, place: at }) => {
        const kept = other ?? wish?.wall;
        wish = { place: at, ...(kept === undefined ? {} : { wall: kept }) };
        const answer = new Promise<ImageBitmap>((resolve, reject) => {
          waiting.push({ resolve, reject });
        });
        if (!isDrawing) {
          void drawAll();
        }
        return answer;
      },
      close: letGo,
    };
  } catch (thrown) {
    letGo();
    throw thrown;
  } finally {
    end();
  }
}

/** The clean-up of a picture that has none before and after it: the loose patches out, and what is solid now is the inside (D-1188). */
function aloneOf({ w, h, data }: SmallCutout, picture: Uint32Array): Uint8Array {
  let plane = new Uint8Array(w * h);
  const repair = openRepair(w, h, (one) => {
    plane = Uint8Array.from(one);
  });
  repair.push(data, picture);
  repair.end();
  return plane;
}
