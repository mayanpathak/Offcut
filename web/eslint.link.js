// The Link release (docs/link/linkimplementation.md section 4; As read (P370)): what its files may import, and which of
// them call `fetch`, in the form of `eslint.config.js` (which is at the line limit, as `eslint.sound.js` says).

/** The only new files that call `fetch`: the helper's client, and the worker that stores the helper's file (D-784, D-797). */
export const LINK_FETCH_FILES = ["src/net/helper-client.ts", "src/workers/link.worker.ts"];
