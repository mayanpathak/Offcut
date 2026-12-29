// V6.11 (D-1169 step 2, D-1171, D-1172, D-1188, D-1213, §7.3; P576): the
// drawing of a whole short. Each part file and its cutouts are read side by
// side, a picture and its cutout found by the picture's own time and never by
// counting; the person stands before the new wall; the finished part has the
// recording's length and the times that `framesTaken` gives. No model runs here:
// another wall or place is this step alone.

import { roomFiles } from "../../persistence/opfs";
import type { CoreApi } from "../../wasm/load-core";
import { fileRandomAccess } from "../media/file-random-access";
import type { BakePart, CutFiles, Light, Place, WallAsk } from "./bake-protocol";
import { type Compositor, openCompositor } from "./compositor";
import { type Watch, watch } from "./cut-frames";
import { codecOf, framerateOf, type From as CutFrom, matteSize, openPictureFile, own as ownCut, smallSize, takenOf } from "./cut-short";
import { openWithin, Trouble } from "./cutter";
import { BAKED, type BakedSize, oldLight, recordingUnder, type RoomSample } from "./look-numbers";
import { everyPicture, openPart, type PartFrame, type PartReader, type Taken } from "./read-part";
import { unpackPlane, unpackPlanes } from "./runs";

/** Bits a second of a finished part (D-1172; TE-88). */
export const PART_RATE = 16_000_000;
/** Pictures the old wall's light is measured on, spread over the short (§7.3). */
export const SAMPLES = 6;

/** What the browser and the disk give, replaced in the test. */
export type From = Pick<CutFrom, "VideoEncoder" | "VideoFrame" | "chooseEncoder" | "getFile" | "openSink" | "dropEmpty" | "sheet"> & {
  openPart: (core: CoreApi, file: Blob, part: BakePart, pick?: (table: ArrayLike<number>) => Taken[]) => PartReader;
  openCompositor: (size: BakedSize) => Promise<Compositor>;
  bitmap: (picture: Blob) => Promise<ImageBitmap>;
};

export const own = (): From => ({
  ...ownCut(),
  openPart: (core, file, part, pick) => openPart(core, file, part, undefined, undefined, pick),
  openCompositor: (size) => openCompositor(size),
  bitmap: (picture) => createImageBitmap(picture),
});

export type ComposeAsk = {
  parts: readonly BakePart[];
  cut: CutFiles;
  wall: WallAsk;
  place: Place;
  /** The old wall's; without it it is measured here. */
  light?: Light;
  /** The folder of this background; what is made here is all that is in it. */
  into: string;
};
export type Composed = { paths: string[]; codec: string; light: Light };

/** A part's cutouts as a part of their own: our own file, upright, with its own codec text. */
export function matteOf(core: CoreApi, file: Blob, path: string, part: BakePart): BakePart {
  const demuxer = core.openDemuxerReader(fileRandomAccess(file));
  if ("rejected" in demuxer) {
    throw new Trouble("failed", `cutouts: ${demuxer.rejected}`);
  }
  const avcc = demuxer.videoDescription();
  demuxer.free();
  const { w, h } = matteSize(part.width, part.height);
  return { path, codec: codecOf(avcc ?? new Uint8Array(0)), width: w, height: h, rotation: "r0" };
}

/** The next cutouts up to the one of `atUs`. */
async function cutoutAt(cutouts: PartReader, atUs: number, within: Watch["within"]): Promise<PartFrame> {
  for (;;) {
    const next = await taking(within, cutouts.next());
    if (next?.atUs === atUs) {
      return next;
    }
    next?.frame.close();
    if (next === undefined || next.atUs > atUs) {
      throw new Trouble("failed", `no cutout at ${String(atUs)}`);
    }
  }
}

/** `next` within the job's time. A picture that comes after a cancel, when nobody waits for it any more, is closed. */
export async function taking(within: Watch["within"], next: Promise<PartFrame | undefined>): Promise<PartFrame | undefined> {
  try {
    return await within(next);
  } catch (thrown) {
    next.then(
      (late) => late?.frame.close(),
      () => undefined,
    );
    throw thrown;
  }
}

type OnePart = { part: BakePart; file: Blob; taken: Taken[]; matte: Blob; mattePart: BakePart };

/** The old wall's light and colour, from a few pictures of the short and their cutouts. */
async function roomLight(core: CoreApi, all: readonly OnePart[], place: Place, within: Watch["within"], from: From): Promise<Light> {
  const pictures = all.flatMap((one) => one.taken.map(({ atUs }) => ({ one, atUs })));
  const samples: RoomSample[] = [];
  for (let i = 0; i < SAMPLES; i += 1) {
    const chosen = pictures[Math.floor(((i + 0.5) * pictures.length) / SAMPLES)];
    if (chosen === undefined) {
      continue;
    }
    const { one, atUs } = chosen;
    const { w, h } = smallSize(one.part.width, one.part.height);
    const sheet = from.sheet({ w, h });
    const only = (): Taken[] => [{ atUs, writeUs: atUs, lengthUs: 1 }];
    const readers = [from.openPart(core, one.file, one.part, only), from.openPart(core, one.matte, one.mattePart, only)];
    try {
      for (const [n, reader] of readers.entries()) {
        const found = await taking(within, reader.next());
        if (found === undefined) {
          throw new Trouble("failed", "no sample");
        }
        sheet.put(n === 0 ? 0 : 1, found.frame);
        found.frame.close();
      }
      const [rgba, grey] = await within(sheet.read());
      samples.push({ rgba, cutout: Uint8Array.from({ length: w * h }, (_, at) => grey[at * 4] ?? 0), w, h });
    } finally {
      readers.forEach((reader) => reader.close());
    }
  }
  const width = all[0]?.part.width ?? 1;
  const under = recordingUnder(place, BAKED);
  return oldLight(samples, { from: under.x / width, to: (under.x + under.step * BAKED.w) / width });
}

