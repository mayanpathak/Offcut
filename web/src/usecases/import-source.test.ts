// A long video dropped (v6.1implementation §9.3, §11.3): each step's outcome,
// the gates in order, the hand-over of a short file, the sweep before a new
// source, and the blockers both ways (D-416).

import { beforeEach, describe, expect, it, vi } from "vitest";

import type { SourceInfo } from "../gen/domain";

type Fake = { routed: unknown; free: number | null; cloud: "available" | "unavailable"; calls: string[] };
const fake: Fake = vi.hoisted((): Fake => ({ routed: undefined, free: 100e9, cloud: "available", calls: [] }));

// V6.6b (QT31): which route each drop asked for.
const routes = vi.hoisted(() => [] as string[]);
vi.mock("../config/features", () => ({ FEATURES: { cloud_transcribe: true, long_video: true, high_res: false } }));
vi.mock("../workers/pool", () => ({
  pool: {
    media: {
      routeFile: () => {
        routes.push("routeFile");
        return Promise.resolve(fake.routed);
      },
      // V6.6b (QT31): the route with the finished look.
      routeConvertFile: () => {
        routes.push("routeConvertFile");
        return Promise.resolve(fake.routed);
      },
    },
  },
  WorkerCallError: class extends Error {},
}));
vi.mock("../persistence/clips-repo", () => ({ hashPrefix: () => Promise.resolve("hash") }));
vi.mock("../persistence/opfs", () => ({ freeBytes: () => Promise.resolve(fake.free) }));
vi.mock("../persistence/sources-repo", () => ({
  removeAll: () => {
    fake.calls.push("removeAll");
    return Promise.resolve();
  },
  put: () => {
    fake.calls.push("put");
    return Promise.resolve();
  },
}));
vi.mock("../state/cloud-store", () => ({ settledAvailability: () => Promise.resolve(fake.cloud) }));
vi.mock("./run-source-pipeline", () => ({
  runSourcePipeline: () => {
    fake.calls.push("run");
    return Promise.resolve();
  },
}));

// V6.4 (P266, D-591, D-592): what a drop sends, and the gate's line on the month's long video.
type P266 = { events: { name: string; props?: Record<string, unknown> }[]; asked: { hash: string; duration: number; switchOn: boolean }[]; line: unknown };
const p266: P266 = vi.hoisted((): P266 => ({ events: [], asked: [], line: null }));
vi.mock("../analytics/client", () => ({ track: (event: { name: string; props?: Record<string, unknown> }) => p266.events.push(event) }));
vi.mock("./request-shorts", () => ({
  gateAllowance: (hash: string, duration: number, switchOn: boolean) => {
    p266.asked.push({ hash, duration, switchOn });
    return Promise.resolve(p266.line);
  },
}));
const { dropSource, recheckGate, startSource, takeHandOff, neededBytes } = await import("./import-source");
const { useSourceStore } = await import("../state/source-store");
const { useAuthStore } = await import("../state/auth-store");
const { useCapabilityStore } = await import("../state/capability-store");
const { useClipStore } = await import("../state/clip-store");
const { forImport, forSource } = await import("../state/blockers");

const INFO = { duration: 720_000 } as SourceInfo;
const file = new File([new Uint8Array(8)], "never-read.mp4");

function signedIn(yes: boolean): void {
  useAuthStore.setState({ status: yes ? "signed_in" : "anonymous" });
}

describe("import-source", () => {
  beforeEach(() => {
    fake.routed = { long: INFO };
    fake.free = 100e9;
    fake.cloud = "available";
    fake.calls.length = 0;
    useSourceStore.setState({ status: "idle" });
    useSourceStore.getState().clear();
    useCapabilityStore.setState({ status: "supported" });
    useClipStore.setState({ status: "idle" });
    signedIn(true);
  });

  it("gates a signed-out person first, and writes nothing", async () => {
    signedIn(false);
    expect(await dropSource(file)).toBe("gated");
    expect(useSourceStore.getState().status).toBe("gated");
    expect(useSourceStore.getState().gate).toEqual({ reason: "signed_out" });
    expect(fake.calls).toEqual([]);
  });

  it("gates on the cloud being off, then on the disk, then is ready", async () => {
    fake.cloud = "unavailable";
    await dropSource(file);
    expect(useSourceStore.getState().gate?.reason).toBe("unavailable");
    fake.cloud = "available";
    fake.free = 1e9;
    await recheckGate();
    expect(useSourceStore.getState().gate).toEqual({ reason: "storage_low", neededBytes: neededBytes(INFO.duration) });
    fake.free = null;
    await recheckGate();
    expect(useSourceStore.getState().gate?.reason).toBe("ready");
  });

  it("starts on Start: the previous source swept, the record made, the job run", async () => {
    await dropSource(file);
    await startSource();
    expect(fake.calls).toEqual(["removeAll", "put", "run"]);
    const state = useSourceStore.getState();
    expect(state.status).toBe("extracting_audio");
    expect(state.sourceId).not.toBeNull();
    expect(state.gate).toBeNull();
  });

  it("hands a short file to the clip page, once", async () => {
    fake.routed = { clip: {} };
    expect(await dropSource(file)).toBe("handed_over");
    expect(useSourceStore.getState().status).toBe("idle");
    expect(takeHandOff("long")).toBeUndefined();
    expect(takeHandOff("clip")).toBe(file);
    expect(takeHandOff("clip")).toBeUndefined();
  });

  it("shows a refusal, and a file that cannot be read as a failure", async () => {
    fake.routed = { rejected: "REJECT_HDR" };
    expect(await dropSource(file)).toBe("rejected");
    expect(useSourceStore.getState().rejected).toBe("REJECT_HDR");
    useSourceStore.getState().clear();
    fake.routed = { failed: "E_SOURCE_READ", detail: "Read" };
    expect(await dropSource(file)).toBe("failed");
    expect(useSourceStore.getState().failure?.code).toBe("E_SOURCE_READ");
  });

  it("is blocked by a busy clip, and a working source blocks a clip (D-416)", async () => {
    useClipStore.setState({ status: "processing" });
    expect(forSource()).toBe("B_PIPELINE_BUSY");
    expect(await dropSource(file)).toBe("blocked");
    useClipStore.setState({ status: "idle" });
    for (const status of ["probing", "extracting_audio", "transcribing"] as const) {
      useSourceStore.setState({ status });
      expect(forImport()).toBe("B_PIPELINE_BUSY");
    }
    for (const status of ["paused", "awaiting_file", "transcribed", "idle"] as const) {
      useSourceStore.setState({ status });
      expect(forImport()).toBeNull();
    }
  });
});

