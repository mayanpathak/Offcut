// App (docs/app D-1020, §12.3b; P524): what one video takes of the month's stylings, said under the choice in the person's own
// numbers. Nothing is said without them: the AI off, nobody signed in, the server counting nothing, or no answer.

import { useEffect } from "react";

import { FEATURES } from "../../config/features";
import { phoneWords } from "../../copy/phone-words";
import { leftOf, useMeterStore } from "../../state/meter-store";
import { usePlanStore } from "../../state/plan-store";
import { stylingsFor } from "../../usecases/one-video-plan";
import { readMeter } from "../../usecases/read-meter";

export function useStylings(durationMs: number): string | undefined {
  const isAiOn = usePlanStore((s) => s.switchOn) && FEATURES.ai_plan && FEATURES.shorts_control;
  const usage = useMeterStore((s) => s.usage);
  useEffect(() => { if (isAiOn) void readMeter(); }, [isAiOn]);
  // Used up, the rules make the plan and nothing is taken.
  return !isAiOn || usage === null || usage.stopped || leftOf(usage.styling) === 0 ? undefined : phoneWords.oneVideo.uses(stylingsFor(durationMs), usage.styling.limit);
}
