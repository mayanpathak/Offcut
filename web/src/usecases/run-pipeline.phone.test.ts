// App (docs/app P472, D-1031): on a phone captions come from the cloud or not at all. The speech model's loader is stood
// for by a function that must never be called; a computer's run is `run-pipeline.test.ts`', unchanged.
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { ClipInfo } from "../gen/domain";
import * as clipStore from "../state/clip-store";
import { useAuthStore } from "../state/auth-store";
import { useCloudStore } from "../state/cloud-store";
import { useModelStore } from "../state/model-store";
import { PHONE_OFF, setPhoneState } from "../state/phone-store";

const m = vi.hoisted(() => ({ calls: [] as string[], loader: vi.fn(), cloud: vi.fn(), chain: undefined as Promise<unknown> | undefined, events: [] as { name: string; props?: unknown }[] }));
vi.mock("../config/features", () => ({ FEATURES: { cloud_transcribe: true } }));
vi.mock("../analytics/client", () => ({ track: (event: { name: string }) => m.events.push(event) }));
vi.mock("../models/model-manager", () => ({ ensureReady: m.loader, cacheInfo: m.loader, ModelFailure: class extends Error {} }));
vi.mock("./transcribe-cloud", () => ({ transcribeInCloud: m.cloud }));
vi.mock("../workers/pool", async () => {
  const rpc = await vi.importActual<typeof import("../workers/rpc")>("../workers/rpc");
  const call = (name: string, answer: () => unknown = () => undefined) => () => { m.calls.push(name); return Promise.resolve(answer()); };
  return {
    WorkerCallError: rpc.WorkerCallError,
    whenFree: <T>(run: () => Promise<T>) => run(),
    whenReleased: <T>(run: () => Promise<T>) => run(),
    pool: {
      media: { extractAudio: call("extractAudio", () => ({ pcm16: new Float32Array(16), pcm48: new Float32Array(48) })) },
      asr: { load: m.loader, transcribe: m.loader, unload: call("unload") },
      audio: { runChain: call("runChain", () => m.chain), notify: (name: string) => m.calls.push(name) },
      render: { onCrash: () => undefined, closeSession: call("closeSession") },
      cancel: () => Promise.resolve("idle"),
      restartWorker: () => undefined,
    },
  };
});

const { runPipeline } = await import("./run-pipeline");
const { cancelJob } = await import("./cancel-job");
const CLIP = "clip" as unknown as NonNullable<clipStore.ClipState["clipId"]>;
const clip = () => clipStore.useClipStore.getState();

const release = vi.fn(() => Promise.resolve());
const request = vi.fn(() => Promise.resolve({ released: false, release, addEventListener: () => undefined }));

beforeEach(() => {
  vi.clearAllMocks();
  m.calls.length = 0;
  m.events.length = 0;
  m.chain = undefined;
  setPhoneState({ phone: true, inApp: true });
  vi.stubGlobal("navigator", { wakeLock: { request } });
  vi.stubGlobal("document", { visibilityState: "visible", addEventListener: () => undefined, removeEventListener: () => undefined });
  useModelStore.setState({ status: "ready" });
  useAuthStore.setState({ status: "signed_in" });
  useCloudStore.setState({ availability: "available", choice: "cloud" });
  clipStore.useClipStore.setState({ ...clipStore.useClipStore.getInitialState(), status: "accepted", clipId: CLIP, clipInfo: { duration: 20_000 } as unknown as ClipInfo }, true);
  return () => { setPhoneState(PHONE_OFF); vi.unstubAllGlobals(); };
});

it.each([
  ["signed out", () => { useAuthStore.setState({ status: "anonymous" }); }],
  ["the service said no", () => { useCloudStore.setState({ availability: "unavailable" }); }],
  ["'On this device', chosen in Chrome before", () => { useCloudStore.setState({ choice: "device" }); }],
])("%s: the clip ends before anything has started, and can be tried again", async (_, set) => {
  set();
  await runPipeline(CLIP);
  expect(clip()).toMatchObject({ status: "failed", failure: { code: "E_MODEL_DOWNLOAD", stage: "asr", retryable: true } });
  expect(m.calls).toEqual([]);
  expect(m.loader).not.toHaveBeenCalled();
  // Told once, and not as a fault of the code.
  expect(m.events.filter((event) => event.name === "client_error")).toHaveLength(1);
});

it.each([["failed", "E_MODEL_DOWNLOAD"], ["offline", "E_MODEL_DOWNLOAD"], ["timeout", "E_MODEL_DOWNLOAD"], ["unavailable", "E_MODEL_DOWNLOAD"], ["limited", "E_API_RATE_LIMITED"]])("the cloud answers '%s': the clip ends once the voice has settled, the model is never touched", async (fallback, code) => {
  let settled = (): void => undefined;
  m.chain = new Promise((resolve) => { settled = () => { resolve({ loudness: -14 }); }; });
  m.cloud.mockResolvedValue({ fallback });
  const run = runPipeline(CLIP);
  await vi.waitFor(() => { expect(m.cloud).toHaveBeenCalled(); });
  await new Promise((r) => setTimeout(r, 5));
  expect(clip().status).toBe("processing");
  settled();
  await run;
  expect(clip()).toMatchObject({ status: "failed", failure: { code, stage: "asr", retryable: true } });
  expect(clip().asrFallback).toBeUndefined();
  expect(m.loader).not.toHaveBeenCalled();
  // The audio is let go of.
  expect(m.calls.at(-1)).toBe("release");
});

it("tried again after a failure, with the service back, it asks the cloud again", async () => {
  m.cloud.mockResolvedValueOnce({ fallback: "failed" }).mockResolvedValueOnce({ rejected: "NoSpeech" });
  await runPipeline(CLIP);
  await runPipeline(CLIP);
  expect(m.cloud).toHaveBeenCalledTimes(2);
  expect(clip()).toMatchObject({ status: "rejected", reject: "REJECT_NO_SPEECH" });
  expect(m.loader).not.toHaveBeenCalled();
});

// App (P473, D-1000, D-1038): the phone stays awake while a clip is prepared, and only then; a computer is never asked.
describe("the screen stays awake", () => {
  it.each([
    ["a run that ends", () => { m.cloud.mockResolvedValue({ rejected: "NoSpeech" }); }, "rejected"],
    ["a run that fails", () => { m.cloud.mockResolvedValue({ fallback: "failed" }); }, "failed"],
    ["Cancel", () => { m.cloud.mockImplementation(() => { void cancelJob("pipeline"); return Promise.reject(new Error("stopped")); }); }, "accepted"],
  ])("%s: taken while it works, let go of after", async (_, arrange, status) => {
    arrange();
    const run = runPipeline(CLIP);
    expect(request).toHaveBeenCalledExactlyOnceWith("screen");
    expect(release).not.toHaveBeenCalled();
    await run;
    expect(clip().status).toBe(status);
    expect(release).toHaveBeenCalledOnce();
  });

  it("a fault of the code still lets go of it", async () => {
    m.cloud.mockRejectedValue(new TypeError("a fault"));
    await expect(runPipeline(CLIP)).rejects.toThrow("a fault");
    expect(release).toHaveBeenCalledOnce();
  });

  it("a computer is never asked", async () => {
    setPhoneState(PHONE_OFF);
    m.cloud.mockResolvedValue({ rejected: "NoSpeech" });
    await runPipeline(CLIP);
    expect(request).not.toHaveBeenCalled();
  });
});
