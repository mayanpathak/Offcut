// V6.11 (P578; §6.5, D-1170, D-1174, D-1175, 4B-1): a short with a new background as today's code reads it. The
// second half gives the real `offcut_render.wasm`, through its own worker, what `bakedKeys` really makes, and reads
// what is drawn: captions and a number card off the face, at the strongest zoom.

import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";

import type { ClipInfo, EditState, FaceZone, FrameKey } from "../../gen/domain";
import type { ShortMedia } from "../protocol";
import { readTestFile } from "../worker-test-files";
// As live: with the look on, which is where a cut above burnt-in subtitles is read.
vi.hoisted(() => {
  vi.stubGlobal("__OFFCUT_FEATURES__", { finished_look: true });
});

import { type Baked, bakedClipInfo, bakedKeys, bakedParts, drawnIn, wholePart } from "./baked";

const INFO = {
  duration: 60_000,
  display_width: 1920,
  display_height: 1080,
  rotation: "r90",
  orientation: "landscape",
  is_vfr: false,
  video_codec_string: "avc1.640028",
  audio_codec_string: "mp4a.40.2",
  audio_sample_rate: 48_000,
  audio_channels: 2,
} as ClipInfo;
const FILE = "clips/c1/room/00112233445566ff/0.mp4";
const WHOLE = wholePart(INFO, "clips/c1/source");
const BAKED: Baked = { clipInfo: bakedClipInfo(INFO, "avc1.640C28"), media: bakedParts(WHOLE, [FILE]), place: { s: 1.5, cx: 960, foot: 1080 }, source: { w: 1920, h: 1080 } };
const FACE: FaceZone = { eyes_y: 0.35, mouth_y: 0.47, height: 0.3 };
const key = (more: object = {}): FrameKey => ({ at: 0, cx: 0.4, cut: true, layout: { kind: "single" }, zone: FACE, ...more }) as FrameKey;

describe("the facts and the files", () => {
  it("a finished file is upright, of its own size and codec; the length and the sound stay", () => {
    expect(bakedClipInfo(INFO, "avc1.640C28")).toEqual({ ...INFO, display_width: 1088, display_height: 1920, rotation: "r0", orientation: "portrait", video_codec_string: "avc1.640C28" });
  });

  it("the parts stay where they are, with other files; as many files as parts, or none", () => {
    const media = {
      assembly: { source_duration: 60_000, parts: [] },
      partFiles: [4_000, 16_000].map((start, n) => ({ covers: { start, end: start + 4_040 }, starts_at: start - 7, path: `clips/s1/parts/${String(n)}.mp4` })),
    } as unknown as ShortMedia;
    const { assembly, partFiles } = bakedParts(media, ["a", "b"]);
    expect(assembly).toBe(media.assembly);
    expect(partFiles).toEqual(media.partFiles.map((part, n) => ({ ...part, path: n === 0 ? "a" : "b" })));
    expect(() => bakedParts(media, ["a"])).toThrow("1 files for 2 parts");
  });

  it("a dropped clip is one part, the whole of it", () => {
    expect(WHOLE).toEqual({
      assembly: { source_duration: 60_000, parts: [{ src: { start: 0, end: 60_000 }, role: "whole" }] },
      partFiles: [{ covers: { start: 0, end: 60_000 }, starts_at: 0, path: "clips/c1/source" }],
    });
  });
});

describe("bakedKeys", () => {
  it("shows the whole picture, with the face where the place puts it; the times and the cuts stay", () => {
    const [first, second] = bakedKeys([key({ at: 120, layout: { kind: "fit" } }), key({ at: 900, cut: false, zone: null })], BAKED);
    // Row 378 of 1080 is 702 above the foot: 1053 above the finished picture's lower edge, at 867 of 1920.
    expect(first).toMatchObject({ at: 120, cut: true, cx: 0.5, layout: { kind: "single" } });
    expect(first?.zone?.eyes_y).toBeCloseTo(867 / 1920, 9);
    expect(first?.zone?.mouth_y).toBeCloseTo((1920 - 572.4 * 1.5) / 1920, 9);
    expect(first?.zone?.height).toBeCloseTo((0.3 * 1080 * 1.5) / 1920, 9);
    expect(second).toEqual({ at: 900, cx: 0.5, cut: false, layout: { kind: "single" }, zone: null });
  });

  it("no keys, no keys", () => {
    expect(bakedKeys([], BAKED)).toEqual([]);
  });

  // B2-11: one share outside 0 to 1 throws away the whole path.
  it("a face over the edge is held inside; one that is outside is none", () => {
    const large = { ...BAKED, place: { s: 3, cx: 960, foot: 1080 } };
    const [over, outside] = bakedKeys([key({ zone: { eyes_y: 0.38, mouth_y: 0.5, height: 0.9 } }), key({ zone: { eyes_y: 0.1, mouth_y: 0.2, height: 0.3 } })], large);
    expect(over?.zone).toEqual({ eyes_y: 0, mouth_y: 0.15625, height: 1 });
    expect(outside?.zone).toBeNull();
  });
});

