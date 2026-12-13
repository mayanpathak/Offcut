// V6.4: the three clip paths that remove clip data (v6.4implementation §11.3,
// D-581, F-11), each with the current source's shorts on the device and
// without. Without, every call that removes something is today's, in today's
// order (the one read added before them is the clip records, which says
// whether any short is here). The repositories, OPFS and the workers are
// fakes that log each call; `source-shorts.ts`, the clip store and the export
// store are the real ones.

import { beforeEach, describe, expect, it, vi } from "vitest";

import type { ClipInfo } from "../gen/domain";

const dev = vi.hoisted(() => ({
  calls: [] as string[],
  /** The clip records, by id: a short carries `short.sourceKey`. */
  clips: new Map<string, { clipId: string; short?: { sourceKey: string } }>(),
  /** The names under `clips/` in OPFS. */
  dirs: [] as string[],
  newest: undefined as { sourceId: string; createdAt: number } | undefined,
  features: {
    cloud_transcribe: true,
    long_video: true,
    high_res: false,
    ai_plan: false,
    motion: false,
    cuts: false,
    opus_audio: false,
    finished_look: false,
  },
  /** V6.6b (QT30): the media worker's `importAndRoute` and `importConvertAndRoute`, with `high_res` on; the method is logged. */
  route: undefined as undefined | ((params: Record<string, unknown>, o?: { onProgress?: (p: unknown) => void }) => Promise<unknown>),
  controller: new AbortController(),
}));

function log(call: string): Promise<void> {
  dev.calls.push(call);
  return Promise.resolve();
}

vi.mock("../config/features", () => ({ FEATURES: dev.features }));
vi.mock("../analytics/client", () => ({ track: () => undefined }));
vi.mock("../net/asset-fetch", () => ({ fetchAsset: () => Promise.reject(new Error("no fetch")), SAMPLE_CLIP_PATH: "sample" }));
vi.mock("../state/blockers", () => ({ forImport: () => null }));
vi.mock("./import-source", () => ({ handOff: () => undefined }));
vi.mock("./cancel-job", () => ({ signalFor: () => dev.controller.signal }));
vi.mock("./run-pipeline", () => ({ runPipeline: () => log("run"), startTimer: () => undefined }));
vi.mock("../workers/pool", () => ({
  pool: {
    media: {
      importAndProbe: () => Promise.resolve({ ok: { duration: 20_000, orientation: "portrait" } as unknown as ClipInfo }),
      importAndRoute: (params: Record<string, unknown>, o?: { onProgress?: (p: unknown) => void }) => {
        dev.calls.push("media.importAndRoute");
        return dev.route?.(params, o);
      },
      importConvertAndRoute: (params: Record<string, unknown>, o?: { onProgress?: (p: unknown) => void }) => {
        dev.calls.push("media.importConvertAndRoute");
        return dev.route?.(params, o);
      },
    },
    render: { previewPause: () => log("render.previewPause"), closeSession: () => log("render.closeSession") },
  },
  whenReleased: (operation: () => Promise<void>) => operation(),
  WorkerCallError: class extends Error {},
}));
vi.mock("../persistence/clips-repo", () => ({
  hashPrefix: () => Promise.resolve("hash"),
  toBytes: (n: number) => n,
  put: (record: { clipId: string }) => {
    dev.clips.set(record.clipId, record);
    return log("clips.put");
  },
  all: () => {
    dev.calls.push("clips.all");
    return Promise.resolve([...dev.clips.values()].map((r) => ({ ...r })));
  },
  clear: () => {
    dev.clips.clear();
    return log("clips.clear");
  },
  remove: (id: string) => {
    dev.clips.delete(id);
    return log(`clips.remove ${id}`);
  },
  keepOnly: (keep: string[]) => log(`clips.keepOnly ${keep.join(",")}`),
}));
for (const [path, name] of [
  ["../persistence/transcript-repo", "transcripts"],
  ["../persistence/edits-repo", "edits"],
  ["../persistence/plans-repo", "plans"],
] as const) {
  vi.doMock(path, () => ({
    clear: () => log(`${name}.clear`),
    remove: (id: string) => log(`${name}.remove ${id}`),
    keepOnly: (keep: string[]) => log(`${name}.keepOnly ${keep.join(",")}`),
  }));
}
vi.mock("../persistence/render-cache-repo", () => ({ clear: () => log("renderCache.clear") }));
vi.mock("../persistence/opfs", () => ({
  OpfsError: class extends Error {
    kind = "io";
  },
  paths: { clipsRoot: () => "clips", clipDir: (id: string) => `clips/${id}` },
  remove: (path: string) => log(`opfs.remove ${path}`),
  list: (dir: string) => {
    dev.calls.push(`opfs.list ${dir}`);
    return Promise.resolve([...dev.dirs]);
  },
}));
vi.mock("../persistence/sources-repo", () => ({
  newest: () => {
    dev.calls.push("sources.newest");
    return Promise.resolve(dev.newest);
  },
}));
vi.mock("../persistence/shorts-repo", () => ({ removeBySource: (id: string) => log(`shorts.removeBySource ${id}`) }));

