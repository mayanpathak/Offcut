// V6.7 (v6.7implementation §6, D-724): the sound's worker entries, new
// entries only. `protocol.ts` is at its size limit, so the entries are
// declared here and merged into its worker interfaces; each later prompt adds
// its own (P337, P339, P344, P346, P350).

import type { ChangeSummary, ExportId, Lufs, SoundCue } from "../gen/domain";
import type { StageTiming } from "./protocol";
import type { MixMusic, MixSound } from "../wasm/load-core";

export type { MixMusic, MixSound };

declare module "./protocol" {
  interface AudioWorkerApi {
    /**
     * V6.7 (P337, D-735, D-756): the stereo mix of the voice program `voice48`
     * with the track and the cues' sounds, as long as `voice48`, at its
     * loudness on two channels. Every plane is copied in once; `left` and
     * `right` are transferred out; the worker keeps nothing. With no music and
     * no sound, the voice in both channels (the page's identity path never
     * asks). The mix runs with the product's settings (`MixConfig::default()`):
     * a tuning is a new `MIX_VERSION`, never a value the page sends.
     */
    mixProgram(p: {
      voice48: Float32Array;
      music?: MixMusic;
      sounds: MixSound[];
    }): Promise<{ left: Float32Array; right: Float32Array; loudness: Lufs }>;
    /** V6.7 (D-760): `MIX_VERSION`, for the render-cache key's `soundVersion`. */
    mixVersion(): Promise<number>;
  }
  interface RenderWorkerApi {
    /** V6.7 (P332, D-732): the ids of the library this code ships, in its order (`offcut-plan`'s `music_library.rs`). */
    musicLibraryIds(): Promise<string[]>;
    /**
     * V6.7 (P339, D-745): the kept sound cues of the scene the session holds
     * (`Scene::sound_cues`), in time order: numbers and ids only. `[]` before
     * a scene is set or with no session. The page gives them, with the
     * pack's sounds, to the audio worker's `mixProgram`.
     */
    soundCues(): Promise<SoundCue[]>;
    /**
     * V6.7 (P344, D-759): `exportClip` with a stereo program: `prog48` is the
     * left channel and `right` the right, as long as it; both transferred.
     * The file is what `exportClip` writes but for the second audio plane.
     */
    exportClipSound(p: {
      exportId: ExportId;
      entitlementToken: string;
      prog48: Float32Array;
      right: Float32Array;
    }): Promise<{ opfsPath: string; summary: ChangeSummary; stageTimings: StageTiming[] }>;
    /** V6.7 (P344, D-759): `exportClipSound` at the profile of "Faster: 720p", as `exportClip720`. */
    exportClipSound720(p: {
      exportId: ExportId;
      entitlementToken: string;
      prog48: Float32Array;
      right: Float32Array;
    }): Promise<{ opfsPath: string; summary: ChangeSummary; stageTimings: StageTiming[] }>;
  }
}