describe("drawnIn", () => {
  const edit = { crop_offset: 0.5, style: "clean" } as EditState;
  it("is the same object when nothing is baked, and has no moved crop when something is", () => {
    expect(drawnIn({}, edit)).toBe(edit);
    expect(drawnIn({ baked: BAKED }, edit)).toEqual({ crop_offset: 0, style: "clean" });
  });
});

// --- The real worker -----------------------------------------------------------------------

type Answer = { type: string; jobId?: number; ok?: boolean; result?: unknown; failure?: { code: string; detail?: string } };
const posted: Answer[] = [];
let listener: ((e: { data: unknown }) => void) | undefined;
let nextJob = 1;
const call = (method: string, params: unknown): Promise<Answer> => {
  const jobId = nextJob++;
  listener?.({ data: { type: "req", jobId, method, params } });
  return vi.waitFor(() => {
    const answer = posted.find((p) => p.type === "res" && p.jobId === jobId);
    if (answer === undefined) {
      throw new Error(`no answer to ${method}`);
    }
    return answer;
  });
};

/** The files by path; who is held now; and by whom else. */
const files = new Map<string, Uint8Array>();
const held = new Set<string>();
const elsewhere = new Set<string>();
const dir = (prefix: string): unknown => ({
  getDirectoryHandle: (name: string) => Promise.resolve(dir(`${prefix}${name}/`)),
  getFileHandle: (name: string) => {
    const path = `${prefix}${name}`;
    const bytes = files.get(path);
    const createSyncAccessHandle = () => {
      if (elsewhere.has(path) || held.has(path)) {
        return Promise.reject(new DOMException("held", "NoModificationAllowedError"));
      }
      held.add(path);
      return Promise.resolve({
        getSize: () => bytes?.length ?? 0,
        read: (buffer: Uint8Array, { at }: { at: number }) => {
          const part = bytes?.subarray(at, at + buffer.length) ?? new Uint8Array(0);
          buffer.set(part);
          return part.length;
        },
        close: () => held.delete(path),
      });
    };
    // `text.json` is read as a file, as the page writes it.
    const getFile = () => Promise.resolve(new Blob([new Uint8Array(bytes ?? [])]));
    return bytes === undefined ? Promise.reject(new DOMException("absent", "NotFoundError")) : Promise.resolve({ createSyncAccessHandle, getFile });
  },
});

let film = new Uint8Array(0);
beforeAll(async () => {
  const wasm = new Uint8Array(await readTestFile(new URL("../../wasm/pkg/render/offcut_render_bg.wasm", import.meta.url)));
  film = new Uint8Array(await readTestFile(new URL("../../../../fixtures/.gen/speech/speech_60s_markers.mp4", import.meta.url)));
  vi.stubGlobal("fetch", () => Promise.resolve(new Response(wasm, { headers: { "Content-Type": "application/wasm" } })));
  vi.stubGlobal("OffscreenCanvas", class {});
  vi.stubGlobal("ImageBitmap", class {});
  vi.stubGlobal("navigator", { storage: { getDirectory: () => Promise.resolve(dir("")) } });
  vi.stubGlobal("self", {
    postMessage: (message: Answer) => posted.push(message),
    addEventListener: (_type: string, l: typeof listener) => {
      listener = l;
    },
  });
  await import("../render.worker");
});
afterEach(async () => {
  await call("closeSession", {});
  files.clear();
  elsewhere.clear();
});

const open = (more: object = {}) => call("openSession", { clipId: "c1", clipInfo: INFO, baked: BAKED, ...more });

