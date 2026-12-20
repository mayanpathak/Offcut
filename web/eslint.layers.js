// V6.8 (v6.8implementation §4, §15.2): what this release's files may import, in the form of `eslint.sound.js`.
// `eslint.config.js` is at the line limit, so it takes everything from here: the sound's and the link's edges with
// this release's after them, and the files that may call `fetch`.

import { LINK_FETCH_FILES } from "./eslint.link.js";
import { soundPolicies as policiesBefore } from "./eslint.sound.js";

export { LINK_FETCH_FILES };

/** `to` and `fromFile` are `eslint.config.js`' own helpers. */
export function soundPolicies(to, fromFile) {
  return [
    ...policiesBefore(to, fromFile),
    // P396 (D-879): taking a clip in runs a worker of its own.
    { from: fromFile("usecases", "import-asset.ts", "import-asset.test.ts"), allow: { to: to("workers", "asset-protocol.ts") } },
    // P397: the box on screen adds its files through the one door.
    { from: fromFile("usecases", "asset-box.ts"), allow: { to: to("usecases", "import-asset.ts"), dependency: { specifiers: ["AssetImport", "importAsset"] } } },
    // P396 (D-856): the words name every refusal: its type, never the store.
    { from: fromFile("copy", "broll.ts"), allow: { to: to("state", "broll-store.ts"), dependency: { kind: "type" } } },
  ];
}
