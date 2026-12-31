// @vitest-environment jsdom
// App (docs/app P503, D-1038, §6.7): on a phone the screen stays awake through the choosing, the copying and the preparing,
// and sleeps again after a pause, a failure, no speech, Cancel and the wait for the wish. A computer takes the lock once, as today.

import { beforeEach, expect, it, vi } from "vitest";

import type { SourceId, SourceRecord } from "../persistence/schema";

type World = { held: number; most: number; taken: number; seen: Record<string, number>; heard: unknown; chosen: unknown; copied: unknown; queue: unknown; waits: boolean; one: unknown; asked: unknown[][] };
const f = vi.hoisted((): World => ({ held: 0, most: 0, taken: 0, seen: {}, heard: {}, chosen: {}, copied: {}, queue: "done", waits: false, one: "not_one", asked: [] }));
vi.mock("../config/features", async (real) => {
  const was = await real<typeof import("../config/features")>();
  return { ...was, FEATURES: { ...was.FEATURES, director: true, shorts_control: true, music: false, link_source: false } };
});
vi.mock("../platform/wake-lock", () => ({
  holdAwake: () => {
    let mine = true;
    f.taken += 1;
    f.held += 1;
    f.most = Math.max(f.most, f.held);
    return { release: () => { if (mine) { mine = false; f.held -= 1; } } };
  },
  showProgressInTitle: () => undefined,
}));
vi.mock("../state/wish-store", () => ({ savedWish: () => null, goesOnByItself: () => !f.waits, removeWish: () => Promise.resolve() }));
vi.mock("../analytics/client", () => ({ track: () => undefined }));
vi.mock("../persistence/sources-repo", () => ({ update: (_id: string, change: object) => Promise.resolve({ ...RECORD, ...change }), removeSource: () => Promise.resolve(), getMaster: () => Promise.resolve({ words: [] }), get: () => Promise.resolve(RECORD) }));
vi.mock("../persistence/source-shorts", () => ({ removeShortsOf: () => Promise.resolve() }));
vi.mock("../workers/pool", () => ({ pool: { media: { extractSourcePcm16: () => Promise.resolve({ done: true, levelP95: -20 }) }, cancel: () => Promise.resolve() }, WorkerCallError: class extends Error {} }));
vi.mock("./frame-clip", () => ({ warmVision: () => undefined }));
vi.mock("./frame-existing", () => ({ finishFraming: () => Promise.resolve() }));
vi.mock("./short-poster", () => ({ drawShortPoster: () => Promise.resolve({}) }));
vi.mock("./cancel-job", () => ({ cancelJob: () => Promise.resolve(), releaseClipIfOpen: () => Promise.resolve() }));
vi.mock("./source-bed", () => ({ startSourceBed: () => undefined, sourceBedRead: () => Promise.resolve() }));
const saw = (stage: string) => { f.seen[stage] = f.held; };
vi.mock("./transcribe-source", () => ({ windowCount: () => 1, transcribeSourceWindows: () => { saw("transcribing"); return Promise.resolve(f.heard); } }));
vi.mock("./direct-source", () => ({ directSource: (...asked: unknown[]) => { saw("directing"); f.asked.push(asked); return Promise.resolve(f.chosen); } }));
vi.mock("./one-video", () => ({ directOneVideo: (...asked: unknown[]) => { f.asked.push(["one", ...asked]); return Promise.resolve(f.one); } }));
vi.mock("./copy-short-parts", () => ({ copySourceShorts: () => { saw("copying_parts"); return Promise.resolve(f.copied); } }));
vi.mock("./prepare-shorts", () => ({ prepareShorts: () => { saw("preparing_shorts"); return Promise.resolve(f.queue); }, allowShorts: () => undefined, retryShort: () => Promise.resolve(true), shortsRunning: () => false }));

import { PHONE_OFF, setPhoneState } from "../state/phone-store";
import { useSourceStore } from "../state/source-store";
import { cancelSource, runSourcePipeline } from "./run-source-pipeline";

const RECORD = { sourceId: "s1" as SourceId, sourceInfo: { duration: 60_000 }, stage: "extracting_audio", pcm16Seconds: 0, levelP95: null, windowsDone: 0, windowsTotal: 0, direct: true } as unknown as SourceRecord;
const FILE = new File([new Uint8Array(8)], "x.mp4");
const run = () => runSourcePipeline(RECORD, FILE);
const status = () => useSourceStore.getState().status;

