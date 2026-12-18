// V6.7 (v6.7implementation §6, D-724): the sound's worker entries, new
// entries only. `protocol.ts` is at its size limit, so the entries are
// declared here and merged into its worker interfaces; each later prompt adds
// its own (P337, P339, P344, P346, P350).

import type { ChangeSummary, ExportId, Lufs, SoundCue } from "../gen/domain";
import type { MusicAnswer, MusicSuggestion, SpeechSignals } from "../gen/domain";
import type { SoundBed } from "../gen/domain";
import type { PlanWord } from "../gen/api";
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
    /**
     * V6.7 (P346, D-746): the loudness range of the voice program `pcm48` in
     * LU (EBU R 128 LRA), `null` under 3 s. `pcm48` is copied in; nothing is kept.
     */
    loudnessRange(p: { pcm48: Float32Array }): Promise<number | null>;
    /**
     * V6.7 (P350, D-763): the bed `measureProsody` read on the source
     * `runChain` kept (with `keepSource`) and the cleaned voice; `null` when
     * none was read (no source kept, or the read failed). Taken once.
     */
    takeBed(): Promise<SoundBed | null>;
    /**
     * V6.7 (P352, D-761): your own file's body loudness (`TRACK_BODY`) on its
     * two kept channels at 48 kHz, after the music EQ, over the whole of them;
     * `null` when it cannot be measured. The planes are copied in; nothing is kept.
     */
    ownBodyLufs(p: { left: Float32Array; right: Float32Array }): Promise<number | null>;
    /**
     * V6.7 (P354a, CP 1 Q9, D-763): the windows of a long source of
     * `windowCount` 90 s windows whose bed is read (`SOURCE_BED_AT`).
     */
    sourceBedWindows(p: { windowCount: number }): Promise<number[]>;
    /**
     * V6.7 (P354a, CP 1 Q9, D-763): a long source's bed, read once on its
     * windows of its kept sound (mono 16 kHz, `spans` each window's words'
     * `[start_ms, end_ms]` from its start, flat): each cleaned by the chain
     * and read, their gaps judged together. `null` when no window could be
     * read. Cancelled between windows. The planes are transferred in; nothing is kept.
     */
    sourceBed(p: { windows: { pcm16: Float32Array; spans: Uint32Array }[] }): Promise<SoundBed | null>;
  }
  interface RenderWorkerApi {
    /** V6.7 (P332, D-732): the ids of the library this code ships, in its order (`offcut-plan`'s `music_library.rs`). */
    musicLibraryIds(): Promise<string[]>;
    /**
     * V6.7 (P346, D-746): the speech signals of `words` (times and prosody;
     * a `PlanWord`'s text is ignored) over a clip of `durationMs`, with the
     * audio worker's `loudnessRange` (`null` when not measured). The server
     * computes the same with the same function. Stateless.
     */
    speechSignals(p: {
      words: Pick<PlanWord, "start" | "end" | "energy_z" | "pitch_z">[];
      durationMs: number;
      loudnessRangeLu: number | null;
    }): Promise<SpeechSignals>;
    /**
     * V6.7 (P346, D-751, D-753): the clip's suggestion: the AI's known ids
     * (`answer`, the plan's `music`, `null` when none is held), else the
     * rules' track for the signals' mood, hashed by `clip`. Stateless.
     */
    musicOf(p: { answer: MusicAnswer | null; signals: SpeechSignals; clip: string }): Promise<MusicSuggestion>;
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
