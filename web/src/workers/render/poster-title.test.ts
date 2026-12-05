// V6.5 (P288c; the founder at CP 2: "Fix the poster only"): `drawPoster` sets its scene for a poster
// (`poster: true`), so the render session draws the hook title off the face (`Scene::poster_frame`);
// the scene is otherwise the short's, at the poster's profile. V6.4's `poster.test.ts` proves the rest.

import { beforeEach, describe, expect, it, vi } from "vitest";

import type { WorkerState } from "./export-job";

const scenes: Record<string, unknown>[] = [];

class FakeCanvas {
  constructor(
    readonly width: number,
    readonly height: number,
  ) {}
  transferToImageBitmap() {
    return { close: () => undefined };
  }
  getContext() {
    return { drawImage: () => undefined };
  }
  convertToBlob() {
    return Promise.resolve(new Blob(["jpeg"], { type: "image/jpeg" }));
  }
}

const { drawPoster } = await import("./preview-job");

function worker(): WorkerState {
  const session = {
    frame_count: () => 900,
    source_at: (t: number) => ({ at: t }),
    attach_canvas: () => undefined,
    set_scene: (s: Record<string, unknown>) => scenes.push(s),
    render_frame: () => undefined,
  };
  const state = {
    session,
    downscaled: false,
    api: { previewProfile: () => ({ width: 1080, height: 1920, fps: 30 }) },
    source: {
      frameAtBlocking: () => Promise.resolve({}),
      whileSessionHeld: <T>(f: () => T) => Promise.resolve(f()),
    },
  };
  return {
    opened: () => state,
    scene: () => ({ edit: { style: "bold" }, frame: [{ at: 0 }] }),
    previewCanvas: () => undefined,
  } as unknown as WorkerState;
}

beforeEach(() => {
  scenes.length = 0;
  vi.stubGlobal("OffscreenCanvas", FakeCanvas);
});

describe("drawPoster (P288c)", () => {
  it("sets the short's scene for a poster, at the poster's profile", async () => {
    await drawPoster({ atMs: 1_700, width: 360 }, worker());
    expect(scenes).toHaveLength(1);
    expect(scenes[0]).toMatchObject({ poster: true, edit: { style: "bold" }, frame: [{ at: 0 }], profile: { width: 360, height: 640 } });
  });
});
