// V6.7 (v6.7implementation D-758; CP 1 Q10, P354b): the sound's reads of the
// render worker go before a play takes it. While the preview plays, the
// render worker answers only the preview's own calls (`duringPreview`), so a
// mix asked for then lost its suggestion and its cues and the preview went
// back to the voice alone (CP 1, twice). The swap says when its reads start
// and when they are done (`readingStereo`), and a play waits for them
// (`stereoReadsDone`), at most `STEREO_READS_WAIT_MS`: they take
// milliseconds. A play never waits for a download, a decode or a mix: those
// run beside it and the mix swaps in when it is ready.

/** The longest a play waits for the sound's reads of the render worker (D-758: milliseconds, never the music itself). */
export const STEREO_READS_WAIT_MS = 250;

/** The reads under way, until they settle. */
let pending: Promise<void> | undefined;

/** The swap's reads of the render worker are under way until `done` settles. */
export function readingStereo(done: Promise<void>): void {
  pending = done;
  const clear = (): void => {
    if (pending === done) {
      pending = undefined;
    }
  };
  done.then(clear, clear);
}

/** Resolves once the reads under way are done, or after `waitMs`; at once when none are. */
export function stereoReadsDone(waitMs: number = STEREO_READS_WAIT_MS): Promise<void> {
  const reads = pending;
  if (reads === undefined) {
    return Promise.resolve();
  }
  return new Promise((resolve) => {
    const timer = setTimeout(resolve, waitMs);
    const end = (): void => {
      clearTimeout(timer);
      resolve();
    };
    reads.then(end, end);
  });
}