beforeEach(() => {
  Object.assign(f, { held: 0, most: 0, taken: 0, seen: {}, heard: { done: true, transcript: { words: [] } }, chosen: { kind: "directed" }, copied: { kind: "copied" }, queue: "done", waits: false, one: "not_one", asked: [] });
  setPhoneState({ phone: true, inApp: true });
  useSourceStore.setState({ ...useSourceStore.getInitialState(), status: "extracting_audio", sourceId: "s1" as SourceId }, true);
});

it("is held through every stage, one lock at a time, and is free at the list", async () => {
  await run();
  expect(status()).toBe("shorts_ready");
  expect(f.seen).toEqual({ transcribing: 1, directing: 1, copying_parts: 1, preparing_shorts: 1 });
  expect([f.most, f.held]).toEqual([1, 0]);
});

it("on a computer the later stages take none, as today", async () => {
  setPhoneState(PHONE_OFF);
  await run();
  expect(status()).toBe("shorts_ready");
  expect(f.seen).toEqual({ transcribing: 1, directing: 0, copying_parts: 0, preparing_shorts: 0 });
  expect(f.taken).toBe(1);
});

it.each([
  ["a pause", () => { f.heard = { paused: "busy" }; }, "paused"],
  ["no speech", () => { f.heard = { rejected: "REJECT_NO_SPEECH" }; }, "failed"],
  ["the wait for the wish", () => { f.waits = true; }, "transcribed"],
  ["a failure while choosing", () => { f.chosen = { kind: "failed", code: "E_INTERNAL" }; }, "failed"],
  ["too little room", () => { f.copied = { kind: "storage_low", neededBytes: 1 }; }, "failed"],
  ["a video that cannot be read any more", () => { f.copied = { kind: "file_unreadable" }; }, "awaiting_file"],
  ["a short that was opened meanwhile", () => { f.queue = "paused"; }, "preparing_shorts"],
])("is free after %s", async (_name, make, ends) => {
  make();
  await run();
  expect(status()).toBe(ends);
  expect(f.held).toBe(0);
});

it.each(["directing", "copying_parts", "preparing_shorts"] as const)("is free after Cancel while %s, and is not taken again", async (stage) => {
  let go: (ends: unknown) => void = () => undefined;
  const waits = new Promise((resolve) => { go = resolve; });
  if (stage === "directing") f.chosen = waits;
  else if (stage === "copying_parts") f.copied = waits;
  else f.queue = waits;
  const job = run();
  await vi.waitFor(() => { expect(f.seen[stage]).toBe(1); });
  await cancelSource();
  expect(f.held).toBe(0);
  go(stage === "preparing_shorts" ? "stopped" : { kind: "stopped" });
  await job;
  expect([status(), f.held]).toEqual(["cancelled", 0]);
});

// P516 (D-1041, D-1071): one branch, and today's lines after it for every ending.
it("one video asks the Director for nothing and goes on to its copy", async () => {
  f.one = { kind: "directed" };
  await run();
  expect(status()).toBe("shorts_ready");
  expect(f.asked).toEqual([["one", expect.objectContaining({ sourceId: "s1" }), { words: [] }, expect.any(AbortSignal)]]);
});

it("one video that is none, on a phone, and every video on a computer, go to the Director with the same arguments", async () => {
  const same: unknown[] = [expect.objectContaining({ sourceId: "s1", direct: true }), { words: [] }, expect.any(AbortSignal) as unknown];
  await run();
  expect(f.asked).toEqual([["one", ...same], same]);
  f.asked = [];
  setPhoneState(PHONE_OFF);
  useSourceStore.setState({ ...useSourceStore.getInitialState(), status: "extracting_audio", sourceId: "s1" as SourceId }, true);
  await run();
  expect(f.asked).toEqual([same]);
});

it("one video whose row could not be written fails with its code, and stopped it moves nothing", async () => {
  f.one = { kind: "failed", code: "E_STORAGE_QUOTA" };
  await run();
  expect([status(), useSourceStore.getState().failure?.code]).toEqual(["failed", "E_STORAGE_QUOTA"]);
  f.one = { kind: "stopped" };
  useSourceStore.setState({ status: "directing" });
  await run();
  expect(status()).toBe("directing");
});
