// App (docs/app P469, D-1088): a spring worked out, and the speed of a finger.
import { describe, expect, it } from "vitest";

import { CLOSE, Pace, SHEET, spring } from "./spring";

const stops = (easing: string): number[] => easing.slice("linear(".length, -1).split(", ").map(Number);

describe("spring", () => {
  it("begins where it is, ends where it goes, and says both in its curve", () => {
    const motion = spring(200, 0, 0);
    expect(motion?.at(0).place).toBeCloseTo(200);
    expect(motion?.at(5000)).toEqual({ place: 0, speed: 0 });
    const curve = stops(motion?.easing ?? "");
    expect(curve[0]).toBe(0);
    expect(curve.at(-1)).toBe(1);
  });

  it("swings a little over its end when it settles, and not when it closes", () => {
    expect(Math.max(...stops(spring(200, 0, 0, SHEET)?.easing ?? ""))).toBeGreaterThan(1.005);
    expect(Math.max(...stops(spring(0, 200, 0, CLOSE)?.easing ?? ""))).toBeLessThanOrEqual(1);
    expect(spring(0, 200, 0, CLOSE)?.duration).toBeLessThan(200);
  });

  it("starts with the finger's speed, and its curve is the same way as its formula", () => {
    const motion = spring(200, 0, -900);
    expect(motion?.at(0).speed).toBeLessThan(-850);
    expect(motion?.at(0).speed).toBeGreaterThan(-950);
    const curve = stops(motion?.easing ?? "");
    const middle = Math.floor(curve.length / 2);
    const ms = ((motion?.duration ?? 0) * middle) / (curve.length - 1);
    expect(200 - 200 * (curve[middle] ?? 0)).toBeCloseTo(motion?.at(ms).place ?? 0, 0);
  });

  it("is nothing for a way that cannot be seen, and does not explode on a short one", () => {
    expect(spring(100, 100.4, 3000)).toBeUndefined();
    expect(Math.max(...stops(spring(100, 102, 9000)?.easing ?? "").map(Math.abs))).toBeLessThan(3);
  });
});

describe("the finger's speed", () => {
  it("is read over the last 80 ms only", () => {
    const pace = new Pace();
    pace.mark(0, 0);
    pace.mark(500, 10);
    pace.mark(540, 50);
    expect(pace.speed(541)).toBeCloseTo(1000);
  });

  it("is none after a rest", () => {
    const pace = new Pace();
    pace.mark(0, 0);
    pace.mark(16, 100);
    expect(pace.speed(200)).toBe(0);
  });
});
