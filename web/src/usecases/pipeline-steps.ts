// V6.3 (D-550, P232): steps 11 to 14 of a clip's run, moved out of
// `run-pipeline.ts` as they were (a pure move): the prosody on the cleaned
// voice, the events, their plan and the scene, the program's audio and the
// clip's records, and "ready". `processPrepared` expects the voice chain
// already settled in the audio worker: it takes `out48` back at its first
// step. The clip path calls it after its step 10; a short (`prepare-short.ts`,
// P233) after running the chain and the same checks itself. The helpers both
// files use live here.

import { track } from "../analytics/client";
import { FEATURES } from "../config/features";
import type {
  ClipId,
  ClipInfo,
  DetectedEvent,
  DurMs,
  EditState,
  EventKind,
  FailureStage,
  TimeMap,
  TimeMs,
  Transcript,
} from "../gen/domain";
import * as editsRepo from "../persistence/edits-repo";
import * as opfs from "../persistence/opfs";
import * as transcriptRepo from "../persistence/transcript-repo";
import * as clipStore from "../state/clip-store";
import { type Cancelled, pool, WorkerCallError } from "../workers/pool";
import type { AppFailure, ShortMedia } from "../workers/protocol";
// V6.3 (§12.7, P235): the cuts path.
import { useCutsOffStore } from "../state/plan-store";
import type { AppliedCut } from "../workers/protocol";
// V6.4 (D-587, P264): a short's removed parts, as `buildTimeMap` takes them.
import { removedPartsOf } from "../state/short-parts";
// V6.6b (P315, D-686): the development hook's end hold.
import { holdEndOf } from "../state/plan-store";
// V6.6b (P316, D-685): the item switches, for a plan that holds an end card.
import { endCardOf } from "../state/plan-store";
// V6.7 part T (P358, F8a).
import { openAtSpeechOf } from "../state/plan-store";
// V6.7 part T (P359, F8b).
import { withShortHook } from "../state/short-hook";
import { choosePlan, startPlan, storedPlanOnly } from "./choose-plan";
// V6.5 (D-641): the clip's vision pass, beside its plan.
import { type Framing, startFraming } from "./frame-clip";
// V6.11 (P578): what the session opens.
import { type OpenedAs, openDrawn } from "./opened-as";
import { bakeOver, useBackgroundStore } from "../state/background-store";
import { holdVoice, programOn, voiceOf } from "./voice-program";
// V6.6b (D-673): the edit as this build draws it.
import { drawnEdit, effectiveLook } from "./look-defaults";
// V6.7 (P349): the speech signals and the music ask.
import { measureSpeech } from "./sound-defaults";

// The two caps of TS §22.6. The server refuses a whole batch for one value
// above them, so no measured value is sent uncapped.
const MAX_DURATION_MS = 3_600_000;
const MAX_COUNT = 10_000;

/** A time measured here, as analytics takes it: whole milliseconds, capped. */
export function capMs(ms: number): number {
  return Math.min(MAX_DURATION_MS, Math.max(0, Math.round(ms)));
}

/** The one place of this file that turns a number into a time of the recording (v2implementation D-59). */
function recordingTime(ms: number): TimeMs {
  return ms as TimeMs;
}

/**
 * The time map of a clip played as it was recorded: the whole recording,
 * once, so that every program time is its recording time (TS §40.1). This
 * version builds no other map (D-164), and builds this one here only.
 */
function identityTimeMap(duration: DurMs): TimeMap {
  return { segments: [{ kind: "source", src: { start: recordingTime(0), end: recordingTime(duration) } }] };
}

/** What a run throws when it sees its signal aborted: it is not a failure. */
export class RunCancelled extends Error {
  constructor() {
    super("The run was cancelled.");
    this.name = "RunCancelled";
  }
}

/** Stops the run here if it was cancelled: read after every step that waited. */
export function goOn(signal: AbortSignal): void {
  if (signal.aborted) {
    throw new RunCancelled();
  }
}

/**
 * The result of a job. A job answers as cancelled only when the run asked
 * for it (cancel-job.ts); one that says so otherwise has gone wrong.
 */
export function answered<T>(result: T | Cancelled, stage: FailureStage, signal: AbortSignal): T {
  goOn(signal);
  if (typeof result === "object" && result !== null && "cancelled" in result) {
    throw new WorkerCallError({ code: "E_INTERNAL", stage, retryable: false, detail: "Cancelled" });
  }
  return result;
}

