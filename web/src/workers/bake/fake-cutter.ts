// V6.11 (P569): a stand-in for the cutter, in test builds only: an ellipse where
// a drawn figure stands. It needs no graphics chip and gives the same picture
// every time, so the steps around the cutter are tested without the model. The
// figure is whatever is painted in `FIGURE`; a picture without one gets an
// ellipse in its middle. `bake.worker.ts` loads this file only when the build
// takes the development faults, and a production build holds none of it.

import { type OpenCutter, Trouble } from "./cutter";

/** Stands in the file so that a build can be searched for it. */
export const FAKE_MARK = "an ellipse stands in for the cutter";
/** The drawn figure's colour: strong magenta, far from any wall of the test pictures. */
export const FIGURE = { r: 230, g: 30, b: 200 } as const;
/** The figure is looked for on a picture this long. */
const LOOK_PX = 160;
const NEAR = 90;

export type Box = { x0: number; y0: number; x1: number; y1: number };

/** The figure's box in shares of a `w` x `h` picture (`rgba`); the middle of the picture when there is none. */
export function figureBox(rgba: Uint8ClampedArray, w: number, h: number): Box {
  const box = { x0: w, y0: h, x1: -1, y1: -1 };
  for (let i = 0; i < w * h; i += 1) {
    const [r = 0, g = 0, b = 0] = rgba.subarray(i * 4, i * 4 + 3);
    if (Math.abs(r - FIGURE.r) + Math.abs(g - FIGURE.g) + Math.abs(b - FIGURE.b) < NEAR) {
      const x = i % w;
      const y = Math.floor(i / w);
      box.x0 = Math.min(box.x0, x);
      box.x1 = Math.max(box.x1, x);
      box.y0 = Math.min(box.y0, y);
      box.y1 = Math.max(box.y1, y);
    }
  }
  return box.x1 < 0 ? { x0: 0.3, y0: 0.2, x1: 0.7, y1: 1 } : { x0: box.x0 / w, y0: box.y0 / h, x1: (box.x1 + 1) / w, y1: (box.y1 + 1) / h };
}

export function openFakeCutter(): OpenCutter {
  const small = new OffscreenCanvas(1, 1);
  const out = new OffscreenCanvas(1, 1);
  const look = small.getContext("2d", { willReadFrequently: true });
  const draw = out.getContext("2d");
  if (look === null || draw === null) {
    throw new Trouble("failed", FAKE_MARK);
  }
  return {
    cut: (frame, { w, h }) => {
      const k = LOOK_PX / Math.max(w, h);
      small.width = Math.max(1, Math.round(w * k));
      small.height = Math.max(1, Math.round(h * k));
      look.drawImage(frame, 0, 0, small.width, small.height);
      const { x0, y0, x1, y1 } = figureBox(look.getImageData(0, 0, small.width, small.height).data, small.width, small.height);
      out.width = w;
      out.height = h;
      draw.fillStyle = "#000000";
      draw.fillRect(0, 0, w, h);
      draw.fillStyle = "#ffffff";
      draw.beginPath();
      draw.ellipse(((x0 + x1) / 2) * w, ((y0 + y1) / 2) * h, ((x1 - x0) / 2) * w, ((y1 - y0) / 2) * h, 0, 0, 2 * Math.PI);
      draw.fill();
      return Promise.resolve(out);
    },
    settled: () => Promise.resolve(),
    reset: () => undefined,
    close: () => undefined,
  };
}
