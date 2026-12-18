// V6.3 (§12.2, P229b): the render worker's new entries through its own
// `serveWorker`, on the real `offcut_render.wasm` (CI builds it and the
// fixtures before Vitest), and `openSession` with and without a short's
// media. The clip's files live in an origin private file system kept in
// memory here; nothing is decoded or drawn.

import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";

import type {
  Assembly,
  ClipId,
  ClipInfo,
  Confidence,
  DurMs,
  EditPlan,
  JobId,
  Part,
  PartFile,
  Sentence,
  SourceInfo,
  TimeMs,
  Transcript,
  Word,
  WordIdx,
} from "../gen/domain";
import type { AssemblyCheck, BuiltTimeMap, ClipCheck } from "./protocol";
// V6.4 (P254): the Director's entries.
import type { ShortsPlan, ShortsRequest } from "../gen/domain";
import type { ShortsCheck } from "./protocol";
import { readTestFile } from "./worker-test-files";
// V6.4 (P258): the master's events.
import type { DetectedEvent } from "../gen/domain";
import { LIBRARY_VERSION, SOUND_LIBRARY, librarySound, libraryTrackIds } from "../sound/library";
import type { CueSound, SoundCue } from "../gen/domain";
import type { MusicSuggestion, SpeechSignals } from "../gen/domain";

type Answer = { ok?: boolean; result?: unknown; failure?: { code: string; detail?: string } };
type Posted = { type: string; jobId?: number } & Answer;

const posted: Posted[] = [];
let listener: ((e: { data: unknown }) => void) | undefined;
let nextJob = 1;

async function call(method: string, params: unknown): Promise<Answer> {
  const jobId = nextJob++ as JobId;
  listener?.({ data: { type: "req", jobId, method, params } });
  return vi.waitFor(() => {
    const hit = posted.find((p) => p.type === "res" && p.jobId === jobId);
    if (hit === undefined) {
      throw new Error(`no answer to ${method}`);
    }
    return hit;
  });
}

/** The answer's result, after checking that the call succeeded. */
async function ok<T>(method: string, params: unknown): Promise<T> {
  const answer = await call(method, params);
  expect(answer.failure).toBeUndefined();
  return answer.result as T;
}

// --- Files in memory: as much of OPFS as `opfs.ts` and the session's reader use.

/** The files by path, and which were opened for reading and closed. */
const files = new Map<string, Uint8Array>();
const opened: string[] = [];
const closed: string[] = [];

function dir(prefix: string) {
  return {
    getDirectoryHandle: (name: string) => Promise.resolve(dir(`${prefix}${name}/`)),
    getFileHandle: (name: string) => {
      const path = `${prefix}${name}`;
      const bytes = files.get(path);
      if (bytes === undefined) {
        return Promise.reject(new DOMException("absent", "NotFoundError"));
      }
      return Promise.resolve({
        createSyncAccessHandle: () => {
          opened.push(path);
          return Promise.resolve({
            getSize: () => bytes.length,
            read: (buffer: Uint8Array, at: { at: number }) => {
              const part = bytes.subarray(at.at, at.at + buffer.length);
              buffer.set(part);
              return part.length;
            },
            close: () => {
              closed.push(path);
            },
          });
        },
      });
    },
  };
}

let source: Uint8Array = new Uint8Array(0);

beforeAll(async () => {
  const wasm = await readTestFile(new URL("../wasm/pkg/render/offcut_render_bg.wasm", import.meta.url));
  source = await readTestFile(new URL("../../../fixtures/.gen/speech/speech_60s_markers.mp4", import.meta.url));
  vi.stubGlobal("fetch", () =>
    Promise.resolve(new Response(wasm, { headers: { "Content-Type": "application/wasm" } })),
  );
  vi.stubGlobal("OffscreenCanvas", class {});
  vi.stubGlobal("ImageBitmap", class {});
  vi.stubGlobal("navigator", { storage: { getDirectory: () => Promise.resolve(dir("")) } });
  vi.stubGlobal("self", {
    postMessage: (message: Posted) => posted.push(message),
    addEventListener: (_type: string, l: (e: { data: unknown }) => void) => {
      listener = l;
    },
  });
  await import("./render.worker");
});

afterEach(async () => {
  await call("closeSession", {});
  files.clear();
  opened.length = 0;
  closed.length = 0;
});

