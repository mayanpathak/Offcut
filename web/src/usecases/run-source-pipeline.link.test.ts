// @vitest-environment jsdom
// The pipeline's one call for a link's captions (docs/link P378): before the windows are transcribed, and whatever
// becomes of it, today's transcription runs after it. With the flag off it is not made: `run-source-pipeline.test.ts`.

import { beforeEach, expect, it, vi } from "vitest";

import type { Transcript } from "../gen/domain";
import type { SourceRecord } from "../persistence/schema";

const world = vi.hoisted(() => ({ calls: [] as string[], prefill: () => Promise.resolve("used") }));
vi.mock("../config/features", async (actual) => {
  const real = await actual<typeof import("../config/features")>();
  return { ...real, FEATURES: { ...real.FEATURES, link_source: true } };
});
vi.mock("./captions-windows", () => ({
  prefillFromCaptions: () => {
    world.calls.push("prefill");
    return world.prefill();
  },
}));
vi.mock("./transcribe-source", () => ({
  windowCount: () => 9,
  transcribeSourceWindows: () => {
    world.calls.push("transcribe");
    return Promise.resolve({ done: true, transcript: { words: [] } as unknown as Transcript });
  },
}));
vi.mock("../persistence/sources-repo", () => ({ update: () => Promise.resolve(undefined), removeSource: () => Promise.resolve(void world.calls.push("removed")) }));
vi.mock("../persistence/shorts-repo", () => ({ removeBySource: () => Promise.resolve(), listBySource: () => Promise.resolve([]) }));
vi.mock("../platform/wake-lock", () => ({ holdAwake: () => ({ release: () => undefined }), showProgressInTitle: () => undefined }));
vi.mock("../analytics/client", () => ({ track: () => undefined }));
vi.mock("../workers/pool", () => ({ pool: { cancel: () => Promise.resolve("cancelled") }, WorkerCallError: class extends Error {} }));
const { cancelSource, runSourcePipeline } = await import("./run-source-pipeline");
const { useSourceStore } = await import("../state/source-store");

const RECORD = { sourceId: "s1", sourceInfo: { duration: 720_000 }, stage: "transcribing", levelP95: -21, windowsDone: 0, windowsTotal: 9 } as unknown as SourceRecord;
const status = (): string => useSourceStore.getState().status;

beforeEach(() => {
  world.calls.length = 0;
  useSourceStore.setState({ status: "transcribing", sourceId: RECORD.sourceId, paused: null, failure: null, progress: null });
});

it("asks the captions first, then transcribes what is missing", async () => {
  world.prefill = () => Promise.resolve("used");
  await runSourcePipeline(RECORD, undefined);
  expect([world.calls, status()]).toEqual([["prefill", "transcribe"], "transcribed"]);
});

it("a fault in it is today's path", async () => {
  world.prefill = () => Promise.reject(new Error("a fault"));
  await runSourcePipeline(RECORD, undefined);
  expect([world.calls, status()]).toEqual([["prefill", "transcribe"], "transcribed"]);
});

it("a job cancelled during it ends there, and leaves the page as a cancel does", async () => {
  world.prefill = async () => {
    await cancelSource();
    return "none";
  };
  await runSourcePipeline(RECORD, undefined);
  expect([world.calls, status(), useSourceStore.getState().progress]).toEqual([["prefill", "removed"], "cancelled", null]);
});
