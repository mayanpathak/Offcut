// V6.6b (QT31, known issue 4): an AV1 or VP9 long video, in MP4 or MOV, made
// into shorts with the finished look. The route reads it as the H.264 it will
// become; each short's parts are converted from it span by span, where an
// H.264 source's are copied (`remuxRange`). The source is never converted
// whole: only what the shorts use.

import type { DurMs, ProbeInfo, SourceSpan, VideoCodec } from "../../gen/domain";
import type { ByteReader, ConvertibleVideo, CoreApi, PartCopy, PartSink, Routed } from "../../wasm/load-core";
import { type Codecs, ConvertError, type ConvertOptions, canDecode, chooseEncoder, convertSpan } from "./convert";

/** The AV1 or VP9 video behind `reader`, or `null` for any other file and for one that does not read. */
export function convertibleOf(core: CoreApi, reader: ByteReader): ConvertibleVideo | null {
  try {
    return core.convertibleVideo(reader);
  } catch {
    // A file this code cannot read is today's route's to answer, as it answers it.
    return null;
  }
}

/**
 * The WebCodecs string of the H.264 a conversion of `found` writes, or `null` when this browser
 * cannot decode it or encode H.264 at its size: then the file is today's route's (refused).
 */
export async function conversionCodec(found: ConvertibleVideo, framerate: number, codecs?: Codecs): Promise<string | null> {
  if (!(await canDecode(found, codecs))) {
    return null;
  }
  const config = await chooseEncoder(found.width, found.height, framerate, codecs);
  return config?.codec ?? null;
}

/** The probe as the route's rules read it: the AV1 or VP9 track as the H.264 track it becomes. */
export function asConverted(probe: ProbeInfo, codec: string): ProbeInfo {
  return probe.video === null ? probe : { ...probe, video: { ...probe.video, codec: "h264", codec_string: codec } };
}

/**
 * The route's answer with the file's own codec kept in a long source's `video_codec`, which the
 * copy reads to convert. Its `video_codec_string` is the H.264 one: what its shorts' parts hold.
 */
export function keepKind(routed: Routed, kind: VideoCodec): Routed {
  return "long" in routed ? { long: { ...routed.long, video_codec: kind } } : routed;
}

/**
 * `span` of the source behind `reader`, widened by `handle` as `remuxRange` widens it, converted to
 * H.264 and written into `sink` as a part file laid out as a copied one. A source that is not AV1
 * or VP9 is a `ConvertError("codec")`; the reader's and the core's errors are thrown as they come.
 * `options` carries the cancel signal and the progress, as `convertSpan` takes them.
 */
export async function convertPart(
  core: CoreApi,
  reader: ByteReader,
  part: { span: SourceSpan; handle: DurMs; sink: PartSink },
  codecs?: Codecs,
  options: Omit<ConvertOptions, "codecs"> = {},
): Promise<PartCopy> {
  const found = core.convertibleVideo(reader);
  if (found === null) {
    throw new ConvertError("codec", "not AV1 or VP9");
  }
  const demuxer = core.openDemuxerReader(reader);
  if ("rejected" in demuxer) {
    throw new ConvertError("codec", demuxer.rejected);
  }
  try {
    return await convertSpan(core, reader, demuxer, found, part, { ...options, ...(codecs === undefined ? {} : { codecs }) });
  } finally {
    demuxer.free();
  }
}
