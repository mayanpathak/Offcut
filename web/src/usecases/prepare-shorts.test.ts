// V6.4 (D-584, D-598, F-5 A, P260): the queue that prepares the shorts, with
// `prepareCopied` faked: list order, one at a time, each a background run,
// the session closed and the audio let go of between two shorts; a failure
// in the third leaves the others ready; a pause waits for the short being
// prepared; a reload resumes from the first not ready; Try again.

import { beforeEach, describe, expect, it, vi } from "vitest";

import type { ErrorCode } from "../gen/domain";
import type { SourceId } from "../persistence/schema";
import * as clipStore from "../state/clip-store";
import { type ListedShort, useShortsStore } from "../state/shorts-store";

const m = vi.hoisted(() => ({
  calls: [] as string[],
  /** The outcome of each short's preparation, by clip id (default: ready). */
  outcomes: new Map<string, { kind: string; code?: ErrorCode }>(),
  /** Called while a short is being prepared, before it ends (to pause mid-queue). */
  during: undefined as ((clipId: string) => void) | undefined,
  updates: [] as { shortId: number; change: Record<string, unknown> }[],
}));

vi.mock("./prepare-short", () => ({
  prepareCopied: async (clipId: string, o: { background?: boolean }) => {
    m.calls.push(`prepareCopied:${clipId}:${o.background === true ? "background" : "clip"}`);
    m.during?.(clipId);
    await Promise.resolve();
    const outcome = m.outcomes.get(clipId) ?? { kind: "ready" };
    // As the clip pipeline leaves the clip store.
    if (outcome.kind === "ready") {
      clipStore.accepted({ duration: 1 } as never);
      clipStore.processing("probe_audio", false);
      clipStore.ready({ transcript: {}, prosody: {}, events: [], timeMap: {}, prog48: new Float32Array(1) } as never);
    } else {
      clipStore.failed({ code: outcome.code ?? "E_INTERNAL", stage: "audio_chain", retryable: true });
    }
    return outcome;
  },
}));
vi.mock("../workers/pool", () => ({
  pool: {
    render: {
      closeSession: () => {
        m.calls.push("render.closeSession");
        return Promise.resolve();
      },
    },
    audio: { notify: (name: string) => m.calls.push(`audio.notify:${name}`) },
  },
}));
vi.mock("../persistence/shorts-repo", () => ({
  updateState: (_id: string, shortId: number, change: Record<string, unknown>) => {
    m.updates.push({ shortId, change });
    return Promise.resolve(undefined);
  },
}));

const { allowShorts, nextToPrepare, pauseShorts, prepareShorts, retryShort } = await import("./prepare-shorts");

const SOURCE = "s1" as SourceId;
const row = (shortId: number, state: ListedShort["state"]): ListedShort =>
  ({ sourceId: SOURCE, shortId, clipId: `clip-${String(shortId)}`, state, kept: false, deleted: false, spec: {} }) as unknown as ListedShort;
const states = () => useShortsStore.getState().rows.map((r) => r.state);
const signal = () => new AbortController().signal;

beforeEach(() => {
  m.calls.length = 0;
  m.outcomes.clear();
  m.during = undefined;
  m.updates.length = 0;
  allowShorts();
  clipStore.useClipStore.setState(clipStore.useClipStore.getInitialState(), true);
  useShortsStore.getState().clear();
});

