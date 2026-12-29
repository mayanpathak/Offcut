// The two cutters, their times, and a computer that is too slow (v6.11implementation D-1181 to D-1183): what is said
// before anything ran, after a still, after a whole run; and what a choice loads. The worker and the disk are stand-ins.

import { beforeEach, describe, expect, it, vi } from "vitest";

import type { ClipId, ClipInfo } from "../../gen/domain";
import type { BakeFailure, Cutter, Look, LookAsk } from "../../workers/bake/bake-protocol";

type Opened = { ask: LookAsk; answer: (look: Look | { failed: BakeFailure }) => void; signal: AbortSignal };
const m = vi.hoisted<{ jobs: Opened[]; room: unknown }>(() => ({ jobs: [], room: undefined }));
vi.mock("../../workers/bake/bake-protocol", () => ({
  openLook: (ask: LookAsk, { signal }: { signal: AbortSignal }) => ({ first: new Promise((answer) => m.jobs.push({ ask, answer, signal })), again: () => new Promise(() => undefined) }),
}));
vi.mock("../../usecases/wall-intake", () => ({ wallToDraw: (ref: unknown) => Promise.resolve({ picture: ref, area: [] }) }));
vi.mock("../../usecases/save-empty-room", () => ({ saveEmptyRoom: () => Promise.resolve("saved") }));
vi.mock("../../usecases/frame-clip", async (original) => ({ readsOf: (await original<typeof import("../../usecases/frame-clip")>()).readsOf, holdReadForExport: () => undefined, readWholeForExport: () => Promise.resolve() }));
vi.mock("../../usecases/frame-unread", () => ({ unreadAsPartial: () => Promise.resolve() }));
vi.mock("../../usecases/control-preview", () => ({ pause: () => Promise.resolve() }));
vi.mock("../../persistence/clips-repo", () => ({ get: () => Promise.resolve({ clipInfo: INFO, sourceBytes: 1e9 }) }));
vi.mock("../../persistence/frame-store", () => ({ read: () => Promise.resolve(undefined) }));
vi.mock("../../persistence/room-files", () => ({ readRoom: () => Promise.resolve(m.room), wholeCut: (room: { cuts?: Record<string, unknown> } | undefined, cutter: string) => Promise.resolve(room?.cuts?.[cutter]) }));
vi.mock("../../workers/render/text-top", () => ({ readTop: () => Promise.resolve(undefined) }));

const { learnPace, setPanel, useBackgroundStore } = await import("../../state/background-store");
const { useClipStore } = await import("../../state/clip-store");
const { chooseCutter, closeStill, paceOf, showStill, timesOf } = await import("../../usecases/still-background");

const CLIP = ({ id: "c1" } as unknown as { id: ClipId }).id;
/** A minute, read at 30 pictures a second. */
const INFO = { display_width: 1920, display_height: 1080, rotation: "r0", video_codec_string: "avc1", duration: 60_000 } as unknown as ClipInfo;
const FRAMES = 1800;
const SHELF = { kind: "ready", name: "shelf" } as const;
const panel = () => useBackgroundStore.getState().panel;
const settle = async (): Promise<void> => {
  for (let i = 0; i < 30; i += 1) {
    await Promise.resolve();
  }
};
/** A still by `cutter` on a computer where a whole run costs so many milliseconds a picture. */
async function still(cutter: Cutter, cutMs: number, composeMs = 10): Promise<void> {
  void showStill(SHELF, cutter);
  await settle();
  const picture = { close: () => undefined } as unknown as ImageBitmap;
  m.jobs.at(-1)?.answer({ still: picture, place: { s: 1.25, cx: 960, foot: 1080 }, light: [0, 0, 0], facts: [], cutMs, composeMs, frames: FRAMES });
  await settle();
}
const times = () => timesOf(panel() ?? {}, INFO);
const minutes = (cutter: Cutter): number => Math.round((times()[cutter].ms ?? NaN) / 6_000) / 10;

