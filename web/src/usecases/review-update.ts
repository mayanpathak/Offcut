// The rule every review change goes through (v4implementation D-147,
// Appendix C.2). A preview that plays is paused for the change and plays
// again after it; the clip holds the new edit before the worker answers
// (edits are optimistic and local, TS §13.4); a word edit finds the events
// and the plan again (mode `plan`), every change builds the scene again; the
// edit is written to the device, the change can be undone (D-184), and it is
// counted. A second change waits for the one in flight, and each of its
// calls waits for the render worker to be free. Nothing here awaits the
// network.
//
// V6.2 (v6.2implementation D-488, P208): an Enhance switch is a change
// like any other, one step of the history, with no `review_action` of its
// own (`export_done`'s `enhance_off` counts the choice, D-490). When the
// voice differs between the edit before and the new one (the switch, its
// undo or its redo), the program's audio on the new voice takes the
// preview's place at the paused position.
//
// V6.3 (v6.3implementation §12.8, D-516, P236): on the cuts path a change of
// the restores, the filler switch, the words or the plan builds the map again
// from memory (`buildTimeMap`), the scene on it with its applied cuts, and,
// when the map moved, the program on it; the paused preview then shows the
// same moment of the recording. Undo and redo snapshot the edit, so they
// cover restores and the filler switch with no mechanism of their own.

import { track } from "../analytics/client";
import type { ReviewActionKind } from "../gen/api";
import type {
  ClipId,
  DetectedEvent,
  EditPlan,
  EditState,
  EventKind,
  SentenceIdx,
  TimeMap,
  Transcript,
  VoiceMode,
} from "../gen/domain";
import * as editsRepo from "../persistence/edits-repo";
import { OpfsError } from "../persistence/opfs";
import * as clipStore from "../state/clip-store";
import * as history from "../state/history";
import { usePreviewStore } from "../state/preview-store";
import { useUiStore } from "../state/ui-store";
import { type Cancelled, pool, WorkerCallError, whenFree } from "../workers/pool";
import type { AppFailure, AppliedCut } from "../workers/protocol";
// V6.4 (D-587, P264): a short's removed parts, as `buildTimeMap` takes them.
import { removedPartsOf } from "../state/short-parts";
// V6.6b (P315, D-686): the development hook's end hold, kept when the map is built again.
import { holdEndOf } from "../state/plan-store";
// V6.6b (P316, D-685): an end card switched on or off builds the map again.
import { endCardOf, endCardSwitched } from "../state/plan-store";
// V6.7 part T (P358, F8a).
import { openAtSpeechOf } from "../state/plan-store";
import { FEATURES } from "../config/features";
// V6.7 part T (P359, F8b).
import { keptHook } from "../state/short-hook";
import { pause, play, scrub, swapAudio } from "./control-preview";
import { programOn, voiceOf } from "./voice-program";
// V6.6b (D-673): the edit as this build draws it.
import { drawnEdit } from "./look-defaults";
// V6.7 part T (P362b): the clip's drawn look, for the map's open at speech.
import { effectiveLook } from "./look-defaults";
// V6.7 (D-758, P343): the voice switch swaps the clip's stereo mix in again, so the preview does not fall back to mono.
import { swapStereo } from "./control-preview-sound";
// V6.7 QT3 (D-758): a scene drawn again may have other sound effects than the mix that plays.
import { swapStereoOnNewCues } from "./control-preview-sound";
// V6.7 QT4 (D-758): a new plan may have another suggestion and other cues.
import { swapStereoOnNewPlan } from "./control-preview-sound";
// V6.8 (P406, D-877): a new plan's AI B-rolls and suggestions; their code is a dynamic import, behind `layers`.
import type { AiBroll } from "./plan-broll";

/** What `review_action` names a change: one of the server's list, which holds every review control since Prompt 120 (§13). */
export type ReviewAction = ReviewActionKind;

/** What a toggle's `review_action` says beside its name: the kind of the visual and whether it is on (enums only, INV-18). */
export type ReviewDetail = { event_kind: EventKind; enabled: boolean };

/** The one place of this file that makes a place in `transcript.sentences` a `SentenceIdx` (v2implementation D-59). */
function sentenceAt(i: number): SentenceIdx {
  return i as SentenceIdx;
}

