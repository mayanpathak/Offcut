// V6.7 (P349b, F-1, F-2, D-751, D-753): a new clip's sound and its suggestion.
// Both switches start on and are remembered; "Back to recommended" turns both
// on; a clip with no track plays and is keyed by its suggestion's first
// track; a clip made before V6.7 computes its signals on first need, or takes
// the rules' "steady" hashed by its id. Without the flag nothing is read or set.

import { beforeEach, describe, expect, it, vi } from "vitest";

import type { Sound, SpeechSignals } from "../gen/domain";
import { libraryTrack, SOUND_LIBRARY } from "../sound/library";
import { useCatalog2Store } from "../state/plan-store";
import { soundKeyOf } from "./export-sound";
import {
  rememberSound,
  resetSound,
  soundAsPlayed,
  soundDefaults,
  startSound,
  STEADY_SIGNALS,
  suggestionOf,
} from "./sound-defaults";
import { createSoundProgram } from "./sound-program";

type Fakes = {
  flags: { music: boolean };
  meta: Map<string, unknown>;
  plan: unknown;
  record: unknown;
  transcript: unknown;
  voice: Float32Array | undefined;
  musicOf: ReturnType<typeof vi.fn>;
  signals: ReturnType<typeof vi.fn>;
  range: ReturnType<typeof vi.fn>;
  put: ReturnType<typeof vi.fn>;
};
const m = vi.hoisted((): Fakes => ({
  flags: { music: true },
  meta: new Map<string, unknown>(),
  plan: undefined,
  record: undefined,
  transcript: undefined,
  voice: undefined,
  musicOf: vi.fn(),
  signals: vi.fn(),
  range: vi.fn(),
  put: vi.fn(),
}));

vi.mock("../config/features", () => ({ FEATURES: m.flags }));
vi.mock("../persistence/db", () => ({
  metaGet: (key: string) => Promise.resolve(m.meta.get(key)),
  metaSet: (key: string, value: unknown) => {
    m.meta.set(key, value);
    return Promise.resolve();
  },
  metaDelete: (key: string) => {
    m.meta.delete(key);
    return Promise.resolve();
  },
}));
vi.mock("../persistence/plans-repo", () => ({ get: () => Promise.resolve(m.plan) }));
vi.mock("../persistence/clips-repo", () => ({ get: () => Promise.resolve(m.record), put: m.put }));
vi.mock("../persistence/transcript-repo", () => ({ get: () => Promise.resolve(m.transcript) }));
vi.mock("../persistence/opfs", () => ({
  readAudio: () => (m.voice === undefined ? Promise.reject(new Error("no file")) : Promise.resolve(m.voice)),
}));
vi.mock("../workers/pool", () => ({
  pool: {
    audio: { loudnessRange: m.range, mixVersion: () => Promise.resolve(1) },
    render: { musicOf: m.musicOf, speechSignals: m.signals },
  },
  // As `whenFree` does: a call the busy worker refused is made again (here once).
  whenFree: async (call: () => Promise<unknown>) => {
    try {
      return await call();
    } catch (error) {
      if (error instanceof Error && error.message === "Busy") {
        return call();
      }
      throw error;
    }
  },
}));

const SIGNALS: SpeechSignals = { pace_wpm: 240, pause_share: 0.02, loudness_range_lu: 6, emphasis_share: 0.2, pitch_share: 0.1 };
const TRANSCRIPT = {
  transcript: {
    words: [
      { text: "We", start_ms: 0, end_ms: 200, confidence: 0.9 },
      { text: "grew.", start_ms: 200, end_ms: 500, confidence: 0.9 },
    ],
    sentences: [{ words: { start: 0, end: 2 }, start_ms: 0, end_ms: 500 }],
    numbers: [],
    model_version: "test",
  },
  prosody: { per_word: [{ energy_z: 0, pitch_z: 0 }, { energy_z: 2, pitch_z: 0 }] },
};
const RECORD = { clipId: "c1", createdAt: 1, lastOpenedAt: 1, clipInfo: { duration: 20_000 } };
const ON: Sound = { effects: true, music: true };
const clip = "c1" as never;

beforeEach(() => {
  m.flags.music = true;
  m.meta.clear();
  m.plan = undefined;
  m.record = RECORD;
  m.transcript = undefined;
  m.voice = undefined;
  m.musicOf.mockReset().mockResolvedValue({ tracks: ["steady-groove"], from: "rules" });
  m.signals.mockReset().mockResolvedValue(SIGNALS);
  m.range.mockReset().mockResolvedValue(6);
  m.put.mockReset().mockResolvedValue(undefined);
  useCatalog2Store.setState({ catalog2: false });
});

