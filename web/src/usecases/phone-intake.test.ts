// @vitest-environment jsdom
// App (docs/app P471): the way in: who is refused and when, where a video goes, what comes back after a short clip, and the
// lost recording. The two old ways in are stood for; the stores are the real ones.
import { beforeEach, expect, it, vi } from "vitest";

import type { SourceInfo } from "../gen/domain";
import type { SourceId } from "../persistence/schema";
import { useAuthStore } from "../state/auth-store";
import { useCapabilityStore } from "../state/capability-store";
import { useClipStore } from "../state/clip-store";
import { useCloudStore } from "../state/cloud-store";
import { useExportStore } from "../state/export-store";
import type { SourceStatus } from "../state/machines/source-machine";
import { NO_INTAKE, useIntakeStore } from "../state/phone-intake-store";
import { type ExportBatch, useShortsStore } from "../state/shorts-store";
import { useSourceStore } from "../state/source-store";

const old = vi.hoisted(() => ({
  backToShorts: vi.fn(), dropSource: vi.fn(), takeHandOff: vi.fn(), importClip: vi.fn(), importSampleClip: vi.fn(), restoreSource: vi.fn(), refresh: vi.fn(), checkHealth: vi.fn(), newest: vi.fn(),
}));
vi.mock("./import-source", () => ({ dropSource: old.dropSource, takeHandOff: old.takeHandOff, SOURCE_WAKE_WAIT_MS: 50 }));
vi.mock("./open-short", () => ({ backToShorts: old.backToShorts }));
vi.mock("./import-clip", () => ({ importClip: old.importClip, importSampleClip: old.importSampleClip }));
vi.mock("./continue-source", () => ({ restoreSource: old.restoreSource }));
vi.mock("../net/api-client", () => ({ refresh: old.refresh, checkHealth: old.checkHealth }));
vi.mock("../persistence/sources-repo", () => ({ newest: old.newest }));
const copy = vi.hoisted(() => ({ dropWaiting: vi.fn(), dropWhenRead: vi.fn(), findWaiting: vi.fn(), keepWaiting: vi.fn(), takenWaiting: vi.fn(), runPipeline: vi.fn() }));
vi.mock("./phone-waiting", () => copy);
// As the phone is built: long videos are on.
vi.mock("../config/features", async (original) => { const file = await original<typeof import("../config/features")>(); return { ...file, FEATURES: { ...file.FEATURES, long_video: true } }; });
vi.mock("./run-pipeline", () => ({ runPipeline: copy.runPipeline }));
vi.mock("./phone-picture", () => ({ firstPicture: () => Promise.resolve(new Blob(["p"])) }));


import { canTake, goOn, homeShown, letGo, longLeft, recordingBack, recordingLost, recordingOpened, takeSample, takeVideo, workAgain, workIsKept } from "./phone-intake";

const film = new File(["film"], "a.mp4", { type: "video/mp4" });
const step = () => useIntakeStore.getState().step;
const source = (status: SourceStatus) => { useSourceStore.setState({ status }); };
const persist = vi.fn(() => Promise.resolve(true));

/** What the old way in does with a file of each kind, on the real store. */
const old90 = { short: () => { useSourceStore.getState().clear(); return Promise.resolve("handed_over"); }, long: () => { source("gated"); return Promise.resolve("gated"); } };

beforeEach(() => {
  vi.clearAllMocks();
  sessionStorage.clear();
  vi.stubGlobal("navigator", { ...navigator, storage: { persist } });
  letGo();
  recordingBack();
  useIntakeStore.setState(NO_INTAKE);
  useCapabilityStore.setState({ status: "supported" });
  useAuthStore.setState({ status: "signed_in" });
  useCloudStore.setState({ availability: "available" });
  useClipStore.setState({ status: "idle" });
  useExportStore.setState({ status: "idle" });
  useShortsStore.setState({ later: false, exporting: null, open: null });
  useSourceStore.setState({ status: "idle", resumable: null, rejected: null, failure: null });
  old.dropSource.mockImplementation(old90.short);
  old.takeHandOff.mockReturnValueOnce(film).mockReturnValue(undefined);
  old.importClip.mockResolvedValue(undefined);
  old.importSampleClip.mockResolvedValue(undefined);
  old.restoreSource.mockResolvedValue(undefined);
  old.newest.mockResolvedValue(undefined);
});

it("hands a short video on to the clip editor itself, once, and asks the phone to keep its data", async () => {
  expect(await takeVideo(film)).toBe("clip");
  expect(old.dropSource).toHaveBeenCalledExactlyOnceWith(film);
  expect(old.importClip).toHaveBeenCalledExactlyOnceWith(film, "user");
  expect(old.takeHandOff).toHaveReturnedWith(film);
  expect(old.takeHandOff("clip")).toBeUndefined();
  expect(persist).toHaveBeenCalledOnce();
  expect(step()).toBe("none");
  // Nothing is held any more.
  expect(await goOn()).toBe("no_file");
});