const ms = <T extends number>(n: number): T => n as T;

// --- Inputs ------------------------------------------------------------------------------

/** Six words, a 2.4 s pause after the third and a 2.3 s one after the fifth; 12 s long. */
function transcript(): Transcript {
  const word = (text: string, start: number): Word => ({
    text,
    start_ms: start as TimeMs,
    end_ms: (start + 400) as TimeMs,
    confidence: 1 as Confidence,
  });
  const sentence = (start: number, end: number, from: number, to: number): Sentence => ({
    words: { start: start as WordIdx, end: end as WordIdx },
    start_ms: from as TimeMs,
    end_ms: to as TimeMs,
  });
  return {
    words: [word("We", 500), word("start", 1_000), word("here.", 1_500), word("Then", 4_300), word("this.", 5_300), word("Done.", 8_000)],
    sentences: [sentence(0, 3, 500, 1_900), sentence(3, 5, 4_300, 5_700), sentence(5, 6, 8_000, 8_400)],
    numbers: [],
    model_version: "test",
  };
}

/** One loudness value per 10 ms: −20 dB under a word, −100 dB elsewhere. */
function silence(t: Transcript, durationMs: number): Float32Array {
  const out = new Float32Array(durationMs / 10).fill(-100);
  for (const w of t.words) {
    out.fill(-20, w.start_ms / 10, w.end_ms / 10);
  }
  return out;
}

/** The fixture's source, as the core module describes it (`speech_60s_markers.mp4`). */
const SOURCE_INFO = {
  duration: 60_000,
  display_width: 1080,
  display_height: 1920,
  rotation: "r0",
  orientation: "portrait",
  is_vfr: false,
  is_hdr: false,
  avg_fps: 30_000,
  video_codec: "h264",
  video_codec_string: "avc1.640028",
  audio_codec_string: "mp4a.40.2",
  audio_sample_rate: 48_000,
  audio_channels: 2,
  audio_track: 0,
  audio_tracks: 1,
} as SourceInfo;

const part = (start: number, end: number, role: Part["role"]): Part => ({ src: { start: ms(start), end: ms(end) }, role });
const HOOK_FIRST: Part[] = [part(20_000, 22_000, "hook"), part(5_000, 7_000, "body")];

const partFile = (start: number, end: number, n: number): PartFile => ({
  covers: { start: ms(start), end: ms(end) },
  starts_at: ms(start),
  path: `clips/s1/parts/${n}.mp4`,
});

// --- The stateless entries ---------------------------------------------------------------

describe("the cuts' entries", () => {
  it("rulesPlanCuts adds the conservative cuts that rulesPlan leaves out, and backfillRulesCuts merges them into a model plan", async () => {
    const t = transcript();
    const rules = await ok<EditPlan>("rulesPlanCuts", { transcript: t, events: [], duration: 12_000 });
    // The lead (250 ms) and both pauses (2.0 s, 1.9 s) remove 35% of the clip;
    // the 3.2 s trail would take it past `MAX_CUT_SHARE` (40%), so the
    // producer leaves it out (V-7's share, applied in `from_rules_cuts`).
    expect(rules.cuts.map((c) => c.kind).sort()).toEqual(["gap", "gap", "lead"]);
    const model = await ok<EditPlan>("rulesPlan", { transcript: t, events: [] });
    expect(model.cuts).toEqual([]);
    const merged = await ok<EditPlan>("backfillRulesCuts", { model, rules });
    expect(merged.cuts).toEqual(rules.cuts);
  });

  it("validateClip answers the cuts V-7 kept, and buildTimeMap places them on the silence", async () => {
    const t = transcript();
    const plan = await ok<EditPlan>("rulesPlanCuts", { transcript: t, events: [], duration: 12_000 });
    const check = await ok<ClipCheck>("validateClip", { transcript: t, plan, wordEdits: {}, duration: 12_000 });
    if ("refused" in check) {
      throw new Error(`refused: ${check.refused}`);
    }
    expect(check.cuts.length).toBeGreaterThan(0);
    const built = await ok<BuiltTimeMap>("buildTimeMap", {
      transcript: t,
      plan,
      wordEdits: {},
      duration: 12_000,
      silence: silence(t, 12_000),
      restores: [],
      fillers: false,
    });
    const kept = check.cuts.map((c) => c.key);
    expect(built.applied.length).toBeGreaterThan(0);
    expect(built.applied.every((a) => kept.includes(a.key))).toBe(true);
    // The map plays what the applied cuts did not remove.
    const removed = built.applied.reduce((sum, a) => sum + (a.removed.end - a.removed.start), 0);
    const played = built.timeMap.segments.reduce((sum, s) => sum + (s.kind === "source" ? s.src.end - s.src.start : 0), 0);
    expect(played).toBe(12_000 - removed);
    // Restoring every applied cut gives the identity's length back (D-516).
    const restored = await ok<BuiltTimeMap>("buildTimeMap", {
      transcript: t,
      plan,
      wordEdits: {},
      duration: 12_000,
      silence: silence(t, 12_000),
      restores: built.applied.map((a) => a.key),
      fillers: false,
    });
    expect(restored.applied).toEqual([]);
  });
});