beforeEach(() => {
  closeStill();
  m.jobs.length = 0;
  m.room = undefined;
  useBackgroundStore.setState({ panel: null, paces: {} });
  useClipStore.setState({ clipId: CLIP, clipInfo: INFO });
});

describe("the four cases of a computer (D-1183)", () => {
  it("both are quick enough: both are offered, the best one stays chosen", async () => {
    await still("best", 100);
    expect(times()).toMatchObject({ best: { isTooSlow: false }, fast: { isTooSlow: false } });
    // 140 and 16 a picture; the other one's by the careful guess.
    expect([minutes("best"), minutes("fast")]).toEqual([4.7, 3.2]);
    expect(panel()?.cutter).toBe("best");
  });

  it("the best one takes over ten times the length: it is not offered, and the other is the choice", async () => {
    await still("best", 300);
    expect(times()).toMatchObject({ best: { isTooSlow: true }, fast: { isTooSlow: false } });
    expect(panel()?.cutter).toBe("fast");
    // Nothing of the other one is loaded for that.
    expect(m.jobs).toHaveLength(1);
  });

  it("both take over ten times the length: neither is offered", async () => {
    await still("best", 400);
    expect(times()).toMatchObject({ best: { isTooSlow: true }, fast: { isTooSlow: true } });
    expect(panel()?.cutter).toBe("best");
  });

  it("no graphics chip, or a first picture that takes over 20 seconds: its reason, and no time is said", async () => {
    for (const failed of ["no_gpu", "too_slow"] as const) {
      void showStill(SHELF, "best");
      await settle();
      m.jobs.at(-1)?.answer({ failed });
      await settle();
      expect(panel()?.problem).toBe(failed);
      expect(times()).toEqual({ best: { isTooSlow: false }, fast: { isTooSlow: false } });
    }
  });
});

describe("the times", () => {
  it("the best one's by the other's, on the careful side", async () => {
    await still("fast", 50);
    expect([minutes("fast"), minutes("best")]).toEqual([3.2, 6.9]);
  });

  it("a whole run's number counts for more than a still's, before it and after it", async () => {
    learnPace("best", { ms: 200, whole: true });
    learnPace("compose", { ms: 20, whole: true });
    await still("best", 100);
    expect(minutes("best")).toBe(6.6);
    learnPace("fast", { ms: 90, whole: true });
    expect(minutes("fast")).toBe(3.3);
  });

  it("a kept cut: the drawing's time alone; the other cutter's is not known before anything ran", async () => {
    m.room = { v: 1, cuts: { best: { cutter: "best" } } };
    setPanel(CLIP, { room: m.room as never });
    await still("best", 0, 20);
    expect(minutes("best")).toBe(1);
    expect(times().fast).toEqual({ isTooSlow: false });
    expect(paceOf("fast", false)).toEqual({ compose: 32 });
  });
});

describe("another choice", () => {
  it("loads nothing by itself; the still, its place and the way back stay", async () => {
    await still("best", 100);
    const before = panel();
    chooseCutter("fast");
    await settle();
    expect(m.jobs).toHaveLength(1);
    expect(m.jobs[0]?.signal.aborted).toBe(true);
    expect(panel()).toMatchObject({ cutter: "fast", place: before?.place, still: { cutter: "best" } });
    await still("fast", 50);
    expect(m.jobs[1]?.ask).toMatchObject({ cutter: "fast", place: before?.place });
    expect(m.jobs[1]?.ask.tool.bytes).toBeLessThan(m.jobs[0]?.ask.tool.bytes ?? 0);
  });

  it("whose cut is kept is seen at once: no tool is needed", async () => {
    m.room = { v: 1, cuts: { fast: { cutter: "fast" } } };
    setPanel(CLIP, { room: m.room as never });
    await still("best", 100);
    chooseCutter("fast");
    await settle();
    expect(m.jobs).toHaveLength(2);
    expect(m.jobs[1]?.ask.cut).toEqual({ cutter: "fast" });
  });
});
