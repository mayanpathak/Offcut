// V6.7 (v6.7implementation D-745, P339): the render worker's `soundCues`. The
// scene lives in this worker's session; the page asks for its cues and gives
// them, with the pack's sounds, to the audio worker's mix.

import type { SoundCue } from "../../gen/domain";
import type { WorkerState } from "./export-job";

/** The kept cues of the scene the open session holds, in time order; none with no session or before a scene is set. */
export async function soundCues(w: WorkerState): Promise<SoundCue[]> {
  const state = w.open();
  return Promise.resolve(state === undefined ? [] : state.session.sound_cues());
}
