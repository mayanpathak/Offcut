// The lint rules of technicalspec.md §7 for the web app. Every rule is on from
// the first day, including the ones that have nothing to check yet.

import { readFileSync } from "node:fs";
import { LINK_FETCH_FILES } from "./eslint.link.js"; import { soundPolicies } from "./eslint.sound.js"; // V6.7 (As read (P342)): the sound use-cases' edges
import { defineConfig, globalIgnores } from "eslint/config";
import boundaries from "eslint-plugin-boundaries";
import react from "eslint-plugin-react";
import tseslint from "typescript-eslint";

const SRC = "src/**/*.{ts,tsx}";
// --- Layers (TS §2, §7) ------------------------------------------------------

// Each folder under src/ is one layer. The three entry files in src/ itself
// (main.tsx, App.tsx, routes.tsx) belong to no layer and are not checked.
const LAYERS = [
  "ui",
  "usecases",
  "state",
  "persistence",
  "models",
  "net",
  "analytics",
  "workers",
  "wasm",
  "platform",
  "config",
  "copy",
  "gen",
  "entitlement",
];

/** A whole layer, or the named files of it (paths relative to the layer's folder). */
const to = (layer, ...files) => ({
  element: files.length > 0 ? { type: layer, fileInternalPath: files } : { type: layer },
});
const from = (layer) => ({ element: { type: layer } });
/** The named files of a layer, as the importing side. */
const fromFile = (layer, ...files) => ({ element: { type: layer, fileInternalPath: files } });

// What each layer may import, beyond itself. Everything else is refused.
// Every layer may import `gen`, which holds types and constants only.
const MAY_IMPORT = {
  ui: [to("usecases"), to("state"), to("copy"), to("config")],
  usecases: [
    to("state"),
    to("persistence"),
    to("models"),
    to("analytics"),
    to("entitlement"),
    to("platform"),
    // For `env.dev`: whether this is a development build.
    to("config"),
    to("workers", "pool.ts"),
    to("net", "api-client.ts"),
  ],
  state: [],
  persistence: [],
  models: [to("net", "asset-fetch.ts"), to("persistence", "opfs.ts"), to("wasm", "load-core.ts")],
  net: [to("config")],
  analytics: [to("net", "api-client.ts")],
  workers: [to("wasm")],
  wasm: [],
  // The capability check reads the encoder constants (v1implementation §11.8).
  platform: [to("workers", "render/encoders.ts")],
  config: [],
  copy: [to("config")],
  gen: [],
  entitlement: [to("config")],
};

const INTERNAL = { relationship: { to: "internal" } };

