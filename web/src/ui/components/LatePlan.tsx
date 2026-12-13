// V6.6b (Entry 303, known issue 1): with the finished look, the Visuals
// panel says where the AI plan stands when a clip opened on the built-in plan
// ("Trying again…", "didn't load" with Try again, "ready", or "ready" with
// "Use the AI plan" after the person's own edits), and "Regenerate plan" says
// why it failed when it took too long or the minute's requests were used.
// `LatePlanTrigger` asks once the clip is ready, whichever tab is open.

import { useEffect, useState } from "react";

import { latePlanCopy } from "../../copy/look";
import { messages } from "../../copy/messages";
import { useClipStore } from "../../state/clip-store";
import { useLatePlanStore } from "../../state/late-plan-store";
import { usePreviewStore } from "../../state/preview-store";
import { useUiStore } from "../../state/ui-store";
import { type RegenerateOutcome, regeneratePlan, stopLatePlan, takeOfferedPlan, tryLatePlan } from "../../usecases/regenerate-plan";
import { RefreshCw } from "../icons";
import { Button } from "../primitives/Button";
import styles from "../styles/panel.module.css";

/** The toast of a regeneration that changed nothing: the look's two reasons, else the words of before. */
export function regenerateLineLook(result: Extract<RegenerateOutcome, { ok: false }>): string {
  if (result.why === "timeout") {
    return latePlanCopy.regenerateTimeout;
  }
  if (result.why === "unavailable" && result.retryAfterSecs !== undefined) {
    return latePlanCopy.regenerateBusy(result.retryAfterSecs);
  }
  return messages.plan.regenerateLine(result.why);
}

/** Asks for the clip's AI plan again once it is ready; stops the request when the clip is left. Draws nothing. */
export function LatePlanTrigger() {
  const ready = useClipStore((state) => state.status === "ready");
  const clipId = useClipStore((state) => state.clipId);
  useEffect(() => {
    if (ready) {
      void tryLatePlan();
    }
  }, [ready, clipId]);
  useEffect(
    () => () => {
      stopLatePlan();
    },
    [clipId],
  );
  return null;
}

/** The line, for the open clip only. */
function LatePlanLine() {
  const clipId = useClipStore((state) => state.clipId);
  const late = useLatePlanStore();
  const locked = usePreviewStore((state) => state.status === "locked");
  if (late.status === null || late.clipId !== clipId) {
    return null;
  }
  const reason = locked ? { disabledReason: messages.editor.availableAfterExport } : {};
  switch (late.status) {
    case "trying":
      return (
        <p className={styles.note} role="status" data-testid="late-plan" data-state="trying">
          {latePlanCopy.trying}
        </p>
      );
    case "ready":
      return (
        <p className={styles.note} role="status" data-testid="late-plan" data-state="ready">
          {latePlanCopy.ready}
        </p>
      );
    case "failed":
      return (
        <div role="status" data-testid="late-plan" data-state="failed">
          <p className={styles.note}>{late.quota === true ? messages.plan.fallback.quota : latePlanCopy.failed}</p>
          {late.quota === true ? null : (
            <Button variant="secondary" size="sm" data-testid="late-plan-again" onClick={() => void tryLatePlan({ again: true })}>
              {latePlanCopy.tryAgain}
            </Button>
          )}
        </div>
      );
    case "offered":
      return (
        <div role="status" data-testid="late-plan" data-state="offered">
          <p className={styles.note}>{latePlanCopy.offered}</p>
          <Button variant="secondary" size="sm" disabled={locked} {...reason} data-testid="late-plan-use" onClick={() => void takeOfferedPlan()}>
            {latePlanCopy.use}
          </Button>
        </div>
      );
  }
}

/** "Regenerate plan" with the finished look: the late plan's line above it, and its toast's reasons. */
export function RegeneratePlanLook() {
  const ready = useClipStore((state) => state.status === "ready");
  const locked = usePreviewStore((state) => state.status === "locked");
  const [busy, setBusy] = useState(false);
  const copy = messages.plan;
  return (
    <>
      <LatePlanLine />
      <div className={styles.regenerate}>
        <Button
          variant="secondary"
          size="sm"
          icon={<RefreshCw size={16} />}
          busy={busy}
          disabled={!ready || locked}
          {...(locked ? { disabledReason: messages.editor.availableAfterExport } : {})}
          data-testid="regenerate-plan"
          onClick={() => {
            setBusy(true);
            void regeneratePlan().then((result) => {
              setBusy(false);
              if (!result.ok) {
                useUiStore.getState().pushToast({ id: "plan-regenerate", message: regenerateLineLook(result) });
              }
            });
          }}
        >
          {copy.regenerate}
        </Button>
      </div>
    </>
  );
}
