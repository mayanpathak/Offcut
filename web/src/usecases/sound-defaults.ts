// V6.7 (v6.7implementation D-726, D-748, D-757): a clip's Sound as this build plays it.
//
// `EditState.sound` holds the music and sound-effect switches of one clip and
// its track. A build without the `music` flag never sets it, and plays none of
// it whatever a record holds: a sound stored by a build with the flag stays in
// the record, and is left out of the mix and of the export's cache key. So
// with the flag off the sound and the key are V6.6b's.
//
// `effectiveSound` is the one place that decides it. It is read by
// `sound-program.ts` and by `start-export.ts`' key lines only: the scene never
// reads the sound, so the calls of `setScene` are not touched.

import type { FeatureFlags } from "../config/features";
import type { Sound } from "../gen/domain";
// V6.7 (P349): the music ask and the speech signals.
import { FEATURES } from "../config/features";
import type { MusicAsk } from "../gen/api";
import { CATALOG_LOOK, type ClipId, type DurMs, type MusicAnswer, type Prosody, type SpeechSignals, type Transcript } from "../gen/domain";
import * as clipsRepo from "../persistence/clips-repo";
import { LIBRARY_VERSION } from "../sound/library";
// V6.7 (P349b): the defaults, their memory and the suggestion.
import type { MusicSuggestion } from "../gen/domain";
import * as opfs from "../persistence/opfs";
import * as plansRepo from "../persistence/plans-repo";
import { clearSoundDefault, getSoundDefault, setSoundDefault } from "../persistence/prefs-repo";
import * as transcriptRepo from "../persistence/transcript-repo";
import { libraryTrack } from "../sound/library";
import { useCatalog2Store } from "../state/plan-store";
// V6.7 (P350): the source's bed, and a clip with music starting with its own.
import type { EditState, SoundBed } from "../gen/domain";
import { setStartSound, useClipStore } from "../state/clip-store";
import { pool, whenFree } from "../workers/pool";
import { planRequestOf } from "./request-plan";
// V6.7 (P354a, CP 1 Q9): a short's source's bed.
import { sourceBedOfClip } from "./source-bed";

/** `Sound::none()`: no music, no sound effects, no track. An edit without the member is this. */
export const SOUND_NONE: Sound = Object.freeze({ effects: false, music: false });

/**
 * The identity path (D-757): neither switch on. Such a clip, like one of a
 * build without the flag, plays and exports today's mono program.
 */
export function isSilent(sound: Sound): boolean {
  return !sound.effects && !sound.music;
}

/**
 * The sound this build plays for a clip whose record holds `stored`: `stored`
 * itself with the flag, and `SOUND_NONE` without it, whatever is stored.
 */
export function effectiveSound(flags: Pick<FeatureFlags, "music">, stored: Sound | undefined): Sound {
  return flags.music && stored !== undefined ? stored : SOUND_NONE;
}

// --- V6.7 (P349, D-746, D-748, D-751): the music ask and the clip's speech signals ---------
//
// With `music` on, a clip's run measures the voice's loudness range (the audio
// worker's `loudnessRange`, on the cleaned voice the plan is asked with) and
// computes the speech signals (the render worker's `speechSignals`, the
// server's own function). The signals are written to the clip record whatever
// the plan's outcome (signed out, AI off, timeout), for the rules' suggestion;
// the range rides on the plan request as `MusicAsk`. Without the flag none of
// it runs and nothing is written (D-726).

/** V6.7 (D-748): the plan request's music ask: this build's library and, when measured, the voice's loudness range. */
export function musicAskOf(loudnessRangeLu: number | null | undefined): MusicAsk {
  const measured = typeof loudnessRangeLu === "number" && Number.isFinite(loudnessRangeLu);
  return { library: LIBRARY_VERSION, ...(measured && { loudness_range_lu: loudnessRangeLu }) };
}

/** Whether a worker's answer is the signals it computes. */
function isSignals(value: unknown): value is SpeechSignals {
  return typeof value === "object" && value !== null && "pace_wpm" in value && typeof value.pace_wpm === "number";
}

/** The clip record with its speech signals; a clip with no record, or a failed write, keeps none. */
async function keepSignals(clipId: ClipId, signals: SpeechSignals): Promise<void> {
  const record = await clipsRepo.get(clipId);
  if (record !== undefined) {
    await clipsRepo.put({ ...record, speechSignals: signals });
  }
}

/** V6.7 (D-763): a clip's bed as the product reads it: a clip made before V6.7, or one never read, is `quiet`. */
export function soundBedOf(record: { soundBed?: SoundBed } | undefined): SoundBed {
  return record?.soundBed ?? "quiet";
}

/**
 * The clip record with what was measured. `true` when this is the first
 * reading of a bed of music: the clip then starts with its music off
 * (D-764); a clip read before keeps the sound its person left.
 */
