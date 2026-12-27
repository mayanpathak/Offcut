// App (docs/app §8.3, D-1088, D-1000): a clip on its way: its first picture where the editor will have the video, one bar,
// and the true steps. Beside it what a clip that stopped says: cancelled, refused or failed, each with its way on. The
// steps and the words are `processing-steps.ts`' and `copy/`'s, as on the website's card.

import { type ReactNode, useEffect, useState } from "react";

import { convertCopy } from "../../copy/look";
import { messages } from "../../copy/messages";
import { phoneWords } from "../../copy/phone-words";
import type { ErrorCode } from "../../gen/domain";
import { useClipStore } from "../../state/clip-store";
import { useIntakeStore } from "../../state/phone-intake-store";
import { useVisionStore } from "../../state/vision-store";
import { cancelJob, failureShown } from "../../usecases/cancel-job";
import { dismissClip } from "../../usecases/import-clip";
import { workAgain } from "../../usecases/phone-intake";
import { convertProgress } from "../components/ConvertingNote";
import { shownSteps, type Step, type StepState, stepLabel } from "../components/processing-steps";
import { useBlobUrl } from "../hooks/use-blob-url";
import type { StageView } from "../layout/Stage";
import { Button } from "../primitives/Button";
import { Spinner } from "../primitives/Spinner";
import { CheckIcon, PictureIcon } from "./phone-icons";
import styles from "./work.module.css";

const words = phoneWords.work;

function Picture() {
  const url = useBlobUrl(useIntakeStore((s) => s.picture) ?? undefined);
  return <div className={styles.picture}>{url === undefined ? <PictureIcon /> : <img src={url} alt="" />}</div>;
}

/** What a finished step brought, where the page knows it. */
function useBrought(step: Step): string | undefined {
  const heard = useClipStore((s) => s.transcript?.words.length);
  const found = useClipStore((s) => s.feed.filter((line) => line.kind === "event_found").length);
  if (step === "captions" && heard !== undefined) {
    return words.heard(heard);
  }
  return step === "visuals" && found > 0 ? words.found(found) : undefined;
}

function StepRow({ step, state }: { step: Step; state: StepState }) {
  const brought = useBrought(step);
  return (
    <li className={styles.step} data-state={state}>
      <span className={styles.mark} aria-hidden="true">{state === "done" ? <CheckIcon size={20} /> : state === "running" ? <Spinner size="sm" /> : <i />}</span>
      <span>{stepLabel(step)}</span>
      {brought === undefined || state === "waiting" ? null : <span className={styles.brought}>{brought}</span>}
    </li>
  );
}

/** What takes long and is not a step: a video that is turned into another form first, the first fetch of the face finder. */
function useNote(): { now?: string; beside?: string | undefined } | undefined {
  const converting = useClipStore((s) => s.converting);
  const firstRun = useVisionStore((s) => s.firstRun);
  if (converting !== undefined) {
    const { percent, left } = convertProgress(converting);
    return { now: convertCopy.converting(percent), beside: left === undefined ? undefined : convertCopy.left(left) };
  }
  return firstRun ? { beside: messages.long.vision.firstRun } : undefined;
}

function Working() {
  const stage = useClipStore((s) => s.stage);
  const feed = useClipStore((s) => s.feed);
  const planning = useClipStore((s) => s.planning);
  const importing = useClipStore((s) => s.status === "importing");
  const [stopping, setStopping] = useState(false);
  const note = useNote();
  const steps = shownSteps(stage, feed, planning);
  const now = steps.find(({ state }) => state === "running") ?? steps[0];
  const done = steps.filter(({ state }) => state === "done").length;
  return (
    <section className={styles.work} aria-busy="true" data-testid="processing">
      <header className={styles.bar}><h1 className={styles.title}>{messages.processing.title}</h1></header>
      <Picture />
      <div className={styles.now}>
        <p className={styles.nowLine}>
          <span>{note?.now ?? (now === undefined ? "" : stepLabel(now.step))}</span>
          {note?.beside === undefined ? null : <span className={styles.brought}>{note.beside}</span>}
        </p>
        <div className={styles.track} role="progressbar" aria-label={messages.processing.title} aria-valuemin={0} aria-valuemax={steps.length} aria-valuenow={done}>
          {steps.map(({ step, state }) => <i key={step} data-state={state} />)}
        </div>
      </div>
      <ol className={styles.steps}>{steps.map((one) => <StepRow key={one.step} {...one} />)}</ol>
      <p className={styles.keep} data-foot="">{words.keepOpen}</p>
      <div className={styles.foot}>
        <Button variant="ghost" busy={stopping} onClick={() => { setStopping(true); void cancelJob(importing ? "import" : "pipeline").finally(() => { setStopping(false); }); }} data-testid="cancel-job">
          {messages.cancel.button}
        </Button>
      </div>
    </section>
  );
}

