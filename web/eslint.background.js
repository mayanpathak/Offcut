// V6.11 (v6.11implementation §4, §15.2): what this release's files may import, in the form of `eslint.brand.js`.
// `eslint.layers.js` hands these on (`eslint.config.js` is at the line limit and takes everything from there). Each
// edge is refused without its row; each prompt adds its own (the SAB, "During implementation" 12).

/** `to` and `fromFile` are `eslint.config.js`' own helpers. */
export function backgroundPolicies(_to, _fromFile) {
  return [];
}
