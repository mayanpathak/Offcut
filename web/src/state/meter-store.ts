// V6.9 (v6.9implementation D-935, D-930, AB-20; P442): what the page knows of
// the month's meter: whether the server counts by it, the numbers of
// `GET /ai/usage`, and whether the last request that failed left the count
// where it was. Filled by `usecases/read-meter.ts`. **No numbers means no
// counter and nothing blocked:** the meter off, nobody signed in, or the
// route failing all read as `usage: null`. Loaded only with `shorts_control` on.

import { create } from "zustand";

import type { AiUsageResponse } from "../gen/api";

export type MeterState = {
  /** What `/healthz` said of the meter; `null` until it was asked. */
  on: boolean | null;
  /** The month's numbers, or `null`: then no counter is shown and the page blocks nothing. */
  usage: AiUsageResponse | null;
  /**
   * After the last request for shorts that failed (D-930): `true` when the
   * count was read before and after and did not move, `false` when it moved,
   * `null` when that is not known. "Nothing was used." is said only for `true`.
   */
  unused: boolean | null;
};

export const useMeterStore = create<MeterState>(() => ({ on: null, usage: null, unused: null }));

/** What a read of the meter found. */
export function setMeter(on: boolean, usage: AiUsageResponse | null): void {
  useMeterStore.setState({ on, usage });
}

/** Whether the request that just failed was counted; `null` when a new request starts. */
export function setUnused(unused: boolean | null): void {
  useMeterStore.setState({ unused });
}

/** What is left of a line: never below zero, since `used` can be over `limit` (a paid month that became a free one). */
export function leftOf(line: { used: number; limit: number }): number {
  return Math.max(0, line.limit - line.used);
}

/** Whether the AI will choose no shorts now: the money stop, or no request left. `false` without numbers: nothing is blocked. */
export function meterHolds(usage: AiUsageResponse | null): boolean {
  return usage !== null && (usage.stopped || leftOf(usage.requests) === 0);
}