function Stopped({ title, lines, children, testId, code }: { title: string; lines: readonly string[]; children: ReactNode; testId: string; code?: string | undefined }) {
  return (
    <section className={styles.work} data-testid={testId} data-code={code}>
      <header className={styles.bar} />
      <Picture />
      <div className={styles.why} role="alert">
        <h1 className={styles.title}>{title}</h1>
        {lines.map((line) => <p key={line}>{line}</p>)}
      </div>
      <div className={styles.choices} data-foot="">{children}</div>
    </section>
  );
}

const Another = ({ main = false }: { main?: boolean }) => (
  <Button variant={main ? "primary" : "secondary"} onClick={() => { void dismissClip(); }} data-testid="work-another">{phoneWords.home.another}</Button>
);

/** Starts the clip again; the service is asked for first, so a second is needed before the steps show. */
function Again({ label }: { label: string }) {
  const [busy, setBusy] = useState(false);
  return <Button variant="primary" busy={busy} onClick={() => { setBusy(true); void workAgain().finally(() => { setBusy(false); }); }} data-testid="work-again">{label}</Button>;
}

function Refused() {
  const code = useClipStore((s) => s.reject);
  const said = code === undefined ? undefined : messages.rejections[code];
  return (
    <Stopped testId="clip-rejected" code={code} title={said?.title ?? messages.editor.failedStub} lines={[said?.body ?? "", said?.action ?? ""].filter((line) => line !== "")}>
      <Another main />
    </Stopped>
  );
}

function Failed() {
  const failure = useClipStore((s) => s.failure);
  // A clip that was never brought in has nothing to start again.
  const brought = useClipStore((s) => s.clipId !== undefined && s.clipInfo !== undefined);
  useEffect(() => {
    // Told once, by the card that shows it first (D-153).
    if (failure !== undefined) failureShown(failure);
  }, [failure]);
  const errors: Partial<Record<ErrorCode, { title: string; body: string; action: string }>> = messages.errors;
  // There is no video here yet to show again: what to do is the button's (P490).
  const said = failure === undefined ? undefined : errors[failure.code];
  return (
    <Stopped testId="clip-failed" code={failure?.code} title={said?.title ?? messages.editor.failedStub} lines={[said?.body ?? "", said?.action ?? ""].filter((line) => line !== "" && line !== messages.recovery.reloadPreview)}>
      {brought ? <><Again label={messages.recovery.tryAgain} /><Another /></> : <Another main />}
    </Stopped>
  );
}

function Cancelled() {
  return (
    <Stopped testId="clip-cancelled" title={words.cancelled} lines={[]}>
      <Again label={messages.cancel.processAgain} />
      <Button onClick={() => { void dismissClip(); }} data-testid="work-over">{messages.editor.startOver}</Button>
    </Stopped>
  );
}

export function PhoneWork({ view }: { view: Exclude<StageView, "empty" | "ready"> }) {
  switch (view) {
    case "processing":
    // The speech model is never fetched on a phone (D-1031).
    case "download":
      return <Working />;
    case "cancelled":
      return <Cancelled />;
    case "rejected":
      return <Refused />;
    case "failed":
      return <Failed />;
  }
}
