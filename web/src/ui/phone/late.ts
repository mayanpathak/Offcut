// App (docs/app P531, the audit's 4.1): a part of a phone's screen that is fetched late. A phone's network misses a
// file now and then, and the one boundary around a phone's screens answers every failure by leaving phone mode, which
// loses a video that lives in memory. So a late part is asked for again before the failure is told, and the editor
// fetches its late parts when it opens, while the network that just brought the captions is still there.

const TRIES = 3;
const WAIT_MS = 800;

const parts: Array<() => Promise<unknown>> = [];

const rest = (ms: number): Promise<void> => new Promise((done) => setTimeout(done, ms));

/**
 * `load`, asked again after a failure: three tries in all, a short rest between them. Chrome fetches a module that
 * failed to load anew on the next `import()`. The part is remembered for `fetchLateParts`.
 */
export function late<T>(load: () => Promise<T>, waitMs: number = WAIT_MS): () => Promise<T> {
  const again = async (): Promise<T> => {
    for (let n = 1; ; n += 1) {
      try {
        return await load();
      } catch (error) {
        if (n >= TRIES) throw error;
        await rest(waitMs);
      }
    }
  };
  parts.push(again);
  return again;
}

/** Fetches every late part now. A failure here is silent: the part is asked for again when it is drawn. */
export function fetchLateParts(): void {
  for (const part of parts) {
    void part().catch(() => undefined);
  }
}