const layerPolicies = [
  ...LAYERS.map((layer) => ({
    from: from(layer),
    allow: [...MAY_IMPORT[layer], ...(layer === "gen" ? [] : [to("gen")])].map((target) => ({
      to: target,
    })),
  })),
  // A layer's files may import each other, except in `usecases`: a use-case
  // imports another only if it is cancel-job or restore-clip (TS §7).
  ...LAYERS.filter((layer) => layer !== "usecases").map((layer) => ({
    from: from(layer),
    allow: { dependency: INTERNAL },
  })),
  {
    from: from("usecases"),
    allow: { to: to("usecases", "cancel-job.ts", "restore-clip.ts") },
  },
  // A test imports the file it tests.
  {
    from: { file: { categories: "test" } },
    allow: { dependency: INTERNAL },
  },
  // A page shows the demo video and the landing page's clips, which are on
  // the asset host. `ui` may take the names that build their URLs from
  // net/asset-fetch.ts, and nothing from `net` that makes a request
  // (v1implementation §11.12, designimplementation D-323).
  {
    from: from("ui"),
    allow: {
      to: to("net", "asset-fetch.ts"),
      dependency: { specifiers: ["assetUrl", "DEMO_VIDEO_PATH", "LANDING_CLIPS", "LandingClip", "LandingSlot"] },
    },
  },
  // `net` may name the types of the worker protocol, never its code (D-8).
  {
    from: from("net"),
    allow: { to: to("workers", "protocol.ts"), dependency: { kind: "type" } },
  },

  // The six edges V2 adds (v2implementation D-27, a to f). The flows of the
  // spec need them and the matrix above did not have them.
  // (a) The sample clip is fetched through asset-fetch.ts and handed to importClip (TS §15.4).
  {
    from: fromFile("usecases", "import-clip.ts"),
    allow: { to: to("net", "asset-fetch.ts") },
  },
  // (b) opfs.ts is the only builder of OPFS paths, and the workers write to those paths (TS §23.1).
  {
    from: from("workers"),
    allow: { to: to("persistence", "opfs.ts") },
  },
  // (c) The render worker verifies the entitlement token (TS §21.3).
  {
    from: fromFile("workers", "render.worker.ts"),
    allow: { to: to("config", "entitlement-public-key.ts") },
  },
  // (d) The model manager writes the model store and reads the bundled manifest (TS §12.1).
  {
    from: from("models"),
    allow: [{ to: to("state", "model-store.ts") }, { to: to("config", "model-manifest.json") }],
  },
  // (e) ensureReady records in `meta` that it asked for persistent storage.
  {
    from: fromFile("models", "model-manager.ts"),
    allow: { to: to("persistence", "db.ts") },
  },
  // (f) The stores, the model manager and the use-cases hold and pass on a
  // FeedLine or an AppFailure: the types of the worker protocol, never its code.
  {
    from: { element: { types: { anyOf: ["state", "models", "usecases"] } } },
    allow: { to: to("workers", "protocol.ts"), dependency: { kind: "type" } },
  },

  // The two use-case pairs V2 adds (D-58): importClip starts the pipeline
  // (TS C-2), and startExport pauses and locks the preview (TS C-9).
  {
    from: fromFile("usecases", "import-clip.ts"),
    allow: { to: to("usecases", "run-pipeline.ts") },
  },
  {
    from: fromFile("usecases", "start-export.ts"),
    allow: { to: to("usecases", "control-preview.ts") },
  },
  // The cloud transcription release (cloudimplementation D-372): the pipeline
  // hands the clip's sound to the one use-case that sends it.
  {
    from: fromFile("usecases", "run-pipeline.ts"),
    allow: { to: to("usecases", "transcribe-cloud.ts") },
  },

  // The review's edges V4 adds (v4implementation §4, D-147): every review
  // change goes through the one update rule, which holds the queue of one,
  // the optimistic edit and the history (D-184); the rule pauses the preview
  // around a change and plays it again after (TS §12.4).
  {
    from: fromFile("usecases", "edit-word.ts", "replace-all.ts", "toggle-event.ts", "set-style.ts",
      "set-highlight-numbers.ts", "set-caption-position.ts", "set-crop-offset.ts", "undo-redo.ts", "edit-cuts.ts"),
    allow: { to: to("usecases", "review-update.ts") },
  },
  {
    from: fromFile("usecases", "review-update.ts"),
    allow: { to: to("usecases", "control-preview.ts") },
  },
  // V6.4 (D-587, P264): removing or restoring a short's part is a review change, as a cut is.
  {
    from: fromFile("usecases", "edit-parts.ts"),
    allow: { to: to("usecases", "review-update.ts") },
  },
  // V6.4 (D-589, D-590, P265): "Export kept shorts" opens each short, exports it
  // through the one export path, and hands the file over by the batch's delivery.
  {
    from: fromFile("usecases", "export-shorts.ts"),
    allow: { to: [to("usecases", "open-short.ts"), to("usecases", "start-export.ts"), to("usecases", "export-delivery.ts")] },
  },

  // The blockers ask what the plan allows through the one place that says (TS §12.5, v6implementation D-309).
  {
    from: fromFile("state", "blockers.ts"),
    allow: { to: to("entitlement", "entitlement.ts") },
  },

  // The start of the app restores the session (TS C-1, v6implementation D-289).
  {
    from: fromFile("usecases", "start-app.ts"),
    allow: { to: to("usecases", "restore-session.ts") },
  },
  // V6.1, the long path (v6.1implementation §4.1): the job and its windows; the
  // import, the Continue and the start of the app run the job; the clip page hands
  // a long file over (D-421). transcribe-source.ts is the second use-case that sends
  // audio (P-5), beside transcribe-cloud.ts.
  {
    from: fromFile("usecases", "run-source-pipeline.ts"),
    allow: { to: to("usecases", "transcribe-source.ts") },
  },
  {
    from: fromFile("usecases", "import-source.ts", "continue-source.ts"),
    allow: { to: to("usecases", "run-source-pipeline.ts") },
  },
  {
    from: fromFile("usecases", "import-clip.ts"),
    allow: { to: to("usecases", "import-source.ts") },
  },
  {
    from: fromFile("usecases", "start-app.ts"),
    allow: { to: to("usecases", "continue-source.ts") },
  },
  // V6.2, the AI plan (v6.2implementation §4.1, P193): the pipeline chooses its
  // plan in choose-plan.ts, which asks through request-plan.ts, the one
  // use-case that sends transcript text (P-1, P-14); "Regenerate plan" asks
  // through it too and hands the plan to the update rule's queue (D-147).
  {
    from: fromFile("usecases", "pipeline-steps.ts"),
    allow: { to: to("usecases", "choose-plan.ts") },
  },
  {
    from: fromFile("usecases", "choose-plan.ts", "regenerate-plan.ts", "request-plan-tries.ts"), // V6.6b (Entry 302): the look's planner, which sends request-plan.ts' body
    allow: { to: [to("usecases", "request-plan.ts"), to("usecases", "request-plan-tries.ts")] },
  },
  // V6.4 (D-595, P255): the Director's request checks the AI switch with
  // `/plan`'s own `reasonNotToAsk`, so the two cannot disagree on when
  // sentence text may leave (P-15).
  {
    from: fromFile("usecases", "request-shorts.ts"),
    allow: { to: to("usecases", "request-plan.ts"), dependency: { specifiers: ["reasonNotToAsk"] } },
  },
  // V6.4 (D-595, D-600, P258): the long job directs in direct-source.ts, which
  // asks through request-shorts.ts, the one use-case that sends sentence text
  // to /shorts (P-15), and names its rows' clips with import-clip.ts' newClipId,
  // the one place that makes a clip's id (D-59).
  {
    from: fromFile("usecases", "direct-source.ts"),
    allow: [
      { to: to("usecases", "request-shorts.ts"), dependency: { specifiers: ["shortsFor", "ShortsFallback"] } },
      { to: to("usecases", "import-clip.ts"), dependency: { specifiers: ["newClipId"] } },
    ],
  },
  {
    from: fromFile("usecases", "run-source-pipeline.ts"),
    allow: { to: to("usecases", "direct-source.ts") },
  },
  // V6.4 (D-591, D-595, D-600, P266): the gate and "Make shorts from it" read
  // the month's long video through request-shorts.ts' gateAllowance, which
  // checks the AI switch as `/shorts` does (it sends no sentence text).
  {
    from: fromFile("usecases", "import-source.ts", "continue-source.ts"),
    allow: { to: to("usecases", "request-shorts.ts"), dependency: { specifiers: ["gateAllowance"] } },
  },
  // V6.4 (D-583, A-21, P259): the parts are copied in copy-short-parts.ts,
  // V6.3's copyParts taken out of prepare-short.ts without its clip-store
  // calls; it reads its worker answers with pipeline-steps.ts' helpers. The long
  // job runs the copying stage there, prepareShort copies through it, and "Continue
  // with the shorts already kept" (D-601) drops the uncopied rows there.
  {
    from: fromFile("usecases", "copy-short-parts.ts"),
    allow: { to: to("usecases", "pipeline-steps.ts"), dependency: { specifiers: ["answered", "goOn", "Run"] } },
  },
  {
    from: fromFile("usecases", "prepare-short.ts", "run-source-pipeline.ts"),
    allow: { to: to("usecases", "copy-short-parts.ts") },
  },
  {
    from: fromFile("usecases", "continue-source.ts"),
    allow: { to: to("usecases", "copy-short-parts.ts"), dependency: { specifiers: ["keepCopiedOnly"] } },
  },
  // V6.4 (D-584, D-598, P260): the long job prepares its shorts in
  // prepare-shorts.ts, which makes each ready through prepare-short.ts'
  // prepareCopied (the clip pipeline, run in the background).
  {
    from: fromFile("usecases", "run-source-pipeline.ts"),
    allow: { to: to("usecases", "prepare-shorts.ts") },
  },
  {
    from: fromFile("usecases", "prepare-shorts.ts"),
    allow: { to: to("usecases", "prepare-short.ts"), dependency: { specifiers: ["prepareCopied"] } },
  },
  // V6.4 (D-585, F-5 A, P262): a prepared short opens through steps 11 to 14
  // with `opened` (pipeline-steps.ts), after the queue paused (prepare-shorts.ts);
  // "Back to all shorts" lets the long job's queue go on (run-source-pipeline.ts).
  {
    from: fromFile("usecases", "open-short.ts"),
    allow: [
      { to: to("usecases", "pipeline-steps.ts"), dependency: { specifiers: ["answered", "failureOf", "processPrepared", "releaseAudio", "Run"] } },
      { to: to("usecases", "prepare-shorts.ts"), dependency: { specifiers: ["pauseShorts"] } },
      { to: to("usecases", "run-source-pipeline.ts"), dependency: { specifiers: ["resumeShorts"] } },
    ],
  },
  // V6.4 (D-586, P261): the queue's poster of each ready short, drawn while its session is open.
  {
    from: fromFile("usecases", "run-source-pipeline.ts"),
    allow: { to: to("usecases", "short-poster.ts"), dependency: { specifiers: ["drawShortPoster"] } },
  },
  {
    from: fromFile("usecases", "regenerate-plan.ts"),
    allow: { to: to("usecases", "review-update.ts") },
  },
  // V6.2, Enhance (v6.2implementation §11, P208): a switch is a review change
  // (D-488); the pipeline starts a clip on the remembered settings (D-486);
  // the program on a voice is made in one place for the review, the
  // pipeline and the export (D-487).
  {
    from: fromFile("usecases", "set-enhance.ts"),
    allow: { to: to("usecases", "review-update.ts") },
  },
  {
    from: fromFile("usecases", "run-pipeline.ts"),
    allow: { to: to("usecases", "set-enhance.ts") },
  },
  // V6.6b (v6.6bimplementation D-673, P291): the edit as this build draws it
  // is made in one place (look-defaults.ts, a function of the flags and the
  // stored look) for every scene the page sets and for the export's cache key.
  {
    from: fromFile("usecases", "control-preview.ts", "frame-clip.ts", "pipeline-steps.ts", "review-update.ts", "start-export.ts"),
    allow: { to: to("usecases", "look-defaults.ts") },
  },
  // V6.6b (P313, F-2): the progress bar's switch is a review change, its edit made with
  // `withProgressBar`; the pipeline starts a new clip's look (`startLook`), as its Enhance.
  {
    from: fromFile("usecases", "set-look.ts"),
    allow: [
      { to: to("usecases", "review-update.ts") },
      { to: to("usecases", "look-defaults.ts"), dependency: { specifiers: ["withProgressBar"] } },
    ],
  },
  {
    from: fromFile("usecases", "run-pipeline.ts"),
    allow: { to: to("usecases", "look-defaults.ts"), dependency: { specifiers: ["startLook"] } },
  },
  // V6.6b (P324a, the founder's addition): a short starts as a clip does: start-short.ts reads the two starts.
  { from: fromFile("usecases", "start-short.ts"), allow: { to: to("usecases", "set-enhance.ts") } },
  { from: fromFile("usecases", "start-short.ts"), allow: { to: to("usecases", "look-defaults.ts"), dependency: { specifiers: ["startLook"] } } },
  { from: fromFile("usecases", "prepare-short.ts"), allow: { to: to("usecases", "start-short.ts") } },
  { from: fromFile("usecases", "start-export.ts"), allow: { to: to("usecases", "frame-clip.ts"), dependency: { specifiers: ["holdReadForExport", "readWholeForExport"] } } }, // V6.6b (QT6): under `finished_look` an export first finishes the clip's vision read.
  // V6.6b (P304): the development hook `setGlass` changes an edit's look with `withGlass`.
  {
    from: fromFile("usecases", "dev-faults.ts"),
    allow: { to: to("usecases", "look-defaults.ts"), dependency: { specifiers: ["withGlass"] } },
  },
  {
    from: fromFile("usecases", "review-update.ts", "pipeline-steps.ts", "start-export.ts"),
    allow: { to: to("usecases", "voice-program.ts") },
  },
  // V6.3 (D-550, P232): steps 11 to 14 of the pipeline moved to pipeline-steps.ts
  // as they were, with their two edges above (choose-plan.ts, voice-program.ts).
  {
    from: fromFile("usecases", "run-pipeline.ts"),
    allow: { to: to("usecases", "pipeline-steps.ts") },
  },
  // V6.3 (§12.5, P233): a short runs the chain itself, then steps 11 to 14
  // (pipeline-steps.ts). (P234) The pipeline's Retry starts a short again
  // through prepare-short.ts.
  {
    from: fromFile("usecases", "prepare-short.ts"),
    allow: { to: to("usecases", "pipeline-steps.ts") },
  },
  {
    from: fromFile("usecases", "run-pipeline.ts"),
    allow: { to: to("usecases", "prepare-short.ts") },
  },
  // V6.3 (F-10, P235): the development hook `restoreAllCuts` is a review change.
  {
    from: fromFile("usecases", "dev-faults.ts"),
    allow: { to: to("usecases", "review-update.ts") },
  },
  // V6.5 (v6.5implementation D-641, §11, P278): the clip's vision pass (frame-clip.ts)
  // is started by steps 11 to 14, beside the plan; the worker is warmed when a
  // clip's run or a long job starts; the development hook `visionOff` holds it back.
  {
    from: fromFile("usecases", "pipeline-steps.ts"),
    allow: { to: to("usecases", "frame-clip.ts"), dependency: { specifiers: ["startFraming", "Framing"] } },
  },
  {
    from: fromFile("usecases", "run-pipeline.ts", "run-source-pipeline.ts"),
    allow: { to: to("usecases", "frame-clip.ts"), dependency: { specifiers: ["warmVision"] } },
  },
  {
    from: fromFile("usecases", "dev-faults.ts"),
    allow: { to: to("usecases", "frame-clip.ts"), dependency: { specifiers: ["setVisionOff", "readsOf"] } },
  },
  // V6.5 (P280a; D-644): once a list is ready, its shorts whose path the budget
  // left partial are read again (frame-existing.ts) through frame-clip.ts'
  // finishing pass, only while the queue (prepare-shorts.ts) rests.
  {
    from: fromFile("usecases", "run-source-pipeline.ts"),
    allow: { to: to("usecases", "frame-existing.ts"), dependency: { specifiers: ["finishFraming"] } },
  },
  {
    from: fromFile("usecases", "frame-existing.ts"),
    allow: [
      { to: to("usecases", "frame-clip.ts"), dependency: { specifiers: ["finishStored", "visionOn"] } },
      { to: to("usecases", "prepare-shorts.ts"), dependency: { specifiers: ["shortsRunning", "whileResting"] } },
      // V6.5 (P286; D-644): and a poster drawn before its short's path came is drawn again.
      { to: to("usecases", "redraw-poster.ts"), dependency: { specifiers: ["redrawPoster", "stalePosters"] } },
    ],
  },
  // V6.5 (P286; D-644): a prepared short loaded from its stored files (load-prepared.ts:
  // the stored voice adopted, steps 11 to 14 with `opened`), shared by opening it
  // (open-short.ts) and by drawing its poster again (redraw-poster.ts, which then
  // draws with short-poster.ts).
  {
    from: fromFile("usecases", "load-prepared.ts"),
    allow: { to: to("usecases", "pipeline-steps.ts"), dependency: { specifiers: ["answered", "processPrepared", "Run"] } },
  },
  {
    from: fromFile("usecases", "open-short.ts"),
    allow: { to: to("usecases", "load-prepared.ts"), dependency: { specifiers: ["loadPrepared"] } },
  },
  {
    from: fromFile("usecases", "redraw-poster.ts"),
    allow: [
      { to: to("usecases", "load-prepared.ts"), dependency: { specifiers: ["loadPrepared"] } },
      { to: to("usecases", "pipeline-steps.ts"), dependency: { specifiers: ["Run"] } },
      { to: to("usecases", "short-poster.ts"), dependency: { specifiers: ["drawShortPoster"] } },
    ],
  },
  ...soundPolicies(to, fromFile),
];

