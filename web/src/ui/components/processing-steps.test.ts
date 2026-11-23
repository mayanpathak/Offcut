// V6.3 (v6.3implementation D-521, known issue 8): the processing card's steps.
// Without a plan request the four steps are exactly V6.2's for every input;
// with one, "Planning the edit" follows them, turning while it is asked for.

import { describe, expect, it } from "vitest";

import { planCopy } from "../../copy/plan";
import type { PipelineStage } from "../../gen/domain";
import type { ClipState } from "../../state/clip-store";
import { shownSteps, STEPS, stepLabel, stepStates } from "./processing-steps";

const STAGES: readonly (PipelineStage | undefined)[] = [undefined, "probe_audio", "asr", "audio_chain", "detect_scene", "render_encode", "mux"];
const FEEDS: readonly ClipState["feed"][] = [[], [{ kind: "transcribing" }], [{ kind: "transcribing" }, { kind: "cleaning_voice" }]];

describe("the processing card's steps", () => {
  it("V6.2's four steps, in order, where each is, for every stage and feed", () => {
    expect(STEPS).toEqual(["audio", "voice", "captions", "visuals"]);
    expect(stepStates("asr", [])).toEqual({ audio: "done", voice: "waiting", captions: "running", visuals: "waiting" });
    expect(stepStates("audio_chain", [{ kind: "cleaning_voice" }])).toEqual({ audio: "done", voice: "running", captions: "waiting", visuals: "waiting" });
    expect(stepStates("detect_scene", [])).toEqual({ audio: "done", voice: "done", captions: "done", visuals: "running" });
    expect(stepStates(undefined, [])).toEqual({ audio: "running", voice: "waiting", captions: "waiting", visuals: "waiting" });
  });

  it("with no plan asked for, the card shows exactly the four steps, as before", () => {
    for (const stage of STAGES) {
      for (const feed of FEEDS) {
        const states = stepStates(stage, feed);
        expect(shownSteps(stage, feed, undefined)).toEqual(STEPS.map((step) => ({ step, state: states[step] })));
      }
    }
  });

  it("while a plan is asked for, \"Planning the edit\" turns after the four, which keep their places", () => {
    const shown = shownSteps("detect_scene", [], "asking");
    expect(shown.map(({ step }) => step)).toEqual(["audio", "voice", "captions", "visuals", "plan"]);
    expect(shown[4]).toEqual({ step: "plan", state: "running" });
    // The visuals are looked for while the plan is out: both turn.
    expect(shown[3]).toEqual({ step: "visuals", state: "running" });
  });

  it("once the answer is back, in any way, the step is ticked", () => {
    expect(shownSteps("detect_scene", [], "answered")[4]).toEqual({ step: "plan", state: "done" });
  });

  it("the plan's step reads \"Planning the edit\"; the others read as before", () => {
    expect(stepLabel("plan")).toBe(planCopy.processing);
    expect(planCopy.processing).toBe("Planning the edit");
    expect(stepLabel("visuals")).toBe("Finding visual moments");
  });
});
