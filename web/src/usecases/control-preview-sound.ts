// V6.7 (v6.7implementation D-758, P343): the preview never waits for music.
// A clip opens on its voice, the mono program, as today; once the preview is
// attached, `attachStereo` asks for the clip's stereo mix and swaps it in when
// it is ready, also while the clip plays (`swapBufferLive`, a 25 ms ramp). A
// change of track or switch, or of the voice, asks again: `swapStereo`.
//
// The identity path (a build without `music`, a clip with no sound or both
// switches off) swaps nothing: the preview plays today's mono program. A
// fallback is the voice alone too; a preview that played the mix goes back to
// the mono program.

import { FEATURES } from "../config/features";
import type { ClipId } from "../gen/domain";
import { useClipStore } from "../state/clip-store";
import { usePreviewStore } from "../state/preview-store";
import { readingStereo, stereoReadsDone } from "../state/stereo-reads";
import { swapBufferLive } from "./control-preview";
import { sceneCues, type SoundFallback, soundProgramOn } from "./sound-program";

/** The rate of the programs. */
const AUDIO_RATE = 48_000;
/** V6.7 QT3: the longest `swapStereoOnNewCues` holds its own read open for the reads of the ask it leads to (they take milliseconds). */
const READS_OF_THE_ASK_MS = 2_000;

/** Whether the preview of `clipId` plays its stereo mix now. */
let shown: { clipId: ClipId; stereo: boolean } | undefined;
/** Goes up with every ask: an answer to an older one is dropped. */
let asked = 0;
let inFlight: AbortController | undefined;
/** V6.7 QT3: the cues the last ask's mix was made of (`"null"`: none read), as one string to compare. */
let cuesMixed: { clipId: ClipId; cues: string } | undefined;

/** An `AudioBuffer` of these planes at 48 kHz: one plane is the mono program, as `attach` makes it. */
function bufferOf(planes: readonly Float32Array[]): AudioBuffer {
  const length = planes[0]?.length ?? 0;
  const buffer = new AudioBuffer({ numberOfChannels: planes.length, length, sampleRate: AUDIO_RATE });
  planes.forEach((plane, channel) => {
    buffer.getChannelData(channel).set(plane);
  });
  return buffer;
}

/**
 * The clip's sound asked for again, and swapped in when ready: the mix when
 * there is one, else the mono program where the mix was playing. Resolves when
 * done; no caller waits for it. An answer that a later ask, another clip, a
 * new program or a detached preview has made stale is dropped.
 */
export async function swapStereo(): Promise<void> {
  if (!FEATURES.music) {
    return;
  }
  const { clipId, prog48, edit } = useClipStore.getState();
  if (clipId === undefined || prog48 === null) {
    return;
  }
  inFlight?.abort();
  const controller = new AbortController();
  inFlight = controller;
  asked += 1;
  const mine = asked;
  setStereoState({ clipId, phase: "getting" });
  // V6.7 (P354b, CP 1 Q10): a play waits for this ask's reads of the render worker (`play`, D-758), said before the first wait.
  let readsDone = (): void => undefined;
  readingStereo(
    new Promise<void>((resolve) => {
      readsDone = resolve;
    }),
  );
  let result: Awaited<ReturnType<typeof soundProgramOn>>;
  try {
    result = await soundProgramOn(clipId, {
      stored: edit.sound,
      prog48,
      signal: controller.signal,
      onReads: readsDone,
      onCues: (cues) => {
        cuesMixed = { clipId, cues: JSON.stringify(cues ?? null) };
      },
    });
  } catch {
    // V6.7 QT1 (D-772): an ask that failed is the voice alone, said by the row; "Getting the music…" never stays.
    result = { fallback: "mix" };
  } finally {
    readsDone();
  }
  const now = useClipStore.getState();
  if (mine !== asked || now.clipId !== clipId || now.prog48 !== prog48 || usePreviewStore.getState().status === "detached") {
    if (mine === asked) {
      // No later ask will settle this one's state: the clip, its program or the preview went away.
      setStereoState({ clipId, phase: "done" });
    }
    return;
  }
  if (result !== undefined && "left" in result) {
    swapBufferLive(bufferOf([result.left, result.right]));
    shown = { clipId, stereo: true };
    // V6.7 (P353, D-753): your track gone, the suggestion playing in its place: the row says so.
    setStereoState(result.ownGone === true ? { clipId, phase: "done", fallback: "own_track" } : { clipId, phase: "done" });
    return;
  }
  if (shown?.clipId === clipId && shown.stereo) {
    swapBufferLive(bufferOf([prog48]));
  }
  shown = { clipId, stereo: false };
  setStereoState(result === undefined ? { clipId, phase: "done" } : { clipId, phase: "done", fallback: result.fallback });
}

