// V6.4 (D-571, P254): the whole source's loudness every 10 ms, the input of
// the Director's request (D-572) and of every part's edges, from the
// source's `pcm16.f32` read 10 s at a time, never whole. A read is a whole
// number of 10 ms windows, so the pieces' profiles join up into the whole
// file's: one value per 160 samples, the last window measured over the
// samples it has (`silence_profile_16k`). About 1 MB out for 45 minutes.

import { WorkerFailure } from "../rpc-worker";
import { CHUNK_SECONDS, PCM_RATE, type PcmFile } from "./audio-region";

/** 10 ms of `pcm16.f32`, in samples. */
export const PCM16_WINDOW = PCM_RATE / 100;
/** One read: 10 s of samples (640 kB), a whole number of windows. */
export const SILENCE_READ_SAMPLES = PCM_RATE * CHUNK_SECONDS;

/**
 * The profile of the samples in `file`, through `measure` (the core's
 * `silenceProfile16k`) one read at a time. A read that comes back short
 * fails `E_STORAGE_IO` (`ShortRead`): the file is the app's own.
 */
export function silenceOfPcm16(
  file: Pick<PcmFile, "getSize" | "read">,
  measure: (pcm16: Float32Array) => Float32Array,
): Float32Array<ArrayBuffer> {
  const samples = Math.floor(file.getSize() / 4);
  const out = new Float32Array(Math.ceil(samples / PCM16_WINDOW));
  const piece = new Float32Array(SILENCE_READ_SAMPLES);
  let filled = 0;
  for (let at = 0; at < samples; at += piece.length) {
    const view = piece.subarray(0, Math.min(piece.length, samples - at));
    if (file.read(view, at * 4) !== view.byteLength) {
      throw new WorkerFailure("E_STORAGE_IO", "ShortRead");
    }
    const levels = measure(view);
    if (filled + levels.length > out.length) {
      throw new WorkerFailure("E_INTERNAL", "Profile");
    }
    out.set(levels, filled);
    filled += levels.length;
  }
  return out;
}