describe("the short's entries", () => {
  it("checkAssembly takes parts in play order and names a refusal", async () => {
    const check = await ok<AssemblyCheck>("checkAssembly", { parts: HOOK_FIRST, sourceDuration: 60_000 });
    expect(check).toEqual({ ok: { source_duration: 60_000, parts: HOOK_FIRST } });
    const overlap = await ok<AssemblyCheck>("checkAssembly", {
      parts: [part(5_000, 7_000, "body"), part(6_000, 8_000, "payoff")],
      sourceDuration: 60_000,
    });
    expect(overlap).toEqual({ refused: "Overlap" });
  });

  it("planPartFiles widens each part by the handle and keeps far parts apart, in source order", async () => {
    const assembly: Assembly = { source_duration: ms(60_000), parts: HOOK_FIRST };
    const spans = await ok<unknown>("planPartFiles", { assembly, handle: 1_000 as DurMs });
    expect(spans).toEqual([
      { start: 4_000, end: 8_000 },
      { start: 19_000, end: 23_000 },
    ]);
  });

  it("shortClipInfo is the source's picture and sound for the assembly's duration", async () => {
    const assembly: Assembly = { source_duration: ms(60_000), parts: HOOK_FIRST };
    const info = await ok<ClipInfo>("shortClipInfo", { source: SOURCE_INFO, assembly });
    expect(info).toMatchObject({ duration: 4_000, display_width: 1080, display_height: 1920, video_codec_string: "avc1.640028" });
  });
});

// --- openSession ---------------------------------------------------------------------------

const clipInfo = async (assembly?: Assembly): Promise<ClipInfo> =>
  ok<ClipInfo>("shortClipInfo", {
    source: SOURCE_INFO,
    assembly: assembly ?? { source_duration: ms(60_000), parts: [part(0, 60_000, "whole")] },
  });

