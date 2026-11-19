// V6.3 (§12.2, D-549, P229): the media worker's new entries through its own
// `serveWorker`, on the real `offcut_core.wasm` (CI builds it and the
// fixtures before Vitest). The source is read through `fileRandomAccess`,
// the `JsByteReader` of `source_api.rs`, as a dropped file is; the part file
// is written through `OpfsSink` into an origin private file system kept in
// memory here.

import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";

import type { Bytes, ClipId, DurMs, JobId, SourceInfo, SourceMs, SourceSpan } from "../gen/domain";
import type { Assembly, Confidence, Sentence, TimeMs, Transcript, Word, WordIdx } from "../gen/domain";
import { loadCore } from "../wasm/load-core";
import { fileRandomAccess } from "./media/file-random-access";
import { readTestFile } from "./worker-test-files";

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

// --- A file system in memory, as much of OPFS as `opfs.ts` and `OpfsSink` use.

class MemoryFile {
  bytes = new Uint8Array(0);
  /** The largest single write. */
  largest = 0;
}

/** When set, every write fails as a full disk does. */
let diskFull = false;

class MemoryDir {
  readonly dirs = new Map<string, MemoryDir>();
  readonly files = new Map<string, MemoryFile>();

  getDirectoryHandle(name: string, o?: { create?: boolean }): Promise<MemoryDir> {
    let dir = this.dirs.get(name);
    if (dir === undefined) {
      if (o?.create !== true) {
        return Promise.reject(new DOMException("absent", "NotFoundError"));
      }
      dir = new MemoryDir();
      this.dirs.set(name, dir);
    }
    return Promise.resolve(dir);
  }

  getFileHandle(name: string, o?: { create?: boolean }) {
    let file = this.files.get(name);
    if (file === undefined) {
      if (o?.create !== true) {
        return Promise.reject(new DOMException("absent", "NotFoundError"));
      }
      file = new MemoryFile();
      this.files.set(name, file);
    }
    const kept = file;
    return Promise.resolve({
      // V6.3 (P233): `partAudio` opens a part file through its `File`.
      getFile: () => Promise.resolve(dropped(kept.bytes)),
      createSyncAccessHandle: () =>
        Promise.resolve({
          truncate: (n: number) => {
            kept.bytes = kept.bytes.slice(0, n);
          },
          write: (data: Uint8Array, at: { at: number }) => {
            if (diskFull) {
              throw new DOMException("full", "QuotaExceededError");
            }
            const end = at.at + data.byteLength;
            if (end > kept.bytes.length) {
              const grown = new Uint8Array(end);
              grown.set(kept.bytes);
              kept.bytes = grown;
            }
            kept.bytes.set(data, at.at);
            kept.largest = Math.max(kept.largest, data.byteLength);
            return data.byteLength;
          },
          flush: () => undefined,
          close: () => undefined,
        }),
    });
  }

  removeEntry(name: string): Promise<void> {
    this.files.delete(name);
    this.dirs.delete(name);
    return Promise.resolve();
  }
}

let root = new MemoryDir();

/** The file at `path` in the memory file system, if any. */
function stored(path: string): MemoryFile | undefined {
  const segments = path.split("/");
  const name = segments.pop() ?? "";
  let dir: MemoryDir | undefined = root;
  for (const segment of segments) {
    dir = dir?.dirs.get(segment);
  }
  return dir?.files.get(name);
}

// --- A dropped file, read as `fileRandomAccess` reads one: slices, `FileReaderSync`.

/** A `Blob`'s slice that keeps its bytes, so the stubbed `FileReaderSync` can read it at once. */
type HeldSlice = { held: Uint8Array };
let reads = 0;
let unreadable = false;

/** A file of `bytes`, as much of a `Blob` as `fileRandomAccess` uses. */
function dropped(bytes: Uint8Array): Blob {
  const file = { size: bytes.length, slice: (start: number, end: number): HeldSlice => ({ held: bytes.slice(start, end) }) };
  return file as unknown as Blob;
}

/** A generated fixture (`pnpm fixtures`). */
function fixture(name: string): Promise<Uint8Array> {
  return readTestFile(new URL(`../../../fixtures/.gen/${name}`, import.meta.url));
}

beforeAll(async () => {
  const wasm = await readTestFile(new URL("../wasm/pkg/core/offcut_core_bg.wasm", import.meta.url));
  vi.stubGlobal("fetch", () =>
    Promise.resolve(new Response(wasm, { headers: { "Content-Type": "application/wasm" } })),
  );
  vi.stubGlobal("OffscreenCanvas", class {});
  vi.stubGlobal("ImageBitmap", class {});
  vi.stubGlobal("navigator", { storage: { getDirectory: () => Promise.resolve(root) } });
  vi.stubGlobal(
    "FileReaderSync",
    class {
      readAsArrayBuffer(slice: HeldSlice): ArrayBuffer {
        reads += 1;
        if (unreadable) {
          throw new DOMException("moved", "NotReadableError");
        }
        return slice.held.slice().buffer;
      }
    },
  );
  vi.stubGlobal("self", {
    postMessage: (message: Posted) => posted.push(message),
    addEventListener: (_type: string, l: (e: { data: unknown }) => void) => {
      listener = l;
    },
  });
  await import("./media.worker");
});

