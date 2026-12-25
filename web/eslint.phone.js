// App (docs/app/appimplementation.md §4): what the phone's files may import beyond their layer, in the form of
// `eslint.control.js`; `eslint.layers.js` hands these on. Each edge is refused without its row, and each prompt that
// needs one adds it here. The start, the store and the boot need none: their layers allow what they import.

/** `to` and `fromFile` are `eslint.config.js`' own helpers. */
export function phonePolicies(_to, _fromFile) {
  return [];
}
