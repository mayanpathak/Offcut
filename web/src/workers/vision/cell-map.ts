// V6.5 (P288a): a sample's cell map, for the core's rule that cuts a Split's screen so its speaker's
// window is not shown twice (offcut-vision `window.rs`). The picture's stat grid cut in
// CELL_COLS x CELL_ROWS cells; per cell, three blocks of bytes: its edge share, its share of points
// changed since the sample before in time (both 0 to 255), and its mean red, green and blue. Numbers
// measured from the picture, kept in this worker and handed to the core; never stored or sent (INV-28).
import { VISION_LIMITS } from "../../gen/domain";

const COLS = VISION_LIMITS.CELL_COLS;
const ROWS = VISION_LIMITS.CELL_ROWS;
const CELLS = COLS * ROWS;

/** The cell of each point of a `cols` x `rows` grid. */
function cellIndex(cols: number, rows: number): Uint16Array {
  const out = new Uint16Array(cols * rows);
  for (let r = 0; r < rows; r += 1) {
    const cr = Math.min(ROWS - 1, Math.floor((r * ROWS) / rows));
    for (let c = 0; c < cols; c += 1) {
      out[r * cols + c] = cr * COLS + Math.min(COLS - 1, Math.floor((c * COLS) / cols));
    }
  }
  return out;
}

let cached: { cols: number; rows: number; index: Uint16Array } | undefined;
function cellsOf(cols: number, rows: number): Uint16Array {
  if (cached?.cols !== cols || cached.rows !== rows) {
    cached = { cols, rows, index: cellIndex(cols, rows) };
  }
  return cached.index;
}

/**
 * The map of a picture whose stat grid is `grid` (`cols` wide), read at every `step`th pixel of the
 * `inW`-wide `rgba`: edges (a point `edgeLuma` or more from its right or lower neighbour, as the
 * sample's own `edges`) and colour. Its change block is left at 0 until `movedInto`.
 */
export function cellMap(rgba: Uint8ClampedArray, inW: number, step: number, grid: Uint8Array, cols: number, edgeLuma: number): Uint8Array {
  const rows = Math.max(1, Math.floor(grid.length / Math.max(1, cols)));
  const index = cellsOf(cols, rows);
  const points = new Uint32Array(CELLS);
  const edges = new Uint32Array(CELLS);
  const rgb = new Uint32Array(3 * CELLS);
  for (let r = 0; r < rows; r += 1) {
    for (let c = 0; c < cols; c += 1) {
      const i = r * cols + c;
      const cell = index[i] ?? 0;
      const here = grid[i] ?? 0;
      const right = c + 1 === cols ? here : (grid[i + 1] ?? here);
      const below = grid[i + cols] ?? here;
      points[cell] = (points[cell] ?? 0) + 1;
      if (Math.abs(here - right) >= edgeLuma || Math.abs(here - below) >= edgeLuma) {
        edges[cell] = (edges[cell] ?? 0) + 1;
      }
      const p = (r * step * inW + c * step) * 4;
      rgb[3 * cell] = (rgb[3 * cell] ?? 0) + (rgba[p] ?? 0);
      rgb[3 * cell + 1] = (rgb[3 * cell + 1] ?? 0) + (rgba[p + 1] ?? 0);
      rgb[3 * cell + 2] = (rgb[3 * cell + 2] ?? 0) + (rgba[p + 2] ?? 0);
    }
  }
  const map = new Uint8Array(VISION_LIMITS.CELL_MAP_BYTES);
  for (let cell = 0; cell < CELLS; cell += 1) {
    const n = points[cell] ?? 0;
    if (n === 0) {
      continue;
    }
    map[cell] = Math.round((255 * (edges[cell] ?? 0)) / n);
    for (let k = 0; k < 3; k += 1) {
      map[2 * CELLS + 3 * cell + k] = Math.round((rgb[3 * cell + k] ?? 0) / n);
    }
  }
  return map;
}

/** Writes `map`'s change block: per cell, the share of `grid`'s points that moved `stillLuma` or more since `before`. */
export function movedInto(map: Uint8Array, before: Uint8Array | undefined, grid: Uint8Array, cols: number, stillLuma: number): void {
  if (before?.length !== grid.length || grid.length === 0) {
    map.fill(0, CELLS, 2 * CELLS);
    return;
  }
  const rows = Math.max(1, Math.floor(grid.length / Math.max(1, cols)));
  const index = cellsOf(cols, rows);
  const points = new Uint32Array(CELLS);
  const moved = new Uint32Array(CELLS);
  for (let i = 0; i < grid.length; i += 1) {
    const cell = index[i] ?? 0;
    points[cell] = (points[cell] ?? 0) + 1;
    if (Math.abs((grid[i] ?? 0) - (before[i] ?? 0)) >= stillLuma) {
      moved[cell] = (moved[cell] ?? 0) + 1;
    }
  }
  for (let cell = 0; cell < CELLS; cell += 1) {
    const n = points[cell] ?? 0;
    map[CELLS + cell] = n === 0 ? 0 : Math.round((255 * (moved[cell] ?? 0)) / n);
  }
}

/**
 * The maps of `samples` (in their order) laid end to end for the core, each change block against the
 * sample before in time. Empty when any sample has no map: the core then cuts nothing.
 */
export function mapsFor(
  samples: readonly object[],
  taken: readonly { sample: { at: number }; grid: Uint8Array; map: Uint8Array; cols: number }[],
  stillLuma: number,
): Uint8Array {
  const ordered = [...taken].sort((a, b) => a.sample.at - b.sample.at);
  ordered.forEach((one, i) => {
    movedInto(one.map, ordered[i - 1]?.grid, one.grid, one.cols, stillLuma);
  });
  const of = new Map<object, Uint8Array>(taken.map((t) => [t.sample, t.map]));
  const out = new Uint8Array(samples.length * VISION_LIMITS.CELL_MAP_BYTES);
  for (const [i, sample] of samples.entries()) {
    const map = of.get(sample);
    if (map === undefined) {
      return new Uint8Array(0);
    }
    out.set(map, i * VISION_LIMITS.CELL_MAP_BYTES);
  }
  return out;
}
