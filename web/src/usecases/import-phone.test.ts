// App (P476, D-1039, D-1087): what the page asks of the media worker for a phone's own video, on the clip path and the
// long path; and a video this phone cannot play is refused before its work, which is paid for, begins.

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({
  features: { cloud_transcribe: true, long_video: true, high_res: true, finished_look: true },
  flags: [] as { hdr_ok: boolean }[],
  answer: {},
  runs: 0,
}));
const route = vi.hoisted(() => (p: { flags: { hdr_ok: boolean } }) => {
  m.flags.push(p.flags);
  return Promise.resolve(m.answer);
});
vi.mock("../config/features", () => ({ FEATURES: m.features }));
vi.mock("../analytics/client", () => ({ track: () => undefined }));
vi.mock("../state/blockers", () => ({ forImport: () => null, forSource: () => null }));
vi.mock("../state/cloud-store", () => ({ settledAvailability: () => Promise.resolve("available") }));
vi.mock("./cancel-job", () => ({ signalFor: () => new AbortController().signal, releaseClipIfOpen: () => undefined }));
vi.mock("./run-pipeline", () => ({
  runPipeline: () => {
    m.runs += 1;
  },
  startTimer: () => undefined,
}));
vi.mock("../workers/pool", () => ({
  pool: { media: { importConvertAndRoute: route, importAndRoute: route, routeConvertFile: route, routeFile: route } },
  whenReleased: (operation: () => Promise<void>) => operation(),
  WorkerCallError: class extends Error {},
}));
vi.mock("../persistence/clips-repo", () => ({
  hashPrefix: () => Promise.resolve("hash"),
  toBytes: (n: number) => n,
  put: () => Promise.resolve(),
  all: () => Promise.resolve([]),
  clear: () => Promise.resolve(),
}));
for (const path of ["transcript-repo", "edits-repo", "plans-repo", "render-cache-repo"]) {
  vi.doMock(`../persistence/${path}`, () => ({ clear: () => Promise.resolve() }));
}
vi.mock("../persistence/opfs", () => ({
  OpfsError: class extends Error {},
  paths: { clipsRoot: () => "clips", clipDir: (id: string) => `clips/${id}` },
  remove: () => Promise.resolve(),
  list: () => Promise.resolve([]),
  freeBytes: () => Promise.resolve(100e9),
}));
vi.mock("../persistence/source-shorts", () => ({ currentShorts: () => Promise.resolve(null), removeReplacedShorts: () => Promise.resolve(), keepShorts: () => Promise.resolve(null) }));
vi.mock("../persistence/sources-repo", () => ({ newest: () => Promise.resolve(undefined) }));

const { importClip } = await import("./import-clip");
const { dropSource } = await import("./import-source");
const { useClipStore } = await import("../state/clip-store");
const { useSourceStore } = await import("../state/source-store");
const { PHONE_OFF, setPhoneState } = await import("../state/phone-store");

const file = new File([new Uint8Array(8)], "never-read.mp4");
const PICTURE = { video_codec_string: "avc1.640033", display_width: 2160, display_height: 3840, rotation: "r0", orientation: "portrait" };
const CLIP = { ok: { ...PICTURE, duration: 20_000 } };
const LONG = { long: { ...PICTURE, duration: 720_000 } };

beforeEach(() => {
  Object.assign(m, { flags: [], answer: { rejected: "REJECT_HDR" }, runs: 0 });
  vi.stubGlobal("VideoDecoder", { isConfigSupported: () => Promise.resolve({ supported: false }) });
  useSourceStore.getState().clear();
  useClipStore.setState({ status: "idle" });
});
afterEach(() => {
  setPhoneState(PHONE_OFF);
  vi.unstubAllGlobals();
});

describe.each([
  ["a phone", true],
  ["a computer", false],
])("on %s", (_what, phone) => {
  beforeEach(() => {
    setPhoneState(phone ? { phone: true, inApp: false } : PHONE_OFF);
  });
  it("each way in says whether HDR is taken", async () => {
    await importClip(file, "user");
    useClipStore.setState({ status: "idle" });
    m.features.finished_look = false;
    await importClip(file, "user");
    m.features.finished_look = true;
    await dropSource(file);
    expect(m.flags.map((f) => f.hdr_ok)).toEqual([phone, phone, phone]);
  });
  it("a 4K clip its video hardware cannot play", async () => {
    m.answer = CLIP;
    await importClip(file, "user");
    expect([useClipStore.getState().status, useClipStore.getState().reject, m.runs]).toEqual(phone ? ["rejected", "REJECT_RESOLUTION", 0] : ["accepted", undefined, 1]);
  });
  it("a long 4K video its video hardware cannot play", async () => {
    m.answer = LONG;
    expect(await dropSource(file)).toBe(phone ? "rejected" : "gated");
    expect(useSourceStore.getState().rejected).toBe(phone ? "REJECT_RESOLUTION" : null);
  });
});
