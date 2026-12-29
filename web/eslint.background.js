// V6.11 (v6.11implementation §4, §15.2): what this release's files may import, in the form of `eslint.brand.js`.
// `eslint.layers.js` hands these on (`eslint.config.js` is at the line limit and takes everything from there). Each
// edge is refused without its row; each prompt adds its own (the SAB, "During implementation" 12).

/** `to` and `fromFile` are `eslint.config.js`' own helpers. */
export function backgroundPolicies(to, fromFile) {
  return [
    // P566 (D-1167): the rule of a very poor recording.
    { from: fromFile("usecases", "import-source.ts"), allow: { to: to("usecases", "poor-recording.ts") } },
    // P567 (D-1168): the id of a title the scene adds is found in one place, for the row, the switch and the carry.
    {
      from: fromFile("usecases", "carry-overrides.ts"),
      allow: { to: to("usecases", "toggle-rules-hook.ts"), dependency: { specifiers: ["addedTitleId", "modelTitleId"] } },
    },
    { from: fromFile("usecases", "carry-overrides.test.ts"), allow: { to: to("usecases", "toggle-rules-hook.ts") } },
    // P569 (D-1181): the bake worker's messages; the development hook that cuts one picture.
    { from: fromFile("usecases", "dev-faults.ts"), allow: { to: to("workers", "bake/bake-protocol.ts") } },
    { from: fromFile("usecases", "dev-faults.ts"), allow: { to: to("workers", "bake/bake.worker.ts"), dependency: { kind: "type" } } },
    // P573: the development hook that cuts a whole clip opens the preview again after it.
    { from: fromFile("usecases", "dev-faults.ts"), allow: { to: to("usecases", "control-preview.ts"), dependency: { specifiers: ["Opened", "reloadPreview"] } } },
    { from: fromFile("usecases", "dev-faults.ts"), allow: { to: to("workers", "render/baked.ts"), dependency: { specifiers: ["bakedClipInfo", "bakedParts", "wholePart"] } } },
    // P577 (§6.4): the record of a new background holds what the bake worker answers: its types only.
    { from: fromFile("persistence", "room-files.ts", "room-files.test.ts"), allow: { to: to("workers", "bake/bake-protocol.ts"), dependency: { kind: "type" } } },
    // P582 (D-1192, D-1193): a wall is told by its first bytes, as a logo is; the panel gets the walls from the one use case. The record's and the worker's types.
    { from: fromFile("usecases", "wall-intake.ts"), allow: { to: to("usecases", "brand-logo-intake.ts"), dependency: { specifiers: ["logoKind"] } } },
    { from: fromFile("usecases", "wall-intake.ts"), allow: { to: to("workers", "bake/bake-protocol.ts"), dependency: { kind: "type" } } },
    // P584 (§6.9): the still picture: the player paused, the face read whole as an export reads it (D-1215), the empty room, the wall; the bake worker and its numbers.
    { from: fromFile("usecases", "still-background.ts", "still-background.test.ts"), allow: { to: to("usecases", "control-preview.ts"), dependency: { specifiers: ["pause"] } } },
    { from: fromFile("usecases", "still-background.ts"), allow: { to: to("usecases", "review-update.ts"), dependency: { specifiers: ["settled", "undoFailedChange"] } } },
    { from: fromFile("usecases", "still-background.ts"), allow: { to: to("usecases", "frame-clip.ts"), dependency: { specifiers: ["holdReadForExport", "readsOf", "readWholeForExport"] } } },
    {
      from: fromFile("usecases", "still-background.ts"),
      allow: [
        { to: to("usecases", "frame-unread.ts") },
        // P588: whether the short's own files are so poor that the edges will be soft.
        { to: to("usecases", "poor-recording.ts"), dependency: { specifiers: ["isPoor"] } },
        { to: to("usecases", "save-empty-room.ts") },
        { to: to("usecases", "wall-intake.ts") },
        { to: to("workers", "bake/bake-protocol.ts") },
        { to: to("workers", "bake/look-numbers.ts") },
        { to: to("workers", "render/text-top.ts") },
      ],
    },
    { from: [fromFile("usecases", "still-background.test.ts"), fromFile("ui", "components/background-panel.test.ts", "components/background-notes.test.ts", "components/cutter-choice.test.ts")], allow: { to: to("workers", "bake/bake-protocol.ts"), dependency: { kind: "type" } } },
    { from: fromFile("state", "background-store.ts"), allow: [{ to: to("persistence", "room-files.ts"), dependency: { kind: "type" } }, { to: to("workers", "bake/bake-protocol.ts"), dependency: { kind: "type" } }] },
    // P585 (D-1173): what a new background is made in: the preview's lock and swap, the last change of the short, the brand's.
    {
      from: fromFile("usecases", "one-heavy-thing.ts", "one-heavy-thing.test.ts"),
      allow: [
        { to: to("usecases", "control-preview.ts"), dependency: { specifiers: ["Opened", "keepLocked", "lockForExport", "swapSession", "unlockAfterExport"] } },
        { to: to("usecases", "review-update.ts"), dependency: { specifiers: ["settled"] } },
        { to: to("usecases", "apply-brand.ts") },
      ],
    },
    { from: fromFile("usecases", "dev-faults.ts"), allow: { to: to("usecases", "one-heavy-thing.ts") } },
    // P586 (§6.9): "Apply": the frame, the still's own sums, the wall, the worker, the finished files' facts.
    {
      from: fromFile("usecases", "apply-background.ts"),
      allow: [
        { to: to("usecases", "one-heavy-thing.ts") },
        { to: to("usecases", "still-background.ts"), dependency: { specifiers: ["Footage", "blamesCut", "closeStill", "dropCut", "footageOf", "keptCut", "paceOf", "showStill", "toolOf"] } },
        { to: to("usecases", "control-preview.ts"), dependency: { kind: "type" } },
        { to: to("usecases", "wall-intake.ts"), dependency: { specifiers: ["listWalls", "wallToDraw"] } },
        { to: to("workers", "bake/bake-protocol.ts") },
        { to: to("workers", "render/baked.ts") },
      ],
    },
    { from: fromFile("usecases", "apply-background.test.ts"), allow: { to: to("workers", "bake/bake-protocol.ts"), dependency: { kind: "type" } } },
    // P590 (D-1177): what a click on Export does first.
    { from: fromFile("usecases", "after-brand.ts"), allow: { to: to("usecases", "before-export.ts") } },
    {
      from: fromFile("usecases", "before-export.ts", "before-export.test.ts"),
      allow: [
        { to: to("usecases", "drawn-media.ts"), dependency: { specifiers: ["freshClaims", "isCreatorNow"] } },
        { to: to("usecases", "one-heavy-thing.ts"), dependency: { specifiers: ["changesDone"] } },
        { to: to("usecases", "control-preview.ts"), dependency: { specifiers: ["Opened", "swapSession"] } },
      ],
    },
    // P597 (D-1210): which seconds the title needs: the worker's and the session's types only; the development hook asks.
    { from: fromFile("usecases", "title-seconds.ts"), allow: { to: to("workers", "bake/bake-protocol.ts"), dependency: { kind: "type" } } },
    // P601 (§6.9): the title's switch: what "Apply" is made of, the seconds, whether there is a title; the worker's words for where it stands.
    { from: fromFile("usecases", "apply-background.ts"), allow: { to: to("usecases", "title-behind.ts"), dependency: { specifiers: ["hasTitle", "titleAskOf"] } } },
    // P605b: the development hook only when it is used, never at the top: older tests load that file, and know nothing of a room's pictures.
    { from: fromFile("usecases", "dev-faults.ts"), allow: { to: to("usecases", "title-behind.ts"), dependency: { nodeKind: "dynamic-import" } } },
    {
      from: fromFile("usecases", "title-behind.ts", "title-behind.test.ts"),
      allow: [
        { to: to("usecases", "title-seconds.ts") },
        { to: to("usecases", "one-heavy-thing.ts") },
        { to: to("usecases", "drawn-media.ts"), dependency: { specifiers: ["titleAgain"] } },
        { to: to("usecases", "look-defaults.ts") },
        { to: to("usecases", "toggle-rules-hook.ts") },
        { to: to("usecases", "review-update.ts"), dependency: { specifiers: ["undoFailedChange"] } },
        { to: to("usecases", "still-background.ts"), dependency: { specifiers: ["footageOf", "keptCut", "toolOf"] } },
        { to: to("workers", "bake/bake-protocol.ts") },
        { to: to("workers", "render/baked.ts") },
        { to: to("workers", "render/with-matte.ts"), dependency: { kind: "type" } },
      ],
    },
    { from: fromFile("state", "background-store.ts"), allow: { to: to("workers", "render/with-matte.ts"), dependency: { kind: "type" } } },
    // P583 (D-1195): the empty room is one job of the bake worker.
    { from: fromFile("usecases", "save-empty-room.ts"), allow: { to: to("workers", "bake/bake-protocol.ts") } },
    // P578 (§6.5): what a session opens: the two doors, the file that is loaded when it is needed, the finished files' facts.
    { from: fromFile("usecases", "pipeline-steps.ts", "control-preview.ts"), allow: { to: to("usecases", "opened-as.ts") } },
    { from: fromFile("usecases", "opened-as.ts"), allow: { to: to("usecases", "drawn-media.ts") } },
    { from: fromFile("usecases", "drawn-media.ts"), allow: { to: to("usecases", "opened-as.ts"), dependency: { kind: "type" } } },
    { from: fromFile("usecases", "opened-as.ts", "opened-as.test.ts"), allow: { to: to("workers", "render/baked.ts"), dependency: { kind: "type" } } },
    { from: fromFile("usecases", "drawn-media.ts"), allow: [{ to: to("workers", "render/baked.ts"), dependency: { specifiers: ["wholePart"] } }, { to: to("workers", "bake/bake-protocol.ts"), dependency: { kind: "type" } }] },
    // P578b (D-1177): an export that shows the own room says so; the words are fetched when they are said.
    { from: fromFile("usecases", "export-brolls.ts", "export-brolls.test.ts"), allow: { to: to("copy", "background.ts") } },
  ];
}