// --- Network access (TS §7, §24.1) -------------------------------------------

const NETWORK_GLOBALS = ["fetch", "XMLHttpRequest", "WebSocket", "EventSource", "RTCPeerConnection"];
const GLOBAL_OBJECTS = ["window", "self", "globalThis"];
// The only files that may call `fetch`. No file may use the other four.
const FETCH_FILES = [
  "src/net/http.ts",
  "src/net/asset-fetch.ts",
  "src/wasm/load-core.ts",
  // V6.5 (v6.5implementation D-626, D-631): the face model, a same-origin GET of a file of the build.
  "src/workers/vision/face-model.ts",
  "src/wasm/load-render.ts", ...LINK_FETCH_FILES,
];

const networkMessage = (name) =>
  `${name} is not available here. Network requests go through net/http.ts or net/asset-fetch.ts.`;

const restrictedGlobals = (names) => names.map((name) => ({ name, message: networkMessage(name) }));
const restrictedProperties = (names) => [
  { object: "navigator", property: "sendBeacon", message: networkMessage("navigator.sendBeacon") },
  ...GLOBAL_OBJECTS.flatMap((object) =>
    names.map((property) => ({ object, property, message: networkMessage(property) })),
  ),
];

const NETWORK_GLOBALS_BUT_FETCH = NETWORK_GLOBALS.filter((name) => name !== "fetch");