describe("a session of a new background", () => {
  it("reads the finished file and holds the original beside it, until it is closed", async () => {
    files.set("clips/c1/source", film).set(FILE, film);
    expect((await open()).failure).toBeUndefined();
    const { worker } = await import("../render.worker");
    expect(worker.opened().session.part_files()?.map(({ path }) => path)).toEqual([FILE]);
    expect(worker.opened()).toMatchObject({ baked: { place: BAKED.place }, clipInfo: { display_width: 1088 } });
    expect([...held].sort()).toEqual([FILE, "clips/c1/source"]);
    await call("closeSession", {});
    expect([...held]).toEqual([]);
  });

  it("holds every file of a short's recording, each once", async () => {
    const short = { assembly: WHOLE.assembly, partFiles: [0, 1, 0].map((n) => ({ ...WHOLE.partFiles[0], path: `clips/c1/parts/${String(n)}.mp4` })) };
    files.set("clips/c1/parts/0.mp4", film).set("clips/c1/parts/1.mp4", film).set(FILE, film);
    expect((await open({ short })).failure).toBeUndefined();
    expect([...held].sort()).toEqual(["clips/c1/parts/0.mp4", "clips/c1/parts/1.mp4", FILE]);
  });

  // B3-2: two tabs. The second must fail as today, and by the name that the doors know.
  it("an original that another tab holds: refused, and nothing stays held here", async () => {
    files.set("clips/c1/source", film).set(FILE, film);
    elsewhere.add("clips/c1/source");
    expect((await open()).failure).toMatchObject({ code: "E_STORAGE_IO", detail: "NoModificationAllowedError" });
    expect([...held]).toEqual([]);
  });

  it.each([
    ["damaged", new Uint8Array(4_000)],
    ["gone", undefined],
  ])("a finished file that is %s: refused, everything given back, and the original opens after it", async (_what, bytes) => {
    files.set("clips/c1/source", film);
    if (bytes !== undefined) {
      files.set(FILE, bytes);
    }
    expect((await open()).failure).toBeDefined();
    expect([...held]).toEqual([]);
    expect((await call("openSession", { clipId: "c1", clipInfo: INFO, owed: "gone" })).failure).toBeUndefined();
    const { worker } = await import("../render.worker");
    expect(worker.opened()).toMatchObject({ owed: "gone", clipInfo: { display_width: 1920 } });
    expect(worker.opened()).not.toHaveProperty("baked");
  });
});

/** A sentence with a number, said under the strongest zoom, and another after it. */
const TEXT = "We grew by 70 percent in one year and we never stopped. Then it went on and on for all of us here today.".split(" ");
const WORDS = TEXT.map((text, i) => ({ text, start_ms: 500 + i * 400, end_ms: 850 + i * 400, confidence: 1 }));
const TRANSCRIPT = {
  words: WORDS,
  sentences: [
    { words: { start: 0, end: 12 }, start_ms: 500, end_ms: 5_250 },
    { words: { start: 12, end: WORDS.length }, start_ms: 5_300, end_ms: 500 + WORDS.length * 400 },
  ],
  numbers: [{ words: { start: 3, end: 5 }, quantity: { value: 70, unit: "percent", display: "70%" } }],
  model_version: "test",
};
const PLAN = {
  format: 1,
  catalog: 2,
  source: { kind: "model", provider: "p", model: "m" },
  cuts: [],
  items: [
    { id: "1", kind: "number_reveal", anchors: { start: 3, end: 5 }, params: { kind: "number_reveal", params: { value: { words: { start: 3, end: 5 } }, label: null } }, confidence: null },
    { id: "2", kind: "punch_in", anchors: { start: 0, end: 12 }, params: { kind: "punch_in", params: { scale: "strong", motion: "push" } }, confidence: null },
  ],
  chapters: [],
  extras: { hook: null, title: null, post_caption: null, hashtags: [] },
  music: null,
};
const EDIT = { word_edits: {}, event_overrides: {}, style: "clean", crop_offset: 0.5, caption_position: 1, highlight_numbers: true, enhance: { voice: "clean", motion: true }, background: { id: "00112233445566ff" } };

type Cmd = { Video?: { src: { y: number; h: number } }; GlyphRun?: { text: string; size: number; transform: { m: number[] } } };
/** The preview's canvas. */
const HEIGHT = 960;

