// The clip being worked on: where it is on its way, what was found in it,
// and the last thing that went wrong (TS §12.1). Written by the use-cases
// through the actions below; a component reads it and never writes it.

import { create } from "zustand";

import type { ClipSource, CloudOutcome, PlanOutcome } from "../gen/api";
import type {
  ClipId,
  ClipInfo,
  DetectedEvent,
  EditPlan,
  EditState,
  Enhance,
  EventId,
  PipelineStage,
  PlanItem,
  Prosody,
  RouteReject,
  TimeMap,
  Transcript,
} from "../gen/domain";
import type { AppFailure, FeedLine, PlanExtras, SceneChunk } from "../workers/protocol";
import type { AppliedCut } from "../workers/protocol";
// V6.4 (D-587, P264): a short's assembly, beside its cuts.
import type { Assembly } from "../gen/domain";
// V6.5 (D-641): the keys of the clip's path.
import type { FrameKey } from "../gen/domain";
// V6.6b (P313): a new clip's look (`setStartLook`).
import type { Look } from "../gen/domain";
// V6.7 (P349b): a new clip's sound (`setStartSound`).
import type { Sound } from "../gen/domain";
// V6.6b (QT30): the codec of a clip the browser could not convert.
import type { VideoCodec } from "../gen/domain";
import { clear as clearHistory } from "./history";
import { CLIP_MACHINE, type ClipEvent, type ClipStatus } from "./machines/clip-machine";
import { transition } from "./machines/transition";

export type ClipState = {
  status: ClipStatus;
  clipId?: ClipId;
  source?: ClipSource;
  clipInfo?: ClipInfo;
  /** The stage of the pipeline that is running. Present in `processing` only. */
  stage?: PipelineStage;
  /** The pipeline is held up by the download of the speech model. */
  waitingModel: boolean;
  /**
   * How this run transcribes (cloudimplementation D-378): set at its start,
   * and turned to `device` by a fallback. The processing card reads it.
   */
  asrMode?: "cloud" | "device";
  /** Why this run's cloud transcription fell back, once; the interface says so (D-348). */
  asrFallback?: Exclude<CloudOutcome, "ok">;
  /**
   * V6.2 (v6.2implementation §8.2): why this run asked for an AI plan and used
   * the rules plan, once; the interface says so (P194). Not set when the
   * switch is off, nor when no plan was asked for.
   */
  planFallback?: Exclude<PlanOutcome, "ok" | "off">;
  /**
   * V6.2 (P194, D-454): the text extras of the model's plan the clip uses, as
   * its validation kept them; absent on a rules plan, which has none.
   */
  planExtras?: PlanExtras;
  /**
   * V6.2 (P211a, D-504): the ids of the plan's items the scene built last
   * kept, its validation against the words as edited. With `ai_plan` on the
   * visuals list shows only these: an item left out draws nothing. Absent
   * before a scene, and from a worker that does not say.
   */
  planKept?: readonly EventId[];
  transcript?: Transcript;
  prosody?: Prosody;
  events: readonly DetectedEvent[];
  /**
   * The plan the scene is built from: the rules plan of `events` in V4
   * (D-124). In memory only; a restored clip makes it again (D-82).
   */
  plan?: EditPlan;
  /** How the program plays the recording: the identity in V4 (D-164). */
  timeMap?: TimeMap;
  /** The chunks of the captions the scene shows, for the transcript editor (D-182). */
  chunks: readonly SceneChunk[];
  /** The user's edits: the default until a review change (D-147). */
  edit: EditState;
  /** The lines of the processing feed, in the order they came. */
  feed: readonly FeedLine[];
  /**
   * V6.3 (v6.3implementation D-521, known issue 8): this run asked for an AI
   * plan, and whether the answer is back. Absent when no plan was asked for
   * (switch off, signed out, a stored plan), so the card shows its four steps.
   * Not a feed line: every feed line is drawn as a chip. Each run starts
   * without it (`acceptedFields` builds from `empty()`).
   */
  planning?: "asking" | "answered";
  /**
   * V6.3 (§12.6, P234): the clip is a short. Its run starts again from its
   * record and part files (`prepare-short.ts`' `restartShort`), never from a
   * source file of its own; kept across a retry, as the clip's id is.
   */
  short?: true;
  /**
   * V6.3 (D-545, §12.7): with cuts on, the silence profile of `out48` (kept in
   * memory, never stored) and the cuts the map applied, from the last build
   * of the map. Absent with cuts off. V6.3 (P237): `known`, every cut as it
   * removed when last applied (a restored one too), for the cuts list.
   * V6.4 (D-587, P264): `assembly`, a short's, whose parts the parts list
   * shows and `EditState.part_removals` removes; absent for a dropped clip.
   */
  cuts?: { silence: Float32Array; applied: readonly AppliedCut[]; known?: readonly AppliedCut[]; assembly?: Assembly };
  reject?: RouteReject;
  /** V6.6b (QT30, known issue 4): with REJECT_VIDEO_CODEC, the AV1 or VP9 clip this browser could not convert. */
  unconvertible?: VideoCodec;
  /** V6.6b (QT30): while importing, how far an AV1 or VP9 clip's conversion to H.264 is, in frames, since when and as of when. */
  converting?: { done: number; total: number; startedAt: number; at: number };
  failure?: AppFailure;
  /**
   * Where a failure of a clip that stays `ready` happened: in a review
   * change, or in the preview. The error card's action follows it (D-190).
   */
  failureDuring?: "edit" | "preview";
  /** The run of the pipeline was cancelled: an `accepted` clip shows the cancelled card (D-152). */
  cancelled: boolean;
  /**
   * V6.5 (v6.5implementation D-641, DC-9): the keys of the clip's path, as the
   * scene the worker holds was last built with them; absent when it has none.
   * Every scene set again for this clip is given the same keys (`sceneFrame`).
   */
  frame?: readonly FrameKey[];
  /**
   * The program's audio at 48 kHz, for the preview, while the clip is
   * `ready` (D-127). The export reads its own copy from the device,
   * `prog48.f32` (v2implementation D-51; v5implementation D-213).
   */
  prog48: Float32Array | null;
};

