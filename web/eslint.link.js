// The Link release (docs/link/linkimplementation.md section 4; As read (P370)): what its files may import, and which of
// them call `fetch`, in the form of `eslint.config.js` (which is at the line limit, as `eslint.sound.js` says).

/** The only new files that call `fetch`: the helper's client, and the worker that stores the helper's file (D-784, D-797). */
export const LINK_FETCH_FILES = ["src/net/helper-client.ts", "src/workers/link.worker.ts"];

/** The link's edges between layers, in the form of `soundPolicies`: `to` and `fromFile` are `eslint.config.js`' own helpers. */
export function linkPolicies(to, fromFile) {
  return [
    // P371 (D-791, plan section 11): the copy and the store name the helper's codes: their types, never the client's code.
    { from: fromFile("copy", "link.ts"), allow: { to: to("net", "helper-types.ts"), dependency: { kind: "type" } } },
    { from: fromFile("state", "link-store.ts"), allow: { to: to("net", "helper-types.ts"), dependency: { kind: "type" } } },
    // P372 (D-797): the download worker writes the link folder's video, with the fields every request to the helper has.
    { from: fromFile("workers", "link.worker.ts"), allow: [{ to: to("persistence", "link-opfs.ts") }, { to: to("net", "helper-init.ts") }] },
  ];
}