afterEach(() => {
  root = new MemoryDir();
  diskFull = false;
  unreadable = false;
  reads = 0;
});

const clipId = "c1" as ClipId;
const span = (start: number, end: number): SourceSpan => ({ start: start as SourceMs, end: end as SourceMs });
const SPEECH = "speech/speech_60s_markers.mp4";

describe("remuxRange (§11.3, D-549)", () => {
  it("copies a range of a file read in place into the short's part file, which demuxes as a clip", async () => {
    const answer = await call("remuxRange", {
      file: dropped(await fixture(SPEECH)),
      span: span(9_000, 10_000),
      handle: 500 as DurMs,
      clipId,
      part: 0,
    });
    expect(answer.ok).toBe(true);
    const { file, bytes } = answer.result as { file: { covers: SourceSpan; starts_at: SourceMs; path: string }; bytes: Bytes };
    // Keyframes every 4 s: 8.5 s starts on the one at 8 s.
    expect(file).toMatchObject({ covers: { start: 8_000 }, starts_at: 8_000, path: "clips/c1/parts/0.mp4" });
    expect(file.covers.end).toBeGreaterThanOrEqual(10_500);
    expect(reads).toBeGreaterThan(0);
    const written = stored("clips/c1/parts/0.mp4");
    expect(written?.bytes.length).toBe(bytes);
    expect(written?.largest).toBeLessThanOrEqual(8 * 1024 * 1024);
    // The part file reads as a clip: the same reader and demuxer as any source.
    const core = await loadCore();
    const part = core.openDemuxerReader(fileRandomAccess(dropped(written?.bytes ?? new Uint8Array(0))));
    if ("rejected" in part) {
      throw new Error(`the part file was refused: ${part.rejected}`);
    }
    try {
      const probed = part.probe(bytes);
      expect(probed.duration).toBe(file.covers.end - file.covers.start);
      expect(probed.video?.codec).toBe("h264");
      expect(part.audioSampleCount()).toBeGreaterThan(0);
    } finally {
      part.free();
    }
  });

  it("answers a source that cannot be read as a value, and leaves no file", async () => {
    unreadable = true;
    const answer = await call("remuxRange", {
      file: dropped(await fixture(SPEECH)),
      span: span(1_000, 2_000),
      handle: 0 as DurMs,
      clipId,
      part: 1,
    });
    expect(answer.result).toEqual({ failed: "E_SOURCE_READ", detail: "Read" });
    expect(stored("clips/c1/parts/1.mp4")).toBeUndefined();
  });

  it("fails a full disk as E_STORAGE_QUOTA, and leaves no file", async () => {
    diskFull = true;
    const answer = await call("remuxRange", {
      file: dropped(await fixture(SPEECH)),
      span: span(1_000, 2_000),
      handle: 0 as DurMs,
      clipId,
      part: 2,
    });
    expect(answer.failure).toMatchObject({ code: "E_STORAGE_QUOTA" });
    expect(stored("clips/c1/parts/2.mp4")).toBeUndefined();
  });

  it("fails a source whose audio it does not copy as E_MUX Codec", async () => {
    const answer = await call("remuxRange", {
      file: dropped(await fixture("rej_mp3_audio.mp4")),
      span: span(0, 500),
      handle: 0 as DurMs,
      clipId,
      part: 3,
    });
    expect(answer.failure).toMatchObject({ code: "E_MUX", detail: "Codec" });
    expect(stored("clips/c1/parts/3.mp4")).toBeUndefined();
  });
});

describe("sourceInfo (D-539)", () => {
  it("describes a file read in place", async () => {
    const answer = await call("sourceInfo", { file: dropped(await fixture(SPEECH)) });
    expect(answer.ok).toBe(true);
    const { info } = answer.result as { info: SourceInfo | null };
    expect(info).toMatchObject({ duration: 60_000, video_codec: "h264", audio_track: 0 });
  });

  it("answers a file that is not an MP4 as a rejection", async () => {
    const answer = await call("sourceInfo", { file: dropped(new TextEncoder().encode("not a video at all, no boxes")) });
    expect(answer.result).toEqual({ rejected: "REJECT_CONTAINER" });
  });
});

describe("rebaseTranscript (§11.1, P229b)", () => {
  it("gives a short its words in play order on its own clock, and drops the words outside its parts", async () => {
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
    const master: Transcript = {
      words: [word("Body.", 5_200), word("Skipped.", 10_000), word("Hook.", 20_500)],
      sentences: [sentence(0, 1, 5_200, 5_600), sentence(1, 2, 10_000, 10_400), sentence(2, 3, 20_500, 20_900)],
      numbers: [],
      model_version: "test",
    };
    // The hook (20-22 s) plays first, then the body (5-7 s).
    const assembly = {
      source_duration: 60_000,
      parts: [
        { src: { start: 20_000, end: 22_000 }, role: "hook" },
        { src: { start: 5_000, end: 7_000 }, role: "body" },
      ],
    } as unknown as Assembly;
    const answer = await call("rebaseTranscript", { master, assembly });
    expect(answer.ok).toBe(true);
    const short = answer.result as Transcript;
    expect(short.words.map((w) => [w.text, w.start_ms, w.end_ms])).toEqual([
      ["Hook.", 500, 900],
      ["Body.", 2_200, 2_600],
    ]);
    expect(short.model_version).toBe("test");
  });
});