/** What a state holds beside its status. */
type Fields = Omit<ClipState, "status">;

/** No clip. `reset()` returns to exactly this, so nothing of the last clip is kept. */
function empty(): Fields {
  return {
    waitingModel: false,
    events: [],
    chunks: [],
    edit: { word_edits: {}, event_overrides: {}, style: "clean", crop_offset: 0, caption_position: 1, highlight_numbers: true },
    feed: [],
    prog48: null,
    cancelled: false,
  };
}

export const useClipStore = create<ClipState>(() => ({ status: "idle", ...empty() }));

/**
 * Whether the crop offset moves the picture: a frame wider than 9:16 loses
 * its sides, and the offset says which (D-131). A narrower one ignores it.
 * The rule is `crop_rect`'s, in `offcut-scene/src/framing.rs`.
 */
export function cropMoves(info: ClipInfo): boolean {
  return info.display_width * 16 > info.display_height * 9;
}

/**
 * Applies `event`. `next` gives what the state holds with its new status,
 * from what it holds now. It is stored only if the transition was legal, and
 * it is stored whole: a field `next` leaves out is dropped.
 */
function apply(event: ClipEvent, next: (current: Fields) => Fields): void {
  const { status: from, ...current } = useClipStore.getState();
  const status = transition("clip", CLIP_MACHINE, from, event);
  // No legal transition leads back to the same state: an unchanged state
  // means the attempt was illegal and was reported.
  if (status !== from) {
    useClipStore.setState({ ...next(current), status }, true);
  }
}

/** What the state holds once no stage of the pipeline is running. */
function settled(current: Fields): Fields {
  const rest: Fields = { ...current, waitingModel: false };
  delete rest.stage;
  return rest;
}

/** idle → importing */
export function begin(clipId: ClipId, source: ClipSource): void {
  apply("import", () => ({ ...empty(), clipId, source }));
  // The history is of one clip (D-184).
  clearHistory();
}

/** V6.3 (§12.7): the silence profile and the applied cuts of the map just built. */
export function setCuts(cuts: { silence: Float32Array; applied: readonly AppliedCut[]; known?: readonly AppliedCut[]; assembly?: Assembly }): void {
  useClipStore.setState({ cuts });
}

/**
 * V6.3 (D-516, P236): the map a review change built again, with the cuts it
 * applied; the silence profile stays the one the pipeline measured. The
 * clip's state does not change.
 */
