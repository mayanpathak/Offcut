// @vitest-environment jsdom
// V6.9 P429 (D-917): a video that does not fit in the month's hours ends as the
// failure `AUDIO_QUOTA`, not as a pause, whose "Continue" would be refused
// again. A file of its own, with its own fake.

import { describe, expect, it, vi } from "vitest";

import type { SourceInfo } from "../gen/domain";
import type { SourceId, SourceRecord } from "../persistence/schema";

vi.mock("../workers/pool", () => ({ pool: {}, WorkerCallError: class extends Error {} }));
vi.mock("../persistence/sources-repo", () => ({
  update: (_id: string, change: Record<string, unknown>) => Promise.resolve(change),
}));
vi.mock("./transcribe-source", () => ({
  windowCount: () => 9,
  transcribeSourceWindows: () => Promise.resolve({ paused: "audio_quota" }),
}));
vi.mock("../platform/wake-lock", () => ({
  holdAwake: () => ({ release: () => undefined }),
  showProgressInTitle: () => undefined,
}));
vi.mock("../analytics/client", () => ({ track: () => undefined }));

const { runSourcePipeline } = await import("./run-source-pipeline");
const { useSourceStore } = await import("../state/source-store");

const RECORD: SourceRecord = {
  sourceId: "s1" as SourceId,
  createdAt: 1,
  lastOpenedAt: 1,
  sourceInfo: { duration: 720_000 } as SourceInfo,
  sourceBytes: 8 as SourceRecord["sourceBytes"],
  sourceHashPrefix: "h",
  stage: "transcribing",
  pcm16Seconds: 720,
  levelP95: -21,
  windowsDone: 0,
  windowsTotal: 9,
};

describe("run-source-pipeline, the month's hours of video (V6.9)", () => {
  it("fails the source with AUDIO_QUOTA and pauses nothing", async () => {
    useSourceStore.setState({ status: "transcribing", sourceId: "s1" as SourceId, paused: null, failure: null });
    await runSourcePipeline(RECORD, undefined);
    const state = useSourceStore.getState();
    expect(state.status).toBe("failed");
    expect(state.failure).toEqual({ code: "AUDIO_QUOTA" });
    expect(state.paused).toBeNull();
  });
});
