// The processing card's steps (v4implementation D-188), apart from the card so
// they can be tested without a page. V6.3 (v6.3implementation D-521, known
// issue 8): while the AI plan is asked for, a fifth step, "Planning the
// edit", is shown after the four, and only then; a run that asks for no plan
// shows the four steps exactly as before.

import { messages } from "../../copy/messages";
import { planCopy } from "../../copy/plan";
import type { PipelineStage } from "../../gen/domain";
import type { ClipState } from "../../state/clip-store";

/** The four steps every run shows. */
export type BaseStep = keyof typeof messages.processing.steps;
/** A step of the card: the four, and the plan's while it is asked for. */
export type Step = BaseStep | "plan";
export type StepState = "done" | "running" | "waiting";

export const STEPS: readonly BaseStep[] = ["audio", "voice", "captions", "visuals"];

/**
 * Where each of the four steps is, from the pipeline's stage and its feed: the
 * audio is ready once the voice is being cleaned; the voice and the captions
 * are done once the visuals are being looked for.
 */
export function stepStates(stage: PipelineStage | undefined, feed: ClipState["feed"]): Record<BaseStep, StepState> {
  const voice = feed.some((line) => line.kind === "cleaning_voice");
  const visuals = stage === "detect_scene";
  return {
    audio: voice || stage === "asr" || visuals ? "done" : "running",
    voice: visuals ? "done" : voice ? "running" : "waiting",
    captions: visuals ? "done" : stage === "asr" ? "running" : "waiting",
    visuals: visuals ? "running" : "waiting",
  };
}

/**
 * The steps the card shows, each with where it is: the four, then the plan's
 * step only when this run asked for a plan (`planning` set). It comes last so
 * the four keep their places.
 */
export function shownSteps(
  stage: PipelineStage | undefined,
  feed: ClipState["feed"],
  planning: ClipState["planning"],
): readonly { step: Step; state: StepState }[] {
  const states = stepStates(stage, feed);
  const shown: { step: Step; state: StepState }[] = STEPS.map((step) => ({ step, state: states[step] }));
  if (planning !== undefined) {
    shown.push({ step: "plan", state: planning === "asking" ? "running" : "done" });
  }
  return shown;
}

/** A step's words. */
export function stepLabel(step: Step): string {
  return step === "plan" ? planCopy.processing : messages.processing.steps[step];
}