export function setCutMap(timeMap: TimeMap, applied: readonly AppliedCut[]): void {
  useClipStore.setState((current) =>
    current.cuts === undefined
      ? { timeMap }
      : { timeMap, cuts: { ...current.cuts, applied, known: knownCuts(current.cuts.known ?? current.cuts.applied, applied) } },
  );
}

/** V6.3 (P237): `known` with `applied` in, by key, the latest span winning; in recording order. */
export function knownCuts(known: readonly AppliedCut[], applied: readonly AppliedCut[]): AppliedCut[] {
  const byKey = new Map(known.map((cut) => [cut.key, cut]));
  for (const cut of applied) {
    byKey.set(cut.key, cut);
  }
  return [...byKey.values()].sort((a, b) => a.removed.start - b.removed.start);
}

/**
 * V6.3 (P237): where the recording's time `t` plays in `timeMap`'s program;
 * a time the map removed plays at the join after it.
 */
export function programAt(timeMap: TimeMap, t: number): number {
  let out = 0;
  for (const s of timeMap.segments) {
    if (s.kind === "hold") {
      out += s.dur;
      continue;
    }
    if (t < s.src.start) {
      return out;
    }
    if (t < s.src.end) {
      return out + (t - s.src.start);
    }
    out += s.src.end - s.src.start;
  }
  return out;
}

/**
 * V6.3 (D-516, P236): how long the program plays, in milliseconds: its
 * segments end to end, each source span for its length and each hold for its
 * own. The identity map's is the clip's duration.
 */
export function programLength(timeMap: TimeMap): number {
  return timeMap.segments.reduce((sum, s) => sum + (s.kind === "source" ? s.src.end - s.src.start : s.dur), 0);
}

/** V6.4 (D-585, P262): an opened short's stored edit, set while it is `accepted`, before its run reads it. */
export function restoreEdit(edit: EditState): void {
  useClipStore.setState({ edit });
}

/** V6.3 (P234): the clip in work is a short (`prepare-short.ts`). */
export function markShort(): void {
  useClipStore.setState({ short: true });
}

/** importing → accepted */
export function accepted(info: ClipInfo): void {
  apply("accept", (current) => ({ ...settled(current), clipInfo: info }));
}

/** importing → rejected: the clip cannot be used, and why. */
export function rejected(reason: RouteReject): void {
  apply("reject", (current) => ({ ...settled(current), reject: reason }));
}

/** V6.6b (QT30): how far the conversion of the importing clip is. Ignored in any other state. */
export function setConverting(done: number, total: number): void {
  const current = useClipStore.getState();
  if (current.status === "importing") {
    const at = Date.now();
    useClipStore.setState({ converting: { done, total, startedAt: current.converting?.startedAt ?? at, at } });
  }
}

/** V6.6b (QT30): the conversion ended, in any way; the import goes on or has ended. */
export function convertDone(): void {
  const { converting, ...rest } = useClipStore.getState();
  if (converting !== undefined) {
    useClipStore.setState(rest, true);
  }
}

/** V6.6b (QT30): importing → rejected: an AV1 or VP9 clip this browser cannot convert. */
export function rejectedUnconvertible(codec: VideoCodec): void {
  apply("reject", (current) => {
    const rest: Fields = { ...settled(current), reject: "REJECT_VIDEO_CODEC", unconvertible: codec };
    delete rest.converting;
    return rest;
  });
}

/** While processing: a plan request went out (`asking`) or came back in any way (`answered`), D-521. */
export function planningEdit(planning: "asking" | "answered"): void {
  if (useClipStore.getState().status === "processing") {
    useClipStore.setState({ planning });
  }
}

/** importing | processing → failed */
export function failed(failure: AppFailure): void {
  apply("fail", (current) => {
    const rest = settled(current);
    delete rest.failureDuring;
    return { ...rest, failure };
  });
}

/**
 * What an accepted clip holds: its file's facts and the user's edits. A run
 * that starts again starts from here, with nothing of the run before.
 */
function acceptedFields(current: Fields): Fields {
  const { clipId, source, clipInfo } = current;
  return {
    ...empty(),
    ...(clipId === undefined ? {} : { clipId }),
    ...(source === undefined ? {} : { source }),
    ...(clipInfo === undefined ? {} : { clipInfo }),
    ...(current.short === undefined ? {} : { short: current.short }),
    edit: current.edit,
  };
}

