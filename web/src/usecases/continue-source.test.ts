// @vitest-environment jsdom
// V6.10 (P558, D-1108): a first request for shorts that a reload cut off waits for the session before it
// decides whether the person is signed in. The real restore, over a fake device and a fake job.

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { SourceInfo, Transcript } from "../gen/domain";
import type { SourceId, SourceRecord } from "../persistence/schema";

type World = { control: boolean; ai: boolean; token: boolean | "unreadable"; stage: string; jobs: string[] };
const w = vi.hoisted((): World => ({ control: true, ai: true, token: true, stage: "transcribed", jobs: [] }));

vi.mock("../config/features", async (actual) => {
  const real = await actual<typeof import("../config/features")>();
  return { ...real, FEATURES: Object.defineProperties({ ...real.FEATURES, long_video: true, director: true }, { shorts_control: { get: () => w.control } }) };
});
vi.mock("../persistence/entitlement-repo", () => ({
  get: () => (w.token === "unreadable" ? Promise.reject(new Error("storage")) : Promise.resolve(w.token ? { token: "t", storedAt: 1 } : undefined)),
}));
vi.mock("../persistence/prefs-repo", () => ({ getAiPlanSwitch: () => Promise.resolve(w.ai) }));
vi.mock("../persistence/sources-repo", () => ({
  getMaster: () => Promise.resolve({ words: [], sentences: [] } as unknown as Transcript),
  newest: () => Promise.resolve({ ...RECORD, stage: w.stage }),
}));
vi.mock("../persistence/shorts-repo", () => ({ listBySource: () => Promise.resolve([]) }));
vi.mock("../persistence/clips-repo", () => ({}));
vi.mock("./copy-short-parts", () => ({ keepCopiedOnly: () => Promise.resolve(0) }));
vi.mock("./request-shorts", () => ({ gateAllowance: () => Promise.resolve(null) }));
vi.mock("./run-source-pipeline", () => ({
  directs: () => true,
  fileInHand: () => undefined,
  // What the job's request reads: the session at this moment.
  runSourcePipeline: (row: { sourceId: string }) => {
    w.jobs.push(`${row.sourceId} ${useAuthStore.getState().status}`);
    return Promise.resolve();
  },
  upgradeShorts: () => undefined,
  resumeShorts: () => Promise.resolve(),
}));

const RECORD = { sourceId: "s1" as SourceId, stage: "transcribed", direct: true, sourceInfo: { duration: 720_000 } as SourceInfo } as SourceRecord;

const { restoreSource } = await import("./continue-source");
const { refreshOk, refreshRefused, refreshUnreachable, useAuthStore } = await import("../state/auth-store");
const { useSourceStore } = await import("../state/source-store");
const { makeWish } = await import("../state/wish-store");

const after = (ms: number): Promise<unknown> => vi.advanceTimersByTimeAsync(ms);
const status = (): string => useSourceStore.getState().status;

beforeEach(() => {
  vi.useFakeTimers();
  localStorage.clear();
  Object.assign(w, { control: true, ai: true, token: true, stage: "transcribed", jobs: [] });
  useAuthStore.setState(useAuthStore.getInitialState(), true);
  useSourceStore.setState({ status: "idle" });
  useSourceStore.getState().clear();
  makeWish("s1", false);
});
afterEach(() => {
  vi.useRealTimers();
});

describe("a reload while the first shorts are being chosen (D-1108)", () => {
  it("a session that comes back after 8 s: the page says 'directing' at once, and the request waits for it", async () => {
    void restoreSource();
    await after(7_999);
    expect(status()).toBe("directing");
    expect(w.jobs).toEqual([]);
    refreshOk("access");
    await after(0);
    expect(w.jobs).toEqual(["s1 signed_in"]);
  });

  it.each([
    ["signed out", refreshRefused, "anonymous"],
    ["no answer", refreshUnreachable, "anonymous_offline"],
  ])("a refresh that ends with %s: the job goes on as before", async (_, end, state) => {
    void restoreSource();
    await after(3_000);
    end();
    await after(0);
    expect(w.jobs).toEqual([`s1 ${state}`]);
  });

  it("a session that is there already: no wait", async () => {
    refreshOk("access");
    void restoreSource();
    await after(0);
    expect(w.jobs).toEqual(["s1 signed_in"]);
  });

  it.each([false, "unreadable"] as const)("no token on the device (%s): no wait", async (token) => {
    w.token = token;
    void restoreSource();
    await after(0);
    expect(w.jobs).toEqual(["s1 unknown"]);
  });

  it("the AI switched off: no request will leave, so nothing waits (P562)", async () => {
    w.ai = false;
    void restoreSource();
    await after(0);
    expect(w.jobs).toEqual(["s1 unknown"]);
  });

  it("\"I will pick them myself\": no request will leave, so nothing waits (P562)", async () => {
    const saved = JSON.parse(localStorage.getItem("offcut.wish.s1") ?? "{}") as { draft: object };
    localStorage.setItem("offcut.wish.s1", JSON.stringify({ ...saved, asked: true, draft: { ...saved.draft, way: "pick", touched: true } }));
    void restoreSource();
    await after(0);
    expect(w.jobs).toEqual(["s1 unknown"]);
  });

  it("a session nobody asks for (the page after a sign-in link): 100 s at most", async () => {
    void restoreSource();
    await after(99_999);
    expect(w.jobs).toEqual([]);
    await after(1);
    expect(w.jobs).toEqual(["s1 unknown"]);
  });

  it("'Start over' meanwhile: nothing goes on when the session is back", async () => {
    void restoreSource();
    await after(1_000);
    useSourceStore.getState().send("cancel");
    refreshOk("access");
    await after(100_000);
    expect(w.jobs).toEqual([]);
  });

  it("another video's job meanwhile is left alone", async () => {
    void restoreSource();
    await after(1_000);
    useSourceStore.setState({ status: "directing", sourceId: "s2" as SourceId });
    refreshOk("access");
    await after(0);
    expect(w.jobs).toEqual([]);
  });

  it("a source whose shorts are chosen already waits for nothing", async () => {
    w.stage = "parts_copied";
    void restoreSource();
    await after(0);
    expect(w.jobs).toEqual(["s1 unknown"]);
  });

  it("with the control off: as before", async () => {
    w.control = false;
    void restoreSource();
    await after(0);
    expect(w.jobs).toEqual(["s1 unknown"]);
  });
});