/** What was thrown, as the failure the clip store keeps; `null` for what is a fault of this file. */
function failureOf(error: unknown): AppFailure | null {
  if (error instanceof WorkerCallError) {
    return error.failure;
  }
  if (error instanceof OpfsError) {
    return { code: error.kind === "quota" ? "E_STORAGE_QUOTA" : "E_STORAGE_IO", stage: "storage", retryable: true };
  }
  return null;
}

/** A worker's answer, or the failure of a call that was cancelled. */
function answered<T>(result: T | Cancelled): T {
  if (typeof result === "object" && result !== null && "cancelled" in result) {
    throw new WorkerCallError({ code: "E_INTERNAL", stage: "preview", retryable: false, detail: "Cancelled" });
  }
  return result;
}

/** Whether two edits have the same word edits: if not, the events and the plan are found again (D-184). */
export function sameWords(a: EditState, b: EditState): boolean {
  const left = Object.entries(a.word_edits);
  const right = new Map(Object.entries(b.word_edits));
  return left.length === right.size && left.every(([word, text]) => right.get(word) === text);
}

/**
 * The events of the transcript with `next`'s word edits (D-146, D-175): the
 * one sentence whose words changed detected again, or, when several did
 * (a replace-all, an undo of one), the whole transcript.
 */
async function eventsFor(transcript: Transcript, previous: EditState, next: EditState): Promise<DetectedEvent[]> {
  const before = new Map(Object.entries(previous.word_edits));
  const after = new Map(Object.entries(next.word_edits));
  const changed = [...new Set([...before.keys(), ...after.keys()])].filter((w) => before.get(w) !== after.get(w));
  const sentences = new Set(
    changed.map((w) => transcript.sentences.findIndex((s) => s.words.start <= Number(w) && Number(w) < s.words.end)),
  );
  const [only] = sentences;
  if (sentences.size === 1 && only !== undefined && only >= 0) {
    const sentence = sentenceAt(only);
    return answered(await whenFree(() => pool.render.redetectSentence({ sentence, wordEdits: next.word_edits })));
  }
  const { prosody } = clipStore.useClipStore.getState();
  if (prosody === undefined) {
    throw new Error("review-update: a ready clip has no prosody");
  }
  return answered(await whenFree(() => pool.render.detect({ transcript, prosody, wordEdits: next.word_edits })));
}

/** V6.2 (P193): whether the clip's plan is a model's, which a word edit keeps (§8.3). */
function isModelPlan(plan: EditPlan): boolean {
  return "source" in plan && plan.source.kind === "model";
}

/** V6.3 (D-516): a map and the cuts it applied; `applied` is absent off the cuts path. */
type CutMap = { timeMap: TimeMap; applied: readonly AppliedCut[] | undefined };

/** V6.3 (D-541): whether two edits restore other cuts or set the filler switch otherwise. */
export function cutsDiffer(a: EditState, b: EditState): boolean {
  const left = a.cut_restores ?? [];
  const right = b.cut_restores ?? [];
  const sameRestores = left.length === right.length && left.every((key, i) => key === right[i]);
  return !sameRestores || (a.filler_cuts === true) !== (b.filler_cuts === true) || !sameParts(a, b);
}

/** V6.4 (D-587): whether two edits remove the same parts of a short. */
function sameParts(a: EditState, b: EditState): boolean {
  const left = a.part_removals ?? [];
  const right = b.part_removals ?? [];
  return left.length === right.length && left.every((n, i) => n === right[i]);
}

/**
 * V6.3 (D-516, D-551): the map for `plan` and `edit`. On the cuts path, when
 * `rebuild`, it is built again from what the page holds (the transcript, the
 * plan, the silence profile): no decode, no new plan. Otherwise the clip's.
 */
async function mapFor(
  clip: clipStore.ClipState,
  transcript: Transcript,
  timeMap: TimeMap,
  plan: EditPlan,
  edit: EditState,
  rebuild: boolean,
): Promise<CutMap> {
  const { cuts, clipInfo } = clip;
  if (cuts === undefined || clipInfo === undefined || !rebuild) {
    return { timeMap, applied: cuts?.applied };
  }
  const built = answered(
    await whenFree(() =>
      pool.render.buildTimeMap({
        transcript,
        plan,
        wordEdits: edit.word_edits,
        duration: clipInfo.duration,
        silence: cuts.silence,
        restores: edit.cut_restores ?? [],
        fillers: edit.filler_cuts === true,
        ...removedPartsOf(edit, cuts.assembly),
        ...holdEndOf(),
        ...endCardOf(plan, edit),
        // V6.7 part T (P358, F8a): a short with the look opens on its first word.
        ...openAtSpeechOf(cuts.assembly !== undefined, effectiveLook(FEATURES, edit.look) !== undefined),
      }),
    ),
  );
  return { timeMap: built.timeMap, applied: built.applied };
}

