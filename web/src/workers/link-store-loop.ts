// The download worker's loop, without a browser in it (docs/link D-797): from a reader of bytes to a sink, in whole
// pieces, going on from the exact byte after a break.

import type { StoreResult } from "./link-protocol";

/** One write's size (H1b: in place, from a worker, in pieces of 4 MiB: 175 MB a second). */
export const PIECE_BYTES = 4 * 1024 * 1024;
/** How often a body that broke off is asked for again, from the byte it broke at, and the pause before. */
export const RESUMES = 3;
export const RESUME_PAUSE_MS = 1_000;
/** At most five a second. */
export const PROGRESS_EVERY_MS = 200;

export type LoopDeps = {
  /** The file's bytes from `from` on; rejects when they cannot be had. */
  open: (from: number) => Promise<{ read(): Promise<{ done: boolean; value?: Uint8Array | undefined }> }>;
  /** Writes the whole piece at `at`; throws when the storage refuses. */
  write: (piece: Uint8Array, at: number) => void;
  progress: (bytes: number) => void;
  now: () => number;
  pause: (ms: number) => Promise<void>;
  signal: AbortSignal;
};

export async function storeLoop(bytes: number, deps: LoopDeps): Promise<StoreResult> {
  const piece = new Uint8Array(PIECE_BYTES);
  let held = 0;
  let written = 0;
  let told = Number.NEGATIVE_INFINITY;
  /** False when the storage refuses. */
  const flush = (): boolean => {
    if (held === 0) {
      return true;
    }
    try {
      deps.write(piece.subarray(0, held), written);
    } catch {
      // A full disk, or a lock by another tab: both are the storage's refusal.
      return false;
    }
    written += held;
    held = 0;
    const now = deps.now();
    if (now - told >= PROGRESS_EVERY_MS) {
      told = now;
      deps.progress(written);
    }
    return true;
  };

  for (let resumes = 0; ; resumes += 1) {
    try {
      const body = await deps.open(written);
      for (;;) {
        const { done, value } = await body.read();
        if (deps.signal.aborted) {
          return { cancelled: true };
        }
        if (done) {
          if (!flush()) {
            return { failed: "storage" };
          }
          deps.progress(written);
          return written === bytes ? { ok: { bytes: written } } : { failed: "short" };
        }
        let rest = value ?? new Uint8Array(0);
        if (written + held + rest.length > bytes) {
          return { failed: "short" };
        }
        while (rest.length > 0) {
          const part = rest.subarray(0, PIECE_BYTES - held);
          piece.set(part, held);
          held += part.length;
          rest = rest.subarray(part.length);
          if (held === PIECE_BYTES && !flush()) {
            return { failed: "storage" };
          }
        }
      }
    } catch {
      // The body broke off, or could not be opened: what arrived is kept, and the rest is asked for again.
      if (deps.signal.aborted) {
        return { cancelled: true };
      }
      if (!flush()) {
        return { failed: "storage" };
      }
      if (resumes === RESUMES) {
        return { failed: "network" };
      }
      await deps.pause(RESUME_PAUSE_MS);
    }
  }
}
