// V6.7 (v6.7implementation D-756, D-757, D-772): soundProgramOn's identity
// path, its stages and its fallbacks, with every worker and file a fake.

import { describe, expect, it, vi } from "vitest";

import type { ClipId, Sound, SoundCue } from "../gen/domain";
import { libraryTrack } from "../sound/library";
import { effectiveSound, isSilent, SOUND_NONE } from "./sound-defaults";
import { createSoundProgram, type SoundProgramDeps } from "./sound-program";

const clipOf = (name: string): ClipId => ({ id: name } as unknown as { id: ClipId }).id;
const CLIP = clipOf("clip-a");
const OTHER = clipOf("clip-b");
const TRACK = "calm-acoustic";
const manifest = libraryTrack(TRACK);
if (manifest === undefined) {
  throw new Error("calm-acoustic is in library version 1");
}
const LENGTH = manifest.timing.decoded_samples;
const BYTES = new Uint8Array([1, 2, 3]);

const library = (effects: boolean, music: boolean): Sound => ({ effects, music, track: { kind: "library", id: TRACK } });

const cue = (at: number, sound: SoundCue["sound"]): SoundCue =>
  ({ at, sound, align: "peak", rel_db: -3, priority: 1 }) as unknown as SoundCue;

/** Fakes of every stage; each records its calls. */
function defaults() {
  return {
    flags: { music: true },
    trackFile: vi.fn<SoundProgramDeps["trackFile"]>(() => Promise.resolve({ bytes: BYTES, from: "network" as const })),
    packFile: vi.fn<SoundProgramDeps["packFile"]>(() => Promise.resolve({ bytes: BYTES, from: "cache" as const })),
    // A decode the manifest's length: a track's, and long enough to hold the pack's sounds.
    decode: vi.fn<SoundProgramDeps["decode"]>(() =>
      Promise.resolve({ left: new Float32Array(LENGTH).fill(0.5), right: new Float32Array(LENGTH).fill(0.5) }),
    ),
    soundCues: vi.fn<SoundProgramDeps["soundCues"]>(() => Promise.resolve([])),
    mixProgram: vi.fn<SoundProgramDeps["mixProgram"]>((p) =>
      Promise.resolve({ left: new Float32Array(p.voice48.length).fill(0.1), right: new Float32Array(p.voice48.length).fill(0.2), loudness: -14 as never }),
    ),
  };
}

type Fakes = ReturnType<typeof defaults>;

function fakes(over: Partial<Fakes> = {}): Fakes {
  return { ...defaults(), ...over };
}

const PROG = new Float32Array(480).fill(0.25);
const on = (deps: SoundProgramDeps, stored: Sound | undefined, clipId: ClipId = CLIP, signal = new AbortController().signal) =>
  createSoundProgram(deps).soundProgramOn(clipId, { stored, prog48: PROG, signal });

const asked = (deps: Fakes): number =>
  deps.trackFile.mock.calls.length +
  deps.packFile.mock.calls.length +
  deps.decode.mock.calls.length +
  deps.soundCues.mock.calls.length +
  deps.mixProgram.mock.calls.length;

describe("sound-defaults (D-726, D-757)", () => {
  it("effectiveSound is none without the flag, whatever is stored", () => {
    expect(effectiveSound({ music: false }, library(true, true))).toBe(SOUND_NONE);
    expect(effectiveSound({ music: true }, undefined)).toBe(SOUND_NONE);
    expect(effectiveSound({ music: true }, library(true, false))).toEqual(library(true, false));
    expect(SOUND_NONE).toEqual({ effects: false, music: false });
  });

  it("isSilent: neither switch on, whatever the track", () => {
    expect(isSilent(SOUND_NONE)).toBe(true);
    expect(isSilent(library(false, false))).toBe(true);
    expect(isSilent(library(true, false))).toBe(false);
    expect(isSilent(library(false, true))).toBe(false);
  });
});

describe("soundProgramOn: the identity path asks nothing (D-757)", () => {
  it("without the flag, with no Sound, and with both switches off", async () => {
    for (const [flag, stored] of [
      [false, library(true, true)],
      [true, undefined],
      [true, SOUND_NONE],
      [true, library(false, false)],
    ] as const) {
      const deps = fakes({ flags: { music: flag } });
      expect(await on(deps, stored)).toBeUndefined();
      expect(asked(deps)).toBe(0);
    }
  });
});