it("a clip that is open keeps its own picture when the next video is not taken (AP-26)", async () => {
  const own = new Blob(["own"]);
  useClipStore.setState({ status: "ready" });
  useIntakeStore.setState({ picture: own });
  old.dropSource.mockImplementation(() => { useSourceStore.setState({ status: "rejected", rejected: "REJECT_RESOLUTION" as never }); return Promise.resolve("rejected"); });
  expect(await takeVideo(film)).toBe("refused");
  expect(useIntakeStore.getState().picture).not.toBe(own);
  letGo();
  expect(useIntakeStore.getState().picture).toBe(own);
});

it("leaves a long video at its gate and says so", async () => {
  old.dropSource.mockImplementation(old90.long);
  expect(await takeVideo(film)).toBe("long");
  expect(step()).toBe("long");
  expect(old.importClip).not.toHaveBeenCalled();
});

it.each(["probing", "extracting_audio", "transcribing", "paused", "directing", "copying_parts", "preparing_shorts"] as const)("takes nothing while a long video is %s", async (status) => {
  source(status);
  expect(canTake()).toBe("busy");
  expect(await takeVideo(film)).toBe("busy");
  expect(old.dropSource).not.toHaveBeenCalled();
});

it("takes nothing while a clip, an export, a later batch or the export of several works; a list or a clip that stands is no hindrance", () => {
  const free = (is: boolean) => { expect(canTake()).toBe(is ? null : "busy"); };
  for (const status of ["importing", "processing", "updating"] as const) { useClipStore.setState({ status }); free(false); }
  useClipStore.setState({ status: "ready" }); free(true);
  for (const status of ["gating", "rendering", "muxing", "saving"] as const) { useExportStore.setState({ status }); free(false); }
  useExportStore.setState({ status: "done" }); free(true);
  useShortsStore.setState({ later: true }); free(false);
  useShortsStore.setState({ later: false });
  const batch: ExportBatch = { phase: "running", shortIds: [], skipped: 0, at: 1, done: 0, failed: [] };
  for (const phase of ["choosing", "running", "waiting"] as const) { useShortsStore.setState({ exporting: { ...batch, phase } }); free(false); }
  for (const phase of ["confirm", "done"] as const) { useShortsStore.setState({ exporting: { ...batch, phase } }); free(true); }
  for (const status of ["idle", "gated", "rejected", "awaiting_file", "transcribed", "failed", "shorts_ready"] as const) { source(status); free(true); }
});

it("asks for the work again just before the file is handed on", async () => {
  useAuthStore.setState({ status: "anonymous" });
  expect(await takeVideo(film)).toBe("signed_out");
  useAuthStore.setState({ status: "signed_in" });
  source("transcribing");
  expect(await goOn()).toBe("busy");
  expect(old.dropSource).not.toHaveBeenCalled();
  expect(step()).toBe("none");
});

it("holds the video of a signed-out person, touches nothing, and goes on with it after the sign-in", async () => {
  useAuthStore.setState({ status: "anonymous" });
  expect(canTake()).toBeNull();
  expect(await takeVideo(film)).toBe("signed_out");
  expect(step()).toBe("sign_in");
  expect(useIntakeStore.getState().picture).not.toBeNull();
  expect(old.dropSource).not.toHaveBeenCalled();
  useAuthStore.setState({ status: "signed_in" });
  expect(await goOn()).toBe("clip");
  expect(old.importClip).toHaveBeenCalledExactlyOnceWith(film, "user");
});

it("waits for a session that is not known yet, and never for ever", async () => {
  useAuthStore.setState({ status: "unknown" });
  const going = takeVideo(film);
  await new Promise((r) => setTimeout(r, 10));
  expect(step()).toBe("opening");
  useAuthStore.setState({ status: "signed_in" });
  expect(await going).toBe("clip");

  useAuthStore.setState({ status: "unknown" });
  old.refresh.mockResolvedValue({ ok: false, failure: { code: "E_NET_OFFLINE" } });
  expect(await takeVideo(film)).toBe("no_captions");
  expect(step()).toBe("no_captions");
});

it("asks a server that could not be reached once more: signed in, signed out, or still away", async () => {
  useAuthStore.setState({ status: "anonymous_offline" });
  old.refresh.mockResolvedValueOnce({ ok: false, failure: { code: "E_AUTH_SESSION_EXPIRED" } });
  expect(await takeVideo(film)).toBe("signed_out");
  old.refresh.mockResolvedValueOnce({ ok: true });
  expect(await goOn()).toBe("clip");
});

