// V6.9 P442 (D-935, D-930): the meter's store. What is left is never below zero; without numbers nothing holds.

import { beforeEach, describe, expect, it } from "vitest";

import { leftOf, meterHolds, setMeter, setUnused, useMeterStore } from "./meter-store";

const usage = (used: number, limit: number, stopped = false) => ({ requests: { used, limit }, styling: { used: 0, limit: 300 }, stopped });

beforeEach(() => {
  useMeterStore.setState({ on: null, usage: null, unused: null });
});

describe("the meter's store (P442)", () => {
  it("starts with nothing known", () => {
    expect(useMeterStore.getState()).toEqual({ on: null, usage: null, unused: null });
  });

  it("holds what a read found, and what the last failed request left", () => {
    setMeter(true, usage(3, 100));
    setUnused(true);
    expect(useMeterStore.getState()).toEqual({ on: true, usage: usage(3, 100), unused: true });
    setMeter(true, null);
    expect(useMeterStore.getState().usage).toBeNull();
    setUnused(null);
    expect(useMeterStore.getState().unused).toBeNull();
  });

  it("what is left is never below zero: `used` can be over `limit`", () => {
    expect(leftOf({ used: 3, limit: 100 })).toBe(97);
    expect(leftOf({ used: 100, limit: 100 })).toBe(0);
    expect(leftOf({ used: 41, limit: 3 })).toBe(0);
  });

  it("holds the AI back at the money stop and with no request left; never without numbers", () => {
    expect(meterHolds(null)).toBe(false);
    expect(meterHolds(usage(2, 3))).toBe(false);
    expect(meterHolds(usage(3, 3))).toBe(true);
    expect(meterHolds(usage(41, 3))).toBe(true);
    expect(meterHolds(usage(0, 100, true))).toBe(true);
  });
});