// --- The speech runtime (TDR-3) ------------------------------------------------

// One file knows which runtime recognizes speech, so that the runtime can be
// replaced by changing that file alone.
const ASR_RUNTIME_FILE = "src/workers/asr/whisper-runtime.ts";
const ASR_RUNTIME_PACKAGES = ["@huggingface/transformers", "onnxruntime-web"];
const asrRuntimeMessage = "The speech runtime is imported by workers/asr/whisper-runtime.ts only (TDR-3).";
// V6.5 (v6.5implementation D-627, DC-27): the face detector's runtime file may import
// `onnxruntime-web`, and nothing else of the speech runtime (TDR-3, widened to this second file).
const VISION_RUNTIME_FILE = "src/workers/vision/vision-runtime.ts";
const SPEECH_ONLY_PACKAGES = ASR_RUNTIME_PACKAGES.filter((name) => name !== "onnxruntime-web");
const visionRuntimeMessage = "workers/vision/vision-runtime.ts imports onnxruntime-web only (TDR-3, DC-27).";
const NO_SPEECH_RUNTIME = {
  paths: SPEECH_ONLY_PACKAGES.map((name) => ({ name, message: visionRuntimeMessage })),
  patterns: [{ group: SPEECH_ONLY_PACKAGES.map((name) => `${name}/*`), message: visionRuntimeMessage }],
};
const NO_ASR_RUNTIME = {
  paths: ASR_RUNTIME_PACKAGES.map((name) => ({ name, message: asrRuntimeMessage })),
  patterns: [{ group: ASR_RUNTIME_PACKAGES.map((name) => `${name}/*`), message: asrRuntimeMessage }],
};

