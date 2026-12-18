// V6.3 (§12.2, P229): the audio worker's new entries through its own
// `serveWorker`, on the real `offcut_core.wasm` (CI builds it before Vitest):
// a worker's global scope is scripted, a request is posted as the page posts
// it, and the answer is read as the page reads it.

import { beforeAll, describe, expect, it, vi } from "vitest";

import type { DurMs, JobId, TimeMap, TimeMs } from "../gen/domain";
import { readTestFile } from "./worker-test-files";

type Answer = { ok?: boolean; result?: unknown; failure?: { code: string; detail?: string } };
type Posted = { message: Answer & { type: string; jobId?: number }; transfer: Transferable[] };

const posted: Posted[] = [];
let listener: ((e: { data: unknown }) => void) | undefined;
let nextJob = 1;

/** Posts a request to the worker and waits for its answer, with what it transferred. */
async function call(method: string, params: unknown): Promise<{ answer: Answer; transfer: Transferable[] }> {
  const jobId = nextJob++ as JobId;
  listener?.({ data: { type: "req", jobId, method, params } });
  const found = await vi.waitFor(() => {
    const hit = posted.find((p) => p.message.type === "res" && p.message.jobId === jobId);
    if (hit === undefined) {
      throw new Error(`no answer to ${method}`);
    }
    return hit;
  });
  return { answer: found.message, transfer: found.transfer };
}

beforeAll(async () => {
  const wasm = await readTestFile(new URL("../wasm/pkg/core/offcut_core_bg.wasm", import.meta.url));
  vi.stubGlobal("fetch", () =>
    Promise.resolve(new Response(wasm, { headers: { "Content-Type": "application/wasm" } })),
  );
  vi.stubGlobal("OffscreenCanvas", class {});
  vi.stubGlobal("ImageBitmap", class {});
  vi.stubGlobal("self", {
    postMessage: (message: Posted["message"], o?: { transfer?: Transferable[] }) =>
      posted.push({ message, transfer: o?.transfer ?? [] }),
    addEventListener: (_type: string, l: (e: { data: unknown }) => void) => {
      listener = l;
    },
  });
  await import("./audio.worker");
});

const ms = (n: number): TimeMs => n as TimeMs;

/** `n` samples of `value`. */
const flat = (n: number, value: number): Float32Array => new Float32Array(n).fill(value);

describe("silenceProfile (D-545)", () => {
  it("measures every 10 ms in dBFS, a window of zeros at the floor, and transfers the profile out", async () => {
    // 10 ms at 0.5 (−6.02 dB), 10 ms of zeros, and a short last window of zeros.
    const out48 = new Float32Array([...flat(480, 0.5), ...flat(480, 0), ...flat(100, 0)]);
    const { answer, transfer } = await call("silenceProfile", { out48 });
    expect(answer.ok).toBe(true);
    const { silence } = answer.result as { silence: Float32Array };
    expect(silence.length).toBe(3);
    expect(silence[0]).toBeCloseTo(-6.0206, 3);
    expect([silence[1], silence[2]]).toEqual([-100, -100]);
    expect(transfer).toEqual([silence.buffer]);
    // The voice it was given is the page's: copied in, left as it was.
    expect(out48[0]).toBe(0.5);
  });
});

describe("concatParts (D-546)", () => {
  it("lays the bodies end to end, sum(body) samples, faded only around the join", async () => {
    // Part A: 100 ms of 1.0 and a 15 ms tail; part B: a 15 ms head and 100 ms of 0.5.
    const a = { pcm48: flat(4_800 + 720, 1), head: 0, body: 4_800, tail: 720 };
    const b = { pcm48: flat(720 + 4_800, 0.5), head: 720, body: 4_800, tail: 0 };
    const { answer, transfer } = await call("concatParts", { parts: [a, b], xfade: 30 as DurMs });
    expect(answer.ok).toBe(true);
    const { pcm48 } = answer.result as { pcm48: Float32Array };
    expect(pcm48.length).toBe(9_600);
    expect(transfer).toEqual([pcm48.buffer]);
    // Outside the 30 ms window centred on the join, each part is its own.
    expect(pcm48[4_800 - 721]).toBe(1);
    expect(pcm48[4_800 + 720]).toBe(0.5);
    // Inside it, equal power: neither side alone.
    expect(pcm48[4_800]).not.toBe(0.5);
    expect(pcm48[4_799]).not.toBe(1);
  });

  it("refuses a part whose counts do not add up to its samples", async () => {
    const bad = { pcm48: flat(100, 1), head: 0, body: 90, tail: 0 };
    const { answer } = await call("concatParts", { parts: [bad], xfade: 30 as DurMs });
    expect(answer.ok).toBe(false);
    expect(answer.failure).toMatchObject({ code: "E_INTERNAL", detail: "Parts" });
  });
});