/**
 * accepted → processing, at `stage`. While the clip is processing already,
 * the stage and the wait for the model are what change, not the state.
 */
export function processing(stage: PipelineStage, waitingModel: boolean): void {
  if (useClipStore.getState().status === "processing") {
    useClipStore.setState({ stage, waitingModel });
  } else {
    apply("run", (current) => ({ ...acceptedFields(current), stage, waitingModel }));
  }
}

/** failed → processing (D-153): the pipeline runs again from its first step. */
export function retried(): void {
  apply("retry", (current) => ({ ...acceptedFields(current), stage: "probe_audio", waitingModel: false }));
}

/** processing → accepted (D-152): the run was cancelled; "Process again" runs it from the start. */
export function cancelledRun(): void {
  apply("cancel", (current) => ({ ...acceptedFields(current), cancelled: true }));
}

/**
 * importing → idle (D-152). The clip machine has no edge from `importing`
 * to `idle` (its table is unchanged in V4, §4): a cancelled import goes
 * through `failed`, and on to `idle` in the same moment, so no failure is
 * ever drawn or reported.
 */
export function cancelledImport(): void {
  const failure: AppFailure = { code: "E_INTERNAL", stage: "import", retryable: false, detail: "Cancelled" };
  apply("fail", (current) => ({ ...settled(current), failure }));
  reset();
}

/** How the processing run transcribes. Only a processing clip has a mode. */
export function setAsrMode(asrMode: "cloud" | "device"): void {
  if (useClipStore.getState().status === "processing") {
    useClipStore.setState({ asrMode });
  }
}

/** The run's cloud transcription fell back to the device, for `reason`. */
export function cloudFellBack(reason: Exclude<CloudOutcome, "ok">): void {
  if (useClipStore.getState().status === "processing") {
    useClipStore.setState({ asrMode: "device", asrFallback: reason });
  }
}

/** V6.2: the run used the rules plan in place of an AI plan, for `reason` (§8.2). */
export function planFellBack(reason: Exclude<PlanOutcome, "ok" | "off">): void {
  if (useClipStore.getState().status === "processing") {
    useClipStore.setState({ planFallback: reason });
  }
}

/** V6.2 (P194): the text extras of the plan the clip uses now; `undefined` for a rules plan. */
export function setPlanExtras(extras: PlanExtras | undefined): void {
  const next = { ...useClipStore.getState() };
  if (extras === undefined) {
    delete next.planExtras;
  } else {
    next.planExtras = extras;
  }
  useClipStore.setState(next, true);
}

/** V6.5 (D-641): the keys the clip's scene is built with from now on; `undefined`, or none, for no path. */
export function setFrame(frame: readonly FrameKey[] | undefined): void {
  const next = { ...useClipStore.getState() };
  if (frame === undefined || frame.length === 0) {
    delete next.frame;
  } else {
    next.frame = frame;
  }
  useClipStore.setState(next, true);
}

/** V6.5 (D-641, DC-9): the member every `setScene` of this clip carries: its path's keys, or nothing at all when it has none. */
export function sceneFrame(): { frame?: FrameKey[] } {
  const { frame } = useClipStore.getState();
  return frame === undefined ? {} : { frame: [...frame] };
}

/** V6.2 (P211a, D-504): the ids of the plan's items the scene built last kept; `undefined` when the worker did not say. */
export function setPlanKept(kept: readonly EventId[] | undefined): void {
  const next = { ...useClipStore.getState() };
  if (kept === undefined) {
    delete next.planKept;
  } else {
    next.planKept = kept;
  }
  useClipStore.setState(next, true);
}

/**
 * V6.2 (P211a, D-504): the plan's items the visuals list shows, and
 * `export_done` counts. With `ai_plan` on, only those the last scene kept;
 * otherwise, or before a scene says, every item, as in V6.1.
 */
export function listedItems(plan: EditPlan | undefined, kept: readonly EventId[] | undefined, aiPlan: boolean): readonly PlanItem[] {
  const items = plan?.items ?? [];
  if (!aiPlan || kept === undefined) {
    return items;
  }
  return items.filter((item) => kept.includes(item.id));
}

/** One more line of the feed. A line is appended and never dropped (TS §14.3). */
export function pushFeed(line: FeedLine): void {
  useClipStore.setState((current) => ({ feed: [...current.feed, line] }));
}

