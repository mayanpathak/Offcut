// V6.5 (P286; v6.5implementation D-644): a prepared short loaded from what
// its preparation stored, the part `open-short.ts` and `redraw-poster.ts`
// share. The voice its preparation kept (`out48.f32`, and `lvl48.f32` when
// there is one, so `takeLevel` gives the levelled voice back as after a
// chain) is adopted by the audio worker, and steps 11 to 14 run on the
// stored transcript and edit with `opened` (D-585): nothing is written, no
// clip event is sent, no plan is asked for. The caller has begun the clip in
// the clip store and lets go of it after.

import { FEATURES } from "../config/features";
import type { ClipId, ClipInfo, EditState, Transcript } from "../gen/domain";
import * as opfs from "../persistence/opfs";
import { pool } from "../workers/pool";
import type { ShortMedia } from "../workers/protocol";
import { answered, processPrepared, type Run } from "./pipeline-steps";

/** What a prepared short is loaded from: its record's shape and parts, its stored transcript, the edit to show. */
export type PreparedShort = { clipInfo: ClipInfo; short: ShortMedia; transcript: Transcript; edit: EditState };

/**
 * The stored voice adopted and the short's scene set, as an opened short.
 * `run` says how far it came, for the caller's letting go; a failure or
 * `signal` throws as any step's.
 */
export async function loadPrepared(clipId: ClipId, p: PreparedShort, run: Run, signal: AbortSignal): Promise<void> {
  const out48 = await opfs.readAudio(clipId);
  const lvl48 = FEATURES.motion ? await opfs.readLevel(clipId).catch(() => undefined) : undefined;
  run.stage = "audio_chain";
  run.audioStarted = true;
  const transfer = lvl48 === undefined ? [out48.buffer] : [out48.buffer, lvl48.buffer];
  answered(await pool.audio.adoptVoice({ out48, ...(lvl48 !== undefined && { lvl48 }) }, { transfer }), run.stage, signal);
  await processPrepared(clipId, { transcript: p.transcript, clipInfo: p.clipInfo, edit: p.edit, startedAt: performance.now(), short: p.short }, run, signal, { opened: true });
}