/** Every part drawn. Throws a `Trouble`, or what the disk said, and then leaves no file. */
export async function composeShort(
  core: CoreApi,
  { parts, cut, wall, place, light, into }: ComposeAsk,
  o: { signal: AbortSignal; onProgress: (done: number, total: number) => void; rate?: number; size?: BakedSize; from?: From },
): Promise<Composed> {
  const { signal, onProgress, rate = PART_RATE, size = BAKED, from = own() } = o;
  const { within, moved, end } = watch(signal);
  const written: { drop: () => Promise<void> }[] = [];
  let compositor: Compositor | undefined;
  let picture: ImageBitmap | undefined;

  /** One part from its first picture to its whole file. `before`: the pictures of the parts before it. */
  const composePart = async (n: number, { part, file, taken, matte, mattePart }: OnePart, on: Compositor, before: number, total: number): Promise<{ path: string; codec: string }> => {
    const shifts = cut.parts[n]?.shift ?? [];
    const fix = unpackPlanes(new Uint8Array(await within((await from.getFile(cut.parts[n]?.fix ?? "")).arrayBuffer())));
    if (fix === null) {
      throw new Trouble("failed", "the repair planes cannot be read");
    }
    const planeAt = new Map(fix.frames.map(({ timeUs, data }) => [timeUs, data]));
    const plane = { w: fix.width, h: fix.height, data: new Uint8Array(fix.width * fix.height) };
    const path = roomFiles(into, n).video;
    const out = await openPictureFile(core, path, { size: { w: size.w, h: size.h }, bitrate: rate, framerate: framerateOf(taken) }, from);
    written.push(out);
    const pictures = from.openPart(core, file, part);
    let cutouts: PartReader | undefined;
    try {
      cutouts = from.openPart(core, matte, mattePart, everyPicture);
      let done = 0;
      for (;;) {
        const next = await taking(within, pictures.next());
        if (next === undefined) {
          break;
        }
        try {
          const cutout = await cutoutAt(cutouts, next.atUs, within);
          try {
            const data = planeAt.get(next.atUs);
            if (data === undefined || !unpackPlane(data, plane.data)) {
              throw new Trouble("failed", `no repair plane at ${String(next.atUs)}`);
            }
            on.draw({ picture: next.frame, matte: cutout.frame, plane, place, shift: shifts[cutout.n] ?? [0, 0], n: before + done });
          } finally {
            cutout.frame.close();
          }
        } finally {
          next.frame.close();
        }
        // From the graphics canvas, as an export's: pictures from plain memory came out with their colours moved.
        await within(out.add(new from.VideoFrame(on.canvas, { timestamp: next.writeUs, duration: next.lengthUs })));
        done += 1;
        if (done % 2 === 0) {
          await within(on.settled());
        }
        moved();
        onProgress(before + done, total);
      }
      await within(on.settled());
      const { codec } = await within(out.finish());
      return { path, codec };
    } finally {
      pictures.close();
      cutouts?.close();
    }
  };

  try {
    if (cut.parts.length !== parts.length) {
      throw new Trouble("failed", `${String(cut.parts.length)} cutouts for ${String(parts.length)} parts`);
    }
    const all = await Promise.all(
      parts.map(async (part, n): Promise<OnePart> => {
        const path = cut.parts[n]?.matte ?? "";
        const [file, matte] = await Promise.all([from.getFile(part.path), from.getFile(path)]);
        return { part, file, taken: takenOf(core, file), matte, mattePart: matteOf(core, matte, path, part) };
      }),
    );
    const total = all.reduce((sum, { taken }) => sum + taken.length, 0);
    onProgress(0, total);
    const old = light ?? (await roomLight(core, all, place, within, from));
    moved();
    compositor = await openWithin(within, from.openCompositor(size));
    picture = await within(from.bitmap(wall.picture));
    compositor.setWall(picture, wall.area, old);

    const made: { path: string; codec: string }[] = [];
    let before = 0;
    for (const [n, one] of all.entries()) {
      made.push(await composePart(n, one, compositor, before, total));
      before += one.taken.length;
    }
    // One answer for all the parts: the same encoder made them, one after the other.
    const codec = made[0]?.codec ?? "";
    if (made.some((one) => one.codec !== codec)) {
      throw new Trouble("encode", "the parts differ");
    }
    return { paths: made.map(({ path }) => path), codec, light: old };
  } catch (thrown) {
    for (const file of written) {
      await file.drop().catch(() => undefined);
    }
    await from.dropEmpty(into).catch(() => undefined);
    throw thrown;
  } finally {
    end();
    picture?.close();
    compositor?.close();
  }
}