async function keepMeasured(clipId: ClipId, signals: SpeechSignals | undefined, bed: SoundBed | undefined): Promise<boolean> {
  const record = await clipsRepo.get(clipId).catch(() => undefined);
  const first = bed === "music" && record?.soundBed === undefined;
  if (record !== undefined && (signals !== undefined || bed !== undefined)) {
    // A write that fails keeps them nowhere: the suggestion computes the signals again on first need.
    await clipsRepo
      .put({ ...record, ...(signals !== undefined && { speechSignals: signals }), ...(bed !== undefined && { soundBed: bed }) })
      .catch(() => undefined);
  }
  return first;
}

/**
 * V6.7 (D-764, F-6): a clip whose source already has music starts with its
 * music off; the sound effects follow F-2, and the switch turns the music on
 * as for any clip. The clip store's edit too, when it holds this clip (a
 * short the queue prepares is not the one shown).
 */
function withSourceMusic(clipId: ClipId, edit: EditState): EditState {
  if (edit.sound === undefined || !edit.sound.music) {
    return edit;
  }
  const sound: Sound = { ...edit.sound, music: false };
  if (useClipStore.getState().clipId === clipId) {
    setStartSound(sound);
  }
  return { ...edit, sound };
}

/**
 * V6.7 (D-746, D-751, D-763, D-764): with `music` on, the voice's loudness
 * range, the clip's speech signals and its source's bed (read by the audio
 * worker at `measureProsody`), kept on its record; the plan's music ask, and
 * `edit` with its music off when the source is first read as music. `out48`
 * is copied to the workers, never transferred: the pipeline still uses it.
 * `undefined` without the flag. Never throws: a range that cannot be measured
 * is left out of the ask, signals that cannot be computed or written are
 * computed again on first need, and a bed that cannot be read is left out.
 */
export async function measureSpeech(
  clipId: ClipId,
  transcript: Transcript,
  prosody: Prosody,
  duration: DurMs,
  out48: Float32Array,
  edit: EditState,
  flags: Pick<FeatureFlags, "music"> = FEATURES,
): Promise<{ ask: MusicAsk; edit: EditState } | undefined> {
  if (!flags.music) {
    return undefined;
  }
  const measured: unknown = await whenFree(() => pool.audio.loudnessRange({ pcm48: out48 })).catch(() => null);
  const range = typeof measured === "number" ? measured : null;
  const { words } = planRequestOf(transcript, prosody, duration, { cuts: false, catalog: CATALOG_LOOK });
  const signals: unknown = await whenFree(() => pool.render.speechSignals({ words, durationMs: duration, loudnessRangeLu: range })).catch(() => null);
  const own: unknown = await whenFree(() => pool.audio.takeBed()).catch(() => null);
  // V6.7 (P354a, CP 1 Q9): a short takes its source's bed, read once on the whole source; its own only while that is unknown.
  const bed = (await sourceBedOfClip(clipId)) ?? (own === "music" || own === "quiet" ? own : undefined);
  const first = await keepMeasured(clipId, isSignals(signals) ? signals : undefined, bed);
  return { ask: musicAskOf(range), edit: first ? withSourceMusic(clipId, edit) : edit };
}

/** V6.7 (D-751): the music ask of a clip asked for again (Regenerate, the late plan): its kept range, if any. */
export async function musicAskFor(clipId: ClipId, flags: Pick<FeatureFlags, "music"> = FEATURES): Promise<MusicAsk | undefined> {
  if (!flags.music) {
    return undefined;
  }
  const record = await clipsRepo.get(clipId).catch(() => undefined);
  return musicAskOf(record?.speechSignals?.loudness_range_lu);
}

/** V6.7 (D-751): a choice's music answer as a plan record keeps it, or nothing. */
export function musicKept(choice: { music?: MusicAnswer }): { music?: MusicAnswer } {
  return choice.music !== undefined ? { music: choice.music } : {};
}

// --- V6.7 (P349b, F-1, F-2, D-751, D-753): a new clip's sound and its suggestion ---------
//
// A new clip starts with both switches as last left, both on when nothing is
// remembered (F-2), and no track: `None` means "the suggestion" (D-753). The
// suggestion is recomputed whenever it is needed, never stored: the model's
// known ids from the plan record, else the rules' track for the clip's
// speech signals (`music_of`, the render module's). A clip made before V6.7
// computes its signals on first need from its stored transcript and cleaned
// voice and keeps them; with either missing it takes the rules' "steady"
// hashed by its id. Nothing here runs for a clip whose music is off.

/** `Sound::defaults` (F-2): the remembered switches, both on when none are; no track (the suggestion). */
export function soundDefaults(remembered: { music: boolean; effects: boolean } | undefined): Sound {
  return { effects: remembered?.effects ?? true, music: remembered?.music ?? true };
}

