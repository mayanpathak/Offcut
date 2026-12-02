// V6.4 (D-586, P261): `drawPoster` with a fake session and canvases: the
// frame at the asked time, drawn on a canvas of its own at 360 px wide in the
// preview's shape, with the scene's captions (its scene, at the poster's
// profile), encoded JPEG at 0.8; the preview canvas is not restored (none is
// needed: the queue closes the session next). WebGPU drawing itself is
// proven in P268's spec, with real workers.

import { beforeEach, describe, expect, it, vi } from "vitest";

import type { WorkerState } from "./export-job";

const m = vi.hoisted(() => ({
  calls: [] as string[],
  canvases: [] as { width: number; height: number }[],
  blobOptions: [] as unknown[],
}));

class FakeCanvas {
  constructor(
    readonly width: number,
    readonly height: number,
  ) {
    m.canvases.push({ width, height });
  }
  transferToImageBitmap() {
    m.calls.push("transferToImageBitmap");
    return { close: () => m.calls.push("bitmap.close") };
  }
  getContext(kind: string) {
    m.calls.push(`getContext:${kind}`);
    return { drawImage: () => m.calls.push("drawImage") };
  }
  convertToBlob(o: unknown) {
    m.calls.push("convertToBlob");
    m.blobOptions.push(o);
    return Promise.resolve(new Blob(["jpeg"], { type: "image/jpeg" }));
  }
}

const { drawPoster } = await import("./preview-job");

function worker(o: { scene?: boolean } = {}): WorkerState {
  const session = {
    frame_count: () => 900,
    source_at: (t: number) => {
      m.calls.push(`source_at:${String(t)}`);
      return { at: t };
    },
    attach_canvas: (_c: unknown, w: number, h: number) => m.calls.push(`attach_canvas:${String(w)}x${String(h)}`),
    set_scene: (s: { profile: { width: number; height: number }; edit: unknown }) =>
      m.calls.push(`set_scene:${String(s.profile.width)}x${String(s.profile.height)}:${JSON.stringify(s.edit)}`),
    render_frame: () => m.calls.push("render_frame"),
  };
  const state = {
    session,
    downscaled: false,
    api: { previewProfile: () => ({ width: 1080, height: 1920, fps: 30 }) },
    source: {
      frameAtBlocking: () => {
        m.calls.push("frameAtBlocking");
        return Promise.resolve({});
      },
      whileSessionHeld: <T>(f: () => T) => Promise.resolve(f()),
    },
  };
  return {
    opened: () => state,
    scene: () => (o.scene === false ? undefined : { edit: { style: "bold" } }),
    previewCanvas: () => undefined,
  } as unknown as WorkerState;
}

beforeEach(() => {
  m.calls.length = 0;
  m.canvases.length = 0;
  m.blobOptions.length = 0;
  vi.stubGlobal("OffscreenCanvas", FakeCanvas);
});

describe("drawPoster (D-586)", () => {
  it("draws the frame at the time on its own canvas, 360 wide in the preview's shape, with the scene, and encodes JPEG at 0.8", async () => {
    const blob = await drawPoster({ atMs: 1_700, width: 360 }, worker());
    expect(blob.type).toBe("image/jpeg");
    expect(m.canvases).toEqual([
      { width: 360, height: 640 },
      { width: 360, height: 640 },
    ]);
    expect(m.calls).toEqual([
      "source_at:1700",
      "frameAtBlocking",
      "attach_canvas:360x640",
      'set_scene:360x640:{"style":"bold"}',
      "render_frame",
      "transferToImageBitmap",
      "getContext:2d",
      "drawImage",
      "convertToBlob",
      "bitmap.close",
    ]);
    expect(m.blobOptions).toEqual([{ type: "image/jpeg", quality: 0.8 }]);
  });

  it("needs no preview canvas, and restores none", async () => {
    await drawPoster({ atMs: 0, width: 360 }, worker());
    expect(m.calls.filter((c) => c.startsWith("attach_canvas"))).toHaveLength(1);
    expect(m.calls.filter((c) => c.startsWith("set_scene"))).toHaveLength(1);
  });

  it("without a scene it fails, and draws nothing", async () => {
    await expect(drawPoster({ atMs: 0, width: 360 }, worker({ scene: false }))).rejects.toThrow();
    expect(m.calls).toEqual([]);
  });
});
