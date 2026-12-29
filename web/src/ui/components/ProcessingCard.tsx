// The processing card (v4implementation D-188): inside the stage's frame, the
// four steps in plain words (done ones ticked, the running ones turning, the
// rest muted; V6.3, D-521: a fifth, "Planning the edit", while a plan is asked
// for; the steps live in processing-steps.ts), the moments found so far, the line that says where the work
// happens, and Cancel. The voice is cleaned while the captions are written,
// so two steps can run at once. Cancel stops the import or the run (D-152);
// the cancelled card offers "Process again" and "Start over".

import { useEffect, useState } from "react";

import { messages } from "../../copy/messages";
import { useClipStore } from "../../state/clip-store";
import { useUiStore } from "../../state/ui-store";
import { cancelJob } from "../../usecases/cancel-job";
import { dismissClip } from "../../usecases/import-clip";
import { runPipeline } from "../../usecases/run-pipeline";
import { Check } from "../icons";
import { Button } from "../primitives/Button";
import { Spinner } from "../primitives/Spinner";
import styles from "../styles/components.module.css";
import { FirstRunNote } from "./FirstRunNote";
import { planFallbackToast } from "./plan-fallback";
import { PoorDrop } from "./PoorRecording"; // V6.11 (P566)
import { ConvertingNote } from "./ConvertingNote";
import { ProcessingFeed } from "./ProcessingFeed";
import { shownSteps, type StepState, stepLabel } from "./processing-steps";

const STEP_CLASS = { done: styles.stepDone, running: styles.stepRunning, waiting: styles.step } as const;

function StepMark({ state }: { state: StepState }) {
  return (
    <span className={styles.stepMark} aria-hidden="true">
      {state === "done" ? <Check size={16} /> : state === "running" ? <Spinner size="sm" /> : null}
    </span>
  );
}

function Cancelled() {
  const clipId = useClipStore((state) => state.clipId);
  return (
    <section className={styles.card} data-testid="clip-cancelled">
      <h2 className={styles.cardTitle}>{messages.cancel.cancelled}</h2>
      <div className={styles.cardActions}>
        <Button
          variant="primary"
          onClick={() => {
            if (clipId !== undefined) {
              void runPipeline(clipId);
            }
          }}
        >
          {messages.cancel.processAgain}
        </Button>
        <Button
          variant="secondary"
          onClick={() => {
            void dismissClip();
          }}
        >
          {messages.editor.startOver}
        </Button>
      </div>
    </section>
  );
}

/** Cancel (D-152): the import while the file is brought in, the run after; busy until the job has stopped. */
export function CancelButton({ scope }: { scope: "import" | "pipeline" | "model" }) {
  const [busy, setBusy] = useState(false);
  return (
    <Button
      variant="secondary"
      size="sm"
      busy={busy}
      disabled={busy}
      onClick={() => {
        setBusy(true);
        void cancelJob(scope).finally(() => {
          setBusy(false);
        });
      }}
      data-testid="cancel-job"
    >
      {messages.cancel.button}
    </Button>
  );
}

/**
 * One toast when a run's cloud transcription falls back to the device
 * (cloudimplementation D-348). Called by `Stage`, which stays mounted while the
 * download panel and this card take turns, so a fallback is told once.
 */
export function useCloudFallbackToast(): void {
  const fallback = useClipStore((state) => state.asrFallback);
  useEffect(() => {
    if (fallback !== undefined) {
      const copy = messages.transcription;
      useUiStore.getState().pushToast({
        id: "cloud-fallback",
        message: fallback === "limited" ? copy.limitToast : copy.fallbackToast,
      });
    }
  }, [fallback]);
}

/**
 * V6.2 (§8.2, D-494, P194): one toast when a run asked for an AI plan and uses
 * the built-in rules, and why; signed out, the line says that signing in gives
 * one, and its "Sign in" opens the dialog over the editor (P206a). Called by
 * `Stage`, as the cloud's: told once a run.
 */
export function usePlanFallbackToast(): void {
  const fallback = useClipStore((state) => state.planFallback);
  useEffect(() => {
    if (fallback !== undefined) {
      useUiStore.getState().pushToast(planFallbackToast(fallback));
    }
  }, [fallback]);
}

export function ProcessingCard({ cancelled }: { cancelled: boolean }) {
  const stage = useClipStore((state) => state.stage);
  const feed = useClipStore((state) => state.feed);
  const planning = useClipStore((state) => state.planning);
  const importing = useClipStore((state) => state.status === "importing");
  const inCloud = useClipStore((state) => state.asrMode === "cloud");
  if (cancelled) {
    return <Cancelled />;
  }
  return (
    <section className={styles.card} aria-busy="true" data-testid="processing">
      <h2 className={styles.cardTitle}>{messages.processing.title}</h2>
      <ol className={styles.steps}>
        {shownSteps(stage, feed, planning).map(({ step, state }) => (
          <li key={step} className={STEP_CLASS[state]}>
            <StepMark state={state} />
            {stepLabel(step)}
          </li>
        ))}
      </ol>
      <ProcessingFeed />
      <ConvertingNote />
      <FirstRunNote />
      <PoorDrop />
      <p className={styles.cardHint}>{inCloud ? messages.transcription.processingCloud : messages.processing.reassure}</p>
      <div className={styles.cardActions}>
        <CancelButton scope={importing ? "import" : "pipeline"} />
      </div>
    </section>
  );
}
