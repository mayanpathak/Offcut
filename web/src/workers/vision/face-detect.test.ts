// V6.5 (v6.5implementation D-625): the detector's arithmetic: the size of its
// picture, the tensor's planes, and the faces read back from its outputs.

import { describe, expect, it } from "vitest";

import { decodeFaces, DETECT_LONG_SIDE, type DetectFrame, detectFrame, MIN_FACE_SCORE, toTensor } from "./face-detect";

describe("detectFrame", () => {
  it("is 640 on the long side with each side a multiple of 32", () => {
    expect(detectFrame(1920, 1080)).toEqual({ width: 1920, height: 1080, scale: 1 / 3, inW: 640, inH: 384 });
    expect(detectFrame(1280, 720)).toEqual({ width: 1280, height: 720, scale: 0.5, inW: 640, inH: 384 });
    expect(detectFrame(1080, 1920)).toEqual({ width: 1080, height: 1920, scale: 1 / 3, inW: 384, inH: 640 });
    expect(detectFrame(3840, 2160)).toMatchObject({ inW: 640, inH: 384 });
    expect(detectFrame(1920, 960)).toMatchObject({ inW: 640, inH: 320 });
    expect(detectFrame(640, 640)).toMatchObject({ scale: 1, inW: 640, inH: 640 });
    expect(DETECT_LONG_SIDE).toBe(640);
  });

  it("never gives a side of 0, whatever it is asked", () => {
    for (const [w, h] of [[1, 1], [4000, 10], [0, 0], [2, 4000]] as const) {
      const frame = detectFrame(w, h);
      expect(frame.inW % 32).toBe(0);
      expect(frame.inH % 32).toBe(0);
      expect(frame.inW).toBeGreaterThanOrEqual(32);
      expect(frame.inH).toBeGreaterThanOrEqual(32);
    }
  });
});

describe("toTensor", () => {
  it("gives three planes, blue then green then red, each value as it was", () => {
    // Two pixels: (r 10, g 20, b 30) and (r 40, g 50, b 60).
    const rgba = new Uint8ClampedArray([10, 20, 30, 255, 40, 50, 60, 255]);
    expect(Array.from(toTensor(rgba, 2, 1))).toEqual([30, 60, 20, 50, 10, 40]);
  });
});

/** The outputs of a detector that found nothing, for a picture of `inW` x `inH`, which a test then fills. */
function emptyOutputs(frame: DetectFrame) {
  const tables = new Map<string, Float32Array>();
  for (const stride of [8, 16, 32]) {
    const cells = (frame.inW / stride) * (frame.inH / stride);
    tables.set(`cls_${String(stride)}`, new Float32Array(cells));
    tables.set(`obj_${String(stride)}`, new Float32Array(cells));
    tables.set(`bbox_${String(stride)}`, new Float32Array(cells * 4));
    tables.set(`kps_${String(stride)}`, new Float32Array(cells * 10));
  }
  return {
    read: (name: string) => tables.get(name),
    /** A face of `w` x `h` px of the detector's picture, centred on cell (`col`, `row`) of `stride`. */
    put(stride: 8 | 16 | 32, col: number, row: number, w: number, h: number, cls: number, obj = 1): void {
      const i = row * (frame.inW / stride) + col;
      const set = (name: string, at: number, value: number): void => {
        const table = tables.get(`${name}_${String(stride)}`);
        if (table !== undefined) {
          table[at] = value;
        }
      };
      set("cls", i, cls);
      set("obj", i, obj);
      // The centre half a cell in; the size as the logarithm of cells.
      set("bbox", 4 * i, 0.5);
      set("bbox", 4 * i + 1, 0.5);
      set("bbox", 4 * i + 2, Math.log(w / stride));
      set("bbox", 4 * i + 3, Math.log(h / stride));
      // Eyes a quarter of the height above the centre, mouth corners a quarter below.
      const eye = 0.5 - h / 4 / stride;
      const mouth = 0.5 + h / 4 / stride;
      for (const [k, y] of [[0, eye], [1, eye], [2, 0.5], [3, mouth], [4, mouth]] as const) {
        set("kps", 10 * i + 2 * k, 0.5);
        set("kps", 10 * i + 2 * k + 1, y);
      }
    },
  };
}