/** V6.3 (P223, DC-5): the scene input's applied cuts; none off the cuts path, as V6.2 sends. */
function appliedOf(map: CutMap): { appliedCuts?: AppliedCut[] } {
  return map.applied === undefined ? {} : { appliedCuts: [...map.applied] };
}

/** Whether two maps play the same program. */
function sameMap(a: TimeMap, b: TimeMap): boolean {
  return JSON.stringify(a.segments) === JSON.stringify(b.segments);
}

/** The program on `voice` and `map` when the voice or the map changed (D-488, D-516); `undefined` otherwise. */
async function programFor(
  clipId: ClipId,
  before: VoiceMode,
  voice: VoiceMode,
  timeMap: TimeMap,
  map: CutMap,
): Promise<Float32Array<ArrayBuffer> | undefined> {
  if (voice === before && sameMap(timeMap, map.timeMap)) {
    return undefined;
  }
  return map.applied === undefined
    ? programOn(clipId, voice, map.timeMap)
    : programOn(clipId, voice, map.timeMap, map.applied);
}

/** Where a program time `at` of `map` is in the recording; a hold is its frame's time. */
function recordingAt(map: TimeMap, at: number): number {
  let out = 0;
  let last = 0;
  for (const s of map.segments) {
    const start = s.kind === "source" ? s.src.start : s.at;
    const length = s.kind === "source" ? s.src.end - s.src.start : s.dur;
    if (at < out + length) {
      return s.kind === "source" ? start + (at - out) : start;
    }
    out += length;
    last = s.kind === "source" ? s.src.end : s.at;
  }
  return last;
}

/**
 * V6.3 (D-516): after a map changes, the playhead moves to what it showed:
 * the program time of `after` that shows what `at` showed in
 * `before`: the same moment of the recording, or the join where a removed
 * moment's program goes on.
 */
export function sameMoment(before: TimeMap, after: TimeMap, at: number): number {
  return clipStore.programAt(after, recordingAt(before, at));
}

/**
 * 6b. The clip takes the new map and program (D-488, D-516): the program is
 * swapped in, then a paused preview is moved to the same moment of the
 * recording on the new map, so the next play goes on from there.
 */
async function commit(before: TimeMap, map: CutMap, prog48: Float32Array<ArrayBuffer> | undefined): Promise<void> {
  const moved = map.applied !== undefined && !sameMap(before, map.timeMap);
  if (moved && map.applied !== undefined) {
    clipStore.setCutMap(map.timeMap, map.applied);
  }
  if (prog48 !== undefined) {
    clipStore.setProgram(prog48);
    swapAudio(prog48);
    // V6.7 (D-758): the mix of the new program, swapped in when ready; nothing waits for it.
    void swapStereo();
  }
  const { position } = usePreviewStore.getState();
  if (moved && position !== undefined) {
    await scrub(sameMoment(before, map.timeMap, position));
  }
}

/** The change in flight, settled however it ended: the next one starts after it (D-147). */
let inFlight: Promise<void> = Promise.resolve();

