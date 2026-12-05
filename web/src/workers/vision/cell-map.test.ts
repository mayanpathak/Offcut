// V6.5 (P288a): a sample's cell map, what the core reads to find a speaker's window and cut it out of a
// Split's screen: edges, change since the sample before in time, colour; laid end to end in the order of
// the samples, or not at all.

import { describe, expect, it } from "vitest";

import { VISION_LIMITS } from "../../gen/domain";
import { cellMap, mapsFor, movedInto } from "./cell-map";

const COLS = VISION_LIMITS.CELL_COLS;
const ROWS = VISION_LIMITS.CELL_ROWS;
const CELLS = COLS * ROWS;
// A grid of 64 x 36 points: two points a cell each way, the picture read at every point (step 1).
const GW = 64;
const GH = 36;

/** A picture of `GW` x `GH` pixels and its luma grid, each pixel `rgb(x, y)`. */
function picture(rgb: (x: number, y: number) => [number, number, number]): { rgba: Uint8ClampedArray; grid: Uint8Array } {
  const rgba = new Uint8ClampedArray(GW * GH * 4);
  const grid = new Uint8Array(GW * GH);
  for (let y = 0; y < GH; y += 1) {
    for (let x = 0; x < GW; x += 1) {
      const [r, g, b] = rgb(x, y);
      rgba.set([r, g, b, 255], (y * GW + x) * 4);
      grid[y * GW + x] = Math.round(0.299 * r + 0.587 * g + 0.114 * b);
    }
  }
  return { rgba, grid };
}

const cellOf = (x: number, y: number): number => Math.floor(y / 2) * COLS + Math.floor(x / 2);

describe("cellMap", () => {
  it("gives each cell its edge share and its mean colour, and leaves the change block at 0", () => {
    // Navy, with a white bar two points wide down the middle (columns 32 and 33: cell 16).
    const { rgba, grid } = picture((x) => (x === 32 || x === 33 ? [255, 255, 255] : [10, 20, 40]));
    const map = cellMap(rgba, GW, 1, grid, GW, 32);
    expect(map.length).toBe(VISION_LIMITS.CELL_MAP_BYTES);
    // The bar's own cell: its right-hand points step down to navy (an edge), its left ones do not.
    expect(map[cellOf(32, 10)]).toBe(128);
    // The cell before it: its right-hand points step up to the bar.
    expect(map[cellOf(30, 10)]).toBe(128);
    // A plain cell: no edge, the navy itself.
    expect(map[cellOf(4, 4)]).toBe(0);
    expect([...map.slice(2 * CELLS + 3 * cellOf(4, 4), 2 * CELLS + 3 * cellOf(4, 4) + 3)]).toEqual([10, 20, 40]);
    expect([...map.slice(2 * CELLS + 3 * cellOf(32, 4), 2 * CELLS + 3 * cellOf(32, 4) + 3)]).toEqual([255, 255, 255]);
    expect(map.slice(CELLS, 2 * CELLS).every((v) => v === 0)).toBe(true);
  });
});

describe("movedInto", () => {
  it("marks the share of each cell's points that changed two levels or more", () => {
    const before = picture(() => [100, 100, 100]).grid;
    // One point of the top-left cell changes by 2 (a change), one of the next by 1 (not one).
    const now = Uint8Array.from(before);
    now[0] = (now[0] ?? 0) + 2;
    now[2] = (now[2] ?? 0) + 1;
    const map = new Uint8Array(VISION_LIMITS.CELL_MAP_BYTES);
    movedInto(map, before, now, GW, 2);
    expect(map[CELLS + 0]).toBe(64);
    expect(map[CELLS + 1]).toBe(0);
    // Nothing to measure against: no change anywhere.
    map.fill(9, CELLS, 2 * CELLS);
    movedInto(map, undefined, now, GW, 2);
    expect(map.slice(CELLS, 2 * CELLS).every((v) => v === 0)).toBe(true);
  });
});

describe("mapsFor", () => {
  const one = (at: number, grey: number) => {
    const { rgba, grid } = picture(() => [grey, grey, grey]);
    return { sample: { at }, grid, map: cellMap(rgba, GW, 1, grid, GW, 32), cols: GW };
  };

  it("lays the maps end to end in the samples' order, each changed against the sample before in time", () => {
    // Taken out of time order, as the pass reads keyframes first.
    const late = one(400, 120);
    const early = one(0, 100);
    const middle = one(200, 100);
    const samples = [early.sample, middle.sample, late.sample];
    const out = mapsFor(samples, [late, early, middle], 2);
    const bytes = VISION_LIMITS.CELL_MAP_BYTES;
    expect(out.length).toBe(3 * bytes);
    // The first in time has nothing before it; the second is the same picture; the third all changed.
    expect(out[CELLS]).toBe(0);
    expect(out[bytes + CELLS]).toBe(0);
    expect(out[2 * bytes + CELLS]).toBe(255);
    // Each map is its own sample's: the third is the lighter grey.
    expect(out[2 * bytes + 2 * CELLS]).toBe(120);
  });

  it("gives nothing when a sample has no map, so the core cuts nothing", () => {
    const a = one(0, 100);
    expect(mapsFor([a.sample, { at: 200 }], [a], 2).length).toBe(0);
  });
});
