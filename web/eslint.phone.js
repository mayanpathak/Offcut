// App (docs/app/appimplementation.md §4): what the phone's files may import beyond their layer, in the form of
// `eslint.control.js`; `eslint.layers.js` hands these on. Each edge is refused without its row, and each prompt that
// needs one adds it here. The start, the store and the boot need none: their layers allow what they import.

/** `to` and `fromFile` are `eslint.config.js`' own helpers. */
export function phonePolicies(to, fromFile) {
  return [
    // P476: the page and the workers follow one constant for HDR (D-1058).
    { from: fromFile("usecases", "phone-video.ts", "phone-video.test.ts"), allow: { to: to("workers", "media/phone-hevc.ts") } },
    // P476: both ways in ask whether HDR is taken, and whether this phone can play the file (D-1087).
    { from: fromFile("usecases", "import-clip.ts", "import-source.ts"), allow: { to: to("usecases", "phone-video.ts"), dependency: { specifiers: ["hdrOk", "phoneRefusal"] } } },
    // P525d: the sound's parts are handed to the sound worker as a 32-bit phone needs them (D-1270).
    { from: fromFile("usecases", "sound-program.ts"), allow: { to: to("usecases", "phone-video.ts"), dependency: { specifiers: ["soundParts"] } } },
    // P471: the way in uses today's, one after the other (D-992, D-1075).
    {
      from: fromFile("usecases", "phone-intake.ts"),
      allow: [
        { to: to("usecases", "import-source.ts"), dependency: { specifiers: ["dropSource", "SOURCE_WAKE_WAIT_MS", "takeHandOff"] } },
        { to: to("usecases", "import-clip.ts"), dependency: { specifiers: ["importClip", "importSampleClip"] } },
        { to: to("usecases", "continue-source.ts"), dependency: { specifiers: ["restoreSource"] } },
        { to: to("usecases", "open-short.ts"), dependency: { specifiers: ["backToShorts"] } },
        { to: to("usecases", "phone-picture.ts"), dependency: { specifiers: ["firstPicture"] } },
        { to: to("usecases", "phone-marks.ts"), dependency: { specifiers: ["marked", "setMark", "unmark"] } },
        // P472: the copy that lives through the sign-in, and "Try again" when the captions failed.
        { to: to("usecases", "phone-waiting.ts"), dependency: { specifiers: ["dropWaiting", "dropWhenRead", "findWaiting", "keepWaiting", "takenWaiting"] } },
        { to: to("usecases", "run-pipeline.ts"), dependency: { specifiers: ["runPipeline"] } },
      ],
    },
    // P515 to P517: one video is started, made and copied again by today's steps (D-1041).
    {
      from: fromFile("usecases", "one-video.ts", "one-video.test.ts"),
      allow: [
        { to: to("usecases", "import-source.ts"), dependency: { specifiers: ["pendingBytes", "startSource"] } },
        { to: to("usecases", "import-clip.ts"), dependency: { specifiers: ["newClipId"] } },
        { to: to("usecases", "continue-source.ts"), dependency: { specifiers: ["dropSameFile"] } },
        { to: to("usecases", "direct-source.ts") },
        { to: to("usecases", "one-video-plan.ts"), dependency: { specifiers: ["ONE_VIDEO_KEY"] } },
        { to: to("workers", "media/phone-hevc.ts"), dependency: { specifiers: ["narrowBrowser"] } },
      ],
    },
    { from: fromFile("usecases", "run-source-pipeline.ts"), allow: { to: to("usecases", "one-video.ts") } },
    // P519: the sections' words and times are made anew in a file of `workers/`; the test asks the real engine about a joined plan.
    { from: fromFile("usecases", "plan-sections.ts", "plan-sections.test.ts", "plan-in-sections.test.ts", "plan-in-sections-asked.test.ts"), allow: { to: to("workers", "plan-units.ts") } },
    // P520: one video's plan is asked in sections, through the look's planner itself (D-1018).
    { from: fromFile("usecases", "request-plan-tries.ts", "plan-in-sections.test.ts", "plan-in-sections-asked.test.ts"), allow: { to: to("usecases", "plan-sections.ts") } },
    {
      from: fromFile("usecases", "plan-sections.ts", "plan-in-sections.test.ts"),
      allow: [
        { to: to("usecases", "one-video-plan.ts") },
        { to: to("usecases", "request-plan.ts"), dependency: { specifiers: ["planCatalog"] } },
        { to: to("usecases", "request-plan-tries.ts"), dependency: { kind: "type" } },
      ],
    },
    { from: fromFile("usecases", "one-video-plan.ts"), allow: { to: to("usecases", "request-plan.ts"), dependency: { specifiers: ["isPlanResponse", "musicOfResponse"] } } },
    { from: fromFile("usecases", "plan-sections.test.ts"), allow: [{ to: to("workers", "worker-test-files.ts") }, { to: to("wasm") }] },
    // P525b: a page that comes back to the front reads the account as the account page does (D-1238).
    { from: fromFile("usecases", "phone-front.ts", "phone-front.test.ts"), allow: { to: to("usecases", "confirm-checkout.ts"), dependency: { specifiers: ["readAccount"] } } },
    // P525b: the page's test has the real guard, told what kind of visit it is.
    { from: fromFile("ui", "pages/plans-page.test.ts"), allow: { to: to("platform", "phone.ts") } },
    // P477: a finished export asks first whether the phone keeps it (D-1030).
    { from: fromFile("usecases", "start-export.ts"), allow: { to: to("usecases", "phone-deliver.ts"), dependency: { specifiers: ["phoneTakes"] } } },
    // Filler words out by default, on every device (D-1257).
    { from: fromFile("usecases", "run-pipeline.ts", "start-short.ts"), allow: { to: to("usecases", "filler-default.ts"), dependency: { specifiers: ["isNewEdit", "startFillers"] } } },
    { from: fromFile("usecases", "edit-cuts.ts"), allow: { to: to("usecases", "filler-default.ts"), dependency: { specifiers: ["rememberFillers"] } } },
    // P478: the export's screen keeps the phone awake and opens Android's share sheet, both from the page (D-1038, D-999).
    { from: fromFile("ui", "phone/PhoneExport.tsx", "phone/phone-export.test.ts"), allow: [{ to: to("platform", "phone-share.ts") }, { to: to("platform", "phone.ts"), dependency: { specifiers: ["upright720Only"] } }, { to: to("platform", "wake-lock.ts"), dependency: { specifiers: ["holdAwake"] } }] },
    // P503: a finished list that is still added to, and a short of it that is being opened, keep the phone awake (D-1038).
    { from: fromFile("ui", "phone/PhoneLongPage.tsx", "phone/PhoneEditorPage.tsx"), allow: { to: to("platform", "wake-lock.ts"), dependency: { specifiers: ["holdAwake"] } } },
    // P507: kept shorts are made one after the other, on one screen, by the website's batch (D-1056, D-1254, D-1255).
    { from: fromFile("ui", "phone/PhoneExportShorts.tsx"), allow: [{ to: to("platform", "phone-share.ts") }, { to: to("platform", "phone.ts"), dependency: { specifiers: ["upright720Only"] } }, { to: to("platform", "wake-lock.ts"), dependency: { specifiers: ["holdAwake"] } }] },
    {
      from: fromFile("usecases", "phone-batch.ts", "phone-batch.test.ts"),
      allow: [
        { to: to("usecases", "cancel-job.ts"), dependency: { specifiers: ["cancelJob"] } },
        { to: to("usecases", "export-delivery.ts"), dependency: { specifiers: ["letGoWaiting", "waitingFile"] } },
        { to: to("usecases", "export-shorts.ts"), dependency: { specifiers: ["closeExport", "exportingShorts"] } },
        { to: to("usecases", "phone-deliver.ts"), dependency: { specifiers: ["handToPhone"] } },
        { to: to("usecases", "start-export.ts"), dependency: { specifiers: ["closeGate"] } },
      ],
    },
    { from: fromFile("ui", "phone/PhoneExportButton.tsx"), allow: { to: to("platform", "phone.ts"), dependency: { specifiers: ["upright720Only"] } } },
    // P497: "B-roll" at the moment being watched is today's "Add B-roll here" on its word (D-1022).
    {
      from: fromFile("usecases", "broll-at-time.ts", "broll-at-time.test.ts"),
      allow: [
        { to: to("usecases", "control-preview.ts"), dependency: { specifiers: ["pause"] } },
        { to: to("usecases", "edit-broll.ts"), dependency: { specifiers: ["brollHere"] } },
        { to: to("usecases", "replace-all.ts"), dependency: { specifiers: ["wordAt"] } },
      ],
    },
    // P499: a B-roll's words, moved one at a time, through today's change and today's report (D-1023).
    {
      from: fromFile("usecases", "retime-broll.ts", "retime-broll.test.ts"),
      allow: [
        { to: to("usecases", "broll-at-time.ts"), dependency: { specifiers: ["cutWords"] } },
        { to: to("usecases", "edit-broll.ts"), dependency: { specifiers: ["brollReport", "roomFor", "textOf", "withBrolls"] } },
        { to: to("usecases", "replace-all.ts"), dependency: { specifiers: ["wordAt"] } },
        { to: to("usecases", "review-update.ts"), dependency: { specifiers: ["settled", "update"] } },
        { to: to("workers", "asset-protocol.ts"), dependency: { specifiers: ["placeIn"] } },
      ],
    },
    // P472: the way back from the mail's link asks whether another window has the video.
    {
      from: fromFile("usecases", "phone-signin-return.ts"),
      allow: [
        { to: to("usecases", "phone-marks.ts"), dependency: { specifiers: ["marked", "setMark", "unmark"] } },
        { to: to("usecases", "phone-waiting.ts"), dependency: { specifiers: ["waitsElsewhere"] } },
      ],
    },
  ];
}