describe("openSession (§12.2)", () => {
  it("without a short, reads the clip's own file: the whole assembly and one file, as before", async () => {
    files.set("clips/c1/source", source);
    const answer = await call("openSession", { clipId: "c1" as ClipId, clipInfo: await clipInfo() });
    expect(answer.ok).toBe(true);
    expect(opened).toEqual(["clips/c1/source"]);
    const { worker } = await import("./render.worker");
    const session = worker.opened().session;
    expect(session.assembly()).toEqual({ source_duration: 60_000, parts: [{ src: { start: 0, end: 60_000 }, role: "whole" }] });
    expect(session.part_files()).toEqual([{ covers: { start: 0, end: 60_000 }, starts_at: 0, path: "clips/c1/source" }]);
    expect(Array.from(session.join_points())).toEqual([]);
    // V6.3 (P230): a dropped clip's frames are read from its own file at the recording time.
    expect(worker.opened().media.position(41_234 as TimeMs)).toEqual({ path: "clips/c1/source", at: 41_234 });
    expect(worker.opened().media.demuxerOf("clips/c1/source")).toBe(session);
  });

  it("with a short, opens every part file, the first part's for the session, and reads each time from its file", async () => {
    // Stand-ins for two part files: any MP4 the demuxer opens.
    files.set("clips/s1/parts/0.mp4", source);
    files.set("clips/s1/parts/1.mp4", source);
    const assembly: Assembly = { source_duration: ms(60_000), parts: HOOK_FIRST };
    const partFiles = [partFile(16_000, 23_040, 1), partFile(4_000, 8_040, 0)];
    const answer = await call("openSession", {
      clipId: "s1" as ClipId,
      clipInfo: await clipInfo(assembly),
      short: { assembly, partFiles },
    });
    expect(answer.ok).toBe(true);
    // The hook (20-22 s) plays first: its file is the session's; P230 opens the other for its own decoder.
    expect(opened).toEqual(["clips/s1/parts/1.mp4", "clips/s1/parts/0.mp4"]);
    const { worker } = await import("./render.worker");
    const state = worker.opened();
    const session = state.session;
    expect(session.assembly()).toEqual(assembly);
    expect(session.part_files()?.map((f) => f.path)).toEqual(["clips/s1/parts/0.mp4", "clips/s1/parts/1.mp4"]);
    // V6.3 (P230, INV-27): to_source, then file_at, in Rust. 0.5 s plays 20.5 s, 4 s into file 1 (from 16 s);
    // 2.5 s plays 5.5 s, 1.5 s into file 0 (from 4 s).
    expect(state.media.position(500 as TimeMs)).toEqual({ path: "clips/s1/parts/1.mp4", at: 4_500 });
    expect(state.media.position(2_500 as TimeMs)).toEqual({ path: "clips/s1/parts/0.mp4", at: 1_500 });
    expect(state.media.demuxerOf("clips/s1/parts/1.mp4")).toBe(session);
    const other = state.media.demuxerOf("clips/s1/parts/0.mp4");
    expect(other).not.toBe(session);
    expect(other.video_sample_count()).toBe(session.video_sample_count());
    expect(other.read_video_sample(0).isKeyframe).toBe(true);
    // Every file is given back with the session.
    await call("closeSession", {});
    expect([...closed].sort()).toEqual(["clips/s1/parts/0.mp4", "clips/s1/parts/1.mp4"]);
  });

  it("refuses a short whose files do not hold every part with its handle, and keeps no session", async () => {
    files.set("clips/s1/parts/1.mp4", source);
    const assembly: Assembly = { source_duration: ms(60_000), parts: HOOK_FIRST };
    const answer = await call("openSession", {
      clipId: "s1" as ClipId,
      clipInfo: await clipInfo(assembly),
      short: { assembly, partFiles: [partFile(16_000, 23_040, 1)] },
    });
    expect(answer.failure).toMatchObject({ code: "E_INTERNAL", detail: "PartFiles" });
    const { worker } = await import("./render.worker");
    expect(worker.open()).toBeUndefined();
    // The file it had opened was given back.
    expect(closed).toEqual(["clips/s1/parts/1.mp4"]);
  });
});

// --- V6.4 (D-602, P254): the Director's entries ------------------------------------------

/**
 * `n` sentences of eight 400 ms words, 500 ms apart, 5 s a sentence; each
 * opens with a capital and ends with a full stop; and its profile.
 */
function talk(n: number): { transcript: Transcript; silence: Float32Array; duration: DurMs } {
  const words: Word[] = [];
  const sentences: Sentence[] = [];
  for (let s = 0; s < n; s++) {
    const first = words.length;
    for (let w = 0; w < 8; w++) {
      const at = s * 5_000 + w * 500;
      const text = w === 0 ? `Open${s}x` : w === 7 ? `end${s}x.` : `word${s}x${w}`;
      words.push({ text, start_ms: at as TimeMs, end_ms: (at + 400) as TimeMs, confidence: 1 as Confidence });
    }
    sentences.push({
      words: { start: first as WordIdx, end: (first + 8) as WordIdx },
      start_ms: (s * 5_000) as TimeMs,
      end_ms: (s * 5_000 + 3_900) as TimeMs,
    });
  }
  const transcript: Transcript = { words, sentences, numbers: [], model_version: "test" };
  return { transcript, silence: silence(transcript, n * 5_000), duration: ms(n * 5_000) };
}