const { importClip, dismissClip } = await import("./import-clip");
const { useClipStore } = await import("../state/clip-store");

const file = new File([new Uint8Array(8)], "never-read.mp4");

/** Today's sweep (step 4), call for call, with `ai_plan` off and on. */
const TODAY_SWEEP = ["opfs.remove clips", "clips.clear", "transcripts.clear", "edits.clear", "renderCache.clear"];

/** The current source `s-now` with two shorts, an old source's short, and a dropped clip, with a leftover folder. */
function aDeviceWithShorts(): void {
  dev.newest = { sourceId: "s-now", createdAt: 1_764_115_200_000 };
  for (const [clipId, sourceKey] of [
    ["short-a", "s-now"],
    ["short-b", "s-now"],
    ["short-old", "s-old"],
  ] as const) {
    dev.clips.set(clipId, { clipId, short: { sourceKey } });
  }
  dev.clips.set("clip-before", { clipId: "clip-before" });
  dev.dirs.push("short-a", "short-b", "short-old", "clip-before", "leftover");
}

/** The calls of an import up to the record being written (the new clip's id varies, so it is left out). */
function sweepCalls(): string[] {
  const end = dev.calls.indexOf("clips.put");
  return dev.calls.slice(0, end < 0 ? undefined : end);
}

beforeEach(() => {
  dev.calls.length = 0;
  dev.clips.clear();
  dev.dirs.length = 0;
  dev.newest = undefined;
  dev.features.ai_plan = false;
  dev.features.high_res = false;
  dev.features.finished_look = false;
  dev.route = undefined;
  dev.controller = new AbortController();
  // Back to an empty idle clip, whatever the test before left (the machine has no reset from idle).
  useClipStore.setState((state) => {
    const next = { ...state, status: "idle" as const };
    delete next.clipId;
    delete next.short;
    delete next.failure;
    return next;
  }, true);
});

describe("step 4's sweep (D-581, path 1)", () => {
  it("with no short on the device, removes exactly what it removes today, in the same order", async () => {
    dev.clips.set("clip-before", { clipId: "clip-before" });
    await importClip(file, "user");
    expect(sweepCalls()).toEqual(["clips.all", ...TODAY_SWEEP]);
    // Nothing of the long path is opened, and no folder is listed.
    expect(dev.calls.filter((c) => c.startsWith("sources.") || c.startsWith("shorts.") || c.startsWith("opfs.list"))).toEqual([]);
    expect(dev.calls.at(-1)).toBe("run");
  });

  it("with no short and ai_plan on, today's sweep with the plans cleared", async () => {
    dev.features.ai_plan = true;
    await importClip(file, "user");
    expect(sweepCalls()).toEqual(["clips.all", ...TODAY_SWEEP, "plans.clear"]);
  });

  it("keeps the current source's shorts, folders and rows, and removes every other clip one by one", async () => {
    aDeviceWithShorts();
    await importClip(file, "user");
    expect(sweepCalls()).toEqual([
      "clips.all",
      "sources.newest",
      "opfs.list clips",
      "opfs.remove clips/short-old",
      "opfs.remove clips/clip-before",
      "opfs.remove clips/leftover",
      "clips.keepOnly short-a,short-b",
      "transcripts.keepOnly short-a,short-b",
      "edits.keepOnly short-a,short-b",
      "plans.keepOnly short-a,short-b",
      "renderCache.clear",
    ]);
    expect(dev.calls).not.toContain("opfs.remove clips");
    expect(dev.calls.filter((c) => c.endsWith(".clear") && c !== "renderCache.clear")).toEqual([]);
  });

  it("whatever the flag: a short made while director was on survives with every flag off", async () => {
    aDeviceWithShorts();
    for (const name of Object.keys(dev.features) as (keyof typeof dev.features)[]) {
      dev.features[name] = false;
    }
    await importClip(file, "user");
    expect(sweepCalls()).toContain("clips.keepOnly short-a,short-b");
    dev.features.cloud_transcribe = true;
    dev.features.long_video = true;
  });

  it("shorts of a source that is no longer the current one go as any clip does (today's sweep)", async () => {
    dev.newest = { sourceId: "s-new", createdAt: 1 };
    dev.clips.set("short-old", { clipId: "short-old", short: { sourceKey: "s-old" } });
    await importClip(file, "user");
    expect(sweepCalls()).toEqual(["clips.all", "sources.newest", ...TODAY_SWEEP]);
  });
});

