// V6.7 (v6.7implementation D-724, §4; As read (P342)): the sound's use-cases may
// import each other along these edges, and only these, in the form of the
// layer policies of `eslint.config.js` (which is at the line limit, so the
// sound's edges are kept here and spread into its `layerPolicies`).

import { linkPolicies } from "./eslint.link.js";

/**
 * The sound's use-case edges. `to` and `fromFile` are `eslint.config.js`' own
 * helpers, so these entries read as its others do.
 */
export function soundPolicies(to, fromFile) {
  return [
    // The Link release (docs/link D-784, As read (P370)): the link's edges, from their own file.
    ...linkPolicies(to, fromFile),
    // P342 (D-756, D-757): the mix reads the one place that says what sound this build plays.
    {
      from: fromFile("usecases", "sound-program.ts"),
      allow: { to: to("usecases", "sound-defaults.ts"), dependency: { specifiers: ["effectiveSound", "isSilent", "soundAsPlayed"] } },
    },
    // P343 (D-758): the live swap makes the mix and hands it to the preview.
    {
      from: fromFile("usecases", "control-preview-sound.ts"),
      allow: [
        { to: to("usecases", "control-preview.ts"), dependency: { specifiers: ["swapBufferLive"] } },
        // P351 (§12, B3-Q3): the swap's state names why the voice plays alone.
        { to: to("usecases", "sound-program.ts"), dependency: { specifiers: ["soundProgramOn", "SoundFallback"] } },
      ],
    },
    // P354a (CP 1 Q9, D-763): the source's bed is read once, while the Director answers, and the shorts wait for it.
    {
      from: fromFile("usecases", "run-source-pipeline.ts"),
      allow: { to: to("usecases", "source-bed.ts"), dependency: { specifiers: ["sourceBedRead", "startSourceBed"] } },
    },
    // P354a: a short takes its source's bed.
    {
      from: fromFile("usecases", "sound-defaults.ts"),
      allow: { to: to("usecases", "source-bed.ts"), dependency: { specifiers: ["sourceBedOfClip"] } },
    },
    // P354a: the source's windows, as its transcription reads them.
    {
      from: fromFile("usecases", "source-bed.ts"),
      allow: { to: to("usecases", "transcribe-source.ts"), dependency: { specifiers: ["windowCount", "windowOffsetMs"] } },
    },
    // P343 (D-758): a change of the voice, and the development hook's change of the sound, swap the mix again.
    {
      from: fromFile("usecases", "review-update.ts", "dev-faults.ts"),
      allow: { to: to("usecases", "control-preview-sound.ts"), dependency: { specifiers: ["swapStereo"] } },
    },
    // QT3 (D-758): a scene drawn again asks whether its cues are still the mix's; the check reads them as the program does.
    {
      from: fromFile("usecases", "review-update.ts"),
      allow: { to: to("usecases", "control-preview-sound.ts"), dependency: { specifiers: ["swapStereoOnNewCues", "swapStereoOnNewPlan"] } },
    },
    {
      from: fromFile("usecases", "control-preview-sound.ts"),
      allow: { to: to("usecases", "sound-program.ts"), dependency: { specifiers: ["sceneCues"] } },
    },
    // P344b (D-759, D-760): the export's sound reads what this build plays and makes its mix.
    {
      from: fromFile("usecases", "export-sound.ts"),
      allow: [
        { to: to("usecases", "sound-defaults.ts"), dependency: { specifiers: ["effectiveSound", "isSilent", "soundAsPlayed"] } },
        { to: to("usecases", "sound-program.ts"), dependency: { specifiers: ["soundProgramOn", "SoundFallback"] } },
      ],
    },
    // P344b (D-759, D-760): the export asks its sound, its key and its entry.
    {
      from: fromFile("usecases", "start-export.ts"),
      allow: { to: to("usecases", "export-sound.ts"), dependency: { specifiers: ["exportEntry", "soundForExport", "soundKeyOf"] } },
    },
    // P349 (D-746, D-748, D-751): the clip's run measures the speech and asks for music;
    // Regenerate and the late plan ask with the kept range and keep the answer.
    {
      from: fromFile("usecases", "pipeline-steps.ts"),
      allow: { to: to("usecases", "sound-defaults.ts"), dependency: { specifiers: ["measureSpeech"] } },
    },
    {
      from: fromFile("usecases", "regenerate-plan.ts"),
      allow: { to: to("usecases", "sound-defaults.ts"), dependency: { specifiers: ["musicAskFor", "musicKept"] } },
    },
    // P349 (D-746): the signals are computed on the words the plan request sends.
    {
      from: fromFile("usecases", "sound-defaults.ts"),
      allow: { to: to("usecases", "request-plan.ts"), dependency: { specifiers: ["planRequestOf"] } },
    },
    // P349b (F-2, D-753): a new clip's and a new short's sound start as remembered.
    {
      from: fromFile("usecases", "run-pipeline.ts", "start-short.ts"),
      allow: { to: to("usecases", "sound-defaults.ts"), dependency: { specifiers: ["startSound"] } },
    },
    // P350 (D-751, D-763): the development hook reads the open clip's suggestion and bed.
    {
      from: fromFile("usecases", "dev-faults.ts"),
      allow: { to: to("usecases", "sound-defaults.ts"), dependency: { specifiers: ["soundAsPlayed", "soundBedOf", "suggestionOf"] } },
    },
    // P351 (§12, F-2, D-764): the rows' changes are review changes, remembered, read with the clip's suggestion and bed;
    // the development hook waits for the swap that review-update.ts asks for.
    {
      from: fromFile("usecases", "set-sound.ts"),
      allow: [
        { to: to("usecases", "review-update.ts"), dependency: { specifiers: ["update"] } },
        {
          to: to("usecases", "sound-defaults.ts"),
          dependency: { specifiers: ["rememberSound", "SOUND_NONE", "soundBedOf", "soundDefaults", "suggestionOf"] },
        },
      ],
    },
    {
      from: fromFile("usecases", "dev-faults.ts"),
      allow: { to: to("usecases", "control-preview-sound.ts"), dependency: { specifiers: ["stereoSettled"] } },
    },
    // P352 (D-761, TE-55): the development hook imports your own file as the list does.
    {
      from: fromFile("usecases", "dev-faults.ts"),
      allow: { to: to("usecases", "import-music.ts"), dependency: { specifiers: ["importMusic", "OwnImport"] } },
    },
    // P353 (D-739, D-753, D-762): your own tracks: mixed, listed, removed with the account.
    {
      from: fromFile("usecases", "sound-program.ts"),
      allow: { to: to("usecases", "own-music.ts"), dependency: { specifiers: ["OwnMusic", "ownMusicOf"] } },
    },
    {
      from: fromFile("usecases", "set-sound.ts"),
      allow: { to: to("usecases", "own-music.ts"), dependency: { specifiers: ["ownTracks"] } },
    },
    {
      from: fromFile("usecases", "delete-account.ts"),
      allow: { to: to("usecases", "own-music.ts"), dependency: { specifiers: ["removeOwnMusic"] } },
    },
    // Part T, P355 (F1, D-765): an export of a short with no stored path reads it whole first.
    {
      from: fromFile("usecases", "start-export.ts"),
      allow: { to: to("usecases", "frame-unread.ts"), dependency: { specifiers: ["unreadAsPartial"] } },
    },
    {
      from: fromFile("usecases", "frame-unread.ts"),
      allow: { to: to("usecases", "frame-clip.ts"), dependency: { specifiers: ["visionOn"] } },
    },
    // QT14 (item 19): the switch of the title the scene adds to a rules plan is a review change, written at
    // the id the render worker gives that title (its rule, stated beside the worker).
    {
      from: fromFile("usecases", "toggle-rules-hook.ts"),
      allow: [
        { to: to("usecases", "review-update.ts"), dependency: { specifiers: ["update"] } },
        { to: to("workers", "render/rules-hook-id.ts"), dependency: { specifiers: ["rulesHookId"] } },
      ],
    },
  ];
}
