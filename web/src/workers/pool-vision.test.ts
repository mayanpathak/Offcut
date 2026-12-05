// V6.5 (v6.5implementation D-628, DC-25, §2.3): the pool's fifth row. On a
// build without `vision` no vision worker is ever made, nothing is fetched,
// and every call is refused; with it, the worker is made by the first call
// that needs it and ended after `VISION_IDLE_MS` without a job. The four
// other rows have no idle end, as before.

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { JobId } from "../gen/domain";
import type { AppFailure, FaceModel } from "./protocol";

vi.mock("../wasm/load-core", () => ({ preloadCore: () => Promise.resolve() }));
vi.mock("../wasm/load-render", () => ({ preloadRender: () => Promise.resolve() }));

/** A `Worker` the test answers by hand. */
class FakeWorker extends EventTarget {
  static made: FakeWorker[] = [];
  posted: { type: string; jobId: JobId; method?: string }[] = [];
  terminated = false;

  constructor(readonly url: string) {
    super();
    FakeWorker.made.push(this);
  }

  postMessage(m: { type: string; jobId: JobId; method?: string }): void {
    this.posted.push(m);
  }

  answerLast(result: unknown): void {
    const last = this.posted[this.posted.length - 1];
    this.dispatchEvent(new MessageEvent("message", { data: { type: "res", jobId: last?.jobId, ok: true, result } }));
  }

  terminate(): void {
    this.terminated = true;
  }
}

/** What a refused call was rejected with. The pool is loaded anew in each case, so its error class is too: the failure is read, not the class. */
async function failureOf(call: Promise<unknown>): Promise<AppFailure | undefined> {
  const thrown: unknown = await call.then(
    () => undefined,
    (error: unknown) => error,
  );
  return thrown instanceof Error && "failure" in thrown ? (thrown.failure as AppFailure) : undefined;
}

const NO_WORKER: AppFailure = { code: "E_INTERNAL", stage: "preview", retryable: false, detail: "NoWorker" };

const MODEL: FaceModel = { modelId: "face-v1", path: "models/face-v1/x.onnx", bytes: 4, sha256: "00" };
const fetched = vi.fn();