async function apply(
  change: (edit: EditState) => EditState,
  mode: "plan" | "scene",
  action: ReviewAction | null,
  detail: ReviewDetail | undefined,
  joinsLastStep: ((previous: EditState) => boolean) | undefined,
): Promise<void> {
  // 1. Only a clip that is ready takes a change, and none while an export
  //    has the preview locked (TS §12.4): the controls are disabled then.
  const clip = clipStore.useClipStore.getState();
  const { clipId, transcript, timeMap, plan: planBefore } = clip;
  const built = clipId !== undefined && transcript !== undefined && planBefore !== undefined && timeMap !== undefined;
  if (clip.status !== "ready" || !built || usePreviewStore.getState().status === "locked") {
    return;
  }
  // 2. ready → updating, with the new edit.
  const previous = clip.edit;
  const next = change(previous);
  clipStore.editStarted(next);
  // 3.
  const resume = usePreviewStore.getState().status === "playing";
  if (resume) {
    await pause();
  }
  const ui = useUiStore.getState();
  try {
    // 4. A word edit: the events and their plan, set on the clip once the scene shows them.
    let events: readonly DetectedEvent[] = clip.events;
    let plan: EditPlan = planBefore;
    if (mode === "plan") {
      const found = await eventsFor(transcript, previous, next);
      events = found;
      // V6.2 (P193): a model's plan stays the clip's plan; the scene validates
      // it against the edited words. Only a rules plan is made again.
      if (!isModelPlan(planBefore)) {
        plan = answered(await whenFree(() => pool.render.rulesPlan({ transcript, events: found })));
        // V6.7 part T (P359, F8b): a short's hook stays with its plan made again.
        plan = keptHook(plan, planBefore);
      }
    }
    // 4b. V6.3 (D-516): on the cuts path, other restores, the filler switch
    //     or other words build the map again, from memory. V6.6b (P316,
    //     D-685): so does an end card switched on or off (its hold).
    const rebuild = mode === "plan" || cutsDiffer(previous, next) || endCardSwitched(plan, previous, next);
    const map = await mapFor(clip, transcript, timeMap, plan, next, rebuild);
    // 5. The paused preview is drawn again with the new scene (D-173).
    const report = answered(
      await whenFree(() =>
        pool.render.setScene({ transcript, plan, edit: drawnEdit(next), timeMap: map.timeMap, profile: "preview", ...appliedOf(map), ...clipStore.sceneFrame() }),
      ),
    );
    clipStore.setChunks(report.chunks);
    // V6.2 (P211a, D-504): the items the list shows.
    clipStore.setPlanKept(report.kept);
    if (mode === "plan") {
      clipStore.setEvents(events);
      clipStore.setPlan(plan);
    }
    // 5b. V6.2 (D-488): another voice, another program's audio. V6.3 (D-516): another map, too.
    const prog48 = await programFor(clipId, voiceOf(previous.enhance), voiceOf(next.enhance), timeMap, map);
    // 6. The save state shows while the write is pending (D-184).
    ui.setSave("saving");
    try {
      await editsRepo.put(clipId, { editState: next });
    } finally {
      // Written or not, the device holds the edit the clip shows: the new one, or the one before.
      ui.setSave("saved");
    }
    // 6b. The new map and program, swapped in where the preview paused (D-488, D-516).
    await commit(timeMap, map, prog48);
  } catch (error) {
    // The clip goes back to the edit before; the preview keeps its last good
    // frame. The card that shows the failure sends `client_error` (D-153).
    const failure = failureOf(error);
    clipStore.editFailed(previous, failure ?? { code: "E_INTERNAL", stage: "preview", retryable: false });
    if (mode === "plan") {
      // The worker kept the events it found for the next edit: give it back those of the edit before.
      const { prosody } = clipStore.useClipStore.getState();
      if (prosody !== undefined) {
        await whenFree(() => pool.render.detect({ transcript, prosody, wordEdits: previous.word_edits })).catch(
          () => undefined,
        );
      }
    }
    if (failure === null) {
      throw error;
    }
    return;
  }
  // 7.
  clipStore.editDone();
  // V6.7 (P351, D-758): a change of the sound (a switch, a track, their undo or redo) asks for its mix again; nothing waits for it.
  if (JSON.stringify(previous.sound) !== JSON.stringify(next.sound)) {
    void swapStereo();
  }
  // V6.7 QT3 (D-758): any other change may have drawn a scene with other cues (an emoji switched off, Motion,
  // a caption style): the preview's sound effects follow the picture, as the export's do. Nothing waits for it;
  // an ask already under way (the lines above, or `commit`'s) reads this scene itself.
  void swapStereoOnNewCues();
  if (resume) {
    await play();
  }
  // An undo or a redo moves along the history itself (undo-redo.ts); a
  // change that joins the step before it is undone with it (D-175).
  if (action !== "undo" && action !== "redo" && joinsLastStep?.(previous) !== true) {
    history.push(previous);
  }
  // 8. Not for an Enhance switch (D-490: `export_done` says what was switched off).
  if (action !== null) {
    track({ name: "review_action", props: { action, ...detail } });
  }
}

/**
 * Applies `change` to the clip's edit (D-147). Mode `plan` (word edits) finds
 * the events and the plan again before the scene is built; mode `scene` (a
 * toggle, the style, the framing) builds the scene only. Resolves when the
 * change is shown or has failed: a failure is stored on the clip, not
 * thrown; a fault of this file is thrown. `joinsLastStep`, given the edit
 * before the change, says whether the change belongs to the history's last
 * step: then no step of its own is pushed, and one undo takes both back.
 * `action` `null` (V6.2, an Enhance switch) sends no `review_action`.
 */