// --- The landing page's animation libraries (designimplementation D-319) ------

// GSAP and Motion sell the product on the landing page; they are kept out of
// the product itself. Only the files under src/ui/landing/ may import them.
const LANDING_DIR = "src/ui/landing/**";
const ANIMATION_PACKAGES = ["gsap", "motion"];
const animationMessage = "GSAP and Motion are imported by src/ui/landing/** only (designimplementation D-319, TDR-26).";
const NO_ANIMATION = {
  paths: ANIMATION_PACKAGES.map((name) => ({ name, message: animationMessage })),
  patterns: [{ group: ANIMATION_PACKAGES.map((name) => `${name}/*`), message: animationMessage }],
};
/** Two restrictions in one rule's options: a later config replaces a rule's options, it does not add to them. */
const restrictedImports = (...groups) => [
  "error",
  { paths: groups.flatMap((group) => group.paths), patterns: groups.flatMap((group) => group.patterns) },
];

// --- Restricted syntax (TS §7, §11.3) ----------------------------------------

// The branded unit and id types, read from the generated file so the list
// cannot fall behind it.
const domain = readFileSync(new URL("./src/gen/domain.ts", import.meta.url), "utf8");
const BRANDS = [...domain.matchAll(/^export type (\w+) = (?:number|string) & \{ readonly __unit:/gm)].map(
  (match) => match[1],
);
if (BRANDS.length === 0) {
  throw new Error("eslint.config.js found no branded type in src/gen/domain.ts");
}
const brand = `TSTypeReference[typeName.name=/^(${BRANDS.join("|")})$/]`;

const NO_IMPORT_META_ENV = [
  {
    selector: "MemberExpression[object.type='MetaProperty'][property.name='env']",
    message: "import.meta.env is read in config/env.ts only. Import `env` from there.",
  },
];
const NO_BRAND_CAST = [`TSAsExpression > ${brand}`, `TSTypeAssertion > ${brand}`].map((selector) => ({
  selector,
  message:
    "A cast to a unit or id type is allowed in gen/ and workers/ only. Elsewhere the value must arrive already typed.",
}));
const NO_SWALLOWED_ERROR = [
  "CatchClause > BlockStatement[body.length=0]",
  "CallExpression[callee.property.name='catch'] > :function > BlockStatement[body.length=0]",
].map((selector) => ({
  selector,
  message: "A failure must not be swallowed. Only analytics/client.ts may drop one (TS §11.3).",
}));

const restrictedSyntax = (...groups) => ["error", ...groups.flat()];

// Eleven files of the main thread turn a raw value into a unit or an
// id (v2implementation D-59). Each may hold one cast, to one type, in one
// named place: the last `return` of its minting helper or, in model-store.ts,
// the constant that is the zero of the initial state. Every other cast in
// the file is refused as before. control-preview.ts mints program time
// (D-126); pipeline-steps.ts the two recording times of the identity time map
// (V4 Prompt 99; moved from run-pipeline.ts by V6.3 P232).
const MINTING = [
  { file: "src/persistence/opfs.ts", brand: "Bytes", helper: "toBytes" },
  { file: "src/models/download.ts", brand: "Bytes", helper: "toBytes" },
  { file: "src/models/model-manager.ts", brand: "Bytes", helper: "toBytes" },
  { file: "src/state/model-store.ts", brand: "Bytes", constant: "ZERO_BYTES" },
  { file: "src/usecases/import-clip.ts", brand: "ClipId", helper: "newClipId" },
  { file: "src/usecases/start-export.ts", brand: "ExportId", helper: "newExportId" },
  { file: "src/usecases/control-preview.ts", brand: "OutMs", helper: "toOutMs" },
  { file: "src/usecases/pipeline-steps.ts", brand: "TimeMs", helper: "recordingTime" },
  { file: "src/persistence/clips-repo.ts", brand: "Bytes", helper: "toBytes" },
  // The review names a sentence and a word by its place in the transcript (D-146, D-175).
  // V6.3 (P233): a short's media calls take durations (the copy handle, JOIN_XFADE).
  { file: "src/usecases/prepare-short.ts", brand: "DurMs", helper: "durationOf" },
  // V6.4 (D-583, P259): the part copies take the copy's handle, none beyond the planned one.
  { file: "src/usecases/copy-short-parts.ts", brand: "DurMs", helper: "durationOf" },
  { file: "src/usecases/review-update.ts", brand: "SentenceIdx", helper: "sentenceAt" },
  { file: "src/usecases/replace-all.ts", brand: "WordIdx", helper: "wordAt" },
];

/** The brand-cast rule for a minting file: NO_BRAND_CAST, less its one named cast. */
const noBrandCastExcept = ({ file, brand: minted, helper, constant }) => {
  if (!BRANDS.includes(minted)) {
    throw new Error(`eslint.config.js: ${minted} (${file}) is not a branded type of src/gen/domain.ts`);
  }
  const others = BRANDS.filter((name) => name !== minted);
  const place =
    helper === undefined
      ? `Program > VariableDeclaration[kind='const'] > VariableDeclarator[id.name='${constant}'] > TSAsExpression[expression.value=0]`
      : `FunctionDeclaration[id.name='${helper}'] > BlockStatement > ReturnStatement:last-child > TSAsExpression`;
  const where = helper === undefined ? `\`const ${constant} = 0 as ${minted}\`` : `the last return of ${helper}()`;
  const message = `In this file one cast is allowed: to ${minted}, in ${where} (D-59). Every other value must arrive already typed.`;
  return [
    `TSAsExpression > TSTypeReference[typeName.name=/^(${others.join("|")})$/]`,
    `TSAsExpression:not(${place}) > TSTypeReference[typeName.name='${minted}']`,
    `TSTypeAssertion > ${brand}`,
  ].map((selector) => ({ selector, message }));
};

// --- The configuration -------------------------------------------------------

export default defineConfig(
  // Generated and built files are not linted.
  globalIgnores(["dist/", "src/gen/", "src/wasm/pkg/", "playwright-report/", "test-results/"]),

  {
    files: [SRC],
    extends: [tseslint.configs.recommendedTypeChecked],
    languageOptions: {
      parserOptions: { projectService: true, tsconfigRootDir: import.meta.dirname },
    },
    plugins: { boundaries },
    settings: {
      "boundaries/root-path": import.meta.dirname,
      "boundaries/elements": LAYERS.map((layer) => ({ type: layer, pattern: `src/${layer}` })),
      "boundaries/files": [{ category: "test", pattern: "**/*.test.{ts,tsx}" }],
      "import/resolver": { node: { extensions: [".ts", ".tsx", ".js", ".json"] } },
    },
    rules: {
      "boundaries/dependencies": [
        "error",
        { default: "disallow", checkInternals: true, policies: layerPolicies },
      ],

      "no-restricted-globals": ["error", ...restrictedGlobals(NETWORK_GLOBALS)],
      "no-restricted-properties": ["error", ...restrictedProperties(NETWORK_GLOBALS)],
      "no-restricted-imports": restrictedImports(NO_ASR_RUNTIME, NO_ANIMATION),
      "no-restricted-syntax": restrictedSyntax(NO_IMPORT_META_ENV, NO_BRAND_CAST, NO_SWALLOWED_ERROR),

      "@typescript-eslint/no-explicit-any": "error",
      "@typescript-eslint/no-non-null-assertion": "error",
      "@typescript-eslint/ban-ts-comment": [
        "error",
        { "ts-ignore": true, "ts-nocheck": true, "ts-expect-error": "allow-with-description" },
      ],
      // A switch over a union names every member, and ends in a default.
      "@typescript-eslint/switch-exhaustiveness-check": [
        "error",
        { considerDefaultExhaustiveForUnions: false, requireDefaultForNonUnion: true },
      ],
      "no-console": "error",
    },
  },

  // The E2E tests: the type-aware rules, without the app's layer and network
  // rules. A test drives a browser; it is not part of the app.
  {
    files: ["tests-e2e/**/*.ts"],
    extends: [tseslint.configs.recommendedTypeChecked],
    languageOptions: {
      parserOptions: { projectService: true, tsconfigRootDir: import.meta.dirname },
    },
    rules: {
      "@typescript-eslint/no-explicit-any": "error",
      "@typescript-eslint/no-non-null-assertion": "error",
      "no-console": "error",
    },
  },

  // The four fetch files: `fetch` is allowed, the other network APIs are not.
  {
    files: FETCH_FILES,
    rules: {
      "no-restricted-globals": ["error", ...restrictedGlobals(NETWORK_GLOBALS_BUT_FETCH)],
      "no-restricted-properties": ["error", ...restrictedProperties(NETWORK_GLOBALS_BUT_FETCH)],
    },
  },

  // The one file that may import the speech runtime.
  {
    files: [ASR_RUNTIME_FILE],
    rules: { "no-restricted-imports": restrictedImports(NO_ANIMATION) },
  },

  // V6.5 (DC-27): the one other file that may import ONNX Runtime, and only it.
  {
    files: [VISION_RUNTIME_FILE],
    rules: { "no-restricted-imports": restrictedImports(NO_SPEECH_RUNTIME, NO_ANIMATION) },
  },

  // The landing page's sections, which may import GSAP and Motion (D-319).
  {
    files: [LANDING_DIR],
    rules: { "no-restricted-imports": restrictedImports(NO_ASR_RUNTIME) },
  },

  // The one exception to each restricted-syntax rule.
  {
    files: ["src/config/env.ts"],
    rules: { "no-restricted-syntax": restrictedSyntax(NO_BRAND_CAST, NO_SWALLOWED_ERROR) },
  },
  {
    files: ["src/workers/**/*.ts"],
    rules: { "no-restricted-syntax": restrictedSyntax(NO_IMPORT_META_ENV, NO_SWALLOWED_ERROR) },
  },
  {
    files: ["src/analytics/client.ts"],
    rules: { "no-restricted-syntax": restrictedSyntax(NO_IMPORT_META_ENV, NO_BRAND_CAST) },
  },
  // The nine minting files: one named cast each (D-59).
  ...MINTING.map((entry) => ({
    files: [entry.file],
    rules: {
      "no-restricted-syntax": restrictedSyntax(NO_IMPORT_META_ENV, noBrandCastExcept(entry), NO_SWALLOWED_ERROR),
    },
  })),

  // User-facing text lives in copy/messages.ts, never in a component.
  {
    files: ["src/ui/**/*.tsx", "src/*.tsx"],
    plugins: { react },
    languageOptions: { parserOptions: { ecmaFeatures: { jsx: true } } },
    settings: { react: { version: "19" } },
    rules: {
      "react/jsx-no-literals": [
        "error",
        {
          noStrings: true,
          ignoreProps: true,
          allowedStrings: [".", ",", ":", ";", "!", "?", "-", "–", "—", "/", "(", ")", "·", "…"],
        },
      ],
    },
  },
);