it("starts nothing without the captions service; 'Try again' takes the same video", async () => {
  useCloudStore.setState({ availability: "unavailable" });
  old.checkHealth.mockResolvedValueOnce({ ok: false });
  expect(await takeVideo(film)).toBe("no_captions");
  expect(old.dropSource).not.toHaveBeenCalled();
  old.checkHealth.mockResolvedValueOnce({ ok: true, data: { cloud_transcribe: true } });
  expect(await goOn()).toBe("clip");
  expect(useCloudStore.getState().availability).toBe("available");
});

it("says why a video is refused, and forgets it", async () => {
  old.dropSource.mockImplementation(() => { useSourceStore.setState({ status: "rejected", rejected: "REJECT_RESOLUTION" }); return Promise.resolve("rejected"); });
  expect(await takeVideo(film)).toBe("refused");
  expect(useIntakeStore.getState()).toMatchObject({ step: "refused", code: "REJECT_RESOLUTION" });
  letGo();
  expect(step()).toBe("none");
  expect(useSourceStore.getState().status).toBe("idle");
});

it("a newer choice takes the place of one that still waits", async () => {
  useAuthStore.setState({ status: "unknown" });
  const first = takeVideo(film);
  const second = new File(["other"], "b.mp4");
  const next = takeVideo(second);
  useAuthStore.setState({ status: "signed_in" });
  expect(await first).toBe("no_file");
  expect(await next).toBe("clip");
  expect(old.dropSource).toHaveBeenCalledExactlyOnceWith(second);
});

it("the sample goes the same way", async () => {
  useAuthStore.setState({ status: "anonymous" });
  expect(await takeSample()).toBe("signed_out");
  expect(old.importSampleClip).not.toHaveBeenCalled();
  useAuthStore.setState({ status: "signed_in" });
  expect(await goOn()).toBe("clip");
  expect(old.importSampleClip).toHaveBeenCalledOnce();
});

it.each(["shorts_ready", "transcribed", "awaiting_file"] as const)("a long video that was %s is there again after a short clip, once", async (status) => {
  source(status);
  await takeVideo(film);
  expect(old.restoreSource).not.toHaveBeenCalled();
  await homeShown();
  await homeShown();
  expect(old.restoreSource).toHaveBeenCalledOnce();
});

it("an unfinished one too; also when the new video was refused", async () => {
  useSourceStore.setState({ resumable: { sourceId: "s" as SourceId, stage: "transcribing" }, info: {} as SourceInfo });
  old.dropSource.mockImplementation(() => { useSourceStore.getState().clear(); useSourceStore.setState({ status: "rejected", rejected: "REJECT_DURATION" }); return Promise.resolve("rejected"); });
  await takeVideo(film);
  letGo();
  expect(old.restoreSource).toHaveBeenCalledOnce();
});

it.each(["idle", "failed", "gated"] as const)("Home starts no work nobody asked for: nothing is brought back after a long video that was %s", async (status) => {
  source(status);
  await takeVideo(film);
  await homeShown();
  expect(old.restoreSource).not.toHaveBeenCalled();
});

it("Home keeps no place for work that was let go of, though the device still has it (D-1252); a hidden list has its place until it is read", async () => {
  old.newest.mockResolvedValue({ sourceId: "s" });
  expect(await workIsKept()).toBe(true);
  longLeft();
  expect(await workIsKept()).toBe(false);
  source("shorts_ready");
  await takeVideo(film);
  expect(await workIsKept()).toBe(true);
  const read = Promise.withResolvers<undefined>();
  old.restoreSource.mockReturnValue(read.promise);
  const back = homeShown();
  expect(await workIsKept()).toBe(true);
  read.resolve(undefined);
  await back;
  expect(await workIsKept()).toBe(false);
});

it("a new long video leaves no old list to bring back", async () => {
  source("shorts_ready");
  old.dropSource.mockImplementation(old90.long);
  await takeVideo(film);
  source("idle");
  await homeShown();
  expect(old.restoreSource).not.toHaveBeenCalled();
});

it("a recording is lost only when the page was closed while the camera was open", async () => {
  expect(recordingLost()).toBe(false);
  recordingOpened();
  // This page is still here: the camera is open, nothing is lost.
  expect(recordingLost()).toBe(false);
  // The next page finds the mark.
  recordingBack();
  sessionStorage.setItem("offcut.phone.camera", "1");
  expect(recordingLost()).toBe(true);
  await takeVideo(film);
  expect(recordingLost()).toBe(false);
});

// --- P472: the video lives through the sign-in -------------------------------

