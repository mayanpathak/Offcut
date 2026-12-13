// V6.6b (QT30; Night 2, issue 4; the founder's decision C, Q1 and N2-Q1, 2026-12-12/13): a dropped
// AV1 or VP9 file, on the clip page of a build with `finished_look`, converted into the clip's source
// (`clips/<id>/source`) as H.264 with its own sound, read in place: the original is not copied. From
// then on the clip is today's: `importAndRoute` opens and routes the converted file as it opens a
// copied one. Any other file is left to today's path untouched (`none`), and so is a file this code
// cannot open. A convertible file longer than a clip is refused for its length, so the page hands it
// to the long page as it hands any long file; one this browser cannot decode or encode, or that fails
// while it converts, is refused for its codec, marked `unconvertible` so the page says what to do.

import type { Bytes, ClipId, DurMs, SourceMs, SourceSpan, VideoCodec } from "../../gen/domain";
import type { ByteReader, ConvertibleVideo, CoreApi, CoreSourceDemuxer, PartSink } from "../../wasm/load-core";
import { OpfsError } from "../../persistence/opfs";
import { CANCELLED, type JobContext, WorkerFailure } from "../rpc-worker";
import { type Codecs, ConvertError, canDecode, convertSpan } from "./convert";
import { fileRandomAccess } from "./file-random-access";
import { openSource } from "./import";

export type ClipConversion =
  /** The clip's source, written as H.264, open; the caller closes it. */
  | { converted: FileSystemSyncAccessHandle }
  /** Not an AV1 or VP9 file, or not one this code can open: today's path. */
  | { none: true }
  | { rejected: "REJECT_DURATION" }
  | { unconvertible: VideoCodec }
  | typeof CANCELLED;

type Source = { reader: ByteReader; demuxer: CoreSourceDemuxer; found: ConvertibleVideo; duration: DurMs };

/** A write that failed as the error a handler throws, as `import.ts` (frozen) writes it (TS §8). */
function storageFailure(error: unknown): WorkerFailure {
  const quota =
    (error instanceof OpfsError && error.kind === "quota") ||
    (error instanceof DOMException && error.name === "QuotaExceededError");
  return new WorkerFailure(quota ? "E_STORAGE_QUOTA" : "E_STORAGE_IO", error instanceof Error ? error.name : "Error");
}

/** The AV1 or VP9 file behind `reader`, opened; `null` for any other, and for one that does not open. */
function opened(core: CoreApi, reader: ByteReader, size: Bytes): Source | null {
  try {
    const found = core.convertibleVideo(reader);
    if (found === null) {
      return null;
    }
    const demuxer = core.openDemuxerReader(reader);
    if ("rejected" in demuxer) {
      return null;
    }
    return { reader, demuxer, found, duration: demuxer.probe(size).duration };
  } catch {
    // A file this code cannot read is today's to refuse, as it refuses it.
    return null;
  }
}

/**
 * Converts `file` into the source of `clipId` when it is an AV1 or VP9 file of at most `maxDuration`
 * that this browser can decode. Progress is `{ stage: "import", convert: true, done, total }` in frames; the cancel
 * flag is read at each frame. A failed write throws as `importToOpfs`'s does.
 */
export async function convertClip(
  core: CoreApi,
  p: { clipId: ClipId; file: File; maxDuration: DurMs },
  ctx: JobContext,
  codecs?: Codecs,
): Promise<ClipConversion> {
  const source = opened(core, fileRandomAccess(p.file), p.file.size as Bytes);
  if (source === null) {
    return { none: true };
  }
  try {
    if (source.duration > p.maxDuration) {
      return { rejected: "REJECT_DURATION" };
    }
    if (!(await canDecode(source.found, codecs))) {
      return { unconvertible: source.found.kind };
    }
    return await written(core, p.clipId, source, ctx, codecs);
  } finally {
    source.demuxer.free();
  }
}

async function written(core: CoreApi, clipId: ClipId, source: Source, ctx: JobContext, codecs?: Codecs): Promise<ClipConversion> {
  const handle = await openSource(clipId, { create: true });
  let writeFailure: unknown;
  const sink: PartSink = {
    writeAt(offset, data) {
      try {
        if (handle.write(data, { at: offset }) !== data.length) {
          throw new Error("short write");
        }
      } catch (thrown) {
        writeFailure = thrown;
        throw thrown;
      }
    },
  };
  const cancel = new AbortController();
  const span: SourceSpan = { start: 0 as SourceMs, end: source.duration as number as SourceMs };
  try {
    handle.truncate(0);
    await convertSpan(core, source.reader, source.demuxer, source.found, { span, handle: 0 as DurMs, sink }, {
      signal: cancel.signal,
      ...(codecs === undefined ? {} : { codecs }),
      onProgress: ({ done, total }) => {
        if (ctx.isCancelled()) {
          cancel.abort();
        }
        ctx.progress({ stage: "import", convert: true, done, total });
      },
    });
    handle.flush();
    return { converted: handle };
  } catch (thrown) {
    handle.close();
    if (writeFailure !== undefined) {
      throw storageFailure(writeFailure);
    }
    if (thrown instanceof ConvertError && thrown.reason === "cancelled") {
      return CANCELLED;
    }
    // The browser could not encode it, a codec failed, or the part could not be made from what
    // was read (`E_MUX`): each is a file this browser cannot convert.
    return { unconvertible: source.found.kind };
  }
}