describe("a new clip's sound: both on, remembered (F-2)", () => {
  it("nothing remembered: both switches on, no track (the suggestion)", async () => {
    expect(await startSound(m.flags)).toEqual({ effects: true, music: true });
    expect(soundDefaults(undefined)).not.toHaveProperty("track");
  });

  it("the switches as last left start the next clip; the track is never remembered", async () => {
    await rememberSound({ effects: true, music: false, track: { kind: "library", id: "calm-lofi" } }, m.flags);
    expect(m.meta.get("soundDefault")).toEqual({ music: false, effects: true });
    expect(await startSound(m.flags)).toEqual({ effects: true, music: false });
  });

  it('"Back to recommended": both on again', async () => {
    await rememberSound({ effects: false, music: false }, m.flags);
    await resetSound(m.flags);
    expect(m.meta.has("soundDefault")).toBe(false);
    expect(await startSound(m.flags)).toEqual({ effects: true, music: true });
  });

  it("a stored value of another shape reads as none: both on", async () => {
    m.meta.set("soundDefault", { music: "yes" });
    expect(await startSound(m.flags)).toEqual({ effects: true, music: true });
  });

  it("without the flag: no sound set, nothing read, written or cleared", async () => {
    m.meta.set("soundDefault", { music: false, effects: false });
    m.flags.music = false;
    expect(await startSound(m.flags)).toBeUndefined();
    await rememberSound(ON, m.flags);
    await resetSound(m.flags);
    expect(m.meta.get("soundDefault")).toEqual({ music: false, effects: false });
  });

  it("a clip started by the development hook startAsCatalog2 starts as a build without the flags", async () => {
    useCatalog2Store.setState({ catalog2: true });
    expect(await startSound(m.flags)).toBeUndefined();
  });
});

describe("the suggestion (D-751)", () => {
  it("the model's answer from the plan record and the clip's kept signals go to musicOf", async () => {
    const music = { energy: "upbeat", tracks: ["upbeat-funk", "upbeat-hype"] };
    m.plan = { plan: {}, source: "model", requestedAt: 1, catalog: 2, music };
    m.record = { ...RECORD, speechSignals: SIGNALS };
    m.musicOf.mockResolvedValue({ tracks: ["upbeat-funk", "upbeat-hype"], from: "ai" });
    expect(await suggestionOf(clip)).toEqual({ tracks: ["upbeat-funk", "upbeat-hype"], from: "ai" });
    expect(m.musicOf).toHaveBeenCalledWith({ answer: music, signals: SIGNALS, clip: "c1" });
    expect(m.signals).not.toHaveBeenCalled();
  });

  it("no plan record (signed out, AI off): the rules on the kept signals", async () => {
    m.record = { ...RECORD, speechSignals: SIGNALS };
    await suggestionOf(clip);
    expect(m.musicOf).toHaveBeenCalledWith({ answer: null, signals: SIGNALS, clip: "c1" });
  });

  it("a clip made before V6.7: its signals computed on first need from its transcript and voice, and kept", async () => {
    m.transcript = TRANSCRIPT;
    m.voice = new Float32Array(48_000 * 4);
    await suggestionOf(clip);
    expect(m.range).toHaveBeenCalledTimes(1);
    expect(m.signals.mock.calls[0]?.[0]).toMatchObject({ durationMs: 20_000, loudnessRangeLu: 6 });
    expect(m.put).toHaveBeenCalledWith({ ...RECORD, speechSignals: SIGNALS });
    expect(m.musicOf).toHaveBeenCalledWith({ answer: null, signals: SIGNALS, clip: "c1" });
  });

  it("a busy audio worker took the voice with its refusal: the voice is read again for the next try, and the range is kept (QT11)", async () => {
    m.transcript = TRANSCRIPT;
    m.voice = new Float32Array(48_000 * 4);
    m.range.mockReset();
    m.range
      .mockImplementationOnce((p: { pcm48: Float32Array<ArrayBuffer> }) => {
        // The buffer is transferred with the request, before the worker says it is busy; the file is still there.
        structuredClone(p.pcm48.buffer, { transfer: [p.pcm48.buffer] });
        m.voice = new Float32Array(48_000 * 4);
        throw new Error("Busy");
      })
      .mockResolvedValueOnce(6);
    await suggestionOf(clip);
    expect(m.range).toHaveBeenCalledTimes(2);
    const again = m.range.mock.calls[1]?.[0] as { pcm48: Float32Array };
    expect(again.pcm48.length).toBe(48_000 * 4);
    expect(m.signals.mock.calls[0]?.[0]).toMatchObject({ loudnessRangeLu: 6 });
  });

  it.each([
    ["its transcript", () => (m.voice = new Float32Array(48_000))],
    ["its voice", () => (m.transcript = TRANSCRIPT)],
  ])("a clip made before V6.7 without %s: the rules' steady, hashed by its id; nothing kept", async (_, keepOne) => {
    keepOne();
    await suggestionOf(clip);
    expect(m.musicOf).toHaveBeenCalledWith({ answer: null, signals: STEADY_SIGNALS, clip: "c1" });
    expect(m.put).not.toHaveBeenCalled();
  });

  it("a render worker that cannot answer: no suggestion", async () => {
    m.musicOf.mockRejectedValue(new Error("gone"));
    expect(await suggestionOf(clip)).toBeUndefined();
  });
});

