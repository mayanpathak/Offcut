// V6.8 (v6.8implementation §6.4, D-838; P393): a B-roll on a paused preview:
// the still, the frame that comes late, and the draws that are dropped. Fakes
// of the session, the source and the feed; the real `preview-job.ts` and
// `with-assets.ts`. The browser run of P393 has the real ones.

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { OutMs } from "../../gen/domain";
import type { ShownBroll } from "../../wasm/load-render";
import type { WorkerState } from "./export-job";
import { brollReport, brollRoom, drawLate, drawStill, previewForget, previewPause, previewPlay, previewSeek, styleThumbnails } from "./preview-job";

/** A B-roll stands from 1 s to 3 s of a short of 10 s. */
const START = 1_000;
const END = 3_000;

function setup(o: { feed?: boolean } = {}) {
  const drawn: string[] = [];
  const asked: { at: number; ready: () => void }[] = [];
  const w = { running: 0, scene: { edit: { style: "bold" } } as unknown, canvas: {} as unknown, exact: false, near: false, failed: false, throws: false };
  const broll = (t: number) => (t >= START && t < END ? ({ id: "b", asset: { id: "file", rotation: "r0" }, at: t - START, span: { start: START, end: END } } as unknown as ShownBroll) : null);
  const session = {
    frame_count: () => 300,
    source_at: (t: number) => ({ at: t }),
    render_frame: (_frame: unknown, t: number) => drawn.push(`speaker ${String(t)}`),
    broll_at: (t: number) => broll(t),
    next_broll: (t: number) => (t < START ? broll(START) : null),
    broll_report: () => ({ placed: [{ id: "b", span: { start: START, end: END } }], refused: [], ai_most: 1 }),
    broll_room: (): unknown => ({ span: { start: 0, end: 1 } }),
    render_broll: (frame: string, _rotation: string, t: number) => {
      if (w.throws) {
        throw new Error("Draw");
      }
      drawn.push(`${frame} ${String(t)}`);
    },
    attach_canvas: () => drawn.push("canvas"),
    set_scene: () => undefined,
  };
  const ahead = vi.fn();
  const feed = {
    begin: () => undefined,
    now: () => null,
    hasFailed: () => w.failed,
    fail: () => (w.failed = true),
    openAhead: ahead,
    still: () => (w.failed ? { frame: null, exact: true } : { frame: w.exact || w.near ? "broll" : null, exact: w.exact }),
    ask: (at: ShownBroll, ready: () => void) => asked.push({ at: at.at, ready }),
  };
  const state = {
    session,
    downscaled: true,
    api: { previewProfile: () => ({ width: 540, height: 960 }) },
    source: {
      frameAt: () => ({}),
      takeJoinStalls: () => 0,
      prefetch: () => undefined,
      frameAtBlocking: () => Promise.resolve({}),
      whileSessionHeld: <T>(f: () => T) => Promise.resolve(f()),
    },
  };
  const worker = {
    opened: () => state,
    open: () => state,
    scene: () => w.scene,
    previewCanvas: () => w.canvas,
    closeFrames: () => true,
    ...(o.feed !== false && { feed, running: () => w.running }),
  } as unknown as WorkerState;
  /** The very frame has been read. */
  const comes = (): void => {
    w.exact = true;
    asked.at(-1)?.ready();
  };
  return { w, worker, drawn, asked, ahead, session, comes };
}

const seek = (at: number, worker: WorkerState) => previewSeek({ at: at as OutMs }, worker);

