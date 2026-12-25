// @vitest-environment jsdom
// V6.9 P454 (D-957; D-938): "Try again" on a failed short's card while a later batch asks or copies. The queue is
// paused for the batch, so the press must not start it: the short goes back to "copied" and waits; the batch's
// end starts the queue. With no batch, and with `shorts_control` off, the press is today's.

import { beforeEach, describe, expect, it, vi } from "vitest";

import type { SourceId } from "../persistence/schema";

const w = vi.hoisted(() => ({ control: true, calls: [] as string[], failedRow: true }));

vi.mock("../config/features", async (actual) => {
  const real = await actual<typeof import("../config/features")>();
  return {
    ...real,
    FEATURES: Object.defineProperty({ ...real.FEATURES, director: true }, "shorts_control", { get: () => w.control, enumerable: true }),
  };
});
vi.mock("../workers/pool", () => ({ pool: {}, WorkerCallError: class extends Error {} }));
vi.mock("../persistence/sources-repo", () => ({ get: () => Promise.resolve(undefined) }));
vi.mock("../platform/wake-lock", () => ({ holdAwake: () => ({ release: () => undefined }), showProgressInTitle: () => undefined }));
vi.mock("../analytics/client", () => ({ track: () => undefined }));
vi.mock("./frame-existing", () => ({ finishFraming: () => Promise.resolve() }));
vi.mock("./prepare-shorts", () => ({
  allowShorts: () => {
    w.calls.push("the pause is lifted");
  },
  prepareShorts: () => {
    w.calls.push("a pass starts");
    return Promise.resolve("done");
  },
  retryShort: (shortId: number) => {
    w.calls.push(`short ${String(shortId)} back to copied`);
    return Promise.resolve(w.failedRow);
  },
  shortsRunning: () => false,
}));

const { retryShortAt } = await import("./run-source-pipeline");
const { useShortsStore } = await import("../state/shorts-store");
const { useSourceStore } = await import("../state/source-store");

beforeEach(() => {
  w.control = true;
  w.failedRow = true;
  w.calls.length = 0;
  useShortsStore.getState().setLater(false);
  useSourceStore.setState({ status: "shorts_ready", sourceId: "s1" as SourceId });
});

describe("Try again on a card, and a later batch (V6.9 P454)", () => {
  it("while a batch asks or copies: the short waits as copied, and the queue is not started under the batch", async () => {
    useShortsStore.getState().setLater(true);
    await retryShortAt(3);
    expect(w.calls).toEqual(["short 3 back to copied"]);
  });

  it("with no batch the press is today's: the pause is lifted and a pass starts", async () => {
    await retryShortAt(3);
    expect(w.calls).toEqual(["short 3 back to copied", "the pause is lifted", "a pass starts"]);
  });

  it("with shorts_control off the press is today's whatever the store says", async () => {
    w.control = false;
    useShortsStore.getState().setLater(true);
    await retryShortAt(3);
    expect(w.calls).toEqual(["short 3 back to copied", "the pause is lifted", "a pass starts"]);
  });

  it("a short that is not failed starts nothing", async () => {
    w.failedRow = false;
    await retryShortAt(3);
    expect(w.calls).toEqual(["short 3 back to copied"]);
  });
});