describe("the sound as played (D-753, D-734)", () => {
  it("music on, no track: the suggestion's first track the library has", async () => {
    m.musicOf.mockResolvedValue({ tracks: ["gone-track", "steady-podcast"], from: "rules" });
    expect(await soundAsPlayed(clip, ON)).toEqual({ ...ON, track: { kind: "library", id: "steady-podcast" } });
  });

  it("a library track this build's library no longer has: the suggestion's first", async () => {
    expect(await soundAsPlayed(clip, { ...ON, track: { kind: "library", id: "gone-track" } })).toEqual({ ...ON, track: { kind: "library", id: "steady-groove" } });
  });

  it("music off, a known library track, your own track: as stored, and nothing asked", async () => {
    const own: Sound = { ...ON, track: { kind: "own", id: "0123456789abcdef" } };
    const lib: Sound = { ...ON, track: { kind: "library", id: "calm-lofi" } };
    expect(await soundAsPlayed(clip, { effects: true, music: false })).toEqual({ effects: true, music: false });
    expect(await soundAsPlayed(clip, lib)).toBe(lib);
    expect(await soundAsPlayed(clip, own)).toBe(own);
    expect(m.musicOf).not.toHaveBeenCalled();
  });

  it("no suggestion: as stored, and the program falls back to the voice alone", async () => {
    m.musicOf.mockRejectedValue(new Error("gone"));
    expect(await soundAsPlayed(clip, ON)).toBe(ON);
  });

  it("the program plays the suggestion's track; without `asPlayed` it is `no_track` as before", async () => {
    const trackFile = vi.fn<(id: string) => Promise<{ unavailable: "offline" }>>(() => Promise.resolve({ unavailable: "offline" }));
    const deps = {
      flags: m.flags,
      trackFile,
      packFile: () => Promise.resolve({ unavailable: "offline" as const }),
      decode: () => Promise.reject(new Error("not reached")),
      soundCues: () => Promise.resolve([]),
      mixProgram: () => Promise.reject(new Error("not reached")),
    };
    const o = { stored: ON, prog48: new Float32Array(48), signal: new AbortController().signal };
    expect(await createSoundProgram({ ...deps, asPlayed: soundAsPlayed }).soundProgramOn(clip, o)).toEqual({ fallback: "download" });
    expect(trackFile.mock.calls[0]?.[0]).toBe("steady-groove");
    expect(await createSoundProgram(deps).soundProgramOn(clip, o)).toEqual({ fallback: "no_track" });
  });

  it("the export's key names the track played: the suggestion's, by its file's hash", async () => {
    const track = libraryTrack("steady-groove");
    const key = await soundKeyOf(ON, clip);
    expect(key).toEqual({
      soundKey: `lib1:steady-groove:${track?.file.sha256.slice(0, 8) ?? ""}`,
      soundVersion: `1:${SOUND_LIBRARY.sounds.file.sha256.slice(0, 8)}`,
    });
    // Another suggestion is another key.
    m.musicOf.mockResolvedValue({ tracks: ["calm-lofi"], from: "rules" });
    expect((await soundKeyOf(ON, clip))?.soundKey).toContain("calm-lofi");
    // Without the clip (as before): no music in the key.
    expect((await soundKeyOf(ON))?.soundKey).toBeNull();
  });
});