describe("the Director's entries (P254)", () => {
  it("shortsRequestOf: one sentence each, its words, times and pause, energy from the profile", async () => {
    const t = transcript();
    const request = await ok<ShortsRequest>("shortsRequestOf", { master: t, silence: silence(t, 12_000) });
    expect(request.duration).toBe(12_000);
    expect(request.want).toBe(8);
    expect(request.sentences.map((s) => s.text)).toEqual(["We start here.", "Then this.", "Done."]);
    expect(request.sentences.map((s) => [s.start, s.end, s.pause_before])).toEqual([
      [500, 1_900, 0],
      [4_300, 5_700, 2_400],
      [8_000, 8_400, 2_300],
    ]);
    // Z-scores over the source's sentences, to 2 decimals: they sum to about 0.
    const z = request.sentences.map((s) => s.energy_z);
    // (f32 values, so to within f32's precision.)
    expect(z.every((v) => Number.isFinite(v) && Math.abs(v * 100 - Math.round(v * 100)) < 1e-4)).toBe(true);
    expect(Math.abs(z.reduce((a, b) => a + b, 0))).toBeLessThan(0.02);
  });

  it("shortsFromRules gives the list without AI, and validateShorts keeps all of it", async () => {
    const { transcript: t, silence: profile, duration } = talk(60);
    const input = { transcript: t, events: [], duration, silence: profile };
    const plan = await ok<ShortsPlan>("shortsFromRules", input);
    expect(plan.source).toEqual({ kind: "rules" });
    expect(plan.shorts.length).toBeGreaterThan(0);
    const checked = await ok<ShortsCheck>("validateShorts", { ...input, plan });
    expect("shorts" in checked && checked.shorts.length).toBe(plan.shorts.length);
    expect("dropped" in checked && checked.dropped).toEqual([]);
  });

  it("validateShorts tops an empty model plan up from the rules, and refuses another format by name", async () => {
    const { transcript: t, silence: profile, duration } = talk(60);
    const input = { transcript: t, events: [], duration, silence: profile };
    const empty: ShortsPlan = { format: 1, source: { kind: "model", provider: "deepseek", model: "m" }, shorts: [] };
    const topped = await ok<ShortsCheck>("validateShorts", { ...input, plan: empty });
    const kept = "shorts" in topped ? topped.shorts : [];
    expect(kept.length).toBeGreaterThanOrEqual(3);
    expect(kept.every((s) => s.source.kind === "rules")).toBe(true);
    const refused = await ok<ShortsCheck>("validateShorts", { ...input, plan: { ...empty, format: 99 } });
    expect(refused).toEqual({ refused: "Format" });
  });
});

describe("sourceEvents (P258, the founder's B5 Q2)", () => {
  it("is the detector with a neutral prosody, and leaves an open clip's detection as it was", async () => {
    files.set("clips/c1/source", source);
    expect((await call("openSession", { clipId: "c1" as ClipId, clipInfo: await clipInfo() })).ok).toBe(true);
    const own = transcript();
    const clipEvents = await ok<DetectedEvent[]>("detect", {
      transcript: own,
      prosody: { per_word: own.words.map(() => ({ energy_z: 1.5, pitch_z: -0.5 })) },
    });
    const { worker } = await import("./render.worker");
    const before = worker.open()?.detection;
    expect(before?.events).toEqual(clipEvents);

    const { transcript: master } = talk(20);
    const events = await ok<DetectedEvent[]>("sourceEvents", { transcript: master });
    // The clip's own detection is untouched: the same object, its transcript the clip's.
    expect(worker.open()?.detection).toBe(before);
    expect(worker.open()?.detection?.transcript).toBe(own);

    // And the events are `detect`'s with every z-score 0, once no session is open.
    expect((await call("closeSession", {})).ok).toBe(true);
    const neutral = { per_word: master.words.map(() => ({ energy_z: 0, pitch_z: 0 })) };
    expect(await ok<DetectedEvent[]>("detect", { transcript: master, prosody: neutral })).toEqual(events);
  });
});

// --- V6.5 (P277, v6.5implementation D-633, DC-9): the path's keys reach the scene ---