/** PCM that came from a worker is in a buffer of its own, which can be handed on (TS §14.3). */
export function owned(pcm: Float32Array): Float32Array<ArrayBuffer> {
  const { buffer } = pcm;
  if (!(buffer instanceof ArrayBuffer)) {
    throw new Error("PCM from a worker is not in a buffer of its own");
  }
  return new Float32Array(buffer, pcm.byteOffset, pcm.length);
}

function assertNever(value: never): never {
  void value;
  throw new Error("a kind of event this build does not know");
}

/**
 * What a line of the feed shows of an event: the event's own figure, never a
 * sentence. It stays on the device (TS §14.1). A FromTo shows its first value
 * here and its second in `displayToOf` (D-83).
 */
function displayOf(event: DetectedEvent, transcript: Transcript): string {
  const params = event.params;
  switch (params.kind) {
    case "number_reveal":
      return params.value.display;
    case "from_to":
      return params.from.display;
    case "list_reveal":
      return String(params.count);
    case "keyword_pop":
      return transcript.words[params.word]?.text ?? "";
    // V6.2's kinds (D-446): the detector never makes them, so no line shows one.
    case "emphasis":
    case "icon_pop":
    case "punch_in":
    case "emoji":
    case "hook_title":
      return "";
    // V6.6b's kinds (D-661): a model writes them; the detector never makes one.
    case "list_builder":
    case "number_moment":
    case "quote_card":
    case "versus":
    case "definition_card":
    case "step_tracker":
    case "timeline":
    case "checklist":
    case "shape_frame":
    case "transition":
    case "end_card":
    case "kinetic_moment":
      return "";
    default:
      return assertNever(params);
  }
}

/** The second value of a FromTo's line (D-83); the other kinds have none. */
function displayToOf(event: DetectedEvent): string | undefined {
  return event.params.kind === "from_to" ? event.params.to.display : undefined;
}

/** What a run has got to: read when it fails. `audioStarted`: the audio worker may hold the cleaned voice. */
export type Run = { stage: FailureStage; sessionOpened: boolean; audioStarted: boolean };

/**
 * V6.3 (§12.7, F-10): whether this run takes the cuts path: the build's `cuts`,
 * unless a development hook turned the whole path off (`startAsV5`,
 * `startWithoutCuts`). Off: every call as V6.2.
 */
export function cutsOn(): boolean {
  return FEATURES.cuts === true && !useCutsOffStore.getState().cutsOff;
}

// V6.3 (P233): moved from `run-pipeline.ts` as they were, for `prepare-short.ts` too.

/** How a job that runs beside others ended, and when. Never a rejection (D-90). */
export type Settled<T> = { ok: T; at: number } | { failure: unknown; at: number };

export function settle<T>(job: Promise<T>): Promise<Settled<T>> {
  return job.then(
    (ok) => ({ ok, at: performance.now() }),
    (failure: unknown) => ({ failure, at: performance.now() }),
  );
}

/** What was thrown, as the failure the clip store keeps; `null` for what is a fault of this file. */
export function failureOf(error: unknown): AppFailure | null {
  if (error instanceof WorkerCallError) {
    return error.failure;
  }
  if (error instanceof opfs.OpfsError) {
    return { code: error.kind === "quota" ? "E_STORAGE_QUOTA" : "E_STORAGE_IO", stage: "storage", retryable: true };
  }
  return null;
}

/** The audio worker lets go of what it holds of this clip (D-128). One-way. */
export function releaseAudio(run: Run): void {
  if (run.audioStarted) {
    pool.audio.notify("release", {});
  }
}

/**
 * V6.4: how a run of steps 11 to 14 is made. `background` (D-598, P260): a
 * short the queue prepares while nobody watches it as a clip: no clip events
 * (`stage_timing`, `pipeline_done`, the plan's `plan_result`) and no notice
 * (`planFellBack`). Absent: today's run, every event and notice as before.
 * `opened` (D-585, P262): a prepared short opened from the list: its voice
 * adopted from its stored files (`open-short.ts`), and this run **writes
 * nothing** (`out48`, `lvl48`, `prog48`, the transcript, the edit), sends no
 * clip event, and asks for no plan: the stored one under the switch rule.
 */
export type PreparedOptions = { background?: boolean; opened?: boolean };

/**
 * Steps 11 to 14 of v3implementation §15.2, on a clip whose voice chain has
 * settled in the audio worker (D-550). `run.stage` is the caller's on entry
 * (`audio_chain` after step 10). A failure is thrown, and a cancel as
 * `RunCancelled`: the caller stores it, as `runPipeline` does. A short
 * (P233) gives its media, `short`, which its render session reads.
 */