describe("import-source, V6.4 (P266)", () => {
  const LONG = { duration: 1_500_000, display_width: 1920, display_height: 1080, video_codec: "h264", video_codec_string: "avc1.640028" } as unknown as SourceInfo;
  const flags = async () => (await import("../config/features")).FEATURES as Record<string, boolean>;

  beforeEach(async () => {
    fake.routed = { long: LONG };
    fake.free = 100e9;
    fake.cloud = "available";
    fake.calls.length = 0;
    p266.events.length = 0;
    p266.asked.length = 0;
    p266.line = { kind: "free", left: 1 };
    (await flags()).director = true;
    useSourceStore.setState({ status: "idle" });
    useSourceStore.getState().clear();
    useCapabilityStore.setState({ status: "supported" });
    useClipStore.setState({ status: "idle" });
    signedIn(true);
  });

  it("a long video routed: long_source_accepted at the drop, in buckets, never its name or codec string (B7 Q8)", async () => {
    await dropSource(file);
    expect(p266.events).toEqual([{ name: "long_source_accepted", props: { duration_bucket: "lt30m", resolution_bucket: "p1080", codec: "h264" } }]);
    expect(JSON.stringify(p266.events)).not.toContain("never-read");
    expect(JSON.stringify(p266.events)).not.toContain("avc1");
  });

  it("a short file handed over, a refusal or a failure: nothing sent", async () => {
    fake.routed = { clip: {} };
    await dropSource(file);
    fake.routed = { rejected: "REJECT_HDR" };
    await dropSource(file);
    expect(p266.events).toEqual([]);
  });

  it("the line is read once the gate is ready, with the source's hash and length, and shown; Start clears it (B7 Q2)", async () => {
    await dropSource(file);
    await Promise.resolve();
    expect(p266.asked).toEqual([{ hash: "hash", duration: 1_500_000, switchOn: true }]);
    expect(useSourceStore.getState().allowance).toEqual({ kind: "free", left: 1 });
    await startSource();
    expect(useSourceStore.getState().allowance).toBeNull();
  });

  it("not read before the gate is ready; read after a sign-in makes it ready", async () => {
    signedIn(false);
    await dropSource(file);
    expect(p266.asked).toEqual([]);
    signedIn(true);
    await recheckGate();
    await Promise.resolve();
    expect(p266.asked).toHaveLength(1);
  });

  it("without director: no read and no line, as V6.1", async () => {
    (await flags()).director = false;
    await dropSource(file);
    await Promise.resolve();
    expect(p266.asked).toEqual([]);
    expect(useSourceStore.getState().allowance).toBeNull();
  });

  it("none left: Start (Pick shorts without AI) still starts the job (F-12 A)", async () => {
    p266.line = { kind: "none" };
    await dropSource(file);
    await Promise.resolve();
    expect(useSourceStore.getState().allowance).toEqual({ kind: "none" });
    await startSource();
    expect(fake.calls).toEqual(["removeAll", "put", "run"]);
    (await flags()).director = false;
  });
});

describe("import-source, V6.6b (QT31)", () => {
  const AV1 = { duration: 1_076_000, display_width: 1280, display_height: 720, video_codec: "av1", video_codec_string: "avc1.640028" } as unknown as SourceInfo;
  const flags = async () => (await import("../config/features")).FEATURES as Record<string, boolean>;

  beforeEach(() => {
    fake.routed = { long: AV1 };
    routes.length = 0;
    useSourceStore.setState({ status: "idle" });
    useSourceStore.getState().clear();
    useCapabilityStore.setState({ status: "supported" });
    useClipStore.setState({ status: "idle" });
  });

  it("with the finished look, the drop is routed for conversion; without it, as today", async () => {
    (await flags()).finished_look = true;
    await dropSource(file);
    expect(routes[0]).toBe("routeConvertFile");
    expect(routes).not.toContain("routeFile");
    routes.length = 0;
    useSourceStore.getState().clear();
    useSourceStore.setState({ status: "idle" });
    (await flags()).finished_look = false;
    await dropSource(file);
    expect(routes[0]).toBe("routeFile");
    expect(routes).not.toContain("routeConvertFile");
  });
});