beforeEach(() => {
  previewForget();
  // The preview's loop waits for the next picture of the screen.
  vi.stubGlobal("requestAnimationFrame", (f: () => void) => setTimeout(f, 5));
  vi.stubGlobal("cancelAnimationFrame", clearTimeout);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("a paused picture", () => {
  it("on a build without layers is the speaker, with one draw and no other call", async () => {
    const { worker, drawn, session } = setup({ feed: false });
    const at = vi.spyOn(session, "broll_at");
    await seek(2_000, worker);
    expect(drawn).toEqual(["speaker 2000"]);
    expect(at).not.toHaveBeenCalled();
    drawLate(worker);
    expect(drawn).toHaveLength(1);
  });

  it("outside a B-roll is the speaker, and the file of the one that comes is opened", async () => {
    const { worker, drawn, asked, ahead } = setup();
    await seek(500, worker);
    await seek(4_000, worker);
    expect(drawn).toEqual(["speaker 500", "speaker 4000"]);
    expect(asked).toEqual([]);
    expect(ahead).toHaveBeenCalledTimes(1);
  });

  it("in a B-roll is the speaker first, and the B-roll when its frame has come", async () => {
    const { worker, drawn, asked, comes } = setup();
    await seek(2_000, worker);
    expect(drawn).toEqual(["speaker 2000"]);
    expect(asked.map((a) => a.at)).toEqual([1_000]);
    comes();
    expect(drawn).toEqual(["speaker 2000", "broll 2000"]);
    // Once, and no more.
    drawLate(worker);
    expect(drawn).toHaveLength(2);
  });

  it("is the B-roll at once when its frame is there, and nothing more is asked", async () => {
    const { w, worker, drawn, asked } = setup();
    w.exact = true;
    await seek(2_000, worker);
    expect(drawn).toEqual(["broll 2000"]);
    expect(asked).toEqual([]);
  });

  it("moved inside the B-roll shows the frame near it, then the very one", async () => {
    const { w, worker, drawn, comes } = setup();
    w.near = true;
    await seek(2_000, worker);
    expect(drawn).toEqual(["broll 2000"]);
    comes();
    expect(drawn).toEqual(["broll 2000", "broll 2000"]);
  });

  it("of one that failed, or that cannot be drawn, is the speaker, and an edit goes on", async () => {
    const { w, worker, drawn, asked } = setup();
    w.failed = true;
    await seek(2_000, worker);
    expect(asked).toEqual([]);
    w.failed = false;
    w.exact = true;
    w.throws = true;
    await drawStill(worker);
    expect(drawn).toEqual(["speaker 2000", "speaker 2000"]);
    expect(w.failed).toBe(true);
  });
});

describe("a frame that comes late", () => {
  it("while a call runs it waits, and is drawn once when none runs any more", async () => {
    const { w, worker, drawn, comes } = setup();
    await seek(2_000, worker);
    w.running = 1;
    comes();
    expect(drawn).toEqual(["speaker 2000"]);
    w.running = 0;
    drawLate(worker);
    drawLate(worker);
    expect(drawn).toEqual(["speaker 2000", "broll 2000"]);
  });

  it("is not drawn before it is there, whoever asks", async () => {
    const { worker, drawn, comes } = setup();
    await seek(2_000, worker);
    drawLate(worker);
    expect(drawn).toEqual(["speaker 2000"]);
    comes();
    expect(drawn).toHaveLength(2);
  });

  it("is dropped when the position has moved", async () => {
    const { w, worker, drawn, asked } = setup();
    await seek(2_000, worker);
    await seek(4_000, worker);
    w.exact = true;
    asked[0]?.ready();
    expect(drawn).toEqual(["speaker 2000", "speaker 4000"]);
  });

  it("is dropped when the scene is another, when the short is closed, and without a canvas", async () => {
    for (const change of ["scene", "closed", "canvas"]) {
      const { w, worker, drawn, comes } = setup();
      await seek(2_000, worker);
      if (change === "scene") {
        w.scene = { edit: { style: "bold" } };
      } else if (change === "closed") {
        previewForget();
      } else {
        w.canvas = undefined;
      }
      comes();
      expect(drawn, change).toEqual(["speaker 2000"]);
      previewForget();
    }
  });

  it("is dropped while a play runs; one that stops in a B-roll whose frame never came shows it then", async () => {
    const { worker, drawn, asked, comes } = setup();
    await seek(2_000, worker);
    const early = asked[0];
    const clock = { audioMs: 2_000, epochMs: performance.timeOrigin + performance.now() } as unknown as Parameters<typeof previewPlay>[0]["clock"];
    const play = previewPlay({ clock }, worker);
    early?.ready();
    await vi.waitFor(() => {
      expect(drawn.length).toBeGreaterThan(2);
    });
    expect(drawn.every((d) => d.startsWith("speaker"))).toBe(true);
    await previewPause();
    await play;
    expect(asked).toHaveLength(2);
    comes();
    expect(drawn.at(-1)).toMatch(/^broll 2\d\d\d$/u);
  });

  it("before there is a canvas nothing is drawn, and its frame is read for when there is one", async () => {
    const { w, worker, drawn, asked } = setup();
    await seek(2_000, worker);
    w.canvas = undefined;
    await drawStill(worker);
    expect(asked).toHaveLength(2);
    expect(drawn).toHaveLength(1);
  });
});

describe("the calls beside it", () => {
  it("the cards of the styles show the speaker, and the preview is given back its B-roll", async () => {
    class Canvas {
      transferToImageBitmap(): unknown {
        return {};
      }
    }
    vi.stubGlobal("OffscreenCanvas", Canvas);
    const { w, worker, drawn } = setup();
    w.exact = true;
    await seek(2_000, worker);
    await styleThumbnails({ at: 2_000 as OutMs, width: 90, height: 160 }, worker);
    expect(drawn).toEqual(["broll 2000", "canvas", ...Array<string>(4).fill("speaker 2000"), "canvas", "broll 2000"]);
  });

  it("the room and the report answer from the open short, and nothing without one or when it cannot be read", async () => {
    const { worker, session } = setup();
    const p = { words: [], at: { kind: "words", start: 0, end: 1 } } as unknown as Parameters<typeof brollRoom>[0];
    expect(await brollRoom(p, worker)).toEqual({ span: { start: 0, end: 1 } });
    expect(await brollReport(worker)).toMatchObject({ ai_most: 1 });
    session.broll_room = () => {
      throw new Error("no");
    };
    expect(await brollRoom(p, worker)).toBeNull();
    const none = { open: () => undefined } as unknown as WorkerState;
    expect(await brollRoom(p, none)).toBeNull();
    expect(await brollReport(none)).toBeNull();
  });
});
