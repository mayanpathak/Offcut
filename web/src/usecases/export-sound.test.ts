// V6.7 (v6.7implementation D-759, D-760, D-772, P344b): the export's sound.
// The wait for the music (MUSIC_WAIT_S, then the voice alone), Cancel during
// it, a fallback (never cached), the entry chosen, and the key's sound part.
// `soundProgramOn` is scripted; the mix itself is `sound-program.test.ts`'s.

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { ChangeSummary, ClipId, Sound } from "../gen/domain";
import { SOUND_LIBRARY } from "../sound/library";
import { useExportStore } from "../state/export-store";
import { exportEntry, MUSIC_WAIT_S, soundForExport, soundKeyOf } from "./export-sound";

const h = vi.hoisted(() => {
  const flags = { music: true, finished_look: true };
  const calls: string[] = [];
  /** What `soundProgramOn` answers; `"wait"` holds it until its signal aborts. */
  const program = { answer: undefined as unknown, signal: undefined as AbortSignal | undefined };
  const entry = (name: string) => (p: unknown) => {
    calls.push(name);
    return Promise.resolve({ opfsPath: "exports/x.mp4", summary: { voice_cleaned: true, captions_emphasized: 0, visual_moments: 0 }, stageTimings: [], p });
  };
  const pool = {
    audio: { mixVersion: () => Promise.resolve(1) as Promise<unknown> },
    render: {
      exportClip: entry("exportClip"),
      exportClip720: entry("exportClip720"),
      exportClipSound: entry("exportClipSound"),
      exportClipSound720: entry("exportClipSound720"),
    },
  };
  return { flags, calls, program, pool };
});

vi.mock("../config/features", () => ({ FEATURES: h.flags }));
vi.mock("../workers/pool", () => ({ pool: h.pool, whenFree: <T>(call: () => Promise<T>) => call() }));
vi.mock("./sound-program", () => ({
  soundProgramOn: (_clipId: unknown, o: { signal: AbortSignal }) => {
    h.calls.push("soundProgramOn");
    h.program.signal = o.signal;
    // QT1: `"hang"` never answers and does not watch its signal; `"throw"` rejects.
    if (h.program.answer === "hang") {
      return new Promise(() => undefined);
    }
    if (h.program.answer === "throw") {
      return Promise.reject(new Error("NotReadableError"));
    }
    if (h.program.answer !== "wait") {
      return Promise.resolve(h.program.answer);
    }
    return new Promise((resolve) => {
      o.signal.addEventListener("abort", () => {
        resolve({ fallback: "aborted" });
      });
    });
  },
}));

const CLIP = ({ id: "clip-1" } as unknown as { id: ClipId }).id;
const TRACK = SOUND_LIBRARY.tracks[0];
const PACK8 = SOUND_LIBRARY.sounds.file.sha256.slice(0, 8);
const WITH_TRACK: Sound = { effects: true, music: true, track: { kind: "library", id: TRACK?.id ?? "" } };
const SUMMARY: ChangeSummary = { voice_cleaned: true, captions_emphasized: 1, visual_moments: 2 };

beforeEach(() => {
  Object.assign(h.flags, { music: true });
  h.calls.length = 0;
  h.program.answer = undefined;
  h.program.signal = undefined;
  h.pool.audio.mixVersion = () => Promise.resolve(1);
  useExportStore.setState(useExportStore.getInitialState(), true);
});

afterEach(() => {
  vi.useRealTimers();
});

