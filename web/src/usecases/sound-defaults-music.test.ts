// V6.7 (P349, D-746, D-751): the clip's speech signals and the music ask.
// `measureSpeech` runs at step 11a'' of the clip's run, before the plan is
// asked for and whatever it answers: signed out, the AI off or a timeout, the
// signals are on the clip record. Without the flag nothing runs.

import { beforeEach, describe, expect, it, vi } from "vitest";

import type { Prosody, SpeechSignals, Transcript } from "../gen/domain";
import { LIBRARY_VERSION } from "../sound/library";
import { measureSpeech, musicAskFor, musicAskOf, musicKept } from "./sound-defaults";

const m = vi.hoisted(() => ({
  flags: { music: true },
  range: vi.fn(),
  signals: vi.fn(),
  get: vi.fn(),
  put: vi.fn(),
}));

vi.mock("../config/features", () => ({ FEATURES: m.flags }));
vi.mock("../workers/pool", () => ({
  pool: { audio: { loudnessRange: m.range }, render: { speechSignals: m.signals } },
  whenFree: (call: () => Promise<unknown>) => call(),
}));
vi.mock("../persistence/clips-repo", () => ({ get: m.get, put: m.put }));

const TRANSCRIPT = {
  words: [
    { text: "We", start_ms: 0, end_ms: 200, confidence: 0.9 },
    { text: "grew.", start_ms: 200, end_ms: 500, confidence: 0.9 },
  ],
  sentences: [{ words: { start: 0, end: 2 }, start_ms: 0, end_ms: 500 }],
  numbers: [],
  model_version: "test",
} as unknown as Transcript;
const PROSODY: Prosody = { per_word: [{ energy_z: 0, pitch_z: 0 }, { energy_z: 2, pitch_z: 0 }] };
const DURATION = 900 as never;
const SIGNALS: SpeechSignals = { pace_wpm: 240, pause_share: 0, loudness_range_lu: 7.5, emphasis_share: 0.5, pitch_share: 0 };
const RECORD = { clipId: "c1", createdAt: 1, lastOpenedAt: 1 };
const out48 = new Float32Array(48_000);

beforeEach(() => {
  m.flags.music = true;
  m.range.mockReset().mockResolvedValue(7.5);
  m.signals.mockReset().mockResolvedValue(SIGNALS);
  m.get.mockReset().mockResolvedValue(RECORD);
  m.put.mockReset().mockResolvedValue(undefined);
});

describe("measureSpeech", () => {
  it("with the flag: the range and the signals, kept on the clip record; the ask carries the range", async () => {
    const ask = await measureSpeech("c1" as never, TRANSCRIPT, PROSODY, DURATION, out48, m.flags);
    expect(ask).toEqual({ library: LIBRARY_VERSION, loudness_range_lu: 7.5 });
    expect(m.signals.mock.calls[0]?.[0]).toMatchObject({ durationMs: 900, loudnessRangeLu: 7.5 });
    expect((m.signals.mock.calls[0]?.[0] as { words: unknown[] }).words).toHaveLength(2);
    expect(m.put).toHaveBeenCalledWith({ ...RECORD, speechSignals: SIGNALS });
  });

  it("the voice is copied to the worker, never transferred: the pipeline still uses it", async () => {
    await measureSpeech("c1" as never, TRANSCRIPT, PROSODY, DURATION, out48, m.flags);
    expect(m.range.mock.calls[0]).toHaveLength(1);
    expect(out48.length).toBe(48_000);
  });

  it("without the flag: nothing measured, nothing written, no ask", async () => {
    m.flags.music = false;
    expect(await measureSpeech("c1" as never, TRANSCRIPT, PROSODY, DURATION, out48, m.flags)).toBeUndefined();
    expect(m.range).not.toHaveBeenCalled();
    expect(m.signals).not.toHaveBeenCalled();
    expect(m.put).not.toHaveBeenCalled();
  });

  it("a range that cannot be measured (under 3 s, a worker that fails): the ask without it, the signals still kept", async () => {
    m.range.mockResolvedValue(null);
    expect(await measureSpeech("c1" as never, TRANSCRIPT, PROSODY, DURATION, out48, m.flags)).toEqual({ library: LIBRARY_VERSION });
    m.range.mockRejectedValue(new Error("worker gone"));
    expect(await measureSpeech("c1" as never, TRANSCRIPT, PROSODY, DURATION, out48, m.flags)).toEqual({ library: LIBRARY_VERSION });
    expect(m.signals.mock.calls[1]?.[0]).toMatchObject({ loudnessRangeLu: null });
    expect(m.put).toHaveBeenCalledTimes(2);
  });

  it("never throws: signals that cannot be computed or written are kept nowhere, the ask still goes", async () => {
    m.signals.mockRejectedValue(new Error("render worker gone"));
    expect(await measureSpeech("c1" as never, TRANSCRIPT, PROSODY, DURATION, out48, m.flags)).toEqual({ library: LIBRARY_VERSION, loudness_range_lu: 7.5 });
    m.signals.mockResolvedValue(SIGNALS);
    m.put.mockRejectedValue(new Error("quota"));
    expect(await measureSpeech("c1" as never, TRANSCRIPT, PROSODY, DURATION, out48, m.flags)).toBeDefined();
  });

  it("a clip with no record keeps nothing", async () => {
    m.get.mockResolvedValue(undefined);
    await measureSpeech("c1" as never, TRANSCRIPT, PROSODY, DURATION, out48, m.flags);
    expect(m.put).not.toHaveBeenCalled();
  });
});

describe("the ask of a clip asked for again", () => {
  it("the kept range rides on Regenerate's and the late plan's ask", async () => {
    m.get.mockResolvedValue({ ...RECORD, speechSignals: SIGNALS });
    expect(await musicAskFor("c1" as never, m.flags)).toEqual({ library: LIBRARY_VERSION, loudness_range_lu: 7.5 });
  });

  it("a clip with no signals kept (made before V6.7): the ask without a range", async () => {
    expect(await musicAskFor("c1" as never, m.flags)).toEqual({ library: LIBRARY_VERSION });
    m.get.mockRejectedValue(new Error("db"));
    expect(await musicAskFor("c1" as never, m.flags)).toEqual({ library: LIBRARY_VERSION });
  });

  it("without the flag: no ask", async () => {
    m.flags.music = false;
    expect(await musicAskFor("c1" as never, m.flags)).toBeUndefined();
  });

  it("musicAskOf leaves out a range that is not a finite number; musicKept keeps only an answer", () => {
    expect(musicAskOf(Number.NaN)).toEqual({ library: LIBRARY_VERSION });
    expect(musicAskOf(undefined)).toEqual({ library: LIBRARY_VERSION });
    expect(musicKept({})).toEqual({});
    expect(musicKept({ music: { energy: "calm", tracks: ["calm-lofi"] } })).toEqual({ music: { energy: "calm", tracks: ["calm-lofi"] } });
  });
});