describe("Start over (D-581, path 2)", () => {
  it("on a clip: its session closed and its folder removed, as today", async () => {
    useClipStore.setState({ status: "ready", clipId: "clip-1" as never });
    await dismissClip();
    expect(dev.calls).toEqual(["render.previewPause", "render.closeSession", "opfs.remove clips/clip-1"]);
    expect(useClipStore.getState().status).toBe("idle");
  });

  it("on a short: its session closed, its folder kept", async () => {
    useClipStore.setState({ status: "ready", clipId: "short-a" as never, short: true });
    await dismissClip();
    expect(dev.calls).toEqual(["render.previewPause", "render.closeSession"]);
    expect(useClipStore.getState().status).toBe("idle");
  });

  it("on a failed short before its session: nothing removed", async () => {
    useClipStore.setState({ status: "failed", clipId: "short-a" as never, short: true, failure: { code: "E_INTERNAL", stage: "import", retryable: false } });
    await dismissClip();
    expect(dev.calls).toEqual([]);
  });
});

describe("a cancelled import (D-581, path 3)", () => {
  it("with no short on the device: its folder, then every record, as today", async () => {
    dev.controller.abort();
    await importClip(file, "user");
    const after = dev.calls.slice(dev.calls.indexOf("renderCache.clear") + 1);
    expect(after).toEqual([expect.stringMatching(/^opfs\.remove clips\/.+/), "clips.all", "clips.clear"]);
    expect(useClipStore.getState().status).toBe("idle");
  });

  it("with shorts: only its own folder and record go; the shorts' records stay", async () => {
    aDeviceWithShorts();
    dev.controller.abort();
    await importClip(file, "user");
    const after = dev.calls.slice(dev.calls.indexOf("renderCache.clear") + 1);
    expect(after).toHaveLength(3);
    const own = /^opfs\.remove clips\/(.+)$/.exec(after[0] ?? "")?.[1];
    expect(own).toBeDefined();
    expect(after.slice(1)).toEqual(["clips.all", `clips.remove ${String(own)}`]);
    expect([...dev.clips.keys()]).toEqual(["short-a", "short-b", "short-old", "clip-before"]);
    expect(dev.calls).not.toContain("clips.clear");
  });
});

describe("V6.6b (QT30): an AV1 or VP9 clip converted while it imports", () => {
  const ACCEPTED = { ok: { duration: 20_000, orientation: "portrait" } as unknown as ClipInfo };

  it("without the finished look: today's route call, with today's fields and no options", async () => {
    dev.features.high_res = true;
    const seen: unknown[] = [];
    dev.route = (params, o) => {
      seen.push(params, o);
      return Promise.resolve(ACCEPTED);
    };
    await importClip(file, "user");
    expect(Object.keys(seen[0] as object)).toEqual(["clipId", "file", "flags", "accept"]);
    expect(seen[1]).toBeUndefined();
    expect(dev.calls).toContain("media.importAndRoute");
    expect(dev.calls).not.toContain("media.importConvertAndRoute");
  });

  it("with it: the converting call, its frames shown while importing, and gone once the import goes on", async () => {
    dev.features.high_res = true;
    dev.features.finished_look = true;
    const shown: unknown[] = [];
    dev.route = (params, o) => {
      expect(Object.keys(params)).toEqual(["clipId", "file", "flags", "accept"]);
      o?.onProgress?.({ type: "progress", jobId: 1, stage: "import", done: 1, total: 4 });
      shown.push(useClipStore.getState().converting);
      o?.onProgress?.({ type: "progress", jobId: 1, stage: "import", convert: true, done: 30, total: 120 });
      shown.push(useClipStore.getState().converting);
      return Promise.resolve(ACCEPTED);
    };
    await importClip(file, "user");
    expect(dev.calls).toContain("media.importConvertAndRoute");
    expect(shown).toEqual([undefined, expect.objectContaining({ done: 30, total: 120 })]);
    expect(useClipStore.getState().converting).toBeUndefined();
  });

  it("a clip the browser cannot convert is refused with its codec, and the progress is gone", async () => {
    dev.features.high_res = true;
    dev.features.finished_look = true;
    dev.route = (_params, o) => {
      o?.onProgress?.({ type: "progress", jobId: 1, stage: "import", convert: true, done: 0, total: 120 });
      return Promise.resolve({ rejected: "REJECT_VIDEO_CODEC", unconvertible: "vp9" });
    };
    await importClip(file, "user");
    const state = useClipStore.getState();
    expect(state.status).toBe("rejected");
    expect(state.reject).toBe("REJECT_VIDEO_CODEC");
    expect(state.unconvertible).toBe("vp9");
    expect(state.converting).toBeUndefined();
  });
});