describe("assembleCuts (founder B3-Q1)", () => {
  const voice48 = (): Float32Array => {
    // 1 s of a 440 Hz tone at −12 dBFS.
    const pcm = new Float32Array(48_000);
    for (let i = 0; i < pcm.length; i++) {
      pcm[i] = 0.25 * Math.sin((2 * Math.PI * 440 * i) / 48_000);
    }
    return pcm;
  };
  const source = (start: number, end: number) => ({ kind: "source" as const, src: { start: ms(start), end: ms(end) } });

  it("answers as assembleVoice on the identity map", async () => {
    const identity: TimeMap = { segments: [source(0, 1_000)] };
    const p = { voice: "clean", timeMap: identity, speech: [] };
    const cuts = await call("assembleCuts", { ...p, voice48: voice48() });
    const voice = await call("assembleVoice", { ...p, voice48: voice48() });
    expect(cuts.answer.ok).toBe(true);
    expect(cuts.answer.result).toEqual(voice.answer.result);
  });

  it("splices a map with a cut that assembleVoice refuses, to the map's length", async () => {
    const cut: TimeMap = { segments: [source(0, 400), source(600, 1_000)] };
    const p = { voice: "clean", timeMap: cut, speech: [] };
    const cuts = await call("assembleCuts", { ...p, voice48: voice48() });
    expect(cuts.answer.ok).toBe(true);
    const { prog48 } = cuts.answer.result as { prog48: Float32Array };
    expect(prog48.length).toBe(800 * 48);
    expect(cuts.transfer).toEqual([prog48.buffer]);
    const voice = await call("assembleVoice", { ...p, voice48: voice48() });
    expect(voice.answer.failure).toMatchObject({ code: "E_DSP", detail: "Unsupported" });
  });
});

describe("adoptVoice (D-585)", () => {
  it("holds a stored voice as a chain's output: takeLevel and measureProsody give it back", async () => {
    const out48 = flat(4_800, 0.25);
    const lvl48 = flat(4_800, 0.5);
    const adopted = await call("adoptVoice", { out48, lvl48 });
    expect(adopted.answer.ok).toBe(true);

    const level = await call("takeLevel", {});
    const { lvl48: back } = level.answer.result as { lvl48: Float32Array | null };
    expect(back).toEqual(flat(4_800, 0.5));
    expect(level.transfer).toEqual([back?.buffer]);

    const measured = await call("measureProsody", { words: [], sentences: [] });
    expect(measured.answer.ok).toBe(true);
    const { out48: voice } = measured.answer.result as { out48: Float32Array };
    expect(voice).toEqual(flat(4_800, 0.25));
    // Handed over once, as after a chain: the worker keeps no audio after.
    const again = await call("takeLevel", {});
    expect((again.answer.result as { lvl48: null }).lvl48).toBeNull();
    const none = await call("measureProsody", { words: [], sentences: [] });
    expect(none.answer.failure).toMatchObject({ code: "E_INTERNAL", detail: "NoAudio" });
  });

  it("without lvl48, takeLevel gives null, as after a chain run without level", async () => {
    await call("adoptVoice", { out48: flat(480, 0.1) });
    const level = await call("takeLevel", {});
    expect((level.answer.result as { lvl48: null }).lvl48).toBeNull();
    const measured = await call("measureProsody", { words: [], sentences: [] });
    expect((measured.answer.result as { out48: Float32Array }).out48).toEqual(flat(480, 0.1));
  });
});

