// V6.8 (P409, v6.8implementation §9, D-855, DC-54): a new short starts with
// the join zoom, with `layers` only; without the flag its edit has no member
// and the short is as before V6.8. The harness of `start-short.test.ts`
// (frozen): first `startShortEdit` on the clip store, then a short's whole
// run with fake workers, and what the steps are given.

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { DEFAULTS } from "../config/features";
import type { Assembly, ClipInfo, EditState, Part, PartFile, SourceInfo, SourceSpan, Transcript } from "../gen/domain";
import * as clipStore from "../state/clip-store";
import { setCatalog2 } from "../state/plan-store";
import type { PartPcm, PartRead } from "../workers/protocol";
import { prepareShort } from "./prepare-short";
import { startShortEdit } from "./start-short";

const m = vi.hoisted(() => {
  const answers = new Map<string, (params: unknown) => Promise<unknown>>();
  const method =
    (name: string) =>
    (p?: unknown): Promise<unknown> => {
      const answer = answers.get(name);
      return answer === undefined ? Promise.resolve(undefined) : answer(p);
    };
  const pool = {
    media: { remuxRange: method("media.remuxRange"), partAudio: method("media.partAudio"), rebaseTranscript: method("media.rebaseTranscript") },
    audio: { concatParts: method("audio.concatParts"), runChain: method("audio.runChain"), notify: () => undefined },
    render: { shortClipInfo: method("render.shortClipInfo"), planPartFiles: method("render.planPartFiles"), closeSession: method("render.closeSession") },
    cancel: () => Promise.resolve("idle"),
    restartWorker: () => undefined,
    onCrash: () => undefined,
  };
  const processPrepared = vi.fn<(...args: unknown[]) => Promise<void>>(() => Promise.resolve());
  /** The build's flags, set by each case. */
  const flags: Record<string, boolean> = {};
  /** The `meta` store, in memory (the remembered Enhance settings and progress bar), and the keys read. */
  const meta = new Map<string, unknown>();
  const reads: string[] = [];
  const stored: { record: unknown } = { record: undefined };
  return { answers, pool, processPrepared, flags, meta, reads, stored };
});

/** `join-zoom-on.ts`' constant: on for these cases, off for the last (TE-64's fallback). */
const zoom = vi.hoisted(() => ({ JOIN_ZOOM_NEW: true }));
vi.mock("./join-zoom-on", () => zoom);
vi.mock("../config/features", async (actual) => {
  const real = await actual<typeof import("../config/features")>();
  Object.assign(m.flags, real.DEFAULTS);
  return { ...real, FEATURES: m.flags };
});
vi.mock("../persistence/db", () => ({
  metaGet: (key: string) => {
    m.reads.push(key);
    return Promise.resolve(m.meta.get(key));
  },
  metaSet: (key: string, value: unknown) => {
    m.meta.set(key, value);
    return Promise.resolve();
  },
  metaDelete: (key: string) => {
    m.meta.delete(key);
    return Promise.resolve();
  },
}));
vi.mock("../workers/pool", async () => {
  const rpc = await vi.importActual<typeof import("../workers/rpc")>("../workers/rpc");
  return { pool: m.pool, WorkerCallError: rpc.WorkerCallError, whenFree: <T>(call: () => Promise<T>) => call() };
});
vi.mock("../analytics/client", () => ({ track: () => undefined }));
vi.mock("../persistence/opfs", () => ({
  remove: () => Promise.resolve(),
  paths: { clipDir: (id: string) => `clips/${id}` },
  OpfsError: class OpfsError extends Error {
    kind = "io";
  },
}));
vi.mock("../persistence/clips-repo", () => ({
  put: (record: unknown) => {
    m.stored.record = record;
    return Promise.resolve();
  },
  get: () => Promise.resolve(m.stored.record),
  hashPrefix: () => Promise.resolve("source-hash"),
  toBytes: (n: number) => n,
}));
vi.mock("../persistence/transcript-repo", () => ({ get: () => Promise.resolve({ transcript: words(40) }) }));
vi.mock("./pipeline-steps", async () => {
  const actual = await vi.importActual<typeof import("./pipeline-steps")>("./pipeline-steps");
  return { ...actual, processPrepared: m.processPrepared };
});

