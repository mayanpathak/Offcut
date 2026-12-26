// V6.10 (v6.10implementation §4, §15.2): what this release's files may import, in the form of `eslint.control.js`.
// `eslint.layers.js` hands these on (`eslint.config.js` is at the line limit and takes everything from there). Each
// edge is refused without its row.

/** `to` and `fromFile` are `eslint.config.js`' own helpers. */
export function brandPolicies(to, fromFile) {
  return [
    // P544 (§6.6): the record's form is the store's own type.
    { from: fromFile("persistence", "brand-repo.ts", "brand-repo.test.ts"), allow: { to: to("state", "brand-store.ts"), dependency: { kind: "type" } } },
    // P544 (D-1148, D-1131): the start of the page, under the flag, by dynamic imports.
    { from: fromFile("usecases", "start-app.ts"), allow: [{ to: to("usecases", "device-account.ts") }, { to: to("usecases", "brand-account.ts") }] },
    { from: fromFile("usecases", "device-account.test.ts"), allow: { to: to("usecases", "start-app.ts") } },
    // P545 (D-1123): the drawn kit is made in one place, and moves in the editor's own queue or between two shorts.
    { from: fromFile("usecases", "device-account.ts", "apply-brand.ts"), allow: { to: to("usecases", "brand-colors.ts") } },
    { from: fromFile("usecases", "apply-brand.ts"), allow: [{ to: to("usecases", "review-update.ts") }, { to: to("usecases", "run-source-pipeline.ts") }] },
    // P548 (D-1129): a click that exports waits for the change.
    { from: fromFile("usecases", "after-brand.ts"), allow: { to: to("usecases", "apply-brand.ts") } },
    // P546 (§6.5): one change by the person.
    { from: fromFile("usecases", "set-brand.ts"), allow: [{ to: to("usecases", "apply-brand.ts") }, { to: to("usecases", "review-update.ts") }] },
    { from: fromFile("usecases", "brand-account.ts", "dev-faults.ts"), allow: { to: to("usecases", "apply-brand.ts") } },
    // P552 (D-1128): the list's pictures, by the pass that exists.
    { from: fromFile("usecases", "apply-brand.ts"), allow: { to: to("usecases", "brand-posters.ts") } },
    { from: fromFile("usecases", "brand-posters.ts"), allow: [{ to: to("usecases", "frame-existing.ts") }, { to: to("usecases", "prepare-shorts.ts") }] },
    // P549 (D-1127): an export made without the logo says so, in the brand's own words.
    { from: fromFile("usecases", "export-brolls.ts", "export-brolls.test.ts"), allow: { to: to("copy", "brand.ts") } },
    // P555 (D-1109): a new plan's switches, under the flag, by a dynamic import.
    { from: fromFile("usecases", "review-update.ts"), allow: { to: to("usecases", "carry-overrides.ts") } },
    { from: fromFile("usecases", "carry-overrides.ts", "carry-overrides.test.ts"), allow: { to: to("workers", "render/rules-hook-id.ts") } },
    // P557 (D-1108): a later batch marks that it asks.
    { from: fromFile("usecases", "ask-more.ts"), allow: { to: to("usecases", "cut-ask.ts") } },
  ];
}
