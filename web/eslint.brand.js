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
  ];
}