/** The page as it starts: the module anew, on the stores it reads. */
async function start(found: unknown, status: "signed_in" | "anonymous") {
  vi.resetModules();
  const intake = await import("./phone-intake");
  const [auth, cloud, able, seen] = await Promise.all([import("../state/auth-store"), import("../state/cloud-store"), import("../state/capability-store"), import("../state/phone-intake-store")]);
  auth.useAuthStore.setState({ status });
  cloud.useCloudStore.setState({ availability: "available" });
  able.useCapabilityStore.setState({ status: "supported" });
  copy.findWaiting.mockResolvedValue(found);
  await intake.waitedFor();
  return { intake, auth: auth.useAuthStore, step: () => seen.useIntakeStore.getState() };
}

it("keeps one copy while the sheet waits, and gives it up when the video is taken, another is chosen or the sheet is closed", async () => {
  useAuthStore.setState({ status: "anonymous" });
  await takeVideo(film);
  expect(copy.keepWaiting).toHaveBeenCalledExactlyOnceWith(film, expect.any(Blob));
  // Asked again without a session: it is copied already.
  await goOn();
  expect(copy.keepWaiting).toHaveBeenCalledOnce();
  copy.dropWaiting.mockClear();
  letGo();
  expect(copy.dropWaiting).toHaveBeenCalledOnce();
  await takeVideo(film);
  copy.dropWaiting.mockClear();
  useAuthStore.setState({ status: "signed_in" });
  await goOn();
  expect(copy.takenWaiting.mock.invocationCallOrder[0]).toBeLessThan(old.dropSource.mock.invocationCallOrder[0] ?? 0);
  expect(copy.dropWaiting).toHaveBeenCalledOnce();
});

it("the next page goes on with it by itself, once", async () => {
  const { intake, step } = await start({ file: film, picture: new Blob(["p"]) }, "signed_in");
  expect(old.importClip).toHaveBeenCalledExactlyOnceWith(film, "user");
  expect(step().picture).not.toBeNull();
  await intake.waitedFor();
  expect(copy.findWaiting).toHaveBeenCalledOnce();
  expect(old.dropSource).toHaveBeenCalledOnce();
});

it("the next page without a session shows the sheet again and does not copy the copy", async () => {
  const { step } = await start({ file: film, picture: null }, "anonymous");
  expect(step().step).toBe("sign_in");
  expect(copy.keepWaiting).not.toHaveBeenCalled();
  expect(old.dropSource).not.toHaveBeenCalled();
});

it("without a copy it asks for the video again, but only a person who is signed in", async () => {
  expect((await start("not_kept", "signed_in")).step().step).toBe("again");
  expect((await start("not_kept", "anonymous")).step().step).toBe("none");
  expect((await start(undefined, "signed_in")).step().step).toBe("none");
});

it("a long video's copy is given up only when it has been read", async () => {
  old.dropSource.mockImplementation(old90.long);
  await takeVideo(film);
  expect(copy.dropWhenRead).toHaveBeenCalledOnce();
});

it("'Try again' asks the service first, then runs the clip that is here", async () => {
  useCloudStore.setState({ availability: "unavailable", choice: "device" });
  useClipStore.setState({ clipId: "c" as never });
  old.checkHealth.mockResolvedValueOnce({ ok: true, data: { cloud_transcribe: true } });
  copy.runPipeline.mockImplementation(() => { expect(useCloudStore.getState()).toMatchObject({ availability: "available", choice: "cloud" }); return Promise.resolve(); });
  await workAgain();
  expect(copy.runPipeline).toHaveBeenCalledExactlyOnceWith("c");
});

it("a clip the page was closed over is told once, a short of a list never, a new video ends it", async () => {
  const page = async () => { vi.resetModules(); return { way: await import("./phone-intake"), clip: (await import("../state/clip-store")).useClipStore }; };
  const first = await page();
  const stop = first.way.watchClip();
  expect(first.way.closedOver()).toBeUndefined();
  first.clip.setState({ status: "processing" });
  stop();
  const second = await page();
  // Home reads it before or after the watching began: the same answer.
  second.way.watchClip();
  expect(second.way.closedOver()).toBe("working");
  second.clip.setState({ status: "ready" });
  expect(second.way.closedOver()).toBeUndefined();
  const third = await page();
  expect(third.way.closedOver()).toBe("open");
  third.way.watchClip();
  third.clip.setState({ status: "ready", short: true });
  const fourth = await page();
  expect(fourth.way.closedOver()).toBeUndefined();
});

it("one video open behind Home is let go of before another is read, and only then (P518)", async () => {
  await takeVideo(film);
  expect(old.backToShorts).not.toHaveBeenCalled();
  useShortsStore.setState({ open: 0 });
  old.backToShorts.mockImplementationOnce(() => { expect(old.dropSource).toHaveBeenCalledOnce(); useShortsStore.setState({ open: null }); return Promise.resolve(); });
  await takeVideo(film);
  expect(old.backToShorts).toHaveBeenCalledOnce();
  expect(old.dropSource).toHaveBeenCalledTimes(2);
});
