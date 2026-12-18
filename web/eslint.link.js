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
    // P373 (plan section 7): the link's use-case talks to the helper, runs the download worker, and hands the file to today's import.
    {
      from: fromFile("usecases", "import-link.ts", "import-link.test.ts"),
      allow: [
        { to: to("net", "helper-client.ts", "helper-types.ts") },
        { to: to("workers", "link-protocol.ts") },
        { to: to("usecases", "import-source.ts"), dependency: { specifiers: ["DropOutcome", "dropSource", "neededBytes", "SOURCE_WAKE_WAIT_MS", "startSource", "takeHandOff"] } },
      ],
    },
    // P374: the box's own questions: which codes may be tried again, and where the helper's setup file is.
    { from: fromFile("usecases", "link-page.ts"), allow: { to: to("net", "helper-types.ts", "helper-setup.ts") } },
    // P375 (D-801): the stored video goes on as a file the person dropped again.
    { from: fromFile("usecases", "resume-link.ts"), allow: { to: to("usecases", "continue-source.ts"), dependency: { specifiers: ["dropSameFile"] } } },
    // P372 (D-797): the download worker writes the link folder's video, with the fields every request to the helper has.
    { from: fromFile("workers", "link.worker.ts"), allow: [{ to: to("persistence", "link-opfs.ts") }, { to: to("net", "helper-init.ts") }] },
  ];
}