describe("prepareShorts (D-584)", () => {
  it("prepares in list order, one at a time, each in the background, letting go of the session and the audio between two", async () => {
    useShortsStore.getState().setRows(SOURCE, [row(1, "copied"), row(0, "copied"), row(2, "copied")]);
    expect(await prepareShorts(SOURCE, signal())).toBe("done");
    expect(m.calls).toEqual([
      "prepareCopied:clip-0:background",
      "render.closeSession",
      "audio.notify:release",
      "prepareCopied:clip-1:background",
      "render.closeSession",
      "audio.notify:release",
      "prepareCopied:clip-2:background",
      "render.closeSession",
      "audio.notify:release",
    ]);
    expect(states()).toEqual(["ready", "ready", "ready"]);
    // Each row went "preparing", then "ready".
    expect(m.updates.filter((u) => u.shortId === 0).map((u) => u.change.state)).toEqual(["preparing", "ready"]);
    expect(useShortsStore.getState().queue).toBe("done");
    // Nothing of a short is held afterwards: the clip store is empty.
    expect(clipStore.useClipStore.getState().status).toBe("idle");
  });

  it("a failure in the third short leaves the others ready, and the failure on its card", async () => {
    useShortsStore.getState().setRows(SOURCE, [row(0, "copied"), row(1, "copied"), row(2, "copied"), row(3, "copied")]);
    m.outcomes.set("clip-2", { kind: "failed", code: "E_DSP" });
    expect(await prepareShorts(SOURCE, signal())).toBe("done");
    expect(states()).toEqual(["ready", "ready", "failed", "ready"]);
    expect(useShortsStore.getState().rows[2]?.failure).toBe("E_DSP");
  });

  it("F-5 A: a pause asked mid-queue waits for the short being prepared, then stops; Back to all shorts goes on", async () => {
    useShortsStore.getState().setRows(SOURCE, [row(0, "copied"), row(1, "copied"), row(2, "copied")]);
    let paused: Promise<void> | undefined;
    m.during = (clipId) => {
      if (clipId === "clip-1") {
        paused = pauseShorts();
      }
    };
    expect(await prepareShorts(SOURCE, signal())).toBe("paused");
    await paused;
    // The short being prepared finished; the next was not started.
    expect(states()).toEqual(["ready", "ready", "copied"]);
    expect(m.calls.filter((c) => c.startsWith("prepareCopied"))).toHaveLength(2);
    expect(useShortsStore.getState().queue).toBe("paused");
    m.during = undefined;
    allowShorts();
    expect(await prepareShorts(SOURCE, signal())).toBe("done");
    expect(states()).toEqual(["ready", "ready", "ready"]);
  });

  it("pauses while a clip is at work (a short open), and prepares nothing", async () => {
    useShortsStore.getState().setRows(SOURCE, [row(0, "copied")]);
    clipStore.begin(({ clipId: "clip-0" } as unknown as { clipId: NonNullable<clipStore.ClipState["clipId"]> }).clipId, "user");
    expect(await prepareShorts(SOURCE, signal())).toBe("paused");
    expect(m.calls).toEqual([]);
  });

  it("a reload resumes from the first short not ready (one left preparing is prepared again)", async () => {
    useShortsStore.getState().setRows(SOURCE, [row(0, "ready"), row(1, "preparing"), row(2, "copied"), row(3, "failed")]);
    expect(nextToPrepare(useShortsStore.getState().rows)?.shortId).toBe(1);
    expect(await prepareShorts(SOURCE, signal())).toBe("done");
    expect(m.calls.filter((c) => c.startsWith("prepareCopied"))).toEqual(["prepareCopied:clip-1:background", "prepareCopied:clip-2:background"]);
    expect(states()).toEqual(["ready", "ready", "ready", "failed"]);
  });

  it("Try again puts a failed short back, and the next pass prepares it", async () => {
    useShortsStore.getState().setRows(SOURCE, [row(0, "ready"), { ...row(1, "failed"), failure: "E_DSP" }]);
    expect(await retryShort(1)).toBe(true);
    expect(await retryShort(0)).toBe(false);
    expect(useShortsStore.getState().rows[1]?.failure).toBeUndefined();
    expect(await prepareShorts(SOURCE, signal())).toBe("done");
    expect(states()).toEqual(["ready", "ready"]);
  });

  it("a cancel stops it at the next boundary, and the short cancelled under it goes back to copied", async () => {
    useShortsStore.getState().setRows(SOURCE, [row(0, "copied"), row(1, "copied")]);
    const controller = new AbortController();
    m.outcomes.set("clip-0", { kind: "cancelled" });
    m.during = () => controller.abort();
    expect(await prepareShorts(SOURCE, controller.signal)).toBe("stopped");
    expect(m.calls.filter((c) => c.startsWith("prepareCopied"))).toHaveLength(1);
    expect(states()).toEqual(["preparing", "copied"]);
  });

  it("P261: the poster is drawn while the short's session is open, after it is ready; a failed poster leaves it ready without one", async () => {
    useShortsStore.getState().setRows(SOURCE, [row(0, "copied"), row(1, "copied")]);
    const whileOpen = (r: ListedShort) => {
      m.calls.push(`poster:${r.clipId}:${clipStore.useClipStore.getState().status}`);
      return r.shortId === 0 ? Promise.resolve({ posterPath: `sources/s1/thumbs/${String(r.shortId)}.jpg` }) : Promise.reject(new Error("no frame"));
    };
    expect(await prepareShorts(SOURCE, signal(), whileOpen)).toBe("done");
    expect(m.calls.slice(0, 4)).toEqual(["prepareCopied:clip-0:background", "poster:clip-0:ready", "render.closeSession", "audio.notify:release"]);
    expect(useShortsStore.getState().rows.map((r) => [r.state, r.posterPath])).toEqual([
      ["ready", "sources/s1/thumbs/0.jpg"],
      ["ready", undefined],
    ]);
    expect(m.updates.find((u) => u.shortId === 0 && u.change.state === "ready")?.change).toEqual({ state: "ready", posterPath: "sources/s1/thumbs/0.jpg" });
  });
});
