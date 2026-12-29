// V6.11 (P578b; D-1177, INV-34): the last guard of a new background, in the job that writes the file. What it refuses
// is refused after the token was verified and before anything is drawn, encoded or written.

import { afterEach, describe, expect, it, vi } from "vitest";

import type { ExportId, ExportProfile } from "../../gen/domain";
import { type JobContext, WorkerFailure } from "../rpc-worker";
import { exportClip, type SceneState, type Session, type WorkerState } from "./export-job";

const m = vi.hoisted(() => ({ calls: [] as string[], broke: [] as boolean[] }));
const noted = <T>(name: string, answer: T) => (): T => {
  m.calls.push(name);
  return answer;
};
vi.mock("./export-loop", () => ({
  runExport: () => {
    m.calls.push("drawn");
    return Promise.resolve({ frames: 1 });
  },
}));
vi.mock("./opfs-sink", () => ({
  OpfsSink: {
    open: () => {
      m.calls.push("a file");
      return Promise.resolve({ close: () => Promise.resolve(), abort: noted("no file", Promise.resolve()) });
    },
  },
}));
vi.mock("../../persistence/opfs", () => ({ paths: { exportTmp: () => "tmp", exportFinal: () => "final" }, move: () => Promise.resolve() }));
vi.mock("./brand-logo", () => ({ giveLogo: () => Promise.resolve(), missingLogo: () => ({}) }));
vi.mock("./with-assets", () => ({ forExport: (session: unknown, source: unknown) => Promise.resolve({ session, source }), missingBrolls: () => ({}) }));
vi.mock("./with-matte", async (original) => ({ ...(await original<typeof import("./with-matte")>()), titleBroke: () => m.broke.shift() ?? false }));
vi.stubGlobal("OffscreenCanvas", class {});

const BAKED = { place: {} } as unknown as NonNullable<Session["baked"]>;
const asked = { exportId: "e1" as ExportId, entitlementToken: "token", prog48: new Float32Array(0) };
const ctx = { isCancelled: () => false, progress: () => undefined } as unknown as JobContext;

/** An export of a session opened as `room` says, with a token of `kind`. */
function exported(kind: ExportProfile["kind"], room: Pick<Session, "baked" | "owed">) {
  const session = { set_scene: noted("a scene", undefined), attach_canvas: noted("a canvas", undefined), summary: () => ({ visual_moments: 1 }) };
  const state = { ...room, session, source: { whileSessionHeld: (call: () => unknown) => Promise.resolve(call()) } } as unknown as Session;
  const worker: WorkerState = {
    opened: () => state,
    open: () => state,
    scene: () => ({ edit: {} }) as unknown as SceneState,
    previewCanvas: () => undefined,
    closeFrames: () => true,
    staged: (thrown) => (thrown instanceof WorkerFailure ? thrown : new WorkerFailure("E_INTERNAL", String(thrown))),
    exportProfile: noted("the token", { kind, width: 1080, height: 1920 } as unknown as ExportProfile),
  };
  return exportClip(asked, ctx, worker);
}

afterEach(() => {
  m.calls.length = 0;
});

describe("a new background in an export", () => {
  it.each([
    ["a finished file and a Free token", "free", { baked: BAKED }, "BackgroundOnFree"],
    ["a finished file and no plan at all", "preview", { baked: BAKED }, "BackgroundOnFree"],
    ["the own room for want of a plan, and a Creator token", "creator", { owed: "plan" }, "BackgroundOwed"],
  ] as const)("%s: refused, before a frame is drawn or a file is made", async (_what, kind, room, detail) => {
    await expect(exported(kind, room)).rejects.toMatchObject({ code: "E_INTERNAL", detail });
    expect(m.calls).toEqual(["the token"]);
  });

  it("the own room because the file could not be opened: made, and said", async () => {
    expect(await exported("creator", { owed: "gone" })).toMatchObject({ opfsPath: "final", roomMissing: true });
  });

  it.each([
    ["a finished file and a Creator token", "creator", { baked: BAKED }],
    ["the own room on Free", "free", { owed: "plan" }],
    ["no background at all, Creator", "creator", {}],
    ["no background at all, Free", "free", {}],
  ] as const)("%s: made, with nothing said of a room", async (_what, kind, room) => {
    const file = await exported(kind, room);
    expect(file).toMatchObject({ opfsPath: "final" });
    expect(file).not.toHaveProperty("roomMissing");
    expect(m.calls).toContain("drawn");
  });
});

describe("the title behind the person", () => {
  it("fell to the front between two pictures: the file is thrown away and written again, once", async () => {
    m.broke = [true];
    expect(await exported("creator", {})).toMatchObject({ opfsPath: "final" });
    expect(m.calls.filter((call) => ["a file", "drawn", "no file"].includes(call))).toEqual(["a file", "drawn", "no file", "a file", "drawn"]);
  });
});