// --- V6.3 (§12.5, D-513, P233): a short's sound, from its part files -------------------

/**
 * WebCodecs' `AudioDecoder` as far as `decodeAudioRegion` uses it: every
 * sample of a frame holds the frame's time in seconds, so a test can read
 * where on the file's clock each output sample came from. It decodes at
 * `rateTimes` x the configured rate (HE-AAC's doubling, when 2).
 */
class FrameTimeDecoder {
  static rateTimes = 1;
  state = "unconfigured";
  decodeQueueSize = 0;
  readonly #output: (data: unknown) => void;
  #rate = 48_000;

  constructor(init: { output: (data: unknown) => void }) {
    this.#output = init.output;
  }

  configure(config: { sampleRate: number }): void {
    this.state = "configured";
    this.#rate = config.sampleRate * FrameTimeDecoder.rateTimes;
  }

  decode(chunk: { timestamp: number; duration: number }): void {
    const frames = Math.round((chunk.duration * this.#rate) / 1_000_000);
    const value = chunk.timestamp / 1_000_000;
    this.#output({
      sampleRate: this.#rate,
      numberOfFrames: frames,
      numberOfChannels: 1,
      copyTo: (destination: Float32Array) => {
        destination.fill(value, 0, frames);
      },
      close: () => undefined,
    });
  }

  flush(): Promise<void> {
    return Promise.resolve();
  }

  close(): void {
    this.state = "closed";
  }
}

class Chunk {
  readonly timestamp: number;
  readonly duration: number;

  constructor(init: { timestamp: number; duration: number }) {
    this.timestamp = init.timestamp;
    this.duration = init.duration;
  }
}

describe("partAudio (§12.5, D-513)", () => {
  /** A part file of the markers fixture over 8 s to about 10.5 s, and the source's `SourceInfo`. */
  async function partOf(): Promise<{ path: string; info: SourceInfo }> {
    const source = await fixture(SPEECH);
    const copied = await call("remuxRange", { file: dropped(source), span: span(9_000, 10_000), handle: 500 as DurMs, clipId, part: 0 });
    const described = await call("sourceInfo", { file: dropped(source) });
    const { info } = described.result as { info: SourceInfo };
    expect((copied.result as { file: { starts_at: number } }).file.starts_at).toBe(8_000);
    return { path: "clips/c1/parts/0.mp4", info };
  }

  /** Where, in seconds of the part file, sample `i` of a read from `fromMs` (source clock, file from 8 s) lies. */
  const fileSecondsAt = (fromMs: number, i: number) => (fromMs - 8_000 + i / 48) / 1000;

  for (const rateTimes of [1, 2]) {
    it(`decodes a range of a part file to exactly its 48 kHz samples, each from its own place (decoded at ${String(rateTimes)}x the declared rate)`, async () => {
      FrameTimeDecoder.rateTimes = rateTimes;
      vi.stubGlobal("AudioDecoder", FrameTimeDecoder);
      vi.stubGlobal("EncodedAudioChunk", Chunk);
      try {
        const { path, info } = await partOf();
        const read = { path, startsAt: 8_000 as SourceMs, fromMs: 8_985, toMs: 10_015 };
        const answer = await call("partAudio", { info, reads: [read] });
        expect(answer.ok).toBe(true);
        const [pcm] = (answer.result as { pcm48: Float32Array[] }).pcm48;
        expect(pcm?.length).toBe((10_015 - 8_985) * 48);
        // Each sample came from the AAC frame that holds its time: not before
        // it, and within one frame of it (plus the resampler's reach).
        const frameSeconds = 1024 / info.audio_sample_rate;
        for (const i of [0, 480, 24_000, (pcm?.length ?? 1) - 1]) {
          const at = fileSecondsAt(8_985, i);
          const value = pcm?.[i] ?? Number.NaN;
          expect(value).toBeLessThanOrEqual(at + 1e-3);
          expect(value).toBeGreaterThan(at - 2 * frameSeconds);
        }
      } finally {
        FrameTimeDecoder.rateTimes = 1;
      }
    });
  }

  it("answers a part file that is not there as a storage failure", async () => {
    const answer = await call("partAudio", {
      info: {} as SourceInfo,
      reads: [{ path: "clips/c1/parts/9.mp4", startsAt: 0 as SourceMs, fromMs: 0, toMs: 10 }],
    });
    expect(answer.ok).toBe(false);
    expect(answer.failure?.code).toBe("E_STORAGE_IO");
  });
});
