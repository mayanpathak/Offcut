// V6.2 (v6.2implementation D-487, §11, P208): the program's audio on the voice
// a clip's Enhance names. `Clean` is today's path: `prog48.f32`, the program
// the pipeline assembled from `out48`, read as the export always read it.
// `Level` is `lvl48.f32`, assembled on the clip's time map by the audio
// worker. The page keeps no second program: a switch, the export and a
// pipeline that starts on `Level` each ask here.
//
// V6.3 (D-516, P236): on the cuts path the map changes in review (a restore,
// the filler switch), so `prog48.f32`, assembled on the pipeline's map, may
// be out of date: the program is assembled again from the stored voice on
// the map the clip holds now, for either voice. A map with cuts is spliced by
// `assembleCuts`; the identity by `assemble` (`Clean`) or `assembleVoice`
// (`Level`), as the pipeline does, so "restore all" gives V6.2's program.

import type { ClipId, TimeMap, VoiceMode } from "../gen/domain";
import * as opfs from "../persistence/opfs";
import { type Cancelled, pool, WorkerCallError } from "../workers/pool";
import type { AppliedCut } from "../workers/protocol";

/** A worker's answer in a buffer of its own, which this thread can hand on. */
function owned(pcm: Float32Array): Float32Array<ArrayBuffer> {
  const { buffer } = pcm;
  if (!(buffer instanceof ArrayBuffer)) {
    throw new Error("PCM from a worker is not in a buffer of its own");
  }
  return new Float32Array(buffer, pcm.byteOffset, pcm.length);
}

/** The voice an edit's Enhance names: `Clean` when it names none (`Enhance::v5()`). */
export function voiceOf(enhance: { voice: VoiceMode } | undefined): VoiceMode {
  return enhance?.voice ?? "clean";
}

/** A worker's program, or the failure of a call that was cancelled. */
function program(answer: { prog48: Float32Array } | Cancelled): Float32Array<ArrayBuffer> {
  if ("cancelled" in answer) {
    throw new WorkerCallError({ code: "E_INTERNAL", stage: "audio_chain", retryable: true, detail: "Cancelled" });
  }
  return owned(answer.prog48);
}

/**
 * V6.3 (P236a, the founder's CP 2b answer CP2b-3): the stored voices of one
 * clip, held in memory on the cuts path so a restore reads no file. A clip
 * of its own replaces them.
 */
let held: { clipId: ClipId; voices: Partial<Record<VoiceMode, Float32Array<ArrayBuffer>>> } | undefined;

/** V6.3 (P236a): `pcm`, the stored voice `voice` of `clipId`, held for the restores; the caller hands over `pcm`. */
export function holdVoice(clipId: ClipId, voice: VoiceMode, pcm: Float32Array<ArrayBuffer>): void {
  if (held?.clipId !== clipId) {
    held = { clipId, voices: {} };
  }
  held.voices[voice] = pcm;
}

/** The stored voice `voice` of `clipId`, in a buffer of its own to hand to a worker: a copy of the one held, else read and then held. */
async function storedVoice(clipId: ClipId, voice: VoiceMode): Promise<Float32Array<ArrayBuffer>> {
  const kept = held?.clipId === clipId ? held.voices[voice] : undefined;
  if (kept !== undefined) {
    return kept.slice();
  }
  const pcm = voice === "clean" ? await opfs.readAudio(clipId) : await opfs.readLevel(clipId);
  holdVoice(clipId, voice, pcm.slice());
  return pcm;
}

/** V6.3 (D-516): the program on the cuts path, from the stored voice on `timeMap`, which applied `applied`. */
async function cutsProgram(
  clipId: ClipId,
  voice: VoiceMode,
  timeMap: TimeMap,
  applied: readonly AppliedCut[],
): Promise<Float32Array<ArrayBuffer>> {
  const voice48 = await storedVoice(clipId, voice);
  const transfer = { transfer: [voice48.buffer] };
  if (applied.length > 0) {
    return program(await pool.audio.assembleCuts({ voice48, voice, timeMap, speech: [] }, transfer));
  }
  return program(
    voice === "clean"
      ? await pool.audio.assemble({ out48: voice48, timeMap, speech: [] }, transfer)
      : await pool.audio.assembleVoice({ voice48, voice, timeMap, speech: [] }, transfer),
  );
}

/**
 * The program on `voice`, in a buffer of this thread's own. A storage failure
 * is thrown as `OpfsError`, a worker's as `WorkerCallError`. V6.3 (D-516):
 * `applied`, the cuts `timeMap` applied, is given on the cuts path only.
 */
export async function programOn(
  clipId: ClipId,
  voice: VoiceMode,
  timeMap: TimeMap,
  applied?: readonly AppliedCut[],
): Promise<Float32Array<ArrayBuffer>> {
  if (applied !== undefined) {
    return cutsProgram(clipId, voice, timeMap, applied);
  }
  if (voice === "clean") {
    return opfs.readProgram(clipId);
  }
  const lvl48 = await opfs.readLevel(clipId);
  const answer = await pool.audio.assembleVoice({ voice48: lvl48, voice, timeMap, speech: [] }, { transfer: [lvl48.buffer] });
  if ("cancelled" in answer) {
    throw new WorkerCallError({ code: "E_INTERNAL", stage: "audio_chain", retryable: true, detail: "Cancelled" });
  }
  return owned(answer.prog48);
}
