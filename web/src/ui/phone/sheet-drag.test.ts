// App (docs/app P469): which stop a released sheet goes to.
import { describe, expect, it } from "vitest";

import { settleAt } from "./sheet-drag";

/** Full, half and peek, as places down from the top. */
const STOPS = [0, 128, 208];

describe("where a released sheet settles", () => {
  it("goes back after a short slow drag", () => {
    expect(settleAt(STOPS, 128, 128 - 55, 0)).toBe(128);
    expect(settleAt(STOPS, 128, 128 + 40, 100)).toBe(128);
  });
  it("goes to the next stop after 56 px, and to a farther one that is nearer", () => {
    expect(settleAt(STOPS, 208, 208 - 57, 0)).toBe(128);
    expect(settleAt(STOPS, 208, 20, 0)).toBe(0);
    expect(settleAt(STOPS, 0, 60, 0)).toBe(128);
  });
  it("goes the way it was thrown, from where it is", () => {
    expect(settleAt(STOPS, 128, 120, -300)).toBe(0);
    expect(settleAt(STOPS, 208, 100, -300)).toBe(0);
    expect(settleAt(STOPS, 0, 10, 126)).toBe(128);
    // Pulled up and thrown down again.
    expect(settleAt(STOPS, 128, 90, 400)).toBe(128);
  });
  it("stays at the last stop when thrown beyond it", () => {
    expect(settleAt(STOPS, 208, 208, 900)).toBe(208);
    expect(settleAt(STOPS, 0, 0, -900)).toBe(0);
  });
});