export function update(
  change: (edit: EditState) => EditState,
  mode: "plan" | "scene",
  action: ReviewAction | null,
  detail?: ReviewDetail,
  joinsLastStep?: (previous: EditState) => boolean,
): Promise<void> {
  const run = inFlight.then(() => apply(change, mode, action, detail, joinsLastStep));
  inFlight = run.catch(() => undefined);
  return run;
}

/**
 * "Undo this change" (D-190), after a change failed: the clip holds the edit
 * before it already (`editFailed`), and the scene is built from that edit
 * again, so the preview shows what the clip holds. It waits for a change in
 * flight, as a change does. Another failure is stored as the first was.
 */
export function undoFailedChange(): Promise<void> {
  const run = inFlight.then(async () => {
    const clip = clipStore.useClipStore.getState();
    const { transcript, plan, timeMap, edit, cuts } = clip;
    if (clip.status !== "ready" || transcript === undefined || plan === undefined || timeMap === undefined) {
      return;
    }
    // V6.3 (D-516): the map the clip holds, with the cuts it applied.
    const map: CutMap = { timeMap, applied: cuts?.applied };
    try {
      const report = answered(
        await whenFree(() => pool.render.setScene({ transcript, plan, edit: drawnEdit(edit), timeMap, profile: "preview", ...appliedOf(map), ...clipStore.sceneFrame() })),
      );
      clipStore.setChunks(report.chunks);
      // V6.2 (P211a, D-504): the items the list shows.
      clipStore.setPlanKept(report.kept);
    } catch (error) {
      const failure = failureOf(error);
      if (failure === null) {
        throw error;
      }
      clipStore.noteFailure(failure, "edit");
      return;
    }
    clipStore.clearFailure();
  });
  inFlight = run.catch(() => undefined);
  return run;
}

/** Resolves when no change is in flight. */
export function settled(): Promise<void> {
  return inFlight;
}

/**
 * V6.2 (v6.2implementation §8.3, P193): "Regenerate plan" puts `plan` in place
 * of the clip's plan, in the queue of changes (D-147). The edit is kept:
 * overrides whose ids are in the new plan apply to them, and the others touch
 * nothing. Not a step of the history, as the edit did not change. `false`:
 * the clip could not take it now, or the scene failed (stored on the clip as
 * an edit's failure is), and the plan before stays.
 * V6.8 (P406, D-877): `ai`, the AI's B-rolls and suggestions of the new plan,
 * replace the clip's AI ones; the edit is saved before the scene shows it.
 */
export function replacePlan(plan: EditPlan, ai?: AiBroll): Promise<boolean> {
  const run = inFlight.then(() => putPlan(plan, ai));
  inFlight = run.then(
    () => undefined,
    () => undefined,
  );
  return run;
}

/** V6.8 (P406): whether the clip can take a plan now: `putPlan`'s own test, read before its B-rolls are swapped. */
function takesAPlan(): boolean {
  const { status, clipId, transcript, timeMap } = clipStore.useClipStore.getState();
  return status === "ready" && clipId !== undefined && transcript !== undefined && timeMap !== undefined && usePreviewStore.getState().status !== "locked";
}

/** V6.8 (P406, D-877): the scene of the plan and the edit before, set again after a swap that failed later. */
async function sceneBefore(plan: EditPlan): Promise<boolean> {
  const { transcript, timeMap, edit, cuts } = clipStore.useClipStore.getState();
  if (transcript === undefined || timeMap === undefined) {
    return false;
  }
  try {
    const map: CutMap = { timeMap, applied: cuts?.applied };
    const report = answered(
      await whenFree(() => pool.render.setScene({ transcript, plan, edit: drawnEdit(edit), timeMap, profile: "preview", ...appliedOf(map), ...clipStore.sceneFrame() })),
    );
    clipStore.setPlan(plan);
    clipStore.setChunks(report.chunks);
    clipStore.setPlanKept(report.kept);
    return true;
  } catch {
    return false;
  }
}