beforeEach(() => {
  FakeWorker.made = [];
  fetched.mockClear();
  vi.resetModules();
  vi.stubGlobal("Worker", FakeWorker);
  vi.stubGlobal("fetch", fetched);
  vi.stubGlobal("OffscreenCanvas", class {});
  vi.stubGlobal("ImageBitmap", class {});
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("the pool on a build without `vision` (the default)", () => {
  it("makes no vision worker, fetches nothing, and refuses every vision call", async () => {
    const { pool } = await import("./pool");
    expect(await failureOf(pool.vision.warm({ model: MODEL }))).toEqual(NO_WORKER);
    expect(await failureOf(pool.vision.detect({ picture: {} as ImageBitmap }))).toEqual(NO_WORKER);
    // The quiet calls do nothing, and there is nothing to cancel or restart.
    pool.vision.notify("devCrash", {});
    pool.vision.onCrash(() => undefined);
    expect(pool.vision.isDead()).toBe(false);
    expect(await pool.cancel("vision")).toBe("idle");
    pool.restartWorker("vision");

    expect(FakeWorker.made).toHaveLength(0);
    expect(fetched).not.toHaveBeenCalled();
  });

  it("a flags object that does not name `vision`, or names it off, is the same", async () => {
    for (const flags of [{}, { vision: false }, { long_video: true, director: true }]) {
      vi.resetModules();
      vi.stubGlobal("__OFFCUT_FEATURES__", flags);
      const { pool } = await import("./pool");
      expect(await failureOf(pool.vision.warm({ model: MODEL }))).toEqual(NO_WORKER);
    }
    expect(FakeWorker.made).toHaveLength(0);
  });

  it("the four workers are made as before, each by its first call, and none is ended for being idle", async () => {
    vi.useFakeTimers();
    const { pool, VISION_IDLE_MS } = await import("./pool");
    void pool.audio.runChain({ pcm48: new Float32Array(0) }).catch(() => undefined);
    expect(FakeWorker.made).toHaveLength(1);
    FakeWorker.made[0]?.answerLast({ out48: new Float32Array(0) });
    await vi.advanceTimersByTimeAsync(VISION_IDLE_MS * 3);
    expect(FakeWorker.made[0]?.terminated).toBe(false);
  });
});

describe("the pool on a build with `vision`", () => {
  beforeEach(() => {
    vi.stubGlobal("__OFFCUT_FEATURES__", { vision: true });
  });

  it("makes the vision worker by the first call that needs it, and no other worker", async () => {
    const { pool } = await import("./pool");
    expect(FakeWorker.made).toHaveLength(0);
    const warming = pool.vision.warm({ model: MODEL });
    expect(FakeWorker.made).toHaveLength(1);
    expect(FakeWorker.made[0]?.posted.map((m) => m.method)).toEqual(["warm"]);
    FakeWorker.made[0]?.answerLast({ ready: true, fetched: false });
    await expect(warming).resolves.toEqual({ ready: true, fetched: false });
    expect(fetched).not.toHaveBeenCalled();
  });

  it("ends the worker after 60 s without a job, and the next call makes a new one", async () => {
    vi.useFakeTimers();
    const { pool, VISION_IDLE_MS } = await import("./pool");
    expect(VISION_IDLE_MS).toBe(60_000);
    const warming = pool.vision.warm({ model: MODEL });
    const first = FakeWorker.made[0];
    first?.answerLast({ ready: true, fetched: false });
    await warming;

    await vi.advanceTimersByTimeAsync(VISION_IDLE_MS - 1);
    expect(first?.terminated).toBe(false);
    await vi.advanceTimersByTimeAsync(1);
    expect(first?.terminated).toBe(true);

    const again = pool.vision.warm({ model: MODEL });
    expect(FakeWorker.made).toHaveLength(2);
    FakeWorker.made[1]?.answerLast({ ready: true, fetched: false });
    await expect(again).resolves.toEqual({ ready: true, fetched: false });
  });

  it("a call inside the 60 s starts the wait again, and a job still running keeps the worker", async () => {
    vi.useFakeTimers();
    const { pool, VISION_IDLE_MS } = await import("./pool");
    const one = pool.vision.warm({ model: MODEL });
    const worker = FakeWorker.made[0];
    worker?.answerLast({ ready: true, fetched: false });
    await one;
    await vi.advanceTimersByTimeAsync(VISION_IDLE_MS - 10);

    // A second job, which stays unanswered past the first wait's end and for two more.
    const two = pool.vision.warm({ model: MODEL });
    await vi.advanceTimersByTimeAsync(VISION_IDLE_MS * 2);
    expect(FakeWorker.made).toHaveLength(1);
    expect(worker?.terminated).toBe(false);

    worker?.answerLast({ ready: true, fetched: false });
    await two;
    await vi.advanceTimersByTimeAsync(VISION_IDLE_MS - 1);
    expect(worker?.terminated).toBe(false);
    await vi.advanceTimersByTimeAsync(1);
    expect(worker?.terminated).toBe(true);
  });

  it("a restart ends the worker at once and leaves no timer behind", async () => {
    vi.useFakeTimers();
    const { pool, VISION_IDLE_MS } = await import("./pool");
    const one = pool.vision.warm({ model: MODEL });
    const worker = FakeWorker.made[0];
    worker?.answerLast({ ready: true, fetched: false });
    await one;
    pool.restartWorker("vision");
    expect(worker?.terminated).toBe(true);
    await vi.advanceTimersByTimeAsync(VISION_IDLE_MS * 2);
    expect(FakeWorker.made).toHaveLength(1);
  });
});
