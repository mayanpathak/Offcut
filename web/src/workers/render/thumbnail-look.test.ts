// V6.6b (P312, D-682): a style card shows the style, not the short's opening. `styleThumbnails`
// draws each card from the preview's scene with the look's reveal off (drawn at a position in the
// first frames the card would be the soft, zoomed picture), keeps the look's other switches, and
// gives the preview its own scene back. An edit without a look is handed over as it was before.

import { beforeEach, describe, expect, it, vi } from "vitest";

import type { WorkerState } from "./export-job";

const scenes: { edit: Record<string, unknown>; profile: unknown }[] = [];

class FakeCanvas {
  constructor(
    readonly width: number,
    readonly height: number,
  ) {}
  transferToImageBitmap() {
    return { close: () => undefined };
  }
}

const { styleThumbnails } = await import("./preview-job");

function worker(edit: Record<string, unknown>): WorkerState {
  const session = {
    frame_count: () => 900,
    source_at: (t: number) => ({ at: t }),
    attach_canvas: () => undefined,
    set_scene: (s: { edit: Record<string, unknown>; profile: unknown }) => scenes.push(s),
    render_frame: () => undefined,
  };
  const state = {
    session,
    downscaled: false,
    api: { previewProfile: () => ({ width: 540, height: 960, fps: 30 }) },
    source: {
      frameAtBlocking: () => Promise.resolve({}),
      whileSessionHeld: <T>(f: () => T) => Promise.resolve(f()),
    },
  };
  return {
    opened: () => state,
    // No open clip for the still drawn after the cards: `drawStill` then draws nothing.
    open: () => undefined,
    scene: () => ({ edit }),
    previewCanvas: () => ({}),
  } as unknown as WorkerState;
}

beforeEach(() => {
  scenes.length = 0;
  vi.stubGlobal("OffscreenCanvas", FakeCanvas);
});

describe("styleThumbnails and the opening reveal (P312)", () => {
  it("draws each card without the reveal and gives the preview its scene back", async () => {
    const look = { progress_bar: true, reveal: true, glass: false };
    const edit = { style: "clean", look };
    const cards = await styleThumbnails({ at: 0 as never, width: 90, height: 160, styles: ["clean", "silk"] }, worker(edit));
    expect(cards).toHaveLength(2);
    expect(scenes).toHaveLength(3);
    expect(scenes[0]?.edit).toEqual({ style: "clean", look: { progress_bar: true, reveal: false, glass: false } });
    expect(scenes[1]?.edit).toEqual({ style: "silk", look: { progress_bar: true, reveal: false, glass: false } });
    // The preview's own scene again: the edit it had, the same object, its reveal on.
    expect(scenes[2]?.edit).toBe(edit);
    expect(look.reveal).toBe(true);
  });

  it("hands an edit without a look over as before", async () => {
    await styleThumbnails({ at: 0 as never, width: 90, height: 160 }, worker({ style: "bold" }));
    // The four cards of before V6.6b, then the preview's scene.
    expect(scenes).toHaveLength(5);
    for (const scene of scenes.slice(0, 4)) {
      expect("look" in scene.edit).toBe(false);
      expect(Object.keys(scene.edit)).toEqual(["style"]);
    }
  });
});
