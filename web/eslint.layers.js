// V6.8 (v6.8implementation §4, §15.2): what this release's files may import, in the form of `eslint.sound.js`.
// `eslint.config.js` is at the line limit, so it takes everything from here: the sound's and the link's edges with
// this release's after them, and the files that may call `fetch`.

import { backgroundPolicies } from "./eslint.background.js";
import { brandPolicies } from "./eslint.brand.js";
import { controlPolicies } from "./eslint.control.js";
import { LINK_FETCH_FILES as FETCH_FILES_BEFORE } from "./eslint.link.js";
import { phonePolicies } from "./eslint.phone.js";
import { soundPolicies as policiesBefore } from "./eslint.sound.js";

/** P402 (D-864, DC-49): the one file that asks Pixabay's file host. V6.11, from our own address: the cutout tool's file (P569, D-1181), the two ready walls (P582, D-1193). */
export const LINK_FETCH_FILES = [...FETCH_FILES_BEFORE, "src/net/stock.ts", "src/workers/bake/cutter.ts", "src/usecases/wall-intake.ts"];

/** `to` and `fromFile` are `eslint.config.js`' own helpers. */
export function soundPolicies(to, fromFile) {
  return [
    ...policiesBefore(to, fromFile),
    // V6.9 (§4): the control's edges are `eslint.control.js`'.
    ...controlPolicies(to, fromFile),
    // V6.10 (§4): the brand's edges are `eslint.brand.js`'.
    ...brandPolicies(to, fromFile),
    // V6.11 (§4): the background's edges are `eslint.background.js`'.
    ...backgroundPolicies(to, fromFile),
    // App (docs/app §4): the phone's edges are `eslint.phone.js`'.
    ...phonePolicies(to, fromFile),
    // P396 (D-879): taking a clip in runs a worker of its own.
    { from: fromFile("usecases", "import-asset.ts", "import-asset.test.ts"), allow: { to: to("workers", "asset-protocol.ts") } },
    // P397: the box on screen adds its files through the one door.
    { from: fromFile("usecases", "asset-box.ts"), allow: { to: to("usecases", "import-asset.ts"), dependency: { specifiers: ["AssetImport", "importAsset"] } } },
    // P398 (D-861): a clip that is deleted while the open short shows it: the preview lets its file go and draws again.
    { from: fromFile("usecases", "asset-box.ts"), allow: { to: to("usecases", "control-preview.ts"), dependency: { specifiers: ["pause", "scrub"] } } },
    // P398: a B-roll is a review change on the words a click means, and the preview goes to it.
    {
      from: fromFile("usecases", "edit-broll.ts"),
      allow: [
        { to: to("usecases", "review-update.ts") },
        { to: to("usecases", "control-preview.ts"), dependency: { specifiers: ["pause", "scrub"] } },
        { to: to("usecases", "replace-all.ts"), dependency: { specifiers: ["wordAt"] } },
        { to: to("workers", "asset-protocol.ts"), dependency: { specifiers: ["placeIn"] } },
      ],
    },
    // P403 (§10): a stock clip a person chose is taken in through the same door; its room is asked before the download.
    {
      from: fromFile("usecases", "stock.ts", "stock.test.ts"),
      allow: [{ to: to("usecases", "import-asset.ts"), dependency: { specifiers: ["assetRoom", "importAsset"] } }, { to: to("net", "stock.ts") }],
    },
    // QT2 (D-886): the start of a search: how long one may be, and a word's number.
    {
      from: fromFile("usecases", "search-start.ts", "search-start.test.ts"),
      allow: [
        { to: to("usecases", "stock.ts"), dependency: { specifiers: ["SEARCH_CHARS"] } },
        { to: to("usecases", "replace-all.ts"), dependency: { specifiers: ["wordAt"] } },
      ],
    },
    // P405 (§6.6, D-868, D-872): the plan's B-roll ask and what its answer gives. The ask and the answer's reading are
    // `plan-broll.ts`', reached by a dynamic import; the downgrade beside the music's; a B-roll made as the person's are.
    { from: fromFile("usecases", "request-plan-tries.ts", "pipeline-steps.ts"), allow: { to: to("usecases", "plan-broll.ts") } },
    // P406 (D-877, D-883): "Regenerate plan" and the late plan swap the AI's B-rolls in, and what waits carries them.
    { from: fromFile("usecases", "review-update.ts"), allow: { to: to("usecases", "plan-broll.ts") } },
    { from: fromFile("usecases", "regenerate-plan.ts"), allow: { to: to("usecases", "plan-broll.ts"), dependency: { kind: "type" } } },
    { from: fromFile("state", "late-plan-store.ts"), allow: { to: to("usecases", "plan-broll.ts"), dependency: { kind: "type" } } },
    {
      from: fromFile("usecases", "plan-broll.ts"),
      allow: [
        { to: to("usecases", "edit-broll.ts"), dependency: { specifiers: ["defaultFit", "newId", "withBrolls"] } },
        // P408 (TE-62): whether the AI is asked at all.
        { to: to("usecases", "broll-ask.ts"), dependency: { specifiers: ["ASK_BROLL"] } },
        { to: to("usecases", "request-plan.ts"), dependency: { kind: "type" } },
        { to: to("workers", "asset-protocol.ts"), dependency: { specifiers: ["placeIn"] } },
      ],
    },
    // P407 (D-880): the AI's suggestions ask where a B-roll would stand, and open the picker as "Add B-roll here" does.
    {
      from: fromFile("usecases", "broll-ideas.ts"),
      allow: [
        { to: to("usecases", "control-preview.ts"), dependency: { specifiers: ["pause"] } },
        { to: to("usecases", "edit-broll.ts"), dependency: { specifiers: ["brollReport", "roomFor", "textOf"] } },
      ],
    },
    // P399: what an export says of a B-roll it could not show; the box goes with the account (D-862), as the music does.
    { from: fromFile("usecases", "start-export.ts"), allow: { to: to("usecases", "export-brolls.ts"), dependency: { specifiers: ["brollsWhole"] } } },
    // The one use-case with words of its own: the export ends where no component of B-roll need be on screen (the plan's P399).
    { from: fromFile("usecases", "export-brolls.ts"), allow: { to: to("copy", "broll.ts") } },
    { from: fromFile("usecases", "delete-account.ts"), allow: { to: to("usecases", "own-assets.ts"), dependency: { specifiers: ["removeOwnAssets"] } } },
    // P396 (D-856), P398 (D-852): the words name every refusal: its type, never the code that gives it.
    { from: fromFile("copy", "broll.ts"), allow: [{ to: to("state", "broll-store.ts"), dependency: { kind: "type" } }, { to: to("workers", "protocol.ts"), dependency: { kind: "type" } }] },
  ];
}
