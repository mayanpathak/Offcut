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

  it("whatever a stage throws is the voice alone, never a rejection (QT1)", async () => {
    const thrown = (): Promise<never> => Promise.reject(new DOMException("changed since it was opened", "NotReadableError"));
    expect(await on(fakes({ trackFile: vi.fn<SoundProgramDeps["trackFile"]>(thrown) }), library(false, true))).toEqual({ fallback: "mix" });
    expect(await on(fakes({ packFile: vi.fn<SoundProgramDeps["packFile"]>(thrown), soundCues: vi.fn<SoundProgramDeps["soundCues"]>(() => Promise.resolve([cue(100, "whoosh-soft")])) }), library(true, false))).toEqual({ fallback: "mix" });
    expect(await on({ ...fakes(), asPlayed: thrown }, library(false, true))).toEqual({ fallback: "mix" });
  });

  it("a cancel that comes once the files are got ends before the mix (QT1)", async () => {
    const controller = new AbortController();
    const deps = fakes({
      trackFile: vi.fn<SoundProgramDeps["trackFile"]>(() => {
        controller.abort();
        return Promise.resolve({ bytes: BYTES, from: "network" as const });
      }),
    });
    expect(await on(deps, library(false, true), CLIP, controller.signal)).toEqual({ fallback: "aborted" });
    expect(deps.mixProgram).not.toHaveBeenCalled();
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

describe("your own track (P353, D-739, D-753)", () => {
  const OWN_ID = "0123456789abcdef";
  const own = (music = true): Sound => ({ effects: false, music, track: { kind: "own", id: OWN_ID } });
  const kept = { left: new Float32Array(9_600).fill(0.3), right: new Float32Array(9_600).fill(-0.3), bodyLufs: -16.5 };
  /** The suggestion's first in place of no track (as `soundAsPlayed` gives it). */
  const suggests = (id: string | undefined): NonNullable<SoundProgramDeps["asPlayed"]> =>
    vi.fn((_clip: ClipId, sound: Sound) => Promise.resolve(sound.track !== undefined || id === undefined ? sound : { ...sound, track: { kind: "library" as const, id } }));

  it("is mixed fitted by time, from this computer, with its id as the label and nothing downloaded", async () => {
    const deps = fakes();
    const ownMusic = vi.fn<NonNullable<SoundProgramDeps["ownMusic"]>>(() => Promise.resolve(kept));
    const result = await on({ ...deps, ownMusic, asPlayed: suggests(TRACK) }, own());
    expect(ownMusic).toHaveBeenCalledWith(OWN_ID);
    expect(deps.trackFile).not.toHaveBeenCalled();
    expect(deps.decode).not.toHaveBeenCalled();
    expect(deps.mixProgram.mock.calls[0]?.[0].music).toEqual({ kind: "own", ...kept });
    expect(result).toMatchObject({ trackId: `own:${OWN_ID}`, byTime: true, effects: 0 });
    expect(result !== undefined && "ownGone" in result).toBe(false);
  });

  it("is read once while the clip stays open", async () => {
    const deps = fakes();
    const ownMusic = vi.fn<NonNullable<SoundProgramDeps["ownMusic"]>>(() => Promise.resolve(kept));
    const program = createSoundProgram({ ...deps, ownMusic });
    const ask = () => program.soundProgramOn(CLIP, { stored: own(), prog48: PROG, signal: new AbortController().signal });
    await ask();
    await ask();
    expect(ownMusic).toHaveBeenCalledTimes(1);
  });

  it("gone: the suggestion plays in its place, and the program says so", async () => {
    const deps = fakes();
    const result = await on({ ...deps, ownMusic: () => Promise.resolve(undefined), asPlayed: suggests(TRACK) }, own());
    expect(deps.trackFile).toHaveBeenCalledWith(TRACK, expect.anything());
    expect(deps.mixProgram.mock.calls[0]?.[0].music).toMatchObject({ kind: "library" });
    expect(result).toMatchObject({ trackId: TRACK, ownGone: true });
  });

  it("gone with no suggestion, or with no reader: the voice alone, own_track", async () => {
    const deps = fakes();
    expect(await on({ ...deps, ownMusic: () => Promise.resolve(undefined), asPlayed: suggests(undefined) }, own())).toEqual({ fallback: "own_track" });
    expect(await on({ ...fakes(), asPlayed: suggests(undefined) }, own())).toEqual({ fallback: "own_track" });
    expect(deps.mixProgram).not.toHaveBeenCalled();
  });

  it("with the music off, your track is not read", async () => {
    const deps = fakes();
    const ownMusic = vi.fn<NonNullable<SoundProgramDeps["ownMusic"]>>(() => Promise.resolve(kept));
    expect(await on({ ...deps, ownMusic }, own(false))).toBeUndefined();
    expect(ownMusic).not.toHaveBeenCalled();
    expect(asked(deps)).toBe(0);
  });
});

// V6.7 (P354b, CP 1 Q10, D-758): every read of the render worker comes first,
// then `onReads`: a paused preview resumes after them, never after the
// download, the decode or the mix. A fallback keeps its order.
describe("the render worker's reads first (P354b)", () => {
  it("the suggestion and the cues are read, then onReads, then the track's download and the mix", async () => {
    const order: string[] = [];
    const deps = fakes({
      soundCues: vi.fn<SoundProgramDeps["soundCues"]>(() => {
        order.push("cues");
        return Promise.resolve([]);
      }),
      trackFile: vi.fn<SoundProgramDeps["trackFile"]>(() => {
        order.push("download");
        return Promise.resolve({ bytes: BYTES, from: "network" as const });
      }),
    });
    const asPlayed = vi.fn((_clip: ClipId, sound: Sound) => {
      order.push("suggestion");
      return Promise.resolve({ ...sound, track: { kind: "library" as const, id: TRACK } });
    });
    const result = await createSoundProgram({ ...deps, asPlayed }).soundProgramOn(CLIP, {
      stored: { effects: true, music: true },
      prog48: PROG,
      signal: new AbortController().signal,
      onReads: () => order.push("reads done"),
    });
    expect(order).toEqual(["suggestion", "cues", "reads done", "download"]);
    expect(result).toMatchObject({ trackId: TRACK });
  });

  it("the cues read are said before onReads: the list, none with the effects off, none for a list that failed (QT3)", async () => {
    const CUES = [cue(1500, "whoosh-soft"), cue(4000, "ding")];
    const said = async (deps: ReturnType<typeof fakes>, stored: Sound): Promise<unknown[]> => {
      const order: unknown[] = [];
      await createSoundProgram(deps).soundProgramOn(CLIP, {
        stored,
        prog48: PROG,
        signal: new AbortController().signal,
        onCues: (cues) => order.push(cues),
        onReads: () => order.push("reads done"),
      });
      return order;
    };
    const withCues = (): ReturnType<typeof fakes> => fakes({ soundCues: vi.fn<SoundProgramDeps["soundCues"]>(() => Promise.resolve(CUES)) });
    expect(await said(withCues(), { effects: true, music: false })).toEqual([CUES, "reads done"]);
    expect(await said(withCues(), { effects: false, music: true, track: { kind: "library", id: TRACK } })).toEqual([undefined, "reads done"]);
    const failed = fakes({ soundCues: vi.fn<SoundProgramDeps["soundCues"]>(() => Promise.reject(new Error("worker"))) });
    expect(await said(failed, { effects: true, music: false })).toEqual([undefined, "reads done"]);
  });

  it("your own track: the suggestion that stands in for it is read before onReads too", async () => {
    const order: string[] = [];
    const asPlayed = vi.fn((_clip: ClipId, sound: Sound) => {
      order.push("suggestion");
      return Promise.resolve(sound.track !== undefined ? sound : { ...sound, track: { kind: "library" as const, id: TRACK } });
    });
    const deps = fakes();
    const result = await createSoundProgram({ ...deps, asPlayed, ownMusic: () => Promise.resolve(undefined) }).soundProgramOn(CLIP, {
      stored: { effects: false, music: true, track: { kind: "own", id: "0123456789abcdef" } },
      prog48: PROG,
      signal: new AbortController().signal,
      onReads: () => order.push("reads done"),
    });
    expect(order).toEqual(["suggestion", "suggestion", "reads done"]);
    expect(result).toMatchObject({ trackId: TRACK, ownGone: true });
  });

  it("the music had and the sounds not: the music stays under the voice, and the program says the sounds are missing (QT5, D-773)", async () => {
    const CUES = [cue(1500, "whoosh-soft"), cue(4000, "ding")];
    const cues = vi.fn<SoundProgramDeps["soundCues"]>(() => Promise.resolve(CUES));
    const musicAlone = async (deps: Fakes): Promise<void> => {
      const result = await on(deps, library(true, true));
      expect(result).toMatchObject({ trackId: TRACK, effects: 0, effectsGone: true });
      expect(deps.mixProgram.mock.calls[0]?.[0].music).toBeDefined();
      expect(deps.mixProgram.mock.calls[0]?.[0].sounds).toEqual([]);
    };
    // The pack's download fails.
    await musicAlone(fakes({ soundCues: cues, packFile: vi.fn<SoundProgramDeps["packFile"]>(() => Promise.resolve({ unavailable: "offline" as const })) }));
    // The pack's decode fails (the track's, before it, does not).
    const decoded = defaults().decode;
    let decodes = 0;
    const decode = vi.fn<SoundProgramDeps["decode"]>((bytes) => {
      decodes += 1;
      return decodes === 1 ? decoded(bytes) : Promise.reject(new Error("EncodingError"));
    });
    await musicAlone(fakes({ soundCues: cues, decode }));
    // The cue list cannot be had.
    await musicAlone(fakes({ soundCues: vi.fn<SoundProgramDeps["soundCues"]>(() => Promise.reject(new Error("busy"))) }));
    // With everything had, nothing is said.
    const whole = await on(fakes({ soundCues: cues }), library(true, true));
    expect(whole).toMatchObject({ effects: 2 });
    expect(whole !== undefined && "effectsGone" in whole).toBe(false);
  });

  it("a cancel while the pack is got is a cancel, with the music or without; the sounds alone, not had, are the voice alone as before (QT5)", async () => {
    const CUES = [cue(1500, "whoosh-soft")];
    const cues = vi.fn<SoundProgramDeps["soundCues"]>(() => Promise.resolve(CUES));
    const controller = new AbortController();
    const cancelled = fakes({
      soundCues: cues,
      packFile: vi.fn<SoundProgramDeps["packFile"]>(() => {
        controller.abort();
        return Promise.resolve({ unavailable: "aborted" as const });
      }),
    });
    expect(await on(cancelled, library(true, true), CLIP, controller.signal)).toEqual({ fallback: "aborted" });
    expect(cancelled.mixProgram).not.toHaveBeenCalled();
    const alone = fakes({ soundCues: cues, packFile: vi.fn<SoundProgramDeps["packFile"]>(() => Promise.resolve({ unavailable: "offline" as const })) });
    expect(await on(alone, library(true, false))).toEqual({ fallback: "download" });
    expect(alone.mixProgram).not.toHaveBeenCalled();
  });

  it("a failed download is said before a failed cue list, as before; the identity path reads nothing and says nothing", async () => {
    const both = fakes({
      trackFile: vi.fn<SoundProgramDeps["trackFile"]>(() => Promise.resolve({ unavailable: "offline" as const })),
      soundCues: vi.fn<SoundProgramDeps["soundCues"]>(() => Promise.reject(new Error("busy"))),
    });
    expect(await on(both, library(true, true))).toEqual({ fallback: "download" });
    const onReads = vi.fn();
    const deps = fakes();
    expect(await createSoundProgram(deps).soundProgramOn(CLIP, { stored: library(false, false), prog48: PROG, signal: new AbortController().signal, onReads })).toBeUndefined();
    expect(onReads).not.toHaveBeenCalled();
    expect(asked(deps)).toBe(0);
  });
});
