// V6.7 (P354b, CP 1 Q10, D-758): a play waits for the sound's reads of the
// render worker, at most `STEREO_READS_WAIT_MS`; at once when none are under way.

import { afterEach, describe, expect, it, vi } from "vitest";

import { readingStereo, STEREO_READS_WAIT_MS, stereoReadsDone } from "./stereo-reads";

afterEach(() => {
  vi.useRealTimers();
});

describe("stereoReadsDone", () => {
  it("at once when no reads are under way", async () => {
    let done = false;
    void stereoReadsDone().then(() => (done = true));
    await Promise.resolve();
    await Promise.resolve();
    expect(done).toBe(true);
  });

  it("when the reads are done, and after that at once again", async () => {
    let end: () => void = () => undefined;
    readingStereo(new Promise<void>((resolve) => (end = resolve)));
    let done = false;
    const waiting = stereoReadsDone(60_000).then(() => (done = true));
    await Promise.resolve();
    expect(done).toBe(false);
    end();
    await waiting;
    expect(done).toBe(true);
    await expect(stereoReadsDone(60_000)).resolves.toBeUndefined();
  });

  it("never longer than STEREO_READS_WAIT_MS (milliseconds, never the music itself)", async () => {
    vi.useFakeTimers();
    readingStereo(new Promise<void>(() => undefined));
    let done = false;
    void stereoReadsDone().then(() => (done = true));
    await vi.advanceTimersByTimeAsync(STEREO_READS_WAIT_MS - 1);
    expect(done).toBe(false);
    await vi.advanceTimersByTimeAsync(1);
    expect(done).toBe(true);
    expect(STEREO_READS_WAIT_MS).toBeLessThanOrEqual(250);
    readingStereo(Promise.resolve());
  });

  it("a later ask's reads replace an earlier's; a failed read is done", async () => {
    let first: () => void = () => undefined;
    readingStereo(new Promise<void>((resolve) => (first = resolve)));
    readingStereo(Promise.reject(new Error("refused")));
    await expect(stereoReadsDone(60_000)).resolves.toBeUndefined();
    first();
  });
});
