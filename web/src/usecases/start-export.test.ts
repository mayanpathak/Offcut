// The export's use-case with fake workers (v5implementation §13, §17.3): a
// scripted `pool` answers each call and records it, and a small device stands in
// for OPFS and IndexedDB. `render-cache-repo.ts` is the real one, so a row without
// its file and the key's inputs are its own doing; `crypto.subtle` is real. The
// `render-cache` group is S-9's proof, and each row of §11.3's table is a case.

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { ChangeSummary, ClipInfo, DetectedEvent, EditPlan, EditState, ExportProfile, TimeMap, Transcript } from "../gen/domain";
import type { CacheInputs } from "../persistence/render-cache-repo";
import { cacheKey, canonicalJson, RENDERER_VERSION } from "../persistence/render-cache-repo";
// V6.7 (P344b): the library the key names.
import { SOUND_LIBRARY } from "../sound/library";
import { useAuthStore } from "../state/auth-store";
import { useCapabilityStore } from "../state/capability-store";
import { listedItems, setPlanKept, useClipStore } from "../state/clip-store";
import { useEntitlementStore } from "../state/entitlement-store";
import * as exportStore from "../state/export-store";
import { answerPostExport } from "./answer-post-export";
import { cancelJob } from "./cancel-job";
import { importClip } from "./import-clip";
import { closeGate, confirmLastExport, dismissExport, dismissUpgrade, downloadAgain, startExport } from "./start-export";

type Deferred = { promise: Promise<unknown>; resolve(value: unknown): void };

const m = vi.hoisted(() => {
  const calls: string[] = [];
  const events: { name: string; props?: Record<string, unknown> }[] = [];
  const held = new Map<string, Deferred>();
  const answers = new Map<string, (params: never) => Promise<unknown>>();
  /** The device: the files by path and size, and the render cache's rows. */
  const files = new Map<string, number>();
  const rows = new Map<string, { schemaVersion: number; value: { bytes: number } }>();
  const device = {
    dbFails: false,
    free: null as number | null,
    token: "" as string | undefined,
    clipRecordFails: false,
    vanishes: false,
    forcedSignal: undefined as AbortSignal | undefined,
  };
  const method =
    (name: string) =>
    (params?: never): Promise<unknown> => {
      calls.push(name);
      const hold = held.get(name);
      if (hold !== undefined) {
        return hold.promise;
      }
      const answer = answers.get(name);
      return answer === undefined || params === undefined ? Promise.resolve(undefined) : answer(params);
    };
  const pool = {
    media: { importAndProbe: method("media.importAndProbe") },
    render: { exportProfile: method("render.exportProfile"), exportClip: method("render.exportClip"), exportProfile720: method("render.exportProfile720"), exportClip720: method("render.exportClip720"), notify: () => undefined },
    cancel: () => {
      for (const [name, hold] of held) {
        held.delete(name);
        hold.resolve({ cancelled: true });
      }
      return Promise.resolve("cancelled");
    },
    restartWorker: () => undefined,
  };
  const receipts = {
    rows: [] as { exportId: string; plan: string; sub: string }[],
    order: [] as string[],
    fails: false,
    statusNow: () => "?",
    renewals: 0,
    renew: (): Promise<unknown> => Promise.resolve({ ok: false, failure: { code: "E_NET_OFFLINE" } }),
  };
  return { calls, events, held, answers, files, rows, device, pool, receipts };
});

vi.mock("../workers/pool", async () => {
  const rpc = await vi.importActual<typeof import("../workers/rpc")>("../workers/rpc");
  return {
    pool: m.pool,
    WorkerCallError: rpc.WorkerCallError,
    whenFree: <T>(call: () => Promise<T>) => call(),
    whenReleased: <T>(call: () => Promise<T>) => call(),
  };
});
vi.mock("../analytics/client", () => ({
  track: (event: { name: string; props?: Record<string, unknown> }) => m.events.push(event),
}));
vi.mock("./control-preview", () => ({
  lockForExport: () => {
    m.calls.push("lock");
    return Promise.resolve();
  },
  unlockAfterExport: () => m.calls.push("unlock"),
  reloadPreview: () => {
    m.calls.push("reloadPreview");
    return Promise.resolve();
  },
}));
vi.mock("./cancel-job", async () => {
  const actual = await vi.importActual<typeof import("./cancel-job")>("./cancel-job");
  return { ...actual, signalFor: (scope: "export") => m.device.forcedSignal ?? actual.signalFor(scope) };
});
vi.mock("./run-pipeline", () => ({ runPipeline: () => Promise.resolve(), startTimer: () => undefined }));
vi.mock("../net/asset-fetch", () => ({ fetchAsset: () => Promise.resolve(), SAMPLE_CLIP_PATH: "sample" }));
vi.mock("../persistence/db", () => {
  const db = {
    get: (_store: string, key: string) => {
      m.calls.push("db.get");
      return m.device.dbFails ? Promise.reject(new Error("no database")) : Promise.resolve(m.rows.get(key));
    },
    getAll: () => (m.device.dbFails ? Promise.reject(new Error("no database")) : Promise.resolve([...m.rows.values()])),
    put: (_store: string, value: { schemaVersion: number; value: { bytes: number } }, key: string) => {
      m.calls.push("db.put");
      if (m.device.dbFails) {
        return Promise.reject(new Error("no database"));
      }
      m.rows.set(key, value);
      return Promise.resolve();
    },
    delete: (_store: string, key: string) => {
      m.calls.push("db.delete");
      m.rows.delete(key);
      return Promise.resolve();
    },
    clear: () => {
      m.calls.push("db.clear");
      m.rows.clear();
      return Promise.resolve();
    },
  };
  return { openDb: () => Promise.resolve(db) };
});
vi.mock("../persistence/entitlement-repo", () => ({
  get: () => Promise.resolve(m.device.token === undefined ? undefined : { token: m.device.token, storedAt: 0 }),
  put: (token: string) => {
    m.device.token = token;
    return Promise.resolve();
  },
}));
vi.mock("../persistence/receipt-outbox", () => ({
  enqueue: (exportId: string, plan: string, sub: string) => {
    m.receipts.order.push(`enqueue while ${m.receipts.statusNow()}`);
    if (m.receipts.fails) {
      return Promise.reject(new Error("no database"));
    }
    m.receipts.rows.push({ exportId, plan, sub });
    return Promise.resolve();
  },
  flushOutbox: () => {
    m.receipts.order.push(`flush while ${m.receipts.statusNow()}`);
    return Promise.resolve();
  },
}));
vi.mock("../net/api-client", () => ({
  getEntitlement: () => {
    m.receipts.renewals += 1;
    return m.receipts.renew();
  },
}));
vi.mock("../persistence/clips-repo", () => ({
  get: () =>
    m.device.clipRecordFails ? Promise.reject(new Error("no database")) : Promise.resolve({ sourceHashPrefix: "source-hash" }),
  toBytes: (n: number) => n,
  clear: () => Promise.resolve(),
  hashPrefix: () => Promise.resolve("source-hash"),
}));
vi.mock("../persistence/transcript-repo", () => ({ clear: () => Promise.resolve() }));
vi.mock("../persistence/edits-repo", () => ({ clear: () => Promise.resolve() }));
vi.mock("../persistence/opfs", () => {
  class OpfsError extends Error {
    kind = "io";
  }
  return {
    OpfsError,
    paths: {
      clipsRoot: () => "clips",
      clipDir: (id: string) => `clips/${id}`,
      exportsRoot: () => "exports",
      exportTmp: (id: string) => `exports/tmp/${id}.mp4`,
      exportFinal: (id: string) => `exports/${id}.mp4`,
    },
    remove: (path: string) => {
      m.calls.push(`opfs.remove:${path}`);
      for (const file of m.files.keys()) {
        if (file === path || file.startsWith(`${path}/`)) {
          m.files.delete(file);
        }
      }
      return Promise.resolve();
    },
    size: (path: string) => Promise.resolve(m.files.get(path) ?? null),
    getFile: (path: string) => {
      const bytes = m.device.vanishes ? undefined : m.files.get(path);
      return bytes === undefined ? Promise.reject(new OpfsError("no such file")) : Promise.resolve(new File([new Uint8Array(bytes)], "stored"));
    },
    readProgram: () => {
      m.calls.push("opfs.readProgram");
      return Promise.resolve(new Float32Array(4));
    },
    // V6.2 (P208): `lvl48.f32`, read through the voice program below.
    readLevel: () => {
      m.calls.push("opfs.readLevel");
      return Promise.resolve(new Float32Array(4));
    },
    freeBytes: () => Promise.resolve(m.device.free),
  };
});