/** processing → ready */
export function ready(result: {
  transcript: Transcript;
  prosody: Prosody;
  events: readonly DetectedEvent[];
  timeMap: TimeMap;
  prog48: Float32Array;
}): void {
  apply("done", (current) => ({ ...settled(current), ...result }));
}

/** The plan the scene is built from now. The clip's state does not change. */
export function setPlan(plan: EditPlan): void {
  useClipStore.setState({ plan });
}

/**
 * V6.2 (D-487, P208): the program's audio after a voice switch, for a
 * preview attached later. The clip's state does not change.
 */
export function setProgram(prog48: Float32Array): void {
  useClipStore.setState({ prog48 });
}

/**
 * V6.2 (D-485, D-486, P208): a new clip's Enhance settings, set before its
 * first scene. Not a review change: nothing to undo. The clip's state does
 * not change.
 */
export function setStartEnhance(enhance: Enhance): void {
  const { edit } = useClipStore.getState();
  useClipStore.setState({ edit: { ...edit, enhance } });
}

/**
 * V6.6b (D-673, P313): a new clip's look, set before its first scene, as its
 * Enhance settings are. Not a review change: nothing to undo. The clip's
 * state does not change.
 */
export function setStartLook(look: Look): void {
  const { edit } = useClipStore.getState();
  useClipStore.setState({ edit: { ...edit, look } });
}

/**
 * V6.7 (P349b, F-2): a new clip's sound, set before its first scene, as its
 * look is. Not a review change: nothing to undo. The clip's state does not change.
 */
export function setStartSound(sound: Sound): void {
  const { edit } = useClipStore.getState();
  useClipStore.setState({ edit: { ...edit, sound } });
}

/**
 * V6.8 (P409, D-855, DC-54): a new short's join zoom, set before its first
 * scene, as its sound is. Not a review change: nothing to undo. The clip's
 * state does not change.
 */
export function setStartJoinZoom(): void {
  const { edit } = useClipStore.getState();
  useClipStore.setState({ edit: { ...edit, join_zoom: true } });
}

/**
 * V6.8 (P405, v6.8implementation §6.6): the AI's B-rolls and suggestions of a
 * new plan, set before the scene that shows them, as the start's sound is.
 * Not a review change: nothing to undo. The clip's state does not change.
 */
export function setAiBroll(take: (edit: EditState) => EditState): void {
  const { edit } = useClipStore.getState();
  useClipStore.setState({ edit: take(edit) });
}

/** The chunks of the scene built last (D-182). The clip's state does not change. */
export function setChunks(chunks: readonly SceneChunk[]): void {
  useClipStore.setState({ chunks });
}

/** The events found now, after an edit (D-146). The clip's state does not change. */
export function setEvents(events: readonly DetectedEvent[]): void {
  useClipStore.setState({ events });
}

/** ready → updating, holding the edit asked for before the worker answers (D-147: edits are optimistic). */
export function editStarted(edit: EditState): void {
  apply("edit_start", (current) => ({ ...current, edit }));
}

/** updating → ready: the scene shows the edit. */
export function editDone(): void {
  apply("edit_done", (current) => current);
}

/** updating → ready with the edit before, and why the change did not apply (D-147). */
export function editFailed(previous: EditState, failure: AppFailure): void {
  apply("edit_done", (current) => ({ ...current, edit: previous, failure, failureDuring: "edit" }));
}

/** processing → rejected: fewer words were heard than a clip needs. */
export function noSpeech(): void {
  apply("no_speech", (current) => ({ ...settled(current), reject: "REJECT_NO_SPEECH" }));
}

/**
 * A failure that does not change the clip's state: the preview's, with the
 * clip still `ready`. The clip machine has no way from `ready` to `failed`.
 */
export function noteFailure(failure: AppFailure, during: "edit" | "preview" = "preview"): void {
  useClipStore.setState({ failure, failureDuring: during });
}

/** The failure of a `ready` clip is over: the preview was reloaded, or the change undone (D-153, D-190). */
export function clearFailure(): void {
  const next = { ...useClipStore.getState() };
  delete next.failure;
  delete next.failureDuring;
  useClipStore.setState(next, true);
}

/** rejected | failed | ready | accepted → idle. Nothing of the clip is kept, its audio neither. */
export function reset(): void {
  apply("reset", empty);
  clearHistory();
}