// V6.7 (P337, D-735, D-760): the mix, through the worker's real entries.
describe("mixProgram and mixVersion (D-735, D-760)", () => {
  /** `n` samples of a sine at `hz`, amplitude `a`. */
  const sine = (n: number, hz: number, a: number): Float32Array =>
    Float32Array.from({ length: n }, (_, i) => Math.sin((2 * Math.PI * hz * i) / 48_000) * a);

  const track = () => ({
    kind: "library" as const,
    left: sine(480_000, 220, 0.2),
    right: sine(480_000, 330, 0.2),
    timing: { bpm: 120, firstDownbeatS: 0, naturalEndS: 10, bodyLufs: -17 },
  });

  const cue = () => ({
    left: sine(4_800, 1_000, 0.5),
    right: sine(4_800, 1_000, 0.5),
    atS: 1,
    align: "onset" as const,
    relDb: -9,
    bodyLufs: -9,
    peakOffsetS: 0,
  });

  it("mixVersion is MIX_VERSION, 2 (QT15)", async () => {
    const { answer } = await call("mixVersion", {});
    expect(answer.ok).toBe(true);
    expect(answer.result).toBe(2);
  });

  it("with no music and no sound, both channels are the voice, transferred out", async () => {
    const voice48 = sine(48_000, 300, 0.3);
    const { answer, transfer } = await call("mixProgram", { voice48, sounds: [] });
    expect(answer.ok).toBe(true);
    const { left, right, loudness } = answer.result as { left: Float32Array; right: Float32Array; loudness: number };
    expect(left).toEqual(voice48);
    expect(right).toEqual(voice48);
    expect(Number.isFinite(loudness)).toBe(true);
    expect(transfer).toEqual([left.buffer, right.buffer]);
  });

  it("a track and a sound: the voice's length, a stereo mix, the same samples twice", async () => {
    const voice48 = sine(96_000, 300, 0.3);
    const first = await call("mixProgram", { voice48, music: track(), sounds: [cue()] });
    const again = await call("mixProgram", { voice48, music: track(), sounds: [cue()] });
    expect(first.answer.ok).toBe(true);
    const a = first.answer.result as { left: Float32Array; right: Float32Array };
    const b = again.answer.result as { left: Float32Array; right: Float32Array };
    expect(a.left.length).toBe(96_000);
    expect(a.right.length).toBe(96_000);
    expect(a.left).not.toEqual(a.right);
    expect(a.left).not.toEqual(voice48);
    expect(b).toEqual(a);
  });

  it("refuses an empty voice and a track it cannot read", async () => {
    const empty = await call("mixProgram", { voice48: new Float32Array(0), sounds: [] });
    expect(empty.answer.failure).toMatchObject({ code: "E_DSP", detail: "Empty" });
    const odd = await call("mixProgram", { voice48: sine(4_800, 300, 0.3), music: { kind: "other" }, sounds: [] });
    expect(odd.answer.failure).toMatchObject({ code: "E_INTERNAL", detail: "Music" });
  });
});

// V6.7 (P346, D-746): the voice's loudness range, through the worker's real entry.
describe("loudnessRange (D-746)", () => {
  const tone = (seconds: number, a: number): Float32Array =>
    Float32Array.from({ length: Math.round(seconds * 48_000) }, (_, i) => Math.sin((2 * Math.PI * 440 * i) / 48_000) * a);

  it("is null under 3 s, and about 12 LU for a loud half and a half 12 dB quieter", async () => {
    const short = await call("loudnessRange", { pcm48: tone(2.9, 0.3) });
    expect(short.answer).toMatchObject({ ok: true, result: null });
    const halves = new Float32Array(960_000);
    halves.set(tone(10, 0.4));
    halves.set(tone(10, 0.4 * 10 ** (-12 / 20)), 480_000);
    const { answer } = await call("loudnessRange", { pcm48: halves });
    expect(answer.ok).toBe(true);
    expect(answer.result).toBeGreaterThanOrEqual(9);
    expect(answer.result).toBeLessThanOrEqual(13);
  });
});