/** Every text of the first six seconds with the zoom it is drawn under, and whether it touches the eyes or the lips of `face`, a face of the finished picture. */
async function drawn(face: FaceZone, frame?: FrameKey[], baked: Baked = BAKED) {
  files.set("clips/c1/source", film).set(FILE, film);
  expect((await open({ baked })).failure).toBeUndefined();
  const timeMap = { segments: [{ kind: "source", src: { start: 0, end: 60_000 } }] };
  const scene = await call("setScene", { transcript: TRANSCRIPT, plan: PLAN, edit: EDIT, timeMap, profile: "preview", ...(frame === undefined ? {} : { frame }) });
  expect(scene.failure).toBeUndefined();
  const { worker } = await import("../render.worker");
  const texts: { text: string; isCard: boolean; top: number; zoom: number; onFace: boolean }[] = [];
  for (let at = 500; at < 6_000; at += 100) {
    const { cmds } = worker.opened().session.frame_list(at as never) as { cmds: (Cmd | string)[] };
    const list = cmds.filter((cmd) => typeof cmd !== "string");
    const src = list.find((cmd) => cmd.Video !== undefined)?.Video?.src ?? { y: 0, h: 1920 };
    const row = (share: number): number => ((share * 1920 - src.y) / src.h) * HEIGHT;
    const zone = (centre: number, above: number, below: number) => [row(centre - above * face.height), row(centre + below * face.height)] as const;
    const zones = [zone(face.eyes_y, 0.06, 0.06), zone(face.mouth_y, 0.05, 0.04)];
    for (const { GlyphRun: run } of list) {
      if (run !== undefined) {
        // A capital's height over the line, and a little under it.
        const [top, bottom] = [(run.transform.m[5] ?? 0) - 0.73 * run.size, (run.transform.m[5] ?? 0) + 0.05 * run.size];
        texts.push({ text: run.text, isCard: run.size > 60, top, zoom: 1920 / src.h, onFace: zones.some(([from, to]) => top < to && bottom > from) });
      }
    }
  }
  return texts;
}

describe("the scene of a finished picture (D-1174)", () => {
  it("has no cut above subtitles and no moved crop, and the export is built from the same keys", async () => {
    files.set("clips/c1/text.json", new TextEncoder().encode('{"v":1,"top":0.9}'));
    await drawn(FACE, [key()]);
    const { worker } = await import("../render.worker");
    expect(worker.scene()).toMatchObject({ edit: { crop_offset: 0 }, frame: bakedKeys([key()], BAKED) });
    expect(worker.scene()).not.toHaveProperty("textTop");
  });

  it("the original keeps all of them as they are", async () => {
    files.set("clips/c1/text.json", new TextEncoder().encode('{"v":1,"top":0.9}')).set("clips/c1/source", film);
    await call("openSession", { clipId: "c1", clipInfo: INFO });
    const frame = [key()];
    const timeMap = { segments: [{ kind: "source", src: { start: 0, end: 60_000 } }] };
    expect((await call("setScene", { transcript: TRANSCRIPT, plan: PLAN, edit: EDIT, timeMap, profile: "preview", frame })).failure).toBeUndefined();
    const { worker } = await import("../render.worker");
    expect(worker.scene()).toMatchObject({ textTop: 0.9, edit: EDIT });
    expect(worker.scene()?.edit).toBe(EDIT);
    expect(worker.scene()?.frame).toBe(frame);
  });
});