/**
 * V6.7 QT4 (D-758): after a new plan took the clip's place (Regenerate, a
 * late plan): its suggestion and its cues may be others, so the mix is asked
 * for again, unless an ask is already getting the sound (the swap's own, for
 * a new program: it reads the new plan's record and scene itself).
 */
export function swapStereoOnNewPlan(): Promise<void> {
  const { clipId } = useClipStore.getState();
  if (!FEATURES.music || clipId === undefined || (stereoNow?.clipId === clipId && stereoNow.phase === "getting")) {
    return Promise.resolve();
  }
  return swapStereo();
}

/**
 * V6.7 QT3 (D-758): after a change that drew the scene again without
 * changing the sound or the voice (an emoji or a card switched off, Motion,
 * a caption style, a word): the scene's cues are read, and where they are no
 * longer those of the mix that plays, the sound is asked for again. With
 * sound effects off, or while an ask is getting the sound (it reads this
 * scene's cues itself), nothing is read. The read is one of the reads a play
 * waits for (`readingStereo`), and so are those of the ask it leads to.
 */
export async function swapStereoOnNewCues(): Promise<void> {
  if (!FEATURES.music) {
    return;
  }
  const { clipId, prog48, edit } = useClipStore.getState();
  // The flag is on (above): the clip's sound is its stored one, and no stored sound is no sound (`effectiveSound`).
  if (clipId === undefined || prog48 === null || edit.sound?.effects !== true) {
    return;
  }
  if (stereoNow?.clipId === clipId && stereoNow.phase === "getting") {
    return;
  }
  let readsDone = (): void => undefined;
  readingStereo(
    new Promise<void>((resolve) => {
      readsDone = resolve;
    }),
  );
  const cues = await sceneCues();
  const now = useClipStore.getState();
  const same = cues === undefined || (cuesMixed?.clipId === clipId && cuesMixed.cues === JSON.stringify(cues));
  if (same || now.clipId !== clipId || now.prog48 !== prog48) {
    readsDone();
    return;
  }
  // One ask for these cues, whatever comes of it: an ask that ends before its own read does not bring another.
  cuesMixed = { clipId, cues: JSON.stringify(cues) };
  // The ask says its own reads at once; this read ends for a waiting play only when those have.
  const swap = swapStereo();
  void stereoReadsDone(READS_OF_THE_ASK_MS).then(readsDone);
  await swap;
}

// --- V6.7 (P351, §12, B3-Q3): the swap's state, for the Music row -------------------------
//
// "Getting the music…" shows from a change (a switch, a track, their undo or
// redo, the clip opening) until its sound plays; a fallback says why the
// preview plays the voice alone ("download": the row's "could not be
// downloaded"; "own_track": "Your track is no longer on this computer").

/** Where the last ask of the open clip's sound is. */
export type StereoState = { clipId: ClipId; phase: "getting" } | { clipId: ClipId; phase: "done"; fallback?: SoundFallback };

let stereoNow: StereoState | undefined;
const stereoListeners = new Set<() => void>();

function setStereoState(next: StereoState): void {
  stereoNow = next;
  for (const listener of stereoListeners) {
    listener();
  }
}

/** The last ask's state; `undefined` before any (a build without `music` never asks). */
export function stereoState(): StereoState | undefined {
  return stereoNow;
}

/** Calls `listener` on each change of `stereoState()`; returns the call that stops it (`useSyncExternalStore`'s form). */
export function onStereoState(listener: () => void): () => void {
  stereoListeners.add(listener);
  return () => {
    stereoListeners.delete(listener);
  };
}

/** Resolves once no ask is getting the sound: at once when none is. */
export function stereoSettled(): Promise<void> {
  return new Promise((resolve) => {
    const check = (): void => {
      if (stereoNow?.phase !== "getting") {
        stop();
        resolve();
      }
    };
    const stop = onStereoState(check);
    check();
  });
}

/** After the preview opens on the voice: the clip's stereo mix, swapped in when ready (D-758). */
export function attachStereo(): Promise<void> {
  shown = undefined;
  return swapStereo();
}