describe("decodeFaces", () => {
  const frame = detectFrame(1280, 720);

  it("finds nothing in outputs that hold nothing, or that are not there", () => {
    expect(decodeFaces(emptyOutputs(frame).read, frame)).toEqual([]);
    expect(decodeFaces(() => undefined, frame)).toEqual([]);
  });

  it("reads one face as shares of the frame, with its eyes and its mouth", () => {
    const outputs = emptyOutputs(frame);
    // Stride 16, cell (20, 11): centre (328, 184) px of 640 x 360; 128 x 160 px.
    outputs.put(16, 20, 11, 128, 160, 0.81);
    const faces = decodeFaces(outputs.read, frame);
    expect(faces).toHaveLength(1);
    const face = faces[0];
    expect(face?.score).toBeCloseTo(0.9, 5);
    expect(face?.rect.x).toBeCloseTo((328 - 64) / 640, 5);
    expect(face?.rect.y).toBeCloseTo((184 - 80) / 360, 5);
    expect(face?.rect.w).toBeCloseTo(128 / 640, 5);
    expect(face?.rect.h).toBeCloseTo(160 / 360, 5);
    expect(face?.eyes_y).toBeCloseTo((184 - 40) / 360, 5);
    expect(face?.mouth_y).toBeCloseTo((184 + 40) / 360, 5);
  });

  it("scores a cell by both of its outputs and drops what is under the least score", () => {
    const outputs = emptyOutputs(frame);
    outputs.put(16, 5, 5, 64, 64, 0.5, 0.5);
    outputs.put(16, 30, 15, 64, 64, 0.2, 0.2);
    const faces = decodeFaces(outputs.read, frame);
    expect(faces).toHaveLength(1);
    expect(faces[0]?.score).toBeCloseTo(0.5, 5);
    expect(0.2).toBeLessThan(MIN_FACE_SCORE);
  });

  it("keeps the better of two boxes on one face, from any two grids", () => {
    const outputs = emptyOutputs(frame);
    outputs.put(16, 20, 11, 128, 160, 0.64);
    // The same place seen by the coarser grid: cell (10, 5) of stride 32 is centred at (336, 176).
    outputs.put(32, 10, 5, 128, 160, 0.9);
    const faces = decodeFaces(outputs.read, frame);
    expect(faces).toHaveLength(1);
    expect(faces[0]?.score).toBeCloseTo(Math.sqrt(0.9), 5);
  });

  it("keeps two faces apart, the larger first, and at most four", () => {
    const outputs = emptyOutputs(frame);
    outputs.put(16, 6, 8, 60, 70, 0.9);
    outputs.put(16, 30, 8, 120, 150, 0.7);
    const two = decodeFaces(outputs.read, frame);
    expect(two).toHaveLength(2);
    expect((two[0]?.rect.w ?? 0) > (two[1]?.rect.w ?? 0)).toBe(true);

    const crowd = emptyOutputs(frame);
    [20, 30, 40, 50, 60, 70].forEach((size, k) => {
      crowd.put(8, 6 + k * 12, 20, size, size, 0.9);
    });
    const kept = decodeFaces(crowd.read, frame);
    expect(kept).toHaveLength(4);
    expect(kept.map((face) => Math.round(face.rect.w * 640))).toEqual([70, 60, 50, 40]);
  });

  it("keeps a box at the frame's edge inside the frame", () => {
    const outputs = emptyOutputs(frame);
    outputs.put(32, 0, 0, 200, 200, 0.9);
    outputs.put(32, 19, 10, 200, 200, 0.9);
    for (const face of decodeFaces(outputs.read, frame)) {
      for (const v of [face.rect.x, face.rect.y, face.rect.w, face.rect.h, face.eyes_y, face.mouth_y]) {
        expect(v).toBeGreaterThanOrEqual(0);
        expect(v).toBeLessThanOrEqual(1);
      }
      expect(face.rect.x + face.rect.w).toBeLessThanOrEqual(1 + 1e-6);
      expect(face.rect.y + face.rect.h).toBeLessThanOrEqual(1 + 1e-6);
    }
  });
});