describe("captions and cards on a finished picture (D-1175)", () => {
  const [ours] = bakedKeys([key()], BAKED);
  const face = ours?.zone ?? FACE;

  it("a caption is under the mouth and the number card off the face, also at the strongest zoom", async () => {
    const texts = await drawn(face, [key()]);
    expect(Math.max(...texts.map(({ zoom }) => zoom))).toBeGreaterThan(1.25);
    expect(texts.filter(({ isCard }) => isCard).length).toBeGreaterThan(5);
    expect(texts.filter(({ onFace }) => onFace)).toEqual([]);
    const captions = texts.filter(({ isCard }) => !isCard);
    expect(captions.length).toBeGreaterThan(100);
    expect(Math.min(...captions.map(({ top }) => top))).toBeGreaterThan(face.mouth_y * HEIGHT);
  });

  // What the check above would say of a session that does not know where the face is.
  it("without keys the same card is on the face: the check sees it", async () => {
    const onFace = (await drawn(face)).filter((text) => text.onFace);
    expect(onFace.map(({ text }) => text)).toContain("70%");
    expect(onFace.every(({ isCard }) => isCard)).toBe(true);
  });

  it("a face so low that no caption fits under it has them above the eyes, as today", async () => {
    const low = key({ zone: { eyes_y: 0.55, mouth_y: 0.67, height: 0.3 } });
    const zone = bakedKeys([low], BAKED)[0]?.zone ?? FACE;
    const texts = await drawn(zone, [low]);
    expect(texts.filter(({ onFace }) => onFace)).toEqual([]);
    expect(Math.max(...texts.map(({ top }) => top))).toBeLessThan(zone.eyes_y * HEIGHT);
  });

  // CP 2, D-1226: the founder's webcam. The hair begins at 821 of 1,920, the mouth is at 1,577.
  const close: Baked = { ...BAKED, source: { w: 1280, h: 720 }, place: { s: 1.64, cx: 640, foot: 720, head: { top: 50, eyes: 300, mouth: 511, face: 379 } } };
  const HAIR = { eyes_y: (821.2 + 80) / 1920 + 0.06, mouth_y: (1920 - 209 * 1.64) / 1920, height: 1 };
  const own = key({ zone: { eyes_y: 300 / 720, mouth_y: 511 / 720, height: 379 / 720 } });

  it("a head too low for captions under it: they and the card stand on the wall above the hair, stored face or none", async () => {
    for (const frame of [[own], [key({ zone: null })], undefined]) {
      const texts = await drawn({ ...HAIR, height: 0 }, frame, close);
      expect(texts.filter(({ isCard }) => isCard).length).toBeGreaterThan(5);
      expect(texts.filter(({ isCard }) => !isCard).length).toBeGreaterThan(100);
      // In the preview's rows: the hair begins at 411, at 389 under the strongest zoom.
      const [cards, captions] = [true, false].map((is) => texts.filter(({ isCard }) => isCard === is).map(({ top }) => top)) as [number[], number[]];
      expect(Math.max(...captions)).toBeLessThan(389);
      expect(Math.max(...cards)).toBeLessThan(Math.min(...captions) - 60);
    }
  });

  // P610 (D-1229): the shape took the picture's upper part, whoever sat there: this head was cut off at the eyes.
  it("the speaker in a shape: the square holds such a head from the hair to the chin, under the captions; a high one's stays", async () => {
    const shape = { id: "1", kind: "shape_frame", anchors: { start: 0, end: 8 }, params: { kind: "shape_frame", params: { shape: "rounded" } }, confidence: null };
    const punch = { id: "2", kind: "punch_in", anchors: { start: 12, end: 20 }, params: { kind: "punch_in", params: { scale: "strong", motion: "push" } }, confidence: null };
    type Shaped = Cmd & { Video?: { mask: unknown; dst: { y: number; h: number } } };
    const at = async (baked: Baked, frame: FrameKey) => {
      files.set("clips/c1/source", film).set(FILE, film);
      expect((await open({ baked })).failure).toBeUndefined();
      const timeMap = { segments: [{ kind: "source", src: { start: 0, end: 60_000 } }] };
      const plan = { ...PLAN, catalog: 4, items: [shape, punch] };
      expect((await call("setScene", { transcript: TRANSCRIPT, plan, edit: EDIT, timeMap, profile: "preview", frame: [frame] })).failure).toBeUndefined();
      const { worker } = await import("../render.worker");
      const cmds = (worker.opened().session.frame_list(2_000 as never) as { cmds: (Shaped | string)[] }).cmds.filter((cmd) => typeof cmd !== "string");
      const video = cmds.find((cmd) => cmd.Video != null && cmd.Video.mask != null)?.Video;
      if (video === undefined) {
        throw new Error("no shape");
      }
      const lines = cmds.flatMap(({ GlyphRun: run }) => (run === undefined ? [] : [2 * ((run.transform.m[5] ?? 0) + 0.05 * run.size)]));
      return { from: video.src.y, to: video.src.y + video.src.h, top: 2 * video.dst.y, bottom: 2 * (video.dst.y + video.dst.h), lines };
    };
    const low = await at(close, own);
    // The hair begins at 821, the eyes are at 1,231, the mouth at 1,577; the chin about 180 under it.
    expect(low.from).toBeLessThan(821);
    expect(low.to).toBeGreaterThan(1_577 + 180);
    expect(low.lines.length).toBeGreaterThan(0);
    expect(low.top).toBeGreaterThan(Math.max(...low.lines));
    expect(low.bottom).toBeLessThan(1_920);
    const high = await at(BAKED, key());
    expect([high.top, high.bottom]).toEqual([304, 1_232]);
    // As ever round 40 % of the picture, which the slow camera has moved by a few rows.
    expect(Math.abs((high.from + high.to) / 2 - 768)).toBeLessThan(10);
  });

  it("the keys of such a head: one face for the whole short, whose times and cuts stay", () => {
    const keys = bakedKeys([own, key({ at: 900, cut: false, zone: null })], close);
    expect(keys.map(({ at, cut }) => [at, cut])).toEqual([[0, true], [900, false]]);
    for (const { zone } of keys) {
      expect(zone?.height).toBe(1);
      expect(zone?.eyes_y).toBeCloseTo(HAIR.eyes_y, 6);
      expect(zone?.mouth_y).toBeCloseTo(HAIR.mouth_y, 6);
    }
  });

  it("a head found in the cutout that is high enough is a face like a stored one", () => {
    const far: Baked = { ...close, place: { ...close.place, s: 2.34, head: { top: 200, eyes: 305, mouth: 372, face: 130 } } };
    expect(bakedKeys([key({ zone: null })], far)[0]?.zone?.height).toBeCloseTo((130 * 2.34) / 1920, 6);
    expect(bakedKeys([], far)).toHaveLength(1);
  });
});