describe("setScene with a path (P277)", () => {
  type Mirror = { src: { x: number; y: number; w: number; h: number }; crop: { x: number } };
  const LANDSCAPE = { ...SOURCE_INFO, display_width: 1920, display_height: 1080, orientation: "landscape" };
  const EDIT = { word_edits: {}, event_overrides: {}, style: "clean", crop_offset: 0 };
  const key = (at: number, cx: number, cut: boolean) => ({ at, cx, cut, layout: { kind: "single" }, zone: null });

  async function openLandscape() {
    files.set("clips/c1/source", source);
    const whole = { source_duration: ms(60_000), parts: [part(0, 60_000, "whole")] };
    const info = await ok<ClipInfo>("shortClipInfo", { source: LANDSCAPE, assembly: whole });
    expect((await call("openSession", { clipId: "c1" as ClipId, clipInfo: info })).ok).toBe(true);
    const t = transcript();
    const plan = await ok<EditPlan>("rulesPlan", { transcript: t, events: [] });
    const { worker } = await import("./render.worker");
    const scene = { transcript: t, plan, edit: EDIT, timeMap: { segments: [{ kind: "source", src: { start: 0, end: 60_000 } }] }, profile: "preview" };
    const mirror = (at: number) => worker.opened().session.video_mirror(at as never) as Mirror | null;
    return { worker, scene, mirror };
  }

  it("without keys the scene is the one of before; with keys the crop follows them, in the scene the export is built from too", async () => {
    const { worker, scene, mirror } = await openLandscape();
    expect((await call("setScene", scene)).failure).toBeUndefined();
    // 1920 x 1080: the centred strip, 607.5 wide.
    expect(mirror(0)?.src).toEqual({ x: 656.25, y: 0, w: 607.5, h: 1080 });
    expect(worker.scene()).not.toHaveProperty("frame");
    expect((await call("setScene", { ...scene, frame: [] })).failure).toBeUndefined();
    expect(worker.scene()).not.toHaveProperty("frame");

    const frame = [key(0, 0.3, true), key(4_000, 0.7, false), key(10_000, 0.25, true)];
    expect((await call("setScene", { ...scene, frame })).failure).toBeUndefined();
    // The strip's centre is the path's: 0.3 of the width, eased to 0.7, then the cut's.
    expect(mirror(0)?.src.x).toBeCloseTo(0.3 * 1920 - 303.75, 3);
    expect(mirror(2_000)?.src.x).toBeCloseTo(0.5 * 1920 - 303.75, 2);
    expect(mirror(4_000)?.src.x).toBeCloseTo(0.7 * 1920 - 303.75, 3);
    expect(mirror(9_967)?.src.x).toBeCloseTo(0.7 * 1920 - 303.75, 3);
    expect(mirror(10_000)?.src.x).toBeCloseTo(0.25 * 1920 - 303.75, 3);
    // The clip's own crop is where it was: only `src` moved.
    expect(mirror(0)?.crop.x).toBe(656.25);
    // What the export, the low preview and the poster set again holds the same keys.
    expect(worker.scene()?.frame).toEqual(frame);

    // A scene set with no keys after one with keys is centred again.
    expect((await call("setScene", scene)).failure).toBeUndefined();
    expect(mirror(2_000)?.src.x).toBe(656.25);
    expect(worker.scene()).not.toHaveProperty("frame");
  });

  it("keys the core cannot take are no path, and never a failure", async () => {
    const { scene, mirror } = await openLandscape();
    const refused: unknown[] = [
      [key(4_000, 0.3, true), key(0, 0.7, false)],
      [key(0, 1.5, true)],
      [{ at: 0 }],
      "left",
    ];
    for (const frame of refused) {
      expect((await call("setScene", { ...scene, frame })).failure).toBeUndefined();
      expect(mirror(1_000)?.src.x).toBe(656.25);
    }
  });
});

// V6.7 (P332, D-732): the page's manifest and the render module name the same tracks.
describe("musicLibraryIds (P332)", () => {
  it("is the ids of config/sound/library-v1.json, in the same order, and the manifest's library is MUSIC_LIBRARY", async () => {
    const ids = await ok<string[]>("musicLibraryIds", {});
    expect(ids).toHaveLength(11);
    expect(ids).toEqual(libraryTrackIds());
    expect(new Set(ids).size).toBe(ids.length);
    expect(LIBRARY_VERSION).toBe(1);
  });

  it("holds the eight sounds of the cue table in one pack, one after another with 250 ms between", () => {
    const sounds: CueSound[] = ["whoosh-soft", "whoosh-fast", "punch-hit", "pop", "pop-soft", "click", "ding", "swish-tiny"];
    let end = 0;
    for (const id of sounds) {
      const sound = librarySound(id);
      expect(sound, id).toBeDefined();
      expect(sound?.offset_samples, id).toBe(end === 0 ? 0 : end + 12_000);
      end = (sound?.offset_samples ?? 0) + (sound?.length_samples ?? 0);
    }
    expect(SOUND_LIBRARY.sounds.items).toHaveLength(8);
  });
});