const SHORT = "short-1" as unknown as NonNullable<clipStore.ClipState["clipId"]>;
const span = (start: number, end: number) => ({ start, end }) as unknown as SourceSpan;
const PARTS: Part[] = [{ src: span(8_000, 16_000), role: "body" }];
const ASSEMBLY = { source_duration: 60_000, parts: PARTS } as unknown as Assembly;
const SPANS = [span(7_000, 17_000)];
const fileOf = (s: SourceSpan, n: number): PartFile => ({ covers: s, starts_at: s.start, path: `clips/short-1/parts/${String(n)}.mp4` });
const words = (n: number) => ({ words: Array.from({ length: n }, (_, i) => ({ text: `w${String(i)}` })), sentences: [] }) as unknown as Transcript;

/** Answers every worker call as a working short would. */
function script(): void {
  m.answers.set("render.shortClipInfo", () => Promise.resolve({ duration: 8_000 } as unknown as ClipInfo));
  m.answers.set("render.planPartFiles", () => Promise.resolve(SPANS));
  m.answers.set("media.remuxRange", (p) => {
    const { span: s, part: n } = p as { span: SourceSpan; part: number };
    return Promise.resolve({ file: fileOf(s, n), bytes: 1_000 });
  });
  m.answers.set("media.partAudio", (p) => {
    const { reads } = p as { reads: PartRead[] };
    return Promise.resolve({ pcm48: reads.map((r) => new Float32Array((r.toMs - r.fromMs) * 48)) });
  });
  m.answers.set("audio.concatParts", (p) => {
    const { parts } = p as { parts: PartPcm[] };
    return Promise.resolve({ pcm48: new Float32Array(parts.reduce((n, x) => n + x.body, 0)) });
  });
  m.answers.set("media.rebaseTranscript", () => Promise.resolve(words(12)));
  m.answers.set("audio.runChain", () => Promise.resolve({ loudness: -14 }));
}

const input = () => ({
  clipId: SHORT,
  sourceKey: "clip-0",
  sourceClip: "clip-0" as unknown as NonNullable<clipStore.ClipState["clipId"]>,
  source: new Blob([new Uint8Array(4)]),
  sourceInfo: { duration: 60_000 } as unknown as SourceInfo,
  master: words(40),
  assembly: ASSEMBLY,
});

/** The clip store back to idle, from wherever a case left it. */
function idle(): void {
  clipStore.useClipStore.setState(clipStore.useClipStore.getInitialState(), true);
}

const edit = (): EditState => clipStore.useClipStore.getState().edit;
/** The edit steps 11 to 14 were given by the run made last. */
const given = (): EditState => (m.processPrepared.mock.calls.at(-1)?.[1] as { edit: EditState }).edit;

const ON = { finished_look: true };
const RECOMMENDED = { voice: "clean", motion: true };
const LOOK = { progress_bar: false, reveal: true, glass: false };

beforeEach(() => {
  m.answers.clear();
  m.meta.clear();
  m.reads.length = 0;
  m.stored.record = undefined;
  m.processPrepared.mockClear();
  Object.assign(m.flags, DEFAULTS, { motion: true });
  setCatalog2(false);
  idle();
  clipStore.begin(SHORT, "user");
});

afterEach(() => {
  idle();
});

describe("a new short's join zoom (P409, D-855, DC-54)", () => {
  it("with `layers` on a new short starts with it, after its look and sound", async () => {
    m.flags.layers = true;
    const empty = structuredClone(edit());
    await startShortEdit(ON);
    expect(edit()).toEqual({ ...empty, enhance: RECOMMENDED, look: LOOK, join_zoom: true });
  });

  it("without `layers` the edit has no member: a short is as before V6.8", async () => {
    await startShortEdit(ON);
    expect(edit()).not.toHaveProperty("join_zoom");
  });

  it("with the constant off (TE-64's fallback until CP 1) a new short has none, `layers` on", async () => {
    zoom.JOIN_ZOOM_NEW = false;
    m.flags.layers = true;
    try {
      await startShortEdit(ON);
      expect(edit()).not.toHaveProperty("join_zoom");
    } finally {
      zoom.JOIN_ZOOM_NEW = true;
    }
  });

  it("and the steps of a short's run are given it", async () => {
    m.flags.finished_look = true;
    m.flags.layers = true;
    script();
    await prepareShort(input());
    expect(given().join_zoom).toBe(true);
  });
});
