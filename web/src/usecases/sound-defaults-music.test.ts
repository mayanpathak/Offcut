// V6.7 (P349, D-746, D-751): the clip's speech signals and the music ask.
// `measureSpeech` runs at step 11a'' of the clip's run, before the plan is
// asked for and whatever it answers: signed out, the AI off or a timeout, the
// signals are on the clip record. Without the flag nothing runs.

import { beforeEach, describe, expect, it, vi } from "vitest";

import type { EditState, Prosody, SpeechSignals, Transcript } from "../gen/domain";
import { LIBRARY_VERSION } from "../sound/library";
import { useClipStore } from "../state/clip-store";
import { measureSpeech, musicAskFor, musicAskOf, musicKept, soundBedOf } from "./sound-defaults";

const m = vi.hoisted(() => ({
  flags: { music: true },
  range: vi.fn(),
  signals: vi.fn(),
  bed: vi.fn(),
  get: vi.fn(),
  put: vi.fn(),
  // V6.7 (P354a): the short's source's bed (`source-bed.ts`); unknown unless a test says.
  sourceBed: vi.fn(),
}));

vi.mock("../config/features", () => ({ FEATURES: m.flags }));
vi.mock("../workers/pool", () => ({
  pool: { audio: { loudnessRange: m.range, takeBed: m.bed }, render: { speechSignals: m.signals } },
  whenFree: (call: () => Promise<unknown>) => call(),
}));
vi.mock("../persistence/clips-repo", () => ({ get: m.get, put: m.put }));
vi.mock("./source-bed", () => ({ sourceBedOfClip: m.sourceBed }));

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
/** V6.7 (P350): a new clip's edit, both switches on (P349b's start). */
const EDIT = { sound: { effects: true, music: true } } as unknown as EditState;

/** The ask `measureSpeech` gives, as P349 tested it. */
async function askOf(): Promise<unknown> {
  return (await measureSpeech("c1" as never, TRANSCRIPT, PROSODY, DURATION, out48, EDIT, m.flags))?.ask;
}

beforeEach(() => {
  m.flags.music = true;
  m.range.mockReset().mockResolvedValue(7.5);
  m.signals.mockReset().mockResolvedValue(SIGNALS);
  m.bed.mockReset().mockResolvedValue(null);
  m.get.mockReset().mockResolvedValue(RECORD);
  m.put.mockReset().mockResolvedValue(undefined);
  m.sourceBed.mockReset().mockResolvedValue(undefined);
});