export async function processPrepared(
  clipId: ClipId,
  p: { transcript: Transcript; clipInfo: ClipInfo; edit: EditState; startedAt: number; short?: ShortMedia },
  run: Run,
  signal: AbortSignal,
  o: PreparedOptions = {},
): Promise<void> {
  // V6.11 (P585, B3-7): a new background that was left still opens its own short again, in the worker this one needs.
  if (useBackgroundStore.getState().bake !== null) {
    await bakeOver();
  }
  // V6.5 (D-641, §11): the clip's vision pass starts first and runs beside
  // everything below; nothing waits for it. With `vision` off it is a pass
  // that is over, with nothing, and this is the run of before.
  const mode = o.opened === true ? "opened" : o.background === true ? "background" : "clip";
  const framing = startFraming(clipId, { clipInfo: p.clipInfo, ...(p.short !== undefined && { short: p.short }), mode }, signal);
  let ok = false;
  try {
    await prepared(clipId, p, run, signal, o, framing);
    ok = true;
  } finally {
    // A failed job's pass is stopped; a background short's ends with its job.
    framing.jobEnded(ok);
  }
}

/** `processPrepared`'s steps 11 to 14, with the clip's pass (V6.5) running beside them. */
async function prepared(
  clipId: ClipId,
  p: { transcript: Transcript; clipInfo: ClipInfo; edit: EditState; startedAt: number; short?: ShortMedia },
  run: Run,
  signal: AbortSignal,
  o: PreparedOptions,
  framing: Framing,
): Promise<void> {
  const { clipInfo, startedAt } = p;
  // V6.4 (D-598): a background run sends none of a clip's events.
  // (D-585) An opened short neither: it writes nothing and asks for nothing either.
  const opened = o.opened === true;
  const quiet = o.background === true || opened;
  // V6.3 (P236a): the recogniser's transcript, which is measured and stored.
  const recognised = p.transcript;
  // 11. (D) The prosody, on the cleaned voice; the cleaned voice comes back.
  const measured = answered(
    await pool.audio.measureProsody({ words: recognised.words, sentences: recognised.sentences }),
    run.stage,
    signal,
  );
  const { prosody } = measured;
  const out48 = owned(measured.out48);
  // 11a. V6.3 (§12.7, D-545): with the cuts path on, the silence profile of
  //      the cleaned voice, which places the cuts; kept in memory, never stored.
  const cuts = cutsOn();
  const silence = cuts ? answered(await pool.audio.silenceProfile({ out48 }), "audio_chain", signal).silence : undefined;
  // 11a'. V6.3 (P236a, the founder's CP 2b answer): with the cuts path on, the
  //       words' edges as the voice has them. The plan, the cuts, the scene
  //       and the captions run on it; the recogniser's is stored, and this is
  //       made again from it on every run (the profile is made again too).
  const transcript =
    cuts && silence !== undefined
      ? answered(await pool.render.heardTranscript({ transcript: recognised, duration: clipInfo.duration, silence }), run.stage, signal)
      : recognised;
  // 11a''. V6.7 (P349, D-746, D-751): with `music` on, the voice's loudness
  //        range and the speech signals, kept on the clip record whatever the
  //        plan's outcome; the plan's music ask. An opened short measures nothing.
  //        V6.7 (P350, D-763, D-764): and the source's bed; a clip whose source
  //        is first read as music goes on with its music off.
  const speech = opened ? undefined : await measureSpeech(clipId, transcript, prosody, clipInfo.duration, out48, p.edit);
  const musicAsk = speech?.ask;
  let edit = speech?.edit ?? p.edit;
  // 11b. V6.2 (D-467): with `ai_plan` on, the plan is asked for now and
  //      awaited at step 12. With it off, nothing of the plan runs.
  //      V6.3 (F-8): with the cuts path on, the request asks for cuts.
  //      V6.4 (D-585): an opened short asks for nothing: its stored plan under the switch rule.
  //      V6.7 (D-748): with `music` on, the request carries the music ask.
  const planned = FEATURES.ai_plan
    ? opened
      ? storedPlanOnly(clipId)
      : startPlan(clipId, transcript, prosody, clipInfo.duration, signal, {
          ...(cuts && { cuts: true }),
          ...(musicAsk !== undefined && { music: musicAsk }),
        })
    : undefined;

  // 12. (E) The events, their plan, and the scene built from it (D-124).
  run.stage = "detect_scene";
  clipStore.processing("detect_scene", false);
  const sceneStartedAt = performance.now();
  run.sessionOpened = true;
  // V6.3 (§12.5, P233): a short's session reads its part files.
  // V6.11 (P578, D-1174): a new background's finished files, when the clip has one. With both flags off, the call of before.
  const open = (as: OpenedAs) => pool.render.openSession({ clipId, clipInfo, ...(p.short !== undefined && { short: p.short }), ...as });
  answered(await (FEATURES.new_background || FEATURES.words_behind ? openDrawn(clipId, clipInfo, open) : open({})), run.stage, signal);
  const events = answered(await pool.render.detect({ transcript, prosody }), run.stage, signal);
  for (const event of events) {
    const displayTo = displayToOf(event);
    clipStore.pushFeed({
      kind: "event_found",
      eventKind: event.kind,
      display: displayOf(event, transcript),
      ...(displayTo !== undefined && { displayTo }),
    });
  }
  // V6.3 (DC-21, D-518): with the cuts path on, the rules plan with its conservative cuts.
  const duration = clipInfo.duration;
  const rules = cuts
    ? answered(await pool.render.rulesPlanCuts({ transcript, events, duration }), run.stage, signal)
    : answered(await pool.render.rulesPlan({ transcript, events }), run.stage, signal);
  // 12b. V6.2 (D-467): the AI plan asked for at 11b, waited for inside
  //      `detect_scene`, used if it keeps an item against the edited words.
  //      V6.3 (D-544, F-11): with the cuts path on, V-7 checks it on the
  //      clip's length, after the rules' cuts it left alone joined it.
  let plan = rules;
  if (planned !== undefined) {
    const started = await planned;
    goOn(signal);
    plan = await choosePlan(
      started,
      rules,
      clipId,
      async (candidate) =>
        cuts
          ? answered(await pool.render.validateClip({ transcript, plan: candidate, wordEdits: edit.word_edits, duration }), run.stage, signal)
          : answered(await pool.render.validatePlan({ transcript, plan: candidate, wordEdits: edit.word_edits }), run.stage, signal),
      cuts ? async (model) => answered(await pool.render.backfillRulesCuts({ model, rules }), run.stage, signal) : undefined,
      ...(quiet ? [{ background: true }] : []),
    );
    // V6.8 (P405, §6.6, D-868): only when the model's plan is the one used (not the rules', not a stored
    // one), its B-rolls and suggestions replace the AI's of a short prepared before; the person's stay.
    // The same edit goes to the clip store, to `setScene` and to the record (13b). Never costs the plan.
    if (FEATURES.layers && plan !== rules && "choice" in started) {
      const before = edit;
      const choice = started.choice;
      edit = await import("./plan-broll").then((m) => m.takeAiBroll(clipId, before, choice)).catch(() => before);
    }
  }
  // V6.7 part T (P359, F8b): the rules' plan of a short with the look carries its title as the hook.
  if (p.short !== undefined) {
    // P362b: the clip's drawn look, so a short of V6.5.1's records (no look) keeps its plan as stored.
    plan = withShortHook(plan, clipId, effectiveLook(FEATURES, edit.look) !== undefined);
  }
  clipStore.setPlan(plan);
  // 12c. V6.3 (D-551, §12.7): with the cuts path on, the plan's cuts placed on
  //      the silence profile; the map, and what each cut removed. Off: the
  //      identity, as V6.2.
  let timeMap = identityTimeMap(duration);
  let applied: AppliedCut[] = [];
  if (cuts && silence !== undefined) {
    const built = answered(
      await pool.render.buildTimeMap({
        transcript,
        plan,
        wordEdits: edit.word_edits,
        duration,
        silence,
        restores: edit.cut_restores ?? [],
        fillers: edit.filler_cuts === true,
        ...removedPartsOf(edit, p.short?.assembly),
        ...holdEndOf(),
        ...endCardOf(plan, edit),
        // V6.7 part T (P358, F8a): a short with the look opens on its first word.
        ...openAtSpeechOf(p.short !== undefined, effectiveLook(FEATURES, edit.look) !== undefined),
      }),
      run.stage,
      signal,
    );
    timeMap = built.timeMap;
    applied = built.applied;
    // V6.3 (P237): a cut the edit restores still has its row in the cuts
    //      list: what it removes when cut, from the map with nothing restored.
    const restored = edit.cut_restores ?? [];
    const every =
      restored.length === 0
        ? applied
        : answered(
            await pool.render.buildTimeMap({
              transcript,
              plan,
              wordEdits: edit.word_edits,
              duration,
              silence,
              restores: [],
              fillers: edit.filler_cuts === true,
              ...removedPartsOf(edit, p.short?.assembly),
              ...openAtSpeechOf(p.short !== undefined, effectiveLook(FEATURES, edit.look) !== undefined),
            }),
            run.stage,
            signal,
          ).applied;
    clipStore.setCuts({ silence, applied, known: clipStore.knownCuts(every, applied), ...(p.short && { assembly: p.short.assembly }) });
  }
  // V6.5 (D-641): the path, if the pass has it by now; if not, the scene of
  // before, and the path is the clip's when it comes (`frame-clip.ts`).
  const frame = framing.ready();
  framing.sceneSet();
  const report = answered(
    await pool.render.setScene({ transcript, plan, edit: drawnEdit(edit), timeMap, profile: "preview", ...(cuts && { appliedCuts: applied }), ...(frame !== undefined && { frame }) }),
    run.stage,
    signal,
  );
  if (frame !== undefined) {
    clipStore.setFrame(frame);
  }
  clipStore.setChunks(report.chunks);
  // V6.2 (P211a, D-504): the items the list shows.
  clipStore.setPlanKept(report.kept);
  if (!quiet) {
    track({
      name: "stage_timing",
      props: { stage: "detect_scene", duration_ms: capMs(performance.now() - sceneStartedAt) },
    });
  }

  // 13. (F) The cleaned voice, kept for what rebuilds the program later (V6.3,
  //     V6.7), before it is handed on; then the program's audio from it, on
  //     the identity map (D-127), which the export will read (TS §40.9 S-8);
  //     then the clip's records.
  run.stage = "storage";
  if (!opened) {
    await opfs.writeAudio(clipId, out48);
  }
  goOn(signal);
  // V6.3 (P236a, CP2b-3): on the cuts path, a copy held in memory for the
  //     review's restores, which then read no file.
  if (cuts) {
    holdVoice(clipId, "clean", out48.slice());
  }
  // 13b. V6.2 (D-487): the levelled voice the chain's worker made, beside it.
  if (FEATURES.motion) {
    const { lvl48 } = answered(await pool.audio.takeLevel(), "audio_chain", signal);
    if (lvl48 !== null) {
      const level = owned(lvl48);
      if (!opened) {
        await opfs.writeLevel(clipId, level);
      }
      goOn(signal);
      if (cuts) {
        holdVoice(clipId, "level", level.slice());
      }
    }
  }
  run.stage = "audio_chain";
  // V6.3 (founder B3-Q1, D-510): a map with cuts is spliced by `assembleCuts`;
  // the identity map by `assemble`, as V6.2.
  const program = answered(
    applied.length > 0
      ? await pool.audio.assembleCuts({ voice48: out48, voice: "clean", timeMap, speech: [] }, { transfer: [out48.buffer] })
      : await pool.audio.assemble({ out48, timeMap, speech: [] }, { transfer: [out48.buffer] }),
    run.stage,
    signal,
  );
  const prog48 = owned(program.prog48);
  run.stage = "storage";
  // A write copies: `prog48` stays this thread's, for the preview.
  // V6.4 (D-585): an opened short's files and records are its preparation's, unchanged.
  if (!opened) {
    await opfs.writeProgram(clipId, prog48);
    // V6.3 (P236a): the recogniser's transcript, as before; the heard one is made again.
    await transcriptRepo.put(clipId, { transcript: recognised, prosody });
    await editsRepo.put(clipId, { editState: edit });
  }
  goOn(signal);
  // 13c. V6.2 (D-487): a clip that starts on the levelled voice previews its
  //      program; `prog48.f32` stays the clean one, as the export reads it.
  //      V6.3 (D-516, P236): on the cuts path, `Level` is assembled on the
  //      map with its cuts (`assembleVoice` refuses a map with cuts).
  const voice = voiceOf(edit.enhance);
  const preview = voice === "clean" ? prog48 : await programOn(clipId, voice, timeMap, cuts ? applied : undefined);
  goOn(signal);

  // 14.
  clipStore.ready({ transcript, prosody, events, timeMap, prog48: preview });
  const count = (kind: EventKind): number =>
    Math.min(MAX_COUNT, events.filter((event) => event.kind === kind).length);
  if (quiet) {
    return;
  }
  track({
    name: "pipeline_done",
    props: {
      total_ms: capMs(performance.now() - startedAt),
      n_number: count("number_reveal"),
      n_list: count("list_reveal"),
      n_from_to: count("from_to"),
      n_keyword: count("keyword_pop"),
    },
  });
}
