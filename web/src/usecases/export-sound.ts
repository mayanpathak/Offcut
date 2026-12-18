// V6.7 (v6.7implementation D-759, D-760, D-772, P344b): the export's sound.
// Before rendering, a clip with sound gets its stereo program: the export
// store shows "Getting the music…" while the track and the sounds are got,
// for at most MUSIC_WAIT_S, and Cancel aborts the wait. The left channel then
// goes where the voice went and the right is passed beside it. Any fallback
// exports the voice alone, says so in the summary and is not cached (its key
// names the music). A clip with no sound, or a build without `music`, takes
// the path of before: the same entry, the same buffer, the same summary.

import { FEATURES } from "../config/features";
import type { ChangeSummary, ClipId, Sound } from "../gen/domain";
import { LIBRARY_VERSION, libraryTrack, SOUND_LIBRARY } from "../sound/library";
import * as exportStore from "../state/export-store";
import { pool, whenFree } from "../workers/pool";
import { effectiveSound, isSilent, soundAsPlayed } from "./sound-defaults";
import { type SoundFallback, type SoundProgramResult, soundProgramOn } from "./sound-program";

/** The longest the export waits for the track and the sounds before it goes out with the voice alone (D-759; assumption, tuned at CP 1). */
export const MUSIC_WAIT_S = 20;
const MS_PER_S = 1000;
/** The hex digits of a library file's SHA-256 in the key (D-760). */
const SHA8 = 8;
/** The hex digits of an own file's id in the key (D-760, D-761). */
const SHA16 = 16;

/** The sound's part of the render-cache key (D-760). */
export type SoundKey = {
  /** `lib1:<id>:<sha8>` or `own:<sha16>`; `null` with the music off or no track. */
  soundKey: string | null;
  /** The mixer's `MIX_VERSION` and the pack's sha8: another mix is another file. */
  soundVersion: string;
};

/**
 * The sound's part of the key: `undefined` for a clip with no sound or a
 * build without `music` (the key is then the one of before, byte for byte);
 * `null` when it cannot be made, and the export then goes on with no cache.
 */
export async function soundKeyOf(stored: Sound | undefined, clipId?: ClipId): Promise<SoundKey | undefined | null> {
  if (!FEATURES.music) {
    return undefined;
  }
  const sound = effectiveSound(FEATURES, stored);
  if (isSilent(sound)) {
    return undefined;
  }
  const version = await whenFree(() => pool.audio.mixVersion()).catch(() => null);
  if (version === null || typeof version !== "number") {
    return null;
  }
  // V6.7 (P349b, D-753): with `clipId`, a clip with no track is keyed by its suggestion's first, the track it plays.
  const played = clipId === undefined ? sound : await soundAsPlayed(clipId, sound);
  return { soundKey: musicKey(played), soundVersion: `${String(version)}:${SOUND_LIBRARY.sounds.file.sha256.slice(0, SHA8)}` };
}

/** The track's part of the key, by its file's hash: a swapped take is another key. */
function musicKey(sound: Sound): string | null {
  if (!sound.music || sound.track === undefined) {
    return null;
  }
  if (sound.track.kind === "own") {
    return `own:${sound.track.id.slice(0, SHA16)}`;
  }
  const track = libraryTrack(sound.track.id);
  return track === undefined ? null : `lib${String(LIBRARY_VERSION)}:${track.id}:${track.file.sha256.slice(0, SHA8)}`;
}

/** What the export sends: the program's left (or only) channel, the right one when there is one, and what the summary gains. */
export type ExportSound = {
  /** Goes where `prog48` went: the voice, or the mix's left channel. */
  left: Float32Array;
  right?: Float32Array;
  transfer: Transferable[];
  /** The voice alone in place of the sound: never cached (D-760). */
  fallback: boolean;
  /** The worker's summary with the sound's fields. */
  fill: (summary: ChangeSummary) => ChangeSummary;
};

/** The voice alone, as before: the same buffer, transferred, and the summary as the worker gives it. */
function voiceAlone(prog48: Float32Array): ExportSound {
  return { left: prog48, transfer: [prog48.buffer], fallback: false, fill: (summary) => summary };
}