/**
 * What a new clip's sound starts as. `undefined` without `music` (the clip
 * keeps `Sound::none()` and its edit is written as V6.6b writes it; no memory
 * is read), and for a clip started by the development hook `startAsCatalog2`,
 * which starts a clip as a build without the flags does.
 */
export async function startSound(flags: Pick<FeatureFlags, "music"> = FEATURES): Promise<Sound | undefined> {
  if (!flags.music || useCatalog2Store.getState().catalog2) {
    return undefined;
  }
  return soundDefaults(await getSoundDefault());
}

/** The switches as the person left them, the start of the next clip (the panel's, P351). Nothing without `music`. */
export async function rememberSound(sound: Sound, flags: Pick<FeatureFlags, "music"> = FEATURES): Promise<void> {
  if (flags.music) {
    await setSoundDefault({ music: sound.music, effects: sound.effects });
  }
}

/** Settings' "Back to recommended": the next clip starts with both on. The clip open now keeps its own. */
export async function resetSound(flags: Pick<FeatureFlags, "music"> = FEATURES): Promise<void> {
  if (flags.music) {
    await clearSoundDefault();
  }
}

/**
 * Signals whose mood by the rules is "steady" (D-751): a pace between the
 * calm and upbeat bands, no pauses, no emphasis. A clip with no signals and
 * none to compute takes the steady track hashed by its id.
 */
export const STEADY_SIGNALS: SpeechSignals = Object.freeze({ pace_wpm: 200, pause_share: 0, emphasis_share: 0, pitch_share: 0 });

/** A clip made before V6.7: its signals from its stored transcript and cleaned voice, kept; `undefined` with either missing. */
async function signalsOnFirstNeed(clipId: ClipId, duration: DurMs | undefined): Promise<SpeechSignals | undefined> {
  const stored = await transcriptRepo.get(clipId).catch(() => undefined);
  const voice = await opfs.readAudio(clipId).catch(() => undefined);
  if (stored === undefined || voice === undefined || duration === undefined || voice.length === 0) {
    return undefined;
  }
  // V6.7 QT11: a call the busy worker refused has taken its buffer with it (transferred before the answer), and
  // `whenFree` makes the call again: the voice is then read again, or the range was lost for this clip for good.
  let pcm48 = voice;
  const measured: unknown = await whenFree(async () => {
    if (pcm48.buffer.byteLength === 0) {
      pcm48 = await opfs.readAudio(clipId);
    }
    return pool.audio.loudnessRange({ pcm48 }, { transfer: [pcm48.buffer] });
  }).catch(() => null);
  const range = typeof measured === "number" ? measured : null;
  const { words } = planRequestOf(stored.transcript, stored.prosody, duration, { cuts: false, catalog: CATALOG_LOOK });
  const signals: unknown = await whenFree(() => pool.render.speechSignals({ words, durationMs: duration, loudnessRangeLu: range })).catch(() => null);
  if (!isSignals(signals)) {
    return undefined;
  }
  await keepSignals(clipId, signals).catch(() => undefined);
  return signals;
}

/**
 * The clip's suggestion (D-751): the model's known ids, else the rules'
 * track. `undefined` only when the render worker cannot answer.
 */
export async function suggestionOf(clipId: ClipId): Promise<MusicSuggestion | undefined> {
  const [plan, record] = await Promise.all([plansRepo.get(clipId).catch(() => undefined), clipsRepo.get(clipId).catch(() => undefined)]);
  const signals = record?.speechSignals ?? (await signalsOnFirstNeed(clipId, record?.clipInfo.duration)) ?? STEADY_SIGNALS;
  const answer = plan?.music ?? null;
  const suggestion: unknown = await whenFree(() => pool.render.musicOf({ answer, signals, clip: clipId })).catch(() => undefined);
  return typeof suggestion === "object" && suggestion !== null && "tracks" in suggestion && Array.isArray(suggestion.tracks)
    ? (suggestion as MusicSuggestion)
    : undefined;
}

/**
 * The sound as it is played and exported (D-753, D-734): with the music on
 * and no track, or a library track this build's library no longer has, the
 * suggestion's first. A clip whose music is off, your own track, and a known
 * library track are as stored. No suggestion: as stored (the program then
 * falls back to the voice alone, `no_track`).
 */
export async function soundAsPlayed(clipId: ClipId, sound: Sound): Promise<Sound> {
  if (!sound.music || sound.track?.kind === "own" || (sound.track !== undefined && libraryTrack(sound.track.id) !== undefined)) {
    return sound;
  }
  const first = (await suggestionOf(clipId))?.tracks.find((id) => libraryTrack(id) !== undefined);
  return first === undefined ? sound : { ...sound, track: { kind: "library", id: first } };
}