// V6.7 (P339, D-745): the scene's kept cues, numbers and ids only.
describe("soundCues (P339)", () => {
  const EDIT = { word_edits: {}, event_overrides: {}, style: "clean", crop_offset: 0 };
  const REVEAL = { progress_bar: false, reveal: true, glass: false };

  async function openPortrait(edit: object) {
    files.set("clips/c1/source", source);
    const whole = { source_duration: ms(60_000), parts: [part(0, 60_000, "whole")] };
    const info = await ok<ClipInfo>("shortClipInfo", { source: SOURCE_INFO, assembly: whole });
    expect((await call("openSession", { clipId: "c1" as ClipId, clipInfo: info })).ok).toBe(true);
    const t = transcript();
    const plan = await ok<EditPlan>("rulesPlan", { transcript: t, events: [] });
    const timeMap = { segments: [{ kind: "source", src: { start: 0, end: 60_000 } }] };
    expect((await call("setScene", { transcript: t, plan, edit, timeMap, profile: "preview" })).failure).toBeUndefined();
  }

  it("is none with no session, and none for a scene that draws nothing with a sound", async () => {
    expect(await ok<SoundCue[]>("soundCues", {})).toEqual([]);
    await openPortrait(EDIT);
    expect(await ok<SoundCue[]>("soundCues", {})).toEqual([]);
  });

  it("is the opening's whoosh at 150 ms when the look reveals under Motion, and none with Motion off", async () => {
    await openPortrait({ ...EDIT, look: REVEAL, enhance: { voice: "clean", motion: true } });
    const opening: SoundCue = { at: ms(150), sound: "whoosh-soft", align: "peak", rel_db: -9, priority: 6 };
    expect(await ok<SoundCue[]>("soundCues", {})).toEqual([opening]);
    await call("closeSession", {});
    await openPortrait({ ...EDIT, look: REVEAL, enhance: { voice: "clean", motion: false } });
    expect(await ok<SoundCue[]>("soundCues", {})).toEqual([]);
  });
});

// V6.7 (P346, D-746, D-751): the speech signals and the suggestion, as the server computes them.
describe("speechSignals and musicOf (P346)", () => {
  /** Ten words of 250 ms, 50 ms apart, one 500 ms pause after the fifth; two emphasised. */
  const words = Array.from({ length: 10 }, (_, i) => {
    const start = 1_000 + i * 300 + (i > 4 ? 450 : 0);
    return { start: ms(start), end: ms(start + 250), energy_z: i === 2 || i === 7 ? 1.5 : 0.2, pitch_z: i === 4 ? -1.6 : 0 };
  });

  it("measures pace, pauses and shares, and keeps the loudness range", async () => {
    const s = await ok<SpeechSignals>("speechSignals", { words, durationMs: 10_000, loudnessRangeLu: 6.5 });
    expect(s.pace_wpm).toBeCloseTo((10 * 60_000) / 2_900, 3);
    expect(s.pause_share).toBeCloseTo(0.05, 6);
    expect(s.emphasis_share).toBeCloseTo(0.2, 6);
    expect(s.pitch_share).toBeCloseTo(0.1, 6);
    expect(s.loudness_range_lu).toBe(6.5);
    const none = await ok<SpeechSignals>("speechSignals", { words: [], durationMs: 0, loudnessRangeLu: null });
    expect(none).toEqual({ pace_wpm: 0, pause_share: 0, emphasis_share: 0, pitch_share: 0 });
  });

  it("keeps the AI's known ids, and falls back to the rules' track of the mood", async () => {
    const fast: SpeechSignals = { pace_wpm: 230, pause_share: 0, emphasis_share: 0, pitch_share: 0 };
    const answer = { energy: "calm", tracks: ["calm-lofi", "gone-track"] };
    const ai = await ok<MusicSuggestion>("musicOf", { answer, signals: fast, clip: "c1" });
    expect(ai).toEqual({ tracks: ["calm-lofi"], from: "ai" });
    const rules = await ok<MusicSuggestion>("musicOf", { answer: null, signals: fast, clip: "c1" });
    expect(rules.from).toBe("rules");
    expect(rules.tracks).toHaveLength(1);
    expect(rules.tracks[0]).toMatch(/^upbeat-/);
    expect(await ok<MusicSuggestion>("musicOf", { answer: null, signals: fast, clip: "c1" })).toEqual(rules);
  });
});