async function putPlan(plan: EditPlan, ai?: AiBroll): Promise<boolean> {
  // V6.8 (P406, D-877): with the AI's B-rolls, the new edit is made from the clip's edit of this moment, inside
  // the queue, and saved before the scene, only when it differs; a save that fails changes nothing on screen.
  const planBroll = ai !== undefined && FEATURES.layers && takesAPlan() ? await import("./plan-broll").catch(() => undefined) : undefined;
  const clipBefore = clipStore.useClipStore.getState().clipId;
  const swapped = planBroll === undefined || ai === undefined || clipBefore === undefined ? undefined : await planBroll.swapAiBroll(clipBefore, ai);
  if (swapped === null) {
    return false;
  }
  // V6.10 (P555, D-1109): the visuals' switches for the new plan, saved before the scene too. A build whose file
  // cannot be loaded goes on as before.
  const carrying = FEATURES.brand_kit ? await import("./carry-overrides").catch(() => undefined) : undefined;
  const carry = await carrying?.carryInto(plan);
  if (carry === null) {
    // The plan is not taken: the B-rolls before go back, into the store only while it holds this clip.
    if (planBroll !== undefined && swapped !== undefined && clipBefore !== undefined) {
      if (clipStore.useClipStore.getState().clipId === clipBefore) {
        await planBroll.putBack(clipBefore, swapped);
      } else {
        await editsRepo.put(clipBefore, { editState: swapped.before }).catch(() => undefined);
      }
    }
    return false;
  }
  const planBefore = clipStore.useClipStore.getState().plan;
  const clip = clipStore.useClipStore.getState();
  const { clipId, transcript, timeMap, edit } = clip;
  const built = clipId !== undefined && transcript !== undefined && timeMap !== undefined;
  // V6.8 (P415, the audit's M2): the clip cannot take the plan now, after a swap: the edit before goes back.
  const refused = clip.status !== "ready" || !built || usePreviewStore.getState().status === "locked";
  // V6.10 (D-1109): the carry's way back first: each writes a whole edit, and the older one must win.
  if (refused) {
    await carry?.putBack();
  }
  if (refused && planBroll !== undefined && swapped !== undefined && clipBefore !== undefined) {
    await planBroll.putBack(clipBefore, swapped);
  }
  if (refused) {
    return false;
  }
  if (clip.status !== "ready" || !built || usePreviewStore.getState().status === "locked") {
    return false;
  }
  clipStore.editStarted(edit);
  const resume = usePreviewStore.getState().status === "playing";
  if (resume) {
    await pause();
  }
  try {
    // V6.3 (D-516, F-11): on the cuts path the new plan's cuts make the map again.
    const map = await mapFor(clip, transcript, timeMap, plan, edit, true);
    const report = answered(
      await whenFree(() =>
        pool.render.setScene({ transcript, plan, edit: drawnEdit(edit), timeMap: map.timeMap, profile: "preview", ...appliedOf(map), ...clipStore.sceneFrame() }),
      ),
    );
    clipStore.setChunks(report.chunks);
    // V6.2 (P211a, D-504): the items the list shows.
    clipStore.setPlanKept(report.kept);
    const voice = voiceOf(edit.enhance);
    const prog48 = await programFor(clipId, voice, voice, timeMap, map);
    clipStore.setPlan(plan);
    await commit(timeMap, map, prog48);
  } catch (error) {
    const failure = failureOf(error);
    clipStore.editFailed(edit, failure ?? { code: "E_INTERNAL", stage: "preview", retryable: false });
    // V6.10 (D-1109): the carry's way back first; without a swap its scene is set again here, by the same rule.
    await carry?.putBack();
    if (carry !== undefined && swapped === undefined && planBefore !== undefined && clipStore.useClipStore.getState().clipId === clipId) {
      if (await sceneBefore(planBefore)) {
        clipStore.clearFailure();
      }
    }
    // V6.8 (P406, D-877): after a swap, the edit before goes back into the store and the record, and its scene
    // is set again, as "Undo this change" does; then nothing is left to undo.
    if (planBroll !== undefined && swapped !== undefined && planBefore !== undefined) {
      await planBroll.putBack(clipId, swapped);
      if (await sceneBefore(planBefore)) {
        clipStore.clearFailure();
      }
    }
    if (failure === null) {
      throw error;
    }
    return false;
  }
  clipStore.editDone();
  // V6.8 (P406, D-877): the undo history holds the new AI B-rolls too: an undo never brings an old one back.
  if (planBroll !== undefined && ai !== undefined) {
    planBroll.rewriteHistory(ai);
  }
  // V6.10 (D-1109): and every step's switches are on the new plan's visuals, whether or not the edit of now changed.
  carry?.rewrite();
  // V6.7 QT4 (D-758): the new plan's mix, asked for before the play so that the play waits for its reads; nothing waits for the mix.
  void swapStereoOnNewPlan();
  if (resume) {
    await play();
  }
  return true;
}