describe("soundProgramOn: the stereo program (D-756)", () => {
  it("mixes the voice with the decoded track at the manifest's timing, and holds the track for the open clip", async () => {
    const deps = fakes();
    const program = createSoundProgram(deps);
    const signal = new AbortController().signal;
    const result = await program.soundProgramOn(CLIP, { stored: library(false, true), prog48: PROG, signal });
    expect(result).toMatchObject({ trackId: TRACK, effects: 0, byTime: false });
    expect(result !== undefined && "left" in result && result.left.length).toBe(PROG.length);
    expect(deps.trackFile).toHaveBeenCalledWith(TRACK, signal);
    const request = deps.mixProgram.mock.calls[0]?.[0];
    expect(request?.voice48).toBe(PROG);
    expect(request?.music).toMatchObject({
      kind: "library",
      timing: { bpm: manifest.timing.bpm, firstDownbeatS: manifest.timing.first_downbeat_s, bodyLufs: manifest.levels.body_lufs },
    });
    expect(request?.sounds).toEqual([]);
    expect(deps.soundCues).not.toHaveBeenCalled();
    await program.soundProgramOn(CLIP, { stored: library(false, true), prog48: PROG, signal });
    expect(deps.trackFile).toHaveBeenCalledTimes(1);
    await program.soundProgramOn(OTHER, { stored: library(false, true), prog48: PROG, signal });
    expect(deps.trackFile).toHaveBeenCalledTimes(2);
  });

  it("places each cue's sound from the pack, with effects only no track is fetched", async () => {
    const deps = fakes({ soundCues: vi.fn<SoundProgramDeps["soundCues"]>(() => Promise.resolve([cue(1500, "whoosh-soft"), cue(4000, "ding")])) });
    const result = await on(deps, library(true, false));
    expect(result).toMatchObject({ effects: 2, byTime: false });
    expect(result !== undefined && "trackId" in result).toBe(false);
    expect(deps.trackFile).not.toHaveBeenCalled();
    expect(deps.packFile).toHaveBeenCalledTimes(1);
    const sounds = deps.mixProgram.mock.calls[0]?.[0].sounds ?? [];
    expect(sounds.map((s) => [s.atS, s.align, s.relDb])).toEqual([
      [1.5, "peak", -3],
      [4, "peak", -3],
    ]);
    expect(deps.mixProgram.mock.calls[0]?.[0].music).toBeUndefined();
  });
});

describe("soundProgramOn: a failure gives the voice alone (D-772)", () => {
  it("a failed decode", async () => {
    const deps = fakes({ decode: vi.fn<SoundProgramDeps["decode"]>(() => Promise.reject(new Error("EncodingError"))) });
    expect(await on(deps, library(false, true))).toEqual({ fallback: "decode" });
    expect(deps.mixProgram).not.toHaveBeenCalled();
  });

  it("a download that failed, and one the signal cancelled", async () => {
    const failed = fakes({ trackFile: vi.fn<SoundProgramDeps["trackFile"]>(() => Promise.resolve({ unavailable: "offline" as const })) });
    expect(await on(failed, library(false, true))).toEqual({ fallback: "download" });
    const controller = new AbortController();
    controller.abort();
    const cancelled = fakes({ trackFile: vi.fn<SoundProgramDeps["trackFile"]>(() => Promise.resolve({ unavailable: "aborted" as const })) });
    expect(await on(cancelled, library(false, true), CLIP, controller.signal)).toEqual({ fallback: "aborted" });
  });

  it("no track yet, and your own track (not before P352)", async () => {
    expect(await on(fakes(), { effects: false, music: true })).toEqual({ fallback: "no_track" });
    expect(await on(fakes(), { effects: false, music: true, track: { kind: "own", id: "0".repeat(16) } })).toEqual({ fallback: "own_track" });
  });

  it("a cue list that failed or was cancelled, and a mix that failed", async () => {
    expect(await on(fakes({ soundCues: vi.fn<SoundProgramDeps["soundCues"]>(() => Promise.reject(new Error("busy"))) }), library(true, false))).toEqual({ fallback: "cues" });
    expect(await on(fakes({ soundCues: vi.fn<SoundProgramDeps["soundCues"]>(() => Promise.resolve({ cancelled: true as const })) }), library(true, false))).toEqual({ fallback: "cues" });
    expect(await on(fakes({ mixProgram: vi.fn<SoundProgramDeps["mixProgram"]>(() => Promise.reject(new Error("E_DSP"))) }), library(false, true))).toEqual({ fallback: "mix" });
    expect(await on(fakes({ mixProgram: vi.fn<SoundProgramDeps["mixProgram"]>(() => Promise.resolve({ cancelled: true as const })) }), library(false, true))).toEqual({ fallback: "mix" });
  });
});