describe("soundForExport", () => {
  it("without `music`, or with no sound, the voice alone as before: the same buffer, nothing asked, nothing filled", async () => {
    const prog48 = new Float32Array(8);
    Object.assign(h.flags, { music: false });
    const off = await soundForExport(CLIP, WITH_TRACK, prog48, new AbortController().signal);
    Object.assign(h.flags, { music: true });
    const none = await soundForExport(CLIP, { effects: false, music: false }, prog48, new AbortController().signal);
    for (const sound of [off, none]) {
      expect(sound.left).toBe(prog48);
      expect(sound.right).toBeUndefined();
      expect(sound.transfer).toEqual([prog48.buffer]);
      expect(sound.fallback).toBe(false);
      expect(sound.fill(SUMMARY)).toBe(SUMMARY);
    }
    expect(h.calls).toEqual([]);
    expect(useExportStore.getState().gettingMusic).toBeUndefined();
  });

  it("a mix: its left where the voice went, its right beside, both transferred; the summary names the track and the sounds", async () => {
    const left = new Float32Array(4).fill(1);
    const right = new Float32Array(4).fill(-1);
    h.program.answer = { left, right, trackId: TRACK?.id, effects: 5, byTime: false };
    const seen: (boolean | undefined)[] = [];
    const off = useExportStore.subscribe((state) => seen.push(state.gettingMusic));
    const sound = await soundForExport(CLIP, WITH_TRACK, new Float32Array(4), new AbortController().signal);
    off();
    expect(sound.left).toBe(left);
    expect(sound.right).toBe(right);
    expect(sound.transfer).toEqual([left.buffer, right.buffer]);
    expect(sound.fallback).toBe(false);
    expect(sound.fill(SUMMARY)).toEqual({ ...SUMMARY, music_label: TRACK?.id, effects_count: 5 });
    // "Getting the music…" while it was got, and not after.
    expect(seen).toEqual([true, false]);
  });

  it("the wait runs out after MUSIC_WAIT_S: the voice alone, the summary says the download did not come, not cached", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    h.program.answer = "wait";
    const prog48 = new Float32Array(4);
    const pending = soundForExport(CLIP, WITH_TRACK, prog48, new AbortController().signal);
    await vi.advanceTimersByTimeAsync(MUSIC_WAIT_S * 1000 - 1);
    expect(h.program.signal?.aborted).toBe(false);
    expect(useExportStore.getState().gettingMusic).toBe(true);
    await vi.advanceTimersByTimeAsync(1);
    const sound = await pending;
    expect(h.program.signal?.aborted).toBe(true);
    expect(sound.left).toBe(prog48);
    expect(sound.right).toBeUndefined();
    expect(sound.fallback).toBe(true);
    expect(sound.fill(SUMMARY)).toEqual({ ...SUMMARY, sound_fallback: "download" });
    expect(useExportStore.getState().gettingMusic).toBe(false);
  });

  it("Cancel during the wait aborts the fetch at once and answers the voice alone (the caller stops the export)", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    h.program.answer = "wait";
    const cancel = new AbortController();
    const prog48 = new Float32Array(4);
    const pending = soundForExport(CLIP, WITH_TRACK, prog48, cancel.signal);
    await vi.advanceTimersByTimeAsync(10);
    cancel.abort();
    const sound = await pending;
    expect(h.program.signal?.aborted).toBe(true);
    expect(sound.left).toBe(prog48);
    expect(sound.fallback).toBe(false);
    expect(useExportStore.getState().gettingMusic).toBe(false);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("a stage that never answers and does not watch the signal: the wait still ends it, and so does Cancel (QT1)", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    h.program.answer = "hang";
    const prog48 = new Float32Array(4);
    const pending = soundForExport(CLIP, WITH_TRACK, prog48, new AbortController().signal);
    await vi.advanceTimersByTimeAsync(MUSIC_WAIT_S * 1000);
    const sound = await pending;
    expect(sound.left).toBe(prog48);
    expect(sound.fallback).toBe(true);
    expect(sound.fill(SUMMARY)).toEqual({ ...SUMMARY, sound_fallback: "download" });
    expect(useExportStore.getState().gettingMusic).toBe(false);

    const cancel = new AbortController();
    const cancelled = soundForExport(CLIP, WITH_TRACK, prog48, cancel.signal);
    await vi.advanceTimersByTimeAsync(10);
    cancel.abort();
    expect((await cancelled).fallback).toBe(false);
    expect(useExportStore.getState().gettingMusic).toBe(false);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("an ask that throws is the voice alone, said in the summary, not cached: the export does not fail (QT1, D-772)", async () => {
    h.program.answer = "throw";
    const prog48 = new Float32Array(4);
    const sound = await soundForExport(CLIP, WITH_TRACK, prog48, new AbortController().signal);
    expect(sound.left).toBe(prog48);
    expect(sound.right).toBeUndefined();
    expect(sound.fallback).toBe(true);
    expect(sound.fill(SUMMARY)).toEqual({ ...SUMMARY, sound_fallback: "mix" });
    expect(useExportStore.getState().gettingMusic).toBe(false);
  });

  it("your track gone (P353, D-753): the suggestion's mix goes out, the summary names it and says your track is gone, not cached", async () => {
    const left = new Float32Array(4).fill(1);
    const right = new Float32Array(4).fill(-1);
    h.program.answer = { left, right, trackId: TRACK?.id, effects: 0, byTime: false, ownGone: true };
    const sound = await soundForExport(CLIP, WITH_TRACK, new Float32Array(4), new AbortController().signal);
    expect(sound.left).toBe(left);
    expect(sound.right).toBe(right);
    expect(sound.fallback).toBe(true);
    expect(sound.fill(SUMMARY)).toEqual({ ...SUMMARY, music_label: TRACK?.id, sound_fallback: "own_track" });
  });

  it("the sound effects missing under the music (QT5, D-773): the mix goes out, the summary says so, not cached", async () => {
    const left = new Float32Array(4).fill(1);
    const right = new Float32Array(4).fill(-1);
    h.program.answer = { left, right, trackId: TRACK?.id, effects: 0, byTime: false, effectsGone: true };
    const sound = await soundForExport(CLIP, WITH_TRACK, new Float32Array(4), new AbortController().signal);
    expect(sound.left).toBe(left);
    expect(sound.right).toBe(right);
    expect(sound.fallback).toBe(true);
    expect(sound.fill(SUMMARY)).toEqual({ ...SUMMARY, music_label: TRACK?.id, sound_fallback: "effects" });
  });

  it("your own track: its label is `own:<sha16>`, cached as any mix", async () => {
    const left = new Float32Array(4).fill(1);
    const right = new Float32Array(4).fill(-1);
    h.program.answer = { left, right, trackId: "own:0123456789abcdef", effects: 0, byTime: true };
    const sound = await soundForExport(CLIP, WITH_TRACK, new Float32Array(4), new AbortController().signal);
    expect(sound.fallback).toBe(false);
    expect(sound.fill(SUMMARY)).toEqual({ ...SUMMARY, music_label: "own:0123456789abcdef" });
  });

  it.each(["no_track", "own_track", "download", "decode", "cues", "mix"])("a fallback (%s): the voice alone, said, and marked not to cache", async (why) => {
    h.program.answer = { fallback: why };
    const prog48 = new Float32Array(4);
    const sound = await soundForExport(CLIP, WITH_TRACK, prog48, new AbortController().signal);
    expect(sound.left).toBe(prog48);
    expect(sound.transfer).toEqual([prog48.buffer]);
    expect(sound.fallback).toBe(true);
    expect(sound.fill(SUMMARY)).toEqual({ ...SUMMARY, sound_fallback: why });
  });
});

describe("exportEntry", () => {
  const P = { exportId: "e" as never, entitlementToken: "t", prog48: new Float32Array(2) };
  const voice = { left: P.prog48, transfer: [], fallback: false, fill: (s: ChangeSummary) => s };

  it("the voice alone is today's entry itself, at either size", () => {
    expect(exportEntry(false, voice)).toBe(h.pool.render.exportClip);
    expect(exportEntry(true, voice)).toBe(h.pool.render.exportClip720);
  });

  it("a right channel goes through the stereo entry of its size, and the answer's summary is filled", async () => {
    const right = new Float32Array(2).fill(3);
    const stereo = { ...voice, right, fill: (s: ChangeSummary) => ({ ...s, effects_count: 1 }) };
    const answer = await exportEntry(false, stereo)(P);
    await exportEntry(true, stereo)(P);
    expect(h.calls).toEqual(["exportClipSound", "exportClipSound720"]);
    expect(answer).toMatchObject({ summary: { effects_count: 1 }, p: { ...P, right } });
  });

  it("a fallback goes through today's entry, its summary filled", async () => {
    const answer = await exportEntry(true, { ...voice, fallback: true, fill: (s: ChangeSummary) => ({ ...s, sound_fallback: "mix" }) })(P);
    expect(h.calls).toEqual(["exportClip720"]);
    expect(answer).toMatchObject({ summary: { sound_fallback: "mix" } });
  });
});

describe("soundKeyOf", () => {
  it("undefined without `music` or with no sound: the key of before", async () => {
    expect(await soundKeyOf({ effects: false, music: false })).toBeUndefined();
    Object.assign(h.flags, { music: false });
    expect(await soundKeyOf(WITH_TRACK)).toBeUndefined();
  });

  it("a library track: lib1:<id>:<sha8> of its file, and the mixer's version with the pack's sha8", async () => {
    expect(await soundKeyOf(WITH_TRACK)).toEqual({ soundKey: `lib1:${TRACK?.id ?? ""}:${TRACK?.file.sha256.slice(0, 8) ?? ""}`, soundVersion: `1:${PACK8}` });
  });

  it("your own file: own:<sha16>; effects only and music with no track: no music in the key, the version still", async () => {
    const own = "0123456789abcdef";
    expect(await soundKeyOf({ effects: false, music: true, track: { kind: "own", id: own } })).toEqual({ soundKey: `own:${own}`, soundVersion: `1:${PACK8}` });
    expect(await soundKeyOf({ effects: true, music: false })).toEqual({ soundKey: null, soundVersion: `1:${PACK8}` });
    expect(await soundKeyOf({ effects: false, music: true })).toEqual({ soundKey: null, soundVersion: `1:${PACK8}` });
  });

  it("the mixer's version cannot be had: null, and the export goes on with no cache", async () => {
    h.pool.audio.mixVersion = () => Promise.reject(new Error("gone"));
    expect(await soundKeyOf(WITH_TRACK)).toBeNull();
    h.pool.audio.mixVersion = () => Promise.resolve({ cancelled: true });
    expect(await soundKeyOf(WITH_TRACK)).toBeNull();
  });
});
