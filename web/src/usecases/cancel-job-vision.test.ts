// V6.5 (v6.5implementation D-641, DECLARED CHANGE; P278): a cancel of the
// pipeline's scope stops the vision worker too, in a build that has one; in a
// build without `vision` the workers asked are the four of before.

import { beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({ flags: { vision: false }, cancelled: [] as string[] }));

vi.mock("../config/features", () => ({ FEATURES: m.flags }));
vi.mock("../analytics/client", () => ({ track: () => undefined }));
vi.mock("../workers/pool", () => ({
  pool: {
    cancel: (kind: string) => {
      m.cancelled.push(kind);
      return Promise.resolve("idle");
    },
  },
}));

/** A fresh `cancel-job.ts` (its list of workers is made when it loads) with the stores it reads. */
async function cancelAPipelineRun(): Promise<void> {
  vi.resetModules();
  const clipStore = await import("../state/clip-store");
  const { cancelJob } = await import("./cancel-job");
  clipStore.begin("clip-1" as never, "user");
  clipStore.accepted({ duration: 1_000 } as never);
  clipStore.processing("detect_scene", false);
  const done = cancelJob("pipeline");
  // The run sees its signal and ends as cancelled.
  clipStore.cancelledRun();
  await done;
}

beforeEach(() => {
  m.cancelled.length = 0;
});

describe("cancelJob(\"pipeline\") and the vision worker", () => {
  it("without `vision`, asks the four workers of before", async () => {
    m.flags.vision = false;
    await cancelAPipelineRun();
    expect(m.cancelled).toEqual(["media", "asr", "audio", "render"]);
  });

  it("with `vision`, asks the vision worker too, and only for the pipeline's scope", async () => {
    m.flags.vision = true;
    await cancelAPipelineRun();
    expect(m.cancelled).toEqual(["media", "asr", "audio", "render", "vision"]);
  });
});
