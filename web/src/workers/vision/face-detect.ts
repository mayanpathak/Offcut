// V6.5 (v6.5implementation D-625; docs/v6.5/face-model.md): the face detector's
// arithmetic, with no runtime in it: the size of the picture it is given, the
// tensor made from that picture, and the faces read back from its twelve
// outputs. The model is YuNet: per cell of three grids (strides 8, 16, 32) a
// score, a box and five points (right eye, left eye, nose, right and left
// mouth corner), all relative to the cell.

import { type FaceBox, VISION_LIMITS } from "../../gen/domain";

/** The picture's long side, as the detector sees it (TE-23: every window face is found at 640). */
export const DETECT_LONG_SIDE = 640;
/** Each side of the detector's picture is a multiple of its largest stride. */
const STRIDE_MAX = 32;
const STRIDES = [8, 16, 32] as const;
/** A find under this score is noise and is not kept; `offcut-vision` decides which finds are sure. */
export const MIN_FACE_SCORE = 0.3;
/** Two boxes that overlap more than this are one face: the better one is kept. */
const OVERLAP_MAX = 0.3;

/** How a frame of `width` x `height` is given to the detector: scaled by `scale` into the top-left of `inW` x `inH`. */
export type DetectFrame = { width: number; height: number; scale: number; inW: number; inH: number };

/** The detector's picture for a frame: 640 on its long side, each side rounded up to a multiple of 32. */
export function detectFrame(width: number, height: number): DetectFrame {
  const scale = DETECT_LONG_SIDE / Math.max(width, height, 1);
  const side = (v: number): number => Math.max(STRIDE_MAX, Math.ceil((v * scale) / STRIDE_MAX) * STRIDE_MAX);
  return { width, height, scale, inW: side(width), inH: side(height) };
}

/** The detector's input from the picture's RGBA bytes: three planes, blue then green then red, 0 to 255. */
export function toTensor(rgba: Uint8ClampedArray, inW: number, inH: number): Float32Array {
  const n = inW * inH;
  const planes = new Float32Array(3 * n);
  for (let i = 0, p = 0; i < n; i += 1, p += 4) {
    planes[i] = rgba[p + 2] ?? 0;
    planes[n + i] = rgba[p + 1] ?? 0;
    planes[2 * n + i] = rgba[p] ?? 0;
  }
  return planes;
}

/** One output of the detector, by its name (`cls_8`, `obj_8`, `bbox_8`, `kps_8`, and the same for 16 and 32). */
export type DetectOutputs = (name: string) => ArrayLike<number> | undefined;

type Found = { x: number; y: number; w: number; h: number; score: number; eyesY: number; mouthY: number };

const share = (v: number): number => Math.min(1, Math.max(0, v));

function overlap(a: Found, b: Found): number {
  const w = Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x));
  const h = Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));
  const both = w * h;
  const either = a.w * a.h + b.w * b.h - both;
  return either <= 0 ? 0 : both / either;
}

/**
 * The faces in the detector's outputs for `frame`: every cell scored at least
 * `MIN_FACE_SCORE`, overlapping boxes thinned to the better one, the largest
 * `MAX_FACES_PER_SAMPLE` kept, largest first. Rectangles and heights are
 * shares of the frame (D-632).
 */
export function decodeFaces(outputs: DetectOutputs, frame: DetectFrame): FaceBox[] {
  const found: Found[] = [];
  for (const stride of STRIDES) {
    const cls = outputs(`cls_${String(stride)}`);
    const obj = outputs(`obj_${String(stride)}`);
    const box = outputs(`bbox_${String(stride)}`);
    const kps = outputs(`kps_${String(stride)}`);
    if (cls === undefined || obj === undefined || box === undefined || kps === undefined) {
      continue;
    }
    const cols = frame.inW / stride;
    const rows = frame.inH / stride;
    for (let r = 0; r < rows; r += 1) {
      for (let c = 0; c < cols; c += 1) {
        const i = r * cols + c;
        const score = Math.sqrt(share(cls[i] ?? 0) * share(obj[i] ?? 0));
        if (score < MIN_FACE_SCORE) {
          continue;
        }
        const w = Math.exp(box[4 * i + 2] ?? 0) * stride;
        const h = Math.exp(box[4 * i + 3] ?? 0) * stride;
        const point = (k: number): number => ((kps[10 * i + 2 * k + 1] ?? 0) + r) * stride;
        found.push({
          x: (c + (box[4 * i] ?? 0)) * stride - w / 2,
          y: (r + (box[4 * i + 1] ?? 0)) * stride - h / 2,
          w,
          h,
          score,
          eyesY: (point(0) + point(1)) / 2,
          mouthY: (point(3) + point(4)) / 2,
        });
      }
    }
  }
  const kept: Found[] = [];
  for (const face of found.sort((a, b) => b.score - a.score)) {
    if (kept.every((other) => overlap(other, face) < OVERLAP_MAX)) {
      kept.push(face);
    }
  }
  // From the detector's picture to shares of the frame.
  const fw = frame.width * frame.scale;
  const fh = frame.height * frame.scale;
  return kept
    .sort((a, b) => b.w * b.h - a.w * a.h)
    .slice(0, VISION_LIMITS.MAX_FACES_PER_SAMPLE)
    .map((face) => {
      const x = share(face.x / fw);
      const y = share(face.y / fh);
      return {
        rect: { x, y, w: Math.min(1 - x, share(face.w / fw)), h: Math.min(1 - y, share(face.h / fh)) },
        eyes_y: share(face.eyesY / fh),
        mouth_y: share(face.mouthY / fh),
        score: share(face.score),
      };
    });
}