describe("the source's bed: runChain's keepSource, measureProsody, takeBed (D-763, P350)", () => {
  /** 12 words of a 140 Hz buzz, each followed by 600 ms of silence; and their times. */
  function spoken(): { pcm48: Float32Array; words: { text: string; start_ms: number; end_ms: number; confidence: number }[] } {
    const pcm48 = new Float32Array(12 * 43_200);
    const words = [];
    for (let k = 0; k < 12; k += 1) {
      for (let i = 0; i < 14_400; i += 1) {
        pcm48[k * 43_200 + i] = 0.3 * Math.sin((2 * Math.PI * 140 * i) / 48_000);
      }
      words.push({ text: "word", start_ms: k * 900, end_ms: k * 900 + 300, confidence: 1 });
    }
    return { pcm48, words };
  }

  it("with keepSource, measureProsody reads the bed, takeBed hands it over once; quiet gaps are quiet", async () => {
    const { pcm48, words } = spoken();
    expect((await call("runChain", { pcm48, keepSource: true })).answer.ok).toBe(true);
    expect((await call("measureProsody", { words, sentences: [] })).answer.ok).toBe(true);
    expect((await call("takeBed", undefined)).answer.result).toBe("quiet");
    expect((await call("takeBed", undefined)).answer.result).toBeNull();
  });

  it("without keepSource (the flag off) nothing is kept and no bed is read", async () => {
    const { pcm48, words } = spoken();
    await call("runChain", { pcm48 });
    await call("measureProsody", { words, sentences: [] });
    expect((await call("takeBed", undefined)).answer.result).toBeNull();
  });

  it("release lets the kept source go: no bed after it", async () => {
    const { pcm48 } = spoken();
    await call("runChain", { pcm48, keepSource: true });
    listener?.({ data: { type: "req", jobId: nextJob++, method: "release", params: undefined } });
    expect((await call("takeBed", undefined)).answer.result).toBeNull();
  });
});

// V6.7 (P352, D-761): your own file's body loudness, through the worker's real entry.
describe("ownBodyLufs (D-761)", () => {
  const tone = (seconds: number, a: number): Float32Array =>
    Float32Array.from({ length: Math.round(seconds * 48_000) }, (_, i) => Math.sin((2 * Math.PI * 330 * i) / 48_000) * a);

  it("measures the kept planes after the EQ, 6 dB more at twice the level, null for silence", async () => {
    const quiet = await call("ownBodyLufs", { left: tone(8, 0.1), right: tone(8, 0.1) });
    const loud = await call("ownBodyLufs", { left: tone(8, 0.2), right: tone(8, 0.2) });
    expect(quiet.answer.ok).toBe(true);
    expect(loud.answer.ok).toBe(true);
    const [a, b] = [quiet.answer.result as number, loud.answer.result as number];
    expect(b - a).toBeGreaterThan(5.8);
    expect(b - a).toBeLessThan(6.2);
    const silent = await call("ownBodyLufs", { left: new Float32Array(48_000), right: new Float32Array(48_000) });
    expect(silent.answer).toMatchObject({ ok: true, result: null });
  });
});

// V6.7 (P354a, CP 1 Q9): a long source's bed, read once on its kept windows, through the worker's real entries.
describe("sourceBedWindows and sourceBed (P354a, D-763)", () => {
  /** A window of 12 words of a 140 Hz buzz at 16 kHz, each followed by 600 ms of silence; its spans. */
  function window16(): { pcm16: Float32Array; spans: Uint32Array } {
    const pcm16 = new Float32Array(12 * 14_400);
    const spans: number[] = [];
    for (let k = 0; k < 12; k += 1) {
      for (let i = 0; i < 4_800; i += 1) {
        pcm16[k * 14_400 + i] = 0.3 * Math.sin((2 * Math.PI * 140 * i) / 16_000);
      }
      spans.push(k * 900, k * 900 + 300);
    }
    return { pcm16, spans: Uint32Array.from(spans) };
  }

  it("names the windows at a fifth, a half and four fifths of the source", async () => {
    expect((await call("sourceBedWindows", { windowCount: 10 })).answer.result).toEqual([2, 5, 8]);
    expect((await call("sourceBedWindows", { windowCount: 1 })).answer.result).toEqual([0]);
  });

  it("reads the windows' gaps together; quiet gaps are quiet; no window read is null", async () => {
    const read = await call("sourceBed", { windows: [window16(), window16()] });
    expect(read.answer.ok).toBe(true);
    expect(read.answer.result).toBe("quiet");
    expect((await call("sourceBed", { windows: [{ pcm16: new Float32Array(0), spans: new Uint32Array(0) }] })).answer.result).toBeNull();
    expect((await call("sourceBed", { windows: [] })).answer.result).toBeNull();
  });

  it("touches none of a clip's kept audio: the bed measureProsody read is still handed over", async () => {
    const pcm48 = new Float32Array(48_000 * 3);
    await call("runChain", { pcm48, keepSource: true });
    await call("sourceBed", { windows: [window16()] });
    expect((await call("measureProsody", { words: [], sentences: [] })).answer.ok).toBe(true);
  });
});