describe("measureSpeech", () => {
  it("with the flag: the range and the signals, kept on the clip record; the ask carries the range", async () => {
    const ask = await askOf();
    expect(ask).toEqual({ library: LIBRARY_VERSION, loudness_range_lu: 7.5 });
    expect(m.signals.mock.calls[0]?.[0]).toMatchObject({ durationMs: 900, loudnessRangeLu: 7.5 });
    expect((m.signals.mock.calls[0]?.[0] as { words: unknown[] }).words).toHaveLength(2);
    expect(m.put).toHaveBeenCalledWith({ ...RECORD, speechSignals: SIGNALS });
  });

  it("the voice is copied to the worker, never transferred: the pipeline still uses it", async () => {
    await askOf();
    expect(m.range.mock.calls[0]).toHaveLength(1);
    expect(out48.length).toBe(48_000);
  });

  it("without the flag: nothing measured, nothing written, no ask", async () => {
    m.flags.music = false;
    expect(await askOf()).toBeUndefined();
    expect(m.range).not.toHaveBeenCalled();
    expect(m.signals).not.toHaveBeenCalled();
    expect(m.put).not.toHaveBeenCalled();
  });

  it("a range that cannot be measured (under 3 s, a worker that fails): the ask without it, the signals still kept", async () => {
    m.range.mockResolvedValue(null);
    expect(await askOf()).toEqual({ library: LIBRARY_VERSION });
    m.range.mockRejectedValue(new Error("worker gone"));
    expect(await askOf()).toEqual({ library: LIBRARY_VERSION });
    expect(m.signals.mock.calls[1]?.[0]).toMatchObject({ loudnessRangeLu: null });
    expect(m.put).toHaveBeenCalledTimes(2);
  });

  it("never throws: signals that cannot be computed or written are kept nowhere, the ask still goes", async () => {
    m.signals.mockRejectedValue(new Error("render worker gone"));
    expect(await askOf()).toEqual({ library: LIBRARY_VERSION, loudness_range_lu: 7.5 });
    m.signals.mockResolvedValue(SIGNALS);
    m.put.mockRejectedValue(new Error("quota"));
    expect(await askOf()).toBeDefined();
  });

  it("a clip with no record keeps nothing", async () => {
    m.get.mockResolvedValue(undefined);
    await askOf();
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

describe("the source's bed (P350, D-763, D-764)", () => {
  async function run(edit: EditState = EDIT) {
    return measureSpeech("c1" as never, TRANSCRIPT, PROSODY, DURATION, out48, edit, m.flags);
  }

  it("first read as music: kept on the record, and the clip goes on with its music off (its effects as they were)", async () => {
    m.bed.mockResolvedValue("music");
    useClipStore.setState({ clipId: "c1" as never, edit: { ...useClipStore.getState().edit, sound: { effects: true, music: true } } });
    const out = await run();
    expect(m.put).toHaveBeenCalledWith({ ...RECORD, speechSignals: SIGNALS, soundBed: "music" });
    expect(out?.edit.sound).toEqual({ effects: true, music: false });
    expect(useClipStore.getState().edit.sound).toEqual({ effects: true, music: false });
  });

  it("a short the queue prepares (the store holds another clip): its own edit only", async () => {
    m.bed.mockResolvedValue("music");
    useClipStore.setState({ clipId: "other" as never, edit: { ...useClipStore.getState().edit, sound: { effects: true, music: true } } });
    expect((await run())?.edit.sound).toEqual({ effects: true, music: false });
    expect(useClipStore.getState().edit.sound).toEqual({ effects: true, music: true });
  });

  it("a clip read before keeps the sound its person left", async () => {
    m.bed.mockResolvedValue("music");
    m.get.mockResolvedValue({ ...RECORD, soundBed: "music" });
    expect((await run())?.edit).toBe(EDIT);
  });

  it("quiet: kept, the edit as it is; no bed read: none kept", async () => {
    m.bed.mockResolvedValue("quiet");
    expect((await run())?.edit).toBe(EDIT);
    expect(m.put).toHaveBeenLastCalledWith({ ...RECORD, speechSignals: SIGNALS, soundBed: "quiet" });
    m.bed.mockResolvedValue(null);
    await run();
    expect(m.put).toHaveBeenLastCalledWith({ ...RECORD, speechSignals: SIGNALS });
    m.bed.mockRejectedValue(new Error("worker gone"));
    expect((await run())?.edit).toBe(EDIT);
  });

  it("a clip with no sound (the development hook's start) is left as it is", async () => {
    m.bed.mockResolvedValue("music");
    const none = {} as unknown as EditState;
    expect((await run(none))?.edit).toBe(none);
  });

  it("a clip made before V6.7, or never read, is quiet", () => {
    expect(soundBedOf(undefined)).toBe("quiet");
    expect(soundBedOf({})).toBe("quiet");
    expect(soundBedOf({ soundBed: "music" })).toBe("music");
  });
});

describe("a short takes its source's bed (P354a, CP 1 Q9)", () => {
  async function run(edit: EditState = EDIT) {
    return measureSpeech("c1" as never, TRANSCRIPT, PROSODY, DURATION, out48, edit, m.flags);
  }

  it("a dense short read quiet on its own sound takes its source's music: kept, and its music off", async () => {
    m.bed.mockResolvedValue("quiet");
    m.sourceBed.mockResolvedValue("music");
    useClipStore.setState({ clipId: "other" as never });
    const out = await run();
    expect(m.sourceBed).toHaveBeenCalledWith("c1");
    expect(m.put).toHaveBeenCalledWith({ ...RECORD, speechSignals: SIGNALS, soundBed: "music" });
    expect(out?.edit.sound).toEqual({ effects: true, music: false });
  });

  it("a quiet source wins over a short's own reading of music", async () => {
    m.bed.mockResolvedValue("music");
    m.sourceBed.mockResolvedValue("quiet");
    expect((await run())?.edit).toBe(EDIT);
    expect(m.put).toHaveBeenLastCalledWith({ ...RECORD, speechSignals: SIGNALS, soundBed: "quiet" });
  });

  it("the source's bed unknown: the short's own reading, as before; the worker's is taken either way", async () => {
    m.bed.mockResolvedValue("music");
    m.sourceBed.mockResolvedValue(undefined);
    expect((await run())?.edit.sound).toEqual({ effects: true, music: false });
    m.sourceBed.mockResolvedValue("quiet");
    await run();
    expect(m.bed).toHaveBeenCalledTimes(2);
  });

  it("without the flag: no source read", async () => {
    m.flags.music = false;
    expect(await run()).toBeUndefined();
    expect(m.sourceBed).not.toHaveBeenCalled();
  });
});