const { WorkerCallError } = await vi.importActual<typeof import("../workers/rpc")>("../workers/rpc");

const CLIP = "clip-1" as unknown as NonNullable<ReturnType<typeof useClipStore.getState>["clipId"]>;
const INFO = { duration: 20_000 } as unknown as ClipInfo;
const FILE_BYTES = 1234;
const SUMMARY: ChangeSummary = { voice_cleaned: true, captions_emphasized: 1, visual_moments: 2 };

const CREATOR = { kind: "creator", width: 1080, height: 1920, watermark: false, video_bitrate: 8_000_000, audio_bitrate: 160_000 } as unknown as ExportProfile;
const FREE = { kind: "free", width: 720, height: 1280, watermark: true, video_bitrate: 4_000_000, audio_bitrate: 160_000 } as unknown as ExportProfile;
/** What the Creator profile needs for `INFO`'s 20 s, with the margin of TS §12.5. */
const CREATOR_ROOM = ((8_000_000 + 160_000) * 20_000 * 1.2) / 8000;

const TRANSCRIPT = { words: [{ text: "two", start_ms: 0, end_ms: 400 }], sentences: [], numbers: [], model_version: "test" } as unknown as Transcript;
const EVENTS = [{ id: "event-1", enabled: true }] as unknown as DetectedEvent[];
const PLAN = { format: 1, items: [], cuts: [] } as unknown as EditPlan;
const TIME_MAP = { segments: [{ kind: "source" }] } as unknown as TimeMap;
const EDIT: EditState = { word_edits: {}, event_overrides: {}, style: "clean", crop_offset: 0, caption_position: 1, highlight_numbers: true };

/** A token whose claims name `plan`, good for a day: what the worker answers is what counts. */
function tokenNaming(plan: string, over: Record<string, unknown> = {}): string {
  const now = Math.floor(Date.now() / 1000);
  const claims = { v: 1, sub: "me", plan, free_exports_remaining: 3, period_end: now + 86_400, iat: now, exp: now + 86_400, ...over };
  return `${btoa(JSON.stringify(claims))}.signature`;
}

const anchors: { download: string; href: string }[] = [];

/** The worker answers `profile` for any token; `exportClip` writes a file and answers. */
function workerGives(profile: ExportProfile): void {
  m.answers.set("render.exportProfile", () => Promise.resolve(profile));
}

function refuse(name: string, code: string, stage = "render_encode"): void {
  m.answers.set(name, () => Promise.reject(new WorkerCallError({ code, stage, retryable: false } as never)));
}

const store = () => exportStore.useExportStore.getState();
const named = (name: string) => m.events.filter((event) => event.name === name);
const has = (call: string) => m.calls.includes(call);
const swept = () => m.calls.some((call) => call === "opfs.remove:exports");

function editIs(edit: Partial<EditState>): void {
  useClipStore.setState({ edit: { ...EDIT, ...edit } });
}

/** One export to its end, with the record of the one before it forgotten. */
async function exportNow(): Promise<void> {
  m.calls.length = 0;
  m.events.length = 0;
  await startExport(CLIP);
}

/** The clock's own timer: the tests fake the one a delivery leaves behind. */
const realSetTimeout = globalThis.setTimeout;

/** Lets what the export waits for (a real digest among it) come through, until `done` holds. */
async function until(done: () => boolean): Promise<void> {
  for (let i = 0; i < 200 && !done(); i += 1) {
    await new Promise((resolve) => realSetTimeout(resolve, 1));
  }
  expect(done()).toBe(true);
}