// P609 (D-1228): the words the sample clip says, and the plan with a card of every kind for them. One caption with an
// emoji over it used to take the room above the captions from every card of the short: they stood on the eyes.
describe("cards over a head too low for captions under it", () => {
  type Item = { id: string; kind: string };
  /** One command's rows, of the picture's 1,920; none for the picture itself. */
  const rows = (cmd: Cmd): [number, number] | undefined => {
    const [kind, value] = Object.entries(cmd)[0] as [string, { rect?: { y: number; h: number }; path?: unknown }];
    if (kind === "GlyphRun") {
      const { size, transform } = value as unknown as { size: number; transform: { m: number[] } };
      return [2 * ((transform.m[5] ?? 0) - 0.73 * size), 2 * ((transform.m[5] ?? 0) + 0.05 * size)];
    }
    return value.rect === undefined ? undefined : [2 * value.rect.y, 2 * (value.rect.y + value.rect.h)];
  };
  const json = async (path: string): Promise<unknown> => JSON.parse(new TextDecoder().decode(await readTestFile(new URL(path, import.meta.url))));

  /** Every picture of a tenth of a second: its captions' and its other visuals' rows; `hair` in rows of the recording. */
  async function shown(items: readonly Item[], hair: number) {
    const cloud = (await json("../../../tests-e2e/fixtures/cloud/speech_60s_portrait.json")) as { words: { text: string; start_ms: number; end_ms: number }[] };
    const words = cloud.words.slice(0, 127).map((word) => ({ ...word, confidence: 1 }));
    const ends = words.flatMap(({ text }, i) => (/[.]$/.test(text) ? [i + 1] : []));
    const sentences = ends.map((end, i) => ({ words: { start: ends[i - 1] ?? 0, end }, start_ms: words[ends[i - 1] ?? 0]?.start_ms, end_ms: words[end - 1]?.end_ms }));
    const number = (start: number, value: number, unit: string) => ({ words: { start, end: start + 2 }, quantity: { value, unit, display: `${value.toLocaleString("en-US")} ${unit}` } });
    const transcript = { words, sentences, numbers: [number(23, 3_000, "hours"), number(55, 90, "minutes"), number(58, 10, "minutes")], model_version: "test" };
    const baked: Baked = { ...BAKED, source: { w: 1280, h: 720 }, place: { s: 1.64, cx: 640, foot: 720, head: { top: hair, eyes: 300, mouth: 511, face: 379 } } };
    const lists: Cmd[][][] = [];
    for (const isOff of [false, true]) {
      files.set("clips/c1/source", film).set(FILE, film);
      expect((await open({ baked })).failure).toBeUndefined();
      const event_overrides = Object.fromEntries(items.filter(({ kind }) => isOff && kind !== "punch_in").map(({ id }) => [id, false]));
      const edit = { ...EDIT, look: { progress_bar: false, reveal: false, glass: true }, event_overrides };
      const timeMap = { segments: [{ kind: "source", src: { start: 0, end: 60_000 } }] };
      expect((await call("setScene", { transcript, plan: { ...PLAN, catalog: 4, items }, edit, timeMap, profile: "preview", frame: [key()] })).failure).toBeUndefined();
      const { worker } = await import("../render.worker");
      lists.push(Array.from({ length: 590 }, (_, n) => (worker.opened().session.frame_list((n * 100) as never) as { cmds: (Cmd | string)[] }).cmds.filter((cmd) => typeof cmd !== "string")));
    }
    const [all = [], plain = []] = lists;
    return all.map((cmds, n) => {
      const own = new Set((plain[n] ?? []).map((cmd) => JSON.stringify(cmd)));
      const of = (list: Cmd[]) => list.map(rows).filter((pair) => pair !== undefined);
      return { at: n * 100, captions: of(plain[n] ?? []), cards: of(cmds.filter((cmd) => !own.has(JSON.stringify(cmd)))) };
    });
  }

  const point = (at: number, label: string) => ({ at, label });
  const item = (id: number, kind: string, start: number, end: number, params: object) => ({ id: String(id), kind, anchors: { start, end }, params: { kind, params }, confidence: null });
  const value = (start: number) => ({ words: { start, end: start + 2 } });
  /** The caption that needs the most rows: an emoji over one of two lines. */
  const EYES = item(1, "emoji", 13, 14, { word: 13, emoji: "eyes", place: "under" });
  const KINDS = [
    ["number", item(2, "number_moment", 23, 25, { value: value(23), form: "count", label: "editing by hand" })],
    ["comparison", item(3, "versus", 50, 60, { left: "Rough cut before", right: "Rough cut now", left_value: value(55), right_value: value(58) })],
    ["old comparison", item(3, "from_to", 54, 60, { from: value(55), to: value(58), label: null })],
    ["list", item(4, "list_builder", 73, 95, { header: "Three reasons it worked", items: [point(81, "Captions write themselves"), point(86, "Numbers animate automatically"), point(90, "Everything runs on my laptop")] })],
    ["big emoji", item(5, "emoji", 65, 66, { word: 65, emoji: "party_popper", place: "big" })],
    ["icon", item(6, "icon_pop", 94, 95, { word: 94, icon: "laptop" })],
  ] as const;
  const ZOOM = [item(8, "punch_in", 20, 28, { scale: "strong", motion: "push" }), item(9, "punch_in", 50, 60, { scale: "strong", motion: "push" })];

  it.each(KINDS)("a %s stands on the wall, over the captions, at the strongest zoom too", async (_kind, card) => {
    const frames = await shown([EYES, ...ZOOM, card], 50);
    // The emoji over its caption is gone by then.
    const cards = frames.filter(({ at, cards }) => at >= 9_000 && cards.length > 0);
    expect(cards.length).toBeGreaterThan(2);
    for (const { captions, cards: drawn } of cards) {
      const lowest = Math.max(...drawn.map(([, bottom]) => bottom));
      expect(Math.min(...drawn.map(([top]) => top))).toBeGreaterThanOrEqual(249);
      // The hair begins at row 821 and rises to 778 under the strongest zoom.
      expect(lowest).toBeLessThan(Math.min(778, ...captions.map(([top]) => top)));
    }
  });

  it("with little wall over the hair a list is made smaller, and never lower than the hair", async () => {
    const list = KINDS[3][1];
    const zoom = item(9, "punch_in", 79, 84, { scale: "strong", motion: "push" });
    const heights = [];
    for (const items of [[list], [list, zoom]]) {
      const cards = (await shown(items, -160)).flatMap(({ cards }) => (cards.length > 0 ? [cards] : []));
      expect(cards.length).toBeGreaterThan(100);
      const [top, bottom] = [Math.min(...cards.flat().map(([from]) => from)), Math.max(...cards.flat().map(([, to]) => to))];
      expect(top).toBeGreaterThanOrEqual(249);
      // The hair begins at row 477, and a card may touch 80 rows of it; the eyes are at 1,231.
      expect(bottom).toBeLessThan(560);
      heights.push(bottom - top);
    }
    expect(heights[1]).toBeLessThan(0.8 * (heights[0] ?? 0));
  });
});