/** The voice alone in place of the sound, and why (a wait that ran out is a download that did not come). */
function fellBack(prog48: Float32Array, why: SoundFallback): ExportSound {
  const reason = why === "aborted" ? "download" : why;
  return { ...voiceAlone(prog48), fallback: true, fill: (summary) => ({ ...summary, sound_fallback: reason }) };
}

/** V6.7 QT1 (D-759): answers `aborted` once `signal` aborts (at once when it has): the wait that ran out, or Cancel. */
function waitEnded(signal: AbortSignal): Promise<SoundProgramResult> {
  return new Promise((resolve) => {
    const ended = (): void => {
      resolve({ fallback: "aborted" });
    };
    if (signal.aborted) {
      ended();
    } else {
      signal.addEventListener("abort", ended, { once: true });
    }
  });
}

/**
 * The sound of `clipId`'s export on its voice program `prog48`, which the
 * mix copies and does not take. While it is got the export store says
 * "Getting the music…". After `signal` aborts the answer is the voice alone:
 * the caller's next check stops the export.
 */
export async function soundForExport(clipId: ClipId, stored: Sound | undefined, prog48: Float32Array, signal: AbortSignal): Promise<ExportSound> {
  if (!FEATURES.music || isSilent(effectiveSound(FEATURES, stored))) {
    return voiceAlone(prog48);
  }
  const wait = new AbortController();
  const stop = (): void => {
    wait.abort();
  };
  const timer = setTimeout(stop, MUSIC_WAIT_S * MS_PER_S);
  signal.addEventListener("abort", stop, { once: true });
  if (signal.aborted) {
    stop();
  }
  exportStore.gettingMusic(true);
  try {
    // V6.7 QT1 (D-759, D-772): the wait's end and Cancel end the ask whichever stage it is in (the
    // downloads alone watch the signal: a read, a decode or a mix that does not answer is left
    // behind), and an ask that fails is the voice alone.
    const result = await Promise.race([
      soundProgramOn(clipId, { stored, prog48, signal: wait.signal }).catch((): SoundProgramResult => ({ fallback: "mix" })),
      waitEnded(wait.signal),
    ]);
    if (result === undefined || signal.aborted) {
      return voiceAlone(prog48);
    }
    if ("fallback" in result) {
      return fellBack(prog48, result.fallback);
    }
    const { left, right, trackId, effects, ownGone, effectsGone } = result;
    // V6.7 QT5 (D-773): the sound effects missing under the music is said and never cached, as your track gone is.
    const said = ownGone === true ? "own_track" : effectsGone === true ? "effects" : undefined;
    return {
      left,
      right,
      transfer: [left.buffer, right.buffer],
      // V6.7 (P353, D-753): your track gone, the suggestion in its place: said in the summary and never cached.
      fallback: said !== undefined,
      fill: (summary) => ({
        ...summary,
        ...(trackId !== undefined && { music_label: trackId }),
        ...(effects > 0 && { effects_count: effects }),
        ...(said !== undefined && { sound_fallback: said }),
      }),
    };
  } finally {
    clearTimeout(timer);
    signal.removeEventListener("abort", stop);
    exportStore.gettingMusic(false);
  }
}

type ExportEntry = typeof pool.render.exportClip;

/**
 * The worker's entry for this export: today's (`exportClip`, or
 * `exportClip720` for "Faster: 720p") for the voice alone, the stereo one
 * with a right channel; either way the answer's summary is `sound.fill`'s.
 * The voice alone with nothing to fill is today's entry itself.
 */
export function exportEntry(faster: boolean, sound: ExportSound): ExportEntry {
  const mono = faster ? pool.render.exportClip720 : pool.render.exportClip;
  const { right } = sound;
  if (right === undefined && !sound.fallback) {
    return mono;
  }
  return async (p, o) => {
    const result =
      right === undefined
        ? await mono(p, o)
        : await (faster ? pool.render.exportClipSound720 : pool.render.exportClipSound)({ ...p, right }, o);
    return "cancelled" in result ? result : { ...result, summary: sound.fill(result.summary) };
  };
}