beforeEach(() => {
  useAuthStore.setState(useAuthStore.getInitialState(), true);
  useEntitlementStore.setState(useEntitlementStore.getInitialState(), true);
  m.receipts.rows.length = 0;
  m.receipts.order.length = 0;
  m.receipts.fails = false;
  m.receipts.renewals = 0;
  m.receipts.statusNow = () => store().status;
  m.receipts.renew = () => Promise.resolve({ ok: false, failure: { code: "E_NET_OFFLINE" } });
  vi.useFakeTimers({ toFake: ["setTimeout"] });
  m.calls.length = 0;
  m.events.length = 0;
  m.held.clear();
  m.answers.clear();
  m.files.clear();
  m.rows.clear();
  Object.assign(m.device, { dbFails: false, free: null, token: tokenNaming("creator"), clipRecordFails: false, vanishes: false, forcedSignal: undefined });
  anchors.length = 0;
  vi.stubGlobal("document", {
    createElement: () => {
      const anchor = { download: "", href: "", click: () => m.calls.push("deliver"), remove: () => undefined };
      anchors.push(anchor);
      return anchor;
    },
    body: { append: () => undefined },
  });
  vi.spyOn(URL, "createObjectURL").mockReturnValue("blob:offcut");
  vi.spyOn(URL, "revokeObjectURL").mockReturnValue(undefined);
  workerGives(CREATOR);
  m.answers.set("render.exportClip", (p: { exportId: string }) => {
    const opfsPath = `exports/${p.exportId}.mp4`;
    m.files.set(opfsPath, FILE_BYTES);
    return Promise.resolve({
      opfsPath,
      summary: SUMMARY,
      stageTimings: [
        { stage: "render_encode", durationMs: 100 },
        { stage: "mux", durationMs: 10 },
      ],
    });
  });
  exportStore.useExportStore.setState(exportStore.useExportStore.getInitialState(), true);
  useClipStore.setState(
    {
      ...useClipStore.getInitialState(),
      status: "ready",
      clipId: CLIP,
      clipInfo: INFO,
      transcript: TRANSCRIPT,
      events: EVENTS,
      plan: PLAN,
      timeMap: TIME_MAP,
      edit: EDIT,
    },
    true,
  );
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("render-cache: the key (S-9)", () => {
  const BASE: CacheInputs = {
    sourceHashPrefix: "source-hash",
    transcript: TRANSCRIPT,
    events: EVENTS,
    edit: EDIT,
    plan: PLAN,
    timeMap: TIME_MAP,
    theme: "default",
    musicId: null,
    profileKind: "creator",
    rendererVersion: "version-1",
  };

  // V6.3 (P234, §12.6): the key of a clip, pinned as V6.2 computed it, before
  // `CacheInputs` gained `assembly`: a V5 key is byte-identical.
  it("a clip's key is the one V6.2 made, byte for byte; a short's differs by its assembly", async () => {
    expect(await cacheKey(BASE)).toBe("d0ca529ab0f433aeb97a0a3153390acf695bde5d79c98a8652112d69092c31ed");
    expect(canonicalJson(BASE)).not.toContain("assembly");
    const short = { ...BASE, assembly: { source_duration: 60_000, parts: [{ src: { start: 1_000, end: 2_000 }, role: "body" }] } } as unknown as CacheInputs;
    const other = { ...BASE, assembly: { source_duration: 60_000, parts: [{ src: { start: 1_000, end: 2_500 }, role: "body" }] } } as unknown as CacheInputs;
    expect(await cacheKey(short)).not.toBe(await cacheKey(BASE));
    expect(await cacheKey(short)).not.toBe(await cacheKey(other));
  });

  it.each<[string, Partial<CacheInputs>]>([
    ["the source's hash", { sourceHashPrefix: "another" }],
    ["the transcript", { transcript: { ...TRANSCRIPT, model_version: "other" } }],
    ["the events", { events: [] }],
    ["the edit", { edit: { ...EDIT, style: "bold" } }],
    ["the plan", { plan: { ...PLAN, format: 2 } }],
    ["the time map", { timeMap: { segments: [] } }],
    ["the theme", { theme: "a kit" }],
    ["the music", { musicId: "a song" }],
    ["the profile kind", { profileKind: "free" }],
    ["the renderer version", { rendererVersion: "version-2" }],
  ])("changes with %s", async (_input, change) => {
    expect(await cacheKey({ ...BASE, ...change })).not.toBe(await cacheKey(BASE));
  });

  it.each<[string, Partial<EditState>]>([
    ["a word", { word_edits: { 3: "fixed" } as EditState["word_edits"] }],
    ["a visual off", { event_overrides: { "event-1": false } as EditState["event_overrides"] }],
    ["the style", { style: "tech" }],
    ["the crop", { crop_offset: 0.5 }],
    ["the caption place", { caption_position: 0.2 }],
    ["Highlight numbers", { highlight_numbers: false }],
  ])("changes with each part of the edit: %s", async (_part, change) => {
    expect(await cacheKey({ ...BASE, edit: { ...EDIT, ...change } })).not.toBe(await cacheKey(BASE));
  });

  it("is lower-case hex SHA-256", async () => {
    expect(await cacheKey(BASE)).toMatch(/^[0-9a-f]{64}$/);
  });

  it("does not change with the order the keys were made in, at any depth", async () => {
    const one = { ...EDIT, event_overrides: { "event-1": false, "event-2": true } } as unknown as EditState;
    const other = { ...EDIT, event_overrides: { "event-2": true, "event-1": false } } as unknown as EditState;
    expect(await cacheKey({ ...BASE, edit: other })).toBe(await cacheKey({ ...BASE, edit: one }));
    const turned = Object.fromEntries(Object.entries(BASE).reverse()) as unknown as CacheInputs;
    expect(await cacheKey(turned)).toBe(await cacheKey(BASE));
  });

  it("does not change with the order of word_edits' keys, or with an edit made and undone", async () => {
    const one = { ...EDIT, word_edits: { 3: "a", 7: "b" } } as unknown as EditState;
    const other = { ...EDIT, word_edits: { 7: "b", 3: "a" } } as unknown as EditState;
    expect(await cacheKey({ ...BASE, edit: other })).toBe(await cacheKey({ ...BASE, edit: one }));
    const made: Record<number, string> = { 3: "a" };
    delete made[3];
    expect(await cacheKey({ ...BASE, edit: { ...EDIT, word_edits: made } })).toBe(await cacheKey(BASE));
  });

  it("canonicalJson sorts at every depth, leaves out undefined and keeps an array's order", () => {
    expect(canonicalJson({ b: [{ d: 1, c: 2 }, 1], a: undefined, e: null })).toBe('{"b":[{"c":2,"d":1},1],"e":null}');
  });

  it("the version reads \"test\" where no bundler ran", () => {
    expect(RENDERER_VERSION).toBe("test");
  });
});

describe("a miss", () => {
  it("runs in order: lock, the verified profile, the lookup, the program, the render, the row, the delivery, the unlock", async () => {
    const path: string[] = [];
    const stop = exportStore.useExportStore.subscribe((state) => {
      if (state.status !== path.at(-1)) {
        path.push(state.status);
      }
    });
    await exportNow();
    stop();
    const order = ["lock", "render.exportProfile", "db.get", "db.clear", "opfs.remove:exports", "opfs.readProgram", "render.exportClip", "db.put", "deliver", "unlock"];
    expect(m.calls).toEqual(order);
    expect(path).toEqual(["gating", "rendering", "muxing", "saving", "done"]);
    expect(store().summary).toEqual(SUMMARY);
    expect(named("export_started")).toEqual([{ name: "export_started", props: { profile: "creator" } }]);
    expect(named("stage_timing")).toHaveLength(2);
    expect(named("export_done")[0]?.props).toMatchObject({ profile: "creator", from_cache: false });
    expect(m.rows.size).toBe(1);
    const row = [...m.rows.values()][0]?.value;
    expect(row).toMatchObject({ clipId: CLIP, exportId: store().exportId, bytes: FILE_BYTES, summary: SUMMARY });
    expect(JSON.stringify(row)).toMatch(/"opfsPath":"exports\/[^"/]+\.mp4"/);
  });

  it("names the download by the day and the minute, and nothing of the source", async () => {
    await exportNow();
    expect(anchors[0]?.download).toMatch(/^offcut-\d{8}-\d{4}\.mp4$/);
  });

  it("a word edited is a miss", async () => {
    await exportNow();
    editIs({ word_edits: { 0: "three" } as EditState["word_edits"] });
    await exportNow();
    expect(has("render.exportClip")).toBe(true);
    expect(m.rows.size).toBe(1);
    expect(m.files.size).toBe(1);
  });

  it.each<[string, Partial<EditState>]>([
    ["a visual off", { event_overrides: { "event-1": false } as EditState["event_overrides"] }],
    ["the style", { style: "bold" }],
    ["the crop", { crop_offset: 0.5 }],
    ["the caption place", { caption_position: 0.2 }],
    ["Highlight numbers", { highlight_numbers: false }],
  ])("%s is a miss", async (_part, change) => {
    await exportNow();
    editIs(change);
    await exportNow();
    expect(has("render.exportClip")).toBe(true);
  });

  it("a stored file deleted by hand: the row goes, and it renders", async () => {
    await exportNow();
    m.files.clear();
    await exportNow();
    expect(has("db.delete")).toBe(true);
    expect(has("render.exportClip")).toBe(true);
    expect(store().status).toBe("done");
    expect(m.rows.size).toBe(1);
  });

  it("a file of another size is not the stored one", async () => {
    await exportNow();
    for (const file of m.files.keys()) {
      m.files.set(file, FILE_BYTES - 1);
    }
    await exportNow();
    expect(has("render.exportClip")).toBe(true);
  });

  it("a row of a newer build is absent, and removed", async () => {
    await exportNow();
    for (const row of m.rows.values()) {
      row.schemaVersion = 99;
    }
    await exportNow();
    expect(has("db.delete")).toBe(true);
    expect(has("render.exportClip")).toBe(true);
  });

  it("a database that fails: a miss, the export goes on, and no row is needed", async () => {
    m.device.dbFails = true;
    await exportNow();
    expect(has("render.exportClip")).toBe(true);
    expect(store().status).toBe("done");
    expect(m.rows.size).toBe(0);
  });

  it("the clip's record cannot be read: no key, no lookup, no row, and the export goes on", async () => {
    m.device.clipRecordFails = true;
    await exportNow();
    expect(has("db.get")).toBe(false);
    expect(has("db.put")).toBe(false);
    expect(store().status).toBe("done");
  });

  it("a clip that is changing has no key", async () => {
    useClipStore.setState({ status: "updating" });
    await startExport(CLIP);
    expect(has("render.exportProfile")).toBe(false);
    useClipStore.setState({ status: "ready" });
    m.answers.set("render.exportProfile", () => {
      useClipStore.setState({ status: "updating" });
      return Promise.resolve(CREATOR);
    });
    await exportNow();
    expect(has("db.get")).toBe(false);
    expect(has("db.put")).toBe(false);
  });
});

describe("a hit", () => {
  it("nothing changed: no render, no sweep, no export_started, no stage_timing; the file under its own id", async () => {
    await exportNow();
    const original = store().exportId;
    const firstFile = [...m.files.keys()];
    await exportNow();
    expect(has("render.exportClip")).toBe(false);
    expect(has("opfs.readProgram")).toBe(false);
    expect(swept()).toBe(false);
    expect(has("db.clear")).toBe(false);
    expect(has("db.put")).toBe(false);
    expect(named("export_started")).toEqual([]);
    expect(named("stage_timing")).toEqual([]);
    expect(named("export_done")[0]?.props).toMatchObject({ from_cache: true, profile: "creator" });
    expect(store().status).toBe("done");
    expect(store().exportId).toBe(original);
    expect(store().summary).toEqual(SUMMARY);
    expect([...m.files.keys()]).toEqual(firstFile);
    expect(has("deliver")).toBe(true);
    expect(has("unlock")).toBe(true);
    expect(anchors.at(-1)?.download).toMatch(/^offcut-\d{8}-\d{4}\.mp4$/);
  });

  it("goes gating, saving, done", async () => {
    await exportNow();
    const path: string[] = [];
    const stop = exportStore.useExportStore.subscribe((state) => {
      if (state.status !== path.at(-1)) {
        path.push(state.status);
      }
    });
    await exportNow();
    stop();
    expect(path).toEqual(["idle", "gating", "saving", "done"]);
  });

  it("a word edited and then undone is a hit", async () => {
    await exportNow();
    editIs({ word_edits: { 0: "three" } as EditState["word_edits"] });
    editIs({ word_edits: {} });
    await exportNow();
    expect(has("render.exportClip")).toBe(false);
  });

  it("two changes made in the other order are a hit", async () => {
    editIs({ event_overrides: { a: true, b: false } as unknown as EditState["event_overrides"] });
    await exportNow();
    editIs({ event_overrides: { b: false, a: true } as unknown as EditState["event_overrides"] });
    await exportNow();
    expect(has("render.exportClip")).toBe(false);
  });

  it("a hit after the question was answered does not ask again; a new render does", async () => {
    await exportNow();
    exportStore.answered();
    await exportNow();
    expect(store().answered).toBe(true);
    editIs({ style: "bold" });
    await exportNow();
    expect(store().answered).toBe(false);
  });

  it("Download again hands over the stored file", async () => {
    await exportNow();
    await exportNow();
    m.calls.length = 0;
    await downloadAgain();
    expect(m.calls).toEqual(["deliver"]);
  });

  it("a file that vanishes after the lookup: failed, with export_failed and no export_started", async () => {
    await exportNow();
    // The lookup reads the size; the file is gone when it is opened.
    m.device.vanishes = true;
    await exportNow();
    expect(store().status).toBe("failed");
    expect(store().failure?.code).toBe("E_STORAGE_IO");
    expect(named("export_started")).toEqual([]);
    expect(named("export_failed")).toEqual([{ name: "export_failed", props: { error_code: "E_STORAGE_IO", stage: "storage" } }]);
    expect(has("unlock")).toBe(true);
  });
});

describe("the verified profile (INV-9, D-220)", () => {
  it("a token that names creator and that the worker verifies as free: the key has free, and analytics says free", async () => {
    m.device.token = tokenNaming("creator");
    workerGives(FREE);
    await exportNow();
    const inputs: CacheInputs = {
      sourceHashPrefix: "source-hash",
      transcript: TRANSCRIPT,
      events: EVENTS,
      edit: EDIT,
      plan: PLAN,
      timeMap: TIME_MAP,
      theme: "default",
      musicId: null,
      profileKind: "free",
      rendererVersion: RENDERER_VERSION,
    };
    expect([...m.rows.keys()]).toEqual([await cacheKey(inputs)]);
    expect(named("export_started")[0]?.props).toEqual({ profile: "free" });
    expect(named("export_done")[0]?.props).toMatchObject({ profile: "free" });
  });

  it("Creator, then the same token after its period ended: a miss. The Creator file is not given", async () => {
    await exportNow();
    const creatorFile = [...m.files.keys()];
    // The token's words have not changed; what the worker verifies has.
    workerGives(FREE);
    await exportNow();
    expect(has("render.exportClip")).toBe(true);
    expect(swept()).toBe(true);
    for (const file of creatorFile) {
      expect(m.files.has(file)).toBe(false);
    }
  });

  it("Creator, then Free: a miss", async () => {
    await exportNow();
    m.device.token = tokenNaming("free");
    workerGives(FREE);
    await exportNow();
    expect(has("render.exportClip")).toBe(true);
    expect(named("export_started")[0]?.props).toEqual({ profile: "free" });
  });

  it("a forged token after a hit's row exists: no lookup, nothing swept, and the stored file stays usable", async () => {
    await exportNow();
    const stored = [...m.files.keys()];
    refuse("render.exportProfile", "E_ENTITLEMENT_INVALID");
    await exportNow();
    expect(has("db.get")).toBe(false);
    expect(swept()).toBe(false);
    expect(has("deliver")).toBe(false);
    expect(store().status).toBe("failed");
    expect([...m.files.keys()]).toEqual(stored);
    workerGives(CREATOR);
    await exportNow();
    expect(has("render.exportClip")).toBe(false);
    expect(store().status).toBe("done");
  });
});

describe("a token refused (D-230)", () => {
  it("goes gating, rendering, failed; export_started from the token's words, then export_failed; nothing touched", async () => {
    const path: string[] = [];
    const stop = exportStore.useExportStore.subscribe((state) => {
      if (state.status !== path.at(-1)) {
        path.push(state.status);
      }
    });
    m.device.token = tokenNaming("creator");
    refuse("render.exportProfile", "E_ENTITLEMENT_INVALID");
    await exportNow();
    stop();
    expect(path).toEqual(["gating", "rendering", "failed"]);
    expect(store().failure?.code).toBe("E_ENTITLEMENT_INVALID");
    expect(m.events.map((event) => event.name)).toEqual(["export_started", "export_failed"]);
    expect(named("export_started")[0]?.props).toEqual({ profile: "creator" });
    expect(named("export_failed")[0]?.props).toEqual({ error_code: "E_ENTITLEMENT_INVALID", stage: "render_encode" });
    expect(has("db.get")).toBe(false);
    expect(swept()).toBe(false);
    expect(has("unlock")).toBe(true);
  });

  it("no token at all: nothing begins", async () => {
    m.device.token = undefined;
    await exportNow();
    expect(store().gate).toBe("sign_in");
    expect(store().status).toBe("idle");
    expect(m.calls).toEqual([]);
  });

  it("a cancel that lands in the gate: back to idle, not cancelled", async () => {
    const stopped = new AbortController();
    stopped.abort();
    m.device.forcedSignal = stopped.signal;
    await exportNow();
    expect(store().status).toBe("idle");
    expect(has("render.exportProfile")).toBe(false);
    expect(m.events).toEqual([]);
    expect(has("unlock")).toBe(true);
  });
});

describe("the room on the device (D-229, D-231)", () => {
  it("too little: back to idle with the code, nothing swept, nothing announced, unlocked; the next start clears it", async () => {
    m.device.free = CREATOR_ROOM - 1;
    await exportNow();
    expect(store().status).toBe("idle");
    expect(store().blocker).toBe("B_STORAGE_LOW");
    expect(swept()).toBe(false);
    expect(has("db.clear")).toBe(false);
    expect(has("render.exportClip")).toBe(false);
    expect(m.events).toEqual([]);
    expect(has("unlock")).toBe(true);
    m.device.free = CREATOR_ROOM;
    await exportNow();
    expect(store().blocker).toBeUndefined();
    expect(store().status).toBe("done");
  });

  it("no estimate: it goes on", async () => {
    m.device.free = null;
    await exportNow();
    expect(store().status).toBe("done");
  });

  it("the cached file's bytes count as free: a miss deletes them", async () => {
    await exportNow();
    editIs({ style: "bold" });
    m.device.free = CREATOR_ROOM - FILE_BYTES;
    await exportNow();
    expect(store().status).toBe("done");
    editIs({ style: "tech" });
    m.device.free = CREATOR_ROOM - FILE_BYTES - 1;
    await exportNow();
    expect(store().blocker).toBe("B_STORAGE_LOW");
    // The row and the file stay: the edit before is still one export away.
    expect(m.rows.size).toBe(1);
    expect(m.files.size).toBe(1);
  });

  it("a hit needs no room", async () => {
    await exportNow();
    m.device.free = 0;
    await exportNow();
    expect(store().status).toBe("done");
    expect(store().blocker).toBeUndefined();
  });
});

describe("failures of the render", () => {
  it.each(["E_ENCODE_VIDEO", "E_ENCODE_AUDIO", "E_STORAGE_QUOTA"])("%s ends failed, with no row", async (code) => {
    refuse("render.exportClip", code);
    await exportNow();
    expect(store().status).toBe("failed");
    expect(store().failure?.code).toBe(code);
    expect(m.rows.size).toBe(0);
    expect(m.events.map((event) => event.name)).toEqual(["export_started", "export_failed"]);
    expect(has("reloadPreview")).toBe(false);
    dismissExport();
    expect(store().status).toBe("idle");
  });

  it("the worker gone: failed, and the preview comes back", async () => {
    refuse("render.exportClip", "E_WORKER_CRASH");
    await exportNow();
    expect(store().failure?.code).toBe("E_WORKER_CRASH");
    expect(has("reloadPreview")).toBe(true);
  });

  it("the worker gone in the gate: failed, and the preview comes back", async () => {
    refuse("render.exportProfile", "E_WORKER_CRASH");
    await exportNow();
    expect(store().status).toBe("failed");
    expect(has("reloadPreview")).toBe(true);
  });

  it("a fault of this file: shown as failed, and not hidden", async () => {
    m.answers.set("render.exportClip", () => Promise.reject(new Error("a bug")));
    await expect(startExport(CLIP)).rejects.toThrow("a bug");
    expect(store().status).toBe("failed");
    expect(store().failure?.code).toBe("E_INTERNAL");
  });
});

describe("cancel", () => {
  it("ends idle, with both files removed, no row and no export_done", async () => {
    let resolve: (value: unknown) => void = () => undefined;
    m.held.set("render.exportClip", { promise: new Promise((res) => (resolve = res)), resolve: (value) => { resolve(value); } });
    const running = startExport(CLIP);
    await until(() => has("render.exportClip"));
    expect(store().status).toBe("rendering");
    const id = store().exportId;
    await cancelJob("export");
    await running;
    expect(store().status).toBe("idle");
    expect(store().answered).toBe(false);
    expect(has(`opfs.remove:exports/tmp/${String(id)}.mp4`)).toBe(true);
    expect(has(`opfs.remove:exports/${String(id)}.mp4`)).toBe(true);
    expect(m.rows.size).toBe(0);
    expect(named("export_done")).toEqual([]);
    expect(named("job_cancelled")).toHaveLength(1);
    expect(has("unlock")).toBe(true);
  });
});

describe("real values in export_done (D-237, §15)", () => {
  // Reading `enabled` alone would give 3 kept and 1 disabled: the counts tell the two rules apart.
  const FOUR = [
    { id: "on", enabled: true },
    { id: "off-by-hand", enabled: true },
    { id: "off-too", enabled: true },
    { id: "back-on", enabled: false },
  ] as unknown as DetectedEvent[];
  const CHANGED = {
    word_edits: { 3: "a", 7: "b" },
    event_overrides: { "off-by-hand": false, "off-too": false, "back-on": true },
    style: "bold",
    crop_offset: 0.5,
  } as unknown as Partial<EditState>;
  const REPORTED = { word_edits: 2, events_kept: 2, events_disabled: 2, style: "bold", crop_adjusted: true };

  it("an unedited clip reads as one", async () => {
    await exportNow();
    expect(named("export_done")[0]?.props).toMatchObject({ word_edits: 0, events_kept: 1, events_disabled: 0, style: "clean", crop_adjusted: false });
  });

  it("the edit's own values on a new render: a switched-off visual is not kept", async () => {
    useClipStore.setState({ events: FOUR });
    editIs(CHANGED);
    await exportNow();
    expect(named("export_done")[0]?.props).toMatchObject({ ...REPORTED, from_cache: false });
  });

  it("the edit's own values on a hit", async () => {
    useClipStore.setState({ events: FOUR });
    editIs(CHANGED);
    await exportNow();
    await exportNow();
    expect(named("export_done")[0]?.props).toMatchObject({ ...REPORTED, from_cache: true });
  });

  it("is read when the export starts: a change made while it runs is not this export's", async () => {
    useClipStore.setState({ events: FOUR });
    editIs(CHANGED);
    const answer = m.answers.get("render.exportClip");
    m.answers.set("render.exportClip", (params: never) => {
      editIs({ style: "tech" });
      return answer === undefined ? Promise.reject(new Error("no answer")) : answer(params);
    });
    await exportNow();
    expect(named("export_done")[0]?.props).toMatchObject(REPORTED);
  });

  it("carries counts and an enum, and no word of the clip", async () => {
    editIs({ word_edits: { 3: "secret" } as EditState["word_edits"] });
    await exportNow();
    expect(JSON.stringify(named("export_done"))).not.toContain("secret");
  });
});

describe("the question after an export (D-234)", () => {
  const answers = () => named("post_export_answer");

  it("one answer, one event", async () => {
    await exportNow();
    answerPostExport("small_edits");
    answerPostExport("no");
    expect(answers()).toEqual([{ name: "post_export_answer", props: { answer: "small_edits" } }]);
    expect(store().answered).toBe(true);
  });

  it("an answer before the export is done sends nothing", () => {
    answerPostExport("yes");
    exportStore.start("not-done" as never);
    answerPostExport("yes");
    expect(answers()).toEqual([]);
    expect(store().answered).toBe(false);
  });

  it("a hit on an answered export is not asked again, and its answer is not sent twice", async () => {
    await exportNow();
    answerPostExport("yes");
    await exportNow();
    expect(has("render.exportClip"), "a hit").toBe(false);
    expect(store().answered).toBe(true);
    answerPostExport("no");
    expect(answers()).toEqual([]);
  });

  it("a new render is a new export, and is asked", async () => {
    await exportNow();
    answerPostExport("yes");
    editIs({ style: "bold" });
    await exportNow();
    expect(store().answered).toBe(false);
    answerPostExport("no");
    expect(answers()).toEqual([{ name: "post_export_answer", props: { answer: "no" } }]);
  });
});

describe("a second click", () => {
  it("meets the gate: one export runs", async () => {
    const first = startExport(CLIP);
    const second = startExport(CLIP);
    await Promise.all([first, second]);
    expect(m.calls.filter((call) => call === "render.exportClip")).toHaveLength(1);
  });
});

describe("a new import of the same file (D-228)", () => {
  it("clears the render cache, so the next export renders", async () => {
    await exportNow();
    expect(m.rows.size).toBe(1);
    useCapabilityStore.setState({ status: "supported" });
    useClipStore.setState(useClipStore.getInitialState(), true);
    exportStore.reset();
    m.answers.set("media.importAndProbe", () => Promise.resolve({ rejected: "REJECT_HEVC" }));
    await importClip(new File([new Uint8Array(1)], "clip.mp4"), "user");
    expect(m.rows.size).toBe(0);

    useClipStore.setState({ status: "ready", clipId: CLIP, clipInfo: INFO, transcript: TRANSCRIPT, events: EVENTS, plan: PLAN, timeMap: TIME_MAP, edit: EDIT });
    await exportNow();
    expect(has("render.exportClip")).toBe(true);
  });
});

describe("the gate (v6implementation §12, C-7)", () => {
  const HOUR_AGO = () => Math.floor(Date.now() / 1000) - 3_600;

  it("D-294: the token is read from the device at each start, as a test or another tab may have put it there", async () => {
    await exportNow();
    expect(useEntitlementStore.getState().token).toBe(m.device.token);
    expect(store().status).toBe("done");
  });

  it("signed out with only an expired token: the dialog, nothing begun, and nothing asked of the server", async () => {
    m.device.token = tokenNaming("creator", { exp: HOUR_AGO() });
    await exportNow();
    expect(store().gate).toBe("sign_in");
    expect(store().status).toBe("idle");
    expect(m.calls).toEqual([]);
    expect(m.receipts.renewals).toBe(0);
  });

  it("an expired token, signed in: a new one is fetched and stored, and the export goes on", async () => {
    useAuthStore.setState({ status: "signed_in" });
    m.device.token = tokenNaming("creator", { exp: HOUR_AGO() });
    const fresh = tokenNaming("creator");
    m.receipts.renew = () => Promise.resolve({ ok: true, data: { entitlement_token: fresh } });
    await exportNow();
    expect(m.receipts.renewals).toBe(1);
    expect(m.device.token).toBe(fresh);
    expect(store().status).toBe("done");
  });

  it("an expired token that cannot be renewed: E_ENTITLEMENT_EXPIRED on the card, nothing begun, nothing announced", async () => {
    useAuthStore.setState({ status: "signed_in" });
    m.device.token = tokenNaming("creator", { exp: HOUR_AGO() });
    await exportNow();
    expect(store().status).toBe("idle");
    expect(store().gateFailure).toMatchObject({ code: "E_ENTITLEMENT_EXPIRED", retryable: true });
    expect(m.calls).toEqual([]);
    expect(m.events).toEqual([]);
  });

  it("the card closes, and a next start clears it", async () => {
    useAuthStore.setState({ status: "signed_in" });
    m.device.token = tokenNaming("creator", { exp: HOUR_AGO() });
    await exportNow();
    dismissExport();
    expect(store().gateFailure).toBeUndefined();

    await exportNow();
    expect(store().gateFailure).toBeDefined();
    m.device.token = tokenNaming("creator");
    await exportNow();
    expect(store().gateFailure).toBeUndefined();
    expect(store().status).toBe("done");
  });

  it("the session lost while renewing: the dialog, not the card", async () => {
    useAuthStore.setState({ status: "signed_in" });
    m.device.token = tokenNaming("creator", { exp: HOUR_AGO() });
    m.receipts.renew = () => {
      useAuthStore.setState({ status: "anonymous" });
      return Promise.resolve({ ok: false, failure: { code: "E_AUTH_SESSION_EXPIRED" } });
    };
    await exportNow();
    expect(store().gate).toBe("sign_in");
    expect(store().gateFailure).toBeUndefined();
  });

  it("Free with none left: the prompt at the limit, nothing begun", async () => {
    m.device.token = tokenNaming("free", { free_exports_remaining: 0 });
    workerGives(FREE);
    await exportNow();
    expect(store().gate).toBe("upgrade");
    expect(store().status).toBe("idle");
    expect(m.calls).toEqual([]);
    expect(named("export_started")).toEqual([]);
    dismissUpgrade();
    expect(store().gate).toBeNull();
  });

  it("a cache hit is behind the limit too: C-7 runs before C-9", async () => {
    m.device.token = tokenNaming("free");
    workerGives(FREE);
    await exportNow();
    expect(store().status).toBe("done");
    m.device.token = tokenNaming("free", { free_exports_remaining: 0 });
    await exportNow();
    expect(store().gate).toBe("upgrade");
    expect(has("deliver")).toBe(false);
    expect(store().status).toBe("done");
  });

  it("Free with one left: asked first; Not now begins nothing, and Export it goes on without asking again", async () => {
    m.device.token = tokenNaming("free", { free_exports_remaining: 1 });
    workerGives(FREE);
    await exportNow();
    expect(store().gate).toBe("confirm_last");
    expect(store().status).toBe("idle");
    expect(m.calls).toEqual([]);
    closeGate();
    expect(store().gate).toBeNull();
    expect(store().status).toBe("idle");

    await exportNow();
    expect(store().gate).toBe("confirm_last");
    await confirmLastExport(CLIP);
    expect(store().gate).toBeNull();
    expect(store().status).toBe("done");
    expect(m.receipts.rows).toHaveLength(1);
  });

  it("D-267: an unsent Free row of this account counts for the last-export question; another's does not", async () => {
    m.device.token = tokenNaming("free", { free_exports_remaining: 2 });
    workerGives(FREE);
    useEntitlementStore.setState({ outboxFree: { someone_else: 1 } });
    await exportNow();
    expect(store().gate).toBeNull();
    expect(store().status).toBe("done");

    useEntitlementStore.setState({ outboxFree: { me: 1 } });
    await exportNow();
    expect(store().gate).toBe("confirm_last");
  });

  it("the gate's stop clears what the last start left in the status line", async () => {
    m.device.free = CREATOR_ROOM - 1;
    await exportNow();
    expect(store().blocker).toBe("B_STORAGE_LOW");
    m.device.token = undefined;
    await exportNow();
    expect(store().gate).toBe("sign_in");
    expect(store().blocker).toBeUndefined();
  });
});

describe("the receipt (v6implementation §12, D-267, C-12)", () => {
  it("a new render writes one, under what the worker verified and the token's account, then flushes", async () => {
    await exportNow();
    expect(m.receipts.rows).toEqual([{ exportId: store().exportId, plan: "creator", sub: "me" }]);
    // Before `saved`, as a person with the file must not lose its count; the flush after.
    expect(m.receipts.order).toEqual(["enqueue while saving", "flush while done"]);
  });

  it("the plan is the worker's: a token naming Creator verified as Free writes a Free row", async () => {
    m.device.token = tokenNaming("creator");
    workerGives(FREE);
    await exportNow();
    expect(m.receipts.rows[0]?.plan).toBe("free");
  });

  it("a hit writes none", async () => {
    await exportNow();
    m.receipts.rows.length = 0;
    m.receipts.order.length = 0;
    await exportNow();
    expect(store().status).toBe("done");
    expect(named("export_done")[0]?.props).toMatchObject({ from_cache: true });
    expect(m.receipts.rows).toEqual([]);
    expect(m.receipts.order).toEqual([]);
  });

  it("a cancel writes none", async () => {
    const stopping = new AbortController();
    m.device.forcedSignal = stopping.signal;
    m.answers.set("render.exportClip", () => {
      stopping.abort();
      return Promise.resolve({ cancelled: true });
    });
    await exportNow();
    expect(store().status).toBe("idle");
    expect(m.receipts.rows).toEqual([]);
    expect(m.receipts.order).toEqual([]);
  });

  it("a failed export and a refused token write none", async () => {
    refuse("render.exportClip", "E_ENCODE_VIDEO");
    await exportNow();
    expect(store().status).toBe("failed");
    expect(m.receipts.rows).toEqual([]);

    exportStore.reset();
    refuse("render.exportProfile", "E_ENTITLEMENT_INVALID");
    await exportNow();
    expect(store().status).toBe("failed");
    expect(m.receipts.rows).toEqual([]);
  });

  it("a write that fails is reported and does not fail the export: the person has the file", async () => {
    m.receipts.fails = true;
    await exportNow();
    expect(store().status).toBe("done");
    expect(has("deliver")).toBe(true);
    expect(named("client_error")).toEqual([{ name: "client_error", props: { error_code: "E_STORAGE_IO", stage: "storage" } }]);
    expect(named("export_done")).toHaveLength(1);
  });
});

describe("the upgrade offer (PS §11)", () => {
  it("a Free export offers it; a Creator export does not", async () => {
    await exportNow();
    expect(store().upgradeOffer).toBe(false);
    exportStore.reset();
    editIs({ style: "bold" });
    workerGives(FREE);
    await exportNow();
    expect(store().upgradeOffer).toBe(true);
  });

  it("dismissed, the same export's hit does not offer it again; a new export does", async () => {
    workerGives(FREE);
    await exportNow();
    dismissUpgrade();
    expect(store().upgradeOffer).toBe(false);
    await exportNow();
    expect(named("export_done")[0]?.props).toMatchObject({ from_cache: true });
    expect(store().upgradeOffer).toBe(false);

    editIs({ style: "bold" });
    await exportNow();
    expect(named("export_done")[0]?.props).toMatchObject({ from_cache: false });
    expect(store().upgradeOffer).toBe(true);
  });

  it("told: shown after a Free export with its placement, and dismissed with it; nothing on Creator (v6implementation §14)", async () => {
    await exportNow();
    expect(named("upgrade_prompt")).toEqual([]);
    exportStore.reset();
    editIs({ style: "bold" });
    workerGives(FREE);
    await exportNow();
    dismissUpgrade();
    expect(named("upgrade_prompt")).toEqual([
      { name: "upgrade_prompt", props: { placement: "after_export", action: "shown" } },
      { name: "upgrade_prompt", props: { placement: "after_export", action: "dismissed" } },
    ]);
  });

  it("told at the limit: shown once however often Export is pressed, and dismissed as limit_reached", async () => {
    m.device.token = tokenNaming("free", { free_exports_remaining: 0 });
    workerGives(FREE);
    const told: unknown[] = [];
    const press = async () => {
      await exportNow();
      told.push(...named("upgrade_prompt").map((event) => event.props));
    };
    await press();
    await press();
    expect(told).toEqual([{ placement: "limit_reached", action: "shown" }]);
    dismissUpgrade();
    told.push(...named("upgrade_prompt").map((event) => event.props));
    await press();
    expect(told).toEqual([
      { placement: "limit_reached", action: "shown" },
      { placement: "limit_reached", action: "dismissed" },
      { placement: "limit_reached", action: "shown" },
    ]);
  });

  it("a new start takes the offer away until that export is done", async () => {
    workerGives(FREE);
    await exportNow();
    editIs({ style: "bold" });
    const hold = { promise: new Promise<unknown>(() => undefined), resolve: () => undefined };
    m.held.set("render.exportProfile", hold);
    void exportNow();
    await until(() => store().status === "gating");
    expect(store().upgradeOffer).toBe(false);
  });
});

// --- V6.2: the export's voice and export_done's three fields (P208, D-487, D-490) ---
// Every case before this block runs with the flags' defaults: `ai_plan` and
// `motion` off, so the export reads `prog48.f32` and `export_done` is V6.1's.

const flags = vi.hoisted(() => ({ cloud_transcribe: true, long_video: false, high_res: false, ai_plan: false, motion: false }));
vi.mock("../config/features", () => ({ FEATURES: flags }));
vi.mock("./voice-program", async () => {
  const actual = await vi.importActual<typeof import("./voice-program")>("./voice-program");
  return {
    voiceOf: actual.voiceOf,
    programOn: (_clipId: unknown, voice: string) => {
      m.calls.push(`voice.programOn:${voice}`);
      return Promise.resolve(new Float32Array(4).fill(2));
    },
  };
});

describe("the export's voice and export_done's V6.2 fields", () => {
  const ITEMS = { ...PLAN, items: [{ id: "a" }, { id: "b" }, { id: "c" }] } as unknown as EditPlan;

  afterEach(() => {
    Object.assign(flags, { ai_plan: false, motion: false });
  });

  it("with the flags off: export_done carries V6.1's props and no others, and prog48.f32 is read", async () => {
    await exportNow();
    const props = named("export_done")[0]?.props as Record<string, unknown>;
    expect(Object.keys(props).sort()).toEqual(
      ["crop_adjusted", "events_disabled", "events_kept", "from_cache", "profile", "style", "total_ms", "word_edits"],
    );
    expect(has("opfs.readProgram")).toBe(true);
    expect(m.calls.some((call) => call.startsWith("voice."))).toBe(false);
  });

  it("with ai_plan on: the plan's items kept and switched off, as the Visuals tab counts them", async () => {
    flags.ai_plan = true;
    useClipStore.setState({ plan: ITEMS });
    editIs({ event_overrides: { b: false, c: true } } as unknown as Partial<EditState>);
    await exportNow();
    expect(named("export_done")[0]?.props).toMatchObject({ items_kept: 2, items_disabled: 1 });
    expect(named("export_done")[0]?.props).not.toHaveProperty("enhance_off");
  });

  it("with motion on: the rows switched off, and the levelled voice encoded when Voice cleanup is off", async () => {
    flags.motion = true;
    editIs({ enhance: { voice: "clean", motion: true } });
    await exportNow();
    expect(named("export_done")[0]?.props).toMatchObject({ enhance_off: [] });
    expect(has("opfs.readProgram")).toBe(true);
    editIs({ enhance: { voice: "level", motion: false } });
    await exportNow();
    expect(named("export_done")[0]?.props).toMatchObject({ enhance_off: ["voice", "motion"] });
    expect(has("voice.programOn:level")).toBe(true);
    expect(has("opfs.readProgram")).toBe(false);
    expect(named("export_done")[0]?.props).not.toHaveProperty("items_kept");
  });

  it("V6.2 (P211a, D-504): with ai_plan on, an item the scene left out is not counted; with it off, every item is", async () => {
    flags.ai_plan = true;
    useClipStore.setState({ plan: ITEMS });
    setPlanKept(["a", "b"] as unknown as EditPlan["items"][number]["id"][]);
    editIs({ event_overrides: { b: false } } as unknown as Partial<EditState>);
    await exportNow();
    expect(named("export_done")[0]?.props).toMatchObject({ items_kept: 1, items_disabled: 1 });
    // The list's own rule: before a scene says, or with the flag off, every item.
    const ids = (on: boolean, kept?: string[]) =>
      listedItems(ITEMS, kept as EditPlan["items"][number]["id"][] | undefined, on).map((item) => item.id);
    expect(ids(true, ["a", "b"])).toEqual(["a", "b"]);
    expect(ids(true)).toEqual(["a", "b", "c"]);
    expect(ids(false, ["a"])).toEqual(["a", "b", "c"]);
    setPlanKept(undefined);
  });
});

// V6.4 (D-590, DECLARED CHANGE, P265): a batch's `deliver` takes the anchor's
// place, for a miss and for a hit; the export is done only once it resolved.
// Without it, today's download, as every case above.
describe("the deliver option (D-590)", () => {
  it("a miss hands the finished file to `deliver` in the anchor's place, and is done after it", async () => {
    const given: number[] = [];
    let release = (): void => undefined;
    const deliver = (file: File) =>
      new Promise<void>((resolve) => {
        given.push(file.size);
        release = resolve;
      });
    m.calls.length = 0;
    const run = startExport(CLIP, { deliver });
    await until(() => given.length === 1);
    expect(store().status).not.toBe("done");
    release();
    await run;
    expect(given).toEqual([FILE_BYTES]);
    expect(has("deliver")).toBe(false);
    expect(anchors).toEqual([]);
    expect(store().status).toBe("done");
  });

  it("a hit hands the stored file to `deliver` too", async () => {
    await exportNow();
    anchors.length = 0;
    const given: number[] = [];
    m.calls.length = 0;
    await startExport(CLIP, { deliver: (file) => Promise.resolve(void given.push(file.size)) });
    expect(has("render.exportClip")).toBe(false);
    expect(given).toEqual([FILE_BYTES]);
    expect(anchors).toEqual([]);
  });
});

describe("export_done's from_short (P266, D-589, D-592)", () => {
  it("a short of the shorts page says so, on a miss and on a hit; any other export has no such key", async () => {
    m.events.length = 0;
    await startExport(CLIP, { fromShort: true });
    expect(named("export_done")[0]?.props?.from_short).toBe(true);
    m.events.length = 0;
    await startExport(CLIP, { fromShort: true });
    expect(named("export_done")[0]?.props).toMatchObject({ from_cache: true, from_short: true });
    await exportNow();
    expect(named("export_done")[0]?.props).not.toHaveProperty("from_short");
  });
});

// --- V6.6b QT6: under the finished look the clip is read whole before its export ---
// Every case before this block runs without `finished_look`: nothing is read there.
vi.mock("./frame-clip", () => ({
  holdReadForExport: (clipId: unknown) => {
    m.calls.push(`frame.hold:${String(clipId)}:${exportStore.useExportStore.getState().status}`);
  },
  readWholeForExport: (clipId: unknown) => {
    m.calls.push(`frame.readWhole:${String(clipId)}`);
    return Promise.resolve();
  },
}));

describe("the clip's full read before its export (V6.6b QT6)", () => {
  const readAt = () => m.calls.findIndex((call) => call.startsWith("frame.readWhole"));

  afterEach(() => {
    Object.assign(flags, { finished_look: false });
  });

  it("without the finished look nothing is read and no read is kept", async () => {
    await exportNow();
    expect(readAt()).toBe(-1);
    expect(m.calls.some((call) => call.startsWith("frame."))).toBe(false);
    expect(has("render.exportClip")).toBe(true);
  });

  it("with it the clip is read once, before the profile is asked and the file is rendered", async () => {
    Object.assign(flags, { finished_look: true });
    await exportNow();
    expect(m.calls.filter((call) => call.startsWith("frame.readWhole"))).toEqual([`frame.readWhole:${String(CLIP)}`]);
    // A read of the clip that is running is kept before the export is in the store (an export in the store halts a read).
    expect(m.calls.filter((call) => call.startsWith("frame.hold"))).toEqual([`frame.hold:${String(CLIP)}:idle`]);
    expect(m.calls.findIndex((call) => call.startsWith("frame.hold"))).toBeLessThan(readAt());
    expect(readAt()).toBeLessThan(m.calls.indexOf("render.exportProfile"));
    expect(readAt()).toBeLessThan(m.calls.indexOf("render.exportClip"));
    expect(store().status).toBe("done");
  });
});

// --- V6.6b QT21: "Faster: 720p", the export's second choice, with the finished look ---
describe("\"Faster: 720p\" (V6.6b QT21)", () => {
  const CREATOR_720 = { ...CREATOR, width: 720, height: 1280, video_bitrate: 5_000_000 } as unknown as ExportProfile;

  beforeEach(() => {
    m.answers.set("render.exportProfile720", () => Promise.resolve(CREATOR_720));
    m.answers.set("render.exportClip720", (p: { exportId: string }) => {
      const opfsPath = `exports/${p.exportId}.mp4`;
      m.files.set(opfsPath, FILE_BYTES);
      return Promise.resolve({ opfsPath, summary: SUMMARY, stageTimings: [{ stage: "render_encode", durationMs: 50 }] });
    });
  });

  afterEach(() => {
    Object.assign(flags, { finished_look: false });
  });

  async function fasterNow(): Promise<void> {
    m.calls.length = 0;
    m.events.length = 0;
    await startExport(CLIP, { faster: true });
  }

  it("without the finished look the choice is not taken: the export of before, at 1080p, under today's name", async () => {
    await fasterNow();
    expect(has("render.exportProfile720") || has("render.exportClip720")).toBe(false);
    expect(has("render.exportProfile") && has("render.exportClip")).toBe(true);
    expect(anchors.at(-1)?.download).toMatch(/^offcut-\d{8}-\d{4}\.mp4$/);
  });

  it("with it, the export without the choice is the one of before", async () => {
    Object.assign(flags, { finished_look: true });
    await exportNow();
    expect(has("render.exportProfile720") || has("render.exportClip720")).toBe(false);
    expect(has("render.exportClip")).toBe(true);
    expect(anchors.at(-1)?.download).toMatch(/^offcut-\d{8}-\d{4}\.mp4$/);
  });

  it("with it, the choice asks the 720p profile and renders through its own entry, the file named -720p", async () => {
    Object.assign(flags, { finished_look: true });
    await fasterNow();
    expect(m.calls.filter((call) => call.startsWith("render."))).toEqual(["render.exportProfile720", "render.exportClip720"]);
    expect(store().status).toBe("done");
    expect(anchors.at(-1)?.download).toMatch(/^offcut-\d{8}-\d{4}-720p\.mp4$/);
    expect(named("export_done")[0]?.props).toMatchObject({ profile: "creator", from_cache: false });
  });

  it("720p and 1080p are two files: one does not answer for the other, and the same choice again is a hit", async () => {
    Object.assign(flags, { finished_look: true });
    await exportNow();
    await fasterNow();
    expect(has("render.exportClip720")).toBe(true);
    await fasterNow();
    expect(has("render.exportClip720")).toBe(false);
    expect(anchors.at(-1)?.download).toMatch(/-720p\.mp4$/);
    await exportNow();
    expect(has("render.exportClip")).toBe(true);
  });

  it("a batch's own hand-over is kept: the name is the batch's", async () => {
    Object.assign(flags, { finished_look: true });
    const given: File[] = [];
    m.calls.length = 0;
    await startExport(CLIP, { faster: true, deliver: (file) => { given.push(file); return Promise.resolve(); } });
    expect(given).toHaveLength(1);
    expect(has("render.exportClip720")).toBe(true);
  });
});


// --- V6.7 P344b: the export's sound (v6.7implementation D-759, D-760, D-772) ---
// `soundProgramOn` is scripted: the mix itself is `sound-program.test.ts`'s.
// Every case before this block runs without `music`, so it is never asked.

const soundOf = vi.hoisted((): { answer: unknown } => ({ answer: undefined }));
vi.mock("./sound-program", () => ({
  soundProgramOn: () => {
    m.calls.push("sound.programOn");
    return Promise.resolve(soundOf.answer);
  },
}));

describe("the export's sound (V6.7 P344b)", () => {
  const TRACK = SOUND_LIBRARY.tracks[0];
  const PACK8 = SOUND_LIBRARY.sounds.file.sha256.slice(0, 8);
  const stereo = (o: { trackId?: string; effects: number }) => ({ left: new Float32Array(4).fill(1), right: new Float32Array(4).fill(-1), byTime: false, ...o });
  let rights: number[] = [];

  /** The key the clip's inputs give with `edit` and the sound's members. */
  const keyWith = (edit: EditState, sound: { musicId?: string; soundVersion?: string }): Promise<string> =>
    cacheKey({
      sourceHashPrefix: "source-hash",
      transcript: TRANSCRIPT,
      events: EVENTS,
      edit,
      plan: PLAN,
      timeMap: TIME_MAP,
      theme: "default",
      musicId: null,
      profileKind: "creator",
      rendererVersion: RENDERER_VERSION,
      ...sound,
    });

  beforeEach(() => {
    rights = [];
    soundOf.answer = undefined;
    Object.assign(m.pool, {
      audio: {
        mixVersion: () => {
          m.calls.push("audio.mixVersion");
          return Promise.resolve(1);
        },
      },
    });
    Object.assign(m.pool.render, {
      exportClipSound: (p: { exportId: string; prog48: Float32Array; right: Float32Array }) => {
        m.calls.push("render.exportClipSound");
        rights.push(...p.right);
        const opfsPath = `exports/${p.exportId}.mp4`;
        m.files.set(opfsPath, FILE_BYTES);
        return Promise.resolve({ opfsPath, summary: SUMMARY, stageTimings: [] });
      },
    });
  });

  afterEach(() => {
    Object.assign(flags, { music: false });
  });

  it("without `music` a stored sound changes nothing: today's entry and key, and nothing of the sound is asked", async () => {
    const edit = { ...EDIT, sound: { effects: true, music: true, track: { kind: "library" as const, id: TRACK?.id ?? "" } } };
    editIs(edit);
    await exportNow();
    expect(has("render.exportClip")).toBe(true);
    expect(has("sound.programOn") || has("audio.mixVersion") || has("render.exportClipSound")).toBe(false);
    expect([...m.rows.keys()]).toEqual([await keyWith(edit, {})]);
    expect(store().summary).toEqual(SUMMARY);
  });

  it("a library track: keyed lib1:<id>:<sha8> with the mixer's version, exported stereo, the summary naming it", async () => {
    Object.assign(flags, { music: true });
    const id = TRACK?.id ?? "";
    const edit = { ...EDIT, sound: { effects: true, music: true, track: { kind: "library" as const, id } } };
    editIs(edit);
    soundOf.answer = stereo({ trackId: id, effects: 3 });
    await exportNow();
    expect(has("render.exportClipSound")).toBe(true);
    expect(has("render.exportClip")).toBe(false);
    expect(rights).toEqual([-1, -1, -1, -1]);
    const key = await keyWith(edit, { musicId: `lib1:${id}:${TRACK?.file.sha256.slice(0, 8) ?? ""}`, soundVersion: `1:${PACK8}` });
    expect([...m.rows.keys()]).toEqual([key]);
    expect(store().summary).toEqual({ ...SUMMARY, music_label: id, effects_count: 3 });
    expect(store().gettingMusic).toBe(false);
  });

  it("effects only: the mixer's version in the key and no music", async () => {
    Object.assign(flags, { music: true });
    const edit = { ...EDIT, sound: { effects: true, music: false } };
    editIs(edit);
    soundOf.answer = stereo({ effects: 2 });
    await exportNow();
    expect(has("render.exportClipSound")).toBe(true);
    expect([...m.rows.keys()]).toEqual([await keyWith(edit, { soundVersion: `1:${PACK8}` })]);
    expect(store().summary).toEqual({ ...SUMMARY, effects_count: 2 });
  });

  it("no sound: the key of before, today's entry, nothing of the sound asked", async () => {
    Object.assign(flags, { music: true });
    const edit = { ...EDIT, sound: { effects: false, music: false } };
    editIs(edit);
    await exportNow();
    expect(has("render.exportClip")).toBe(true);
    expect(has("sound.programOn") || has("audio.mixVersion") || has("render.exportClipSound")).toBe(false);
    expect([...m.rows.keys()]).toEqual([await keyWith(edit, {})]);
    expect(store().summary).toEqual(SUMMARY);
  });

  it("a fallback: the voice alone through today's entry, the summary says why, and nothing is cached", async () => {
    Object.assign(flags, { music: true });
    editIs({ sound: { effects: true, music: true, track: { kind: "library", id: TRACK?.id ?? "" } } });
    soundOf.answer = { fallback: "download" };
    await exportNow();
    expect(has("render.exportClip")).toBe(true);
    expect(has("render.exportClipSound")).toBe(false);
    expect(m.rows.size).toBe(0);
    expect(store().status).toBe("done");
    expect(store().summary).toEqual({ ...SUMMARY, sound_fallback: "download" });
  });
});

// --- V6.7 P355 (F1): a short the list had not framed yet is recorded unread, then read whole ---
vi.mock("./frame-unread", () => ({
  unreadAsPartial: (clipId: unknown) => {
    m.calls.push(`frame.unread:${String(clipId)}`);
    return Promise.resolve(true);
  },
}));

describe("a short with no stored path before its export (V6.7 P355)", () => {
  afterEach(() => {
    Object.assign(flags, { finished_look: false });
  });

  it("without the finished look it is not asked", async () => {
    await exportNow();
    expect(m.calls.some((call) => call.startsWith("frame.unread"))).toBe(false);
    expect(has("render.exportClip")).toBe(true);
  });

  it("with it, once, just before the clip is read whole, so that the read frames it", async () => {
    Object.assign(flags, { finished_look: true });
    await exportNow();
    expect(m.calls.filter((call) => call.startsWith("frame.unread"))).toEqual([`frame.unread:${String(CLIP)}`]);
    const unreadAt = m.calls.findIndex((call) => call.startsWith("frame.unread"));
    expect(unreadAt).toBe(m.calls.findIndex((call) => call.startsWith("frame.readWhole")) - 1);
    expect(store().status).toBe("done");
  });
});
