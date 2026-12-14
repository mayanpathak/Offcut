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
import { swapBufferLive } from "./control-preview";
import { soundProgramOn } from "./sound-program";

/** The rate of the programs. */
const AUDIO_RATE = 48_000;

/** Whether the preview of `clipId` plays its stereo mix now. */
let shown: { clipId: ClipId; stereo: boolean } | undefined;
/** Goes up with every ask: an answer to an older one is dropped. */
let asked = 0;
let inFlight: AbortController | undefined;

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
  const result = await soundProgramOn(clipId, { stored: edit.sound, prog48, signal: controller.signal });
  const now = useClipStore.getState();
  if (mine !== asked || now.clipId !== clipId || now.prog48 !== prog48 || usePreviewStore.getState().status === "detached") {
    return;
  }
  if (result !== undefined && "left" in result) {
    swapBufferLive(bufferOf([result.left, result.right]));
    shown = { clipId, stereo: true };
    return;
  }
  if (shown?.clipId === clipId && shown.stereo) {
    swapBufferLive(bufferOf([prog48]));
  }
  shown = { clipId, stereo: false };
}

/** After the preview opens on the voice: the clip's stereo mix, swapped in when ready (D-758). */
export function attachStereo(): Promise<void> {
  shown = undefined;
  return swapStereo();
}
