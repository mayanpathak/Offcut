// App (docs/app §8.5, D-999, D-1088): an export, from the tap to the short in the person's hands: one whole screen over the
// editor with three states, whose picture stands still while the words under it change. Mounted for the whole page, so that
// a finished file always has a screen, wherever the person went meanwhile (`phone-deliver.ts`).
//
// Copied from `ExportProgress.tsx`, where it is private (plan §21): `useTimeLeft`. From `ErrorPanel.tsx`: what "Try again" and
// "Done" do after an export that failed.

import { type ReactNode, useEffect, useLayoutEffect, useRef, useState } from "react";

import { messages } from "../../copy/messages";
import { phoneWords } from "../../copy/phone-words";
import { soundCopy } from "../../copy/sound";
import type { ErrorCode } from "../../gen/domain";
import { canShareFile, shareFile } from "../../platform/phone-share";
import { upright720Only } from "../../platform/phone";
import { holdAwake } from "../../platform/wake-lock";
import { programLength, useClipStore } from "../../state/clip-store";
import { useExportStore } from "../../state/export-store";
import { useIntakeStore } from "../../state/phone-intake-store";
import { usePreviewStore } from "../../state/preview-store";
import { type ReadyShort, useReadyStore } from "../../state/phone-ready-store";
import type { ExportStatus } from "../../state/machines/export-machine";
import { useShortsStore } from "../../state/shorts-store";
import { cancelJob, failureShown } from "../../usecases/cancel-job";
import { letGoReady, readyFile, readyScreen, saveToPhone } from "../../usecases/phone-deliver";
import { oneVideoOpen } from "../../usecases/one-video";
import { dismissExport, startExport } from "../../usecases/start-export";
import { summaryRows } from "../components/ChangeSummary";
import { exportRunning } from "../components/ExportProgress";
import { PostExportQuestion } from "../components/PostExportQuestion";
import { useBlobUrl } from "../hooks/use-blob-url";
import { Button } from "../primitives/Button";
import styles from "./export.module.css";
import { PhoneAsk } from "./PhoneAsk";
import { PhoneLimitNote } from "./PhoneLimitNote";
import { CheckIcon, PictureIcon } from "./phone-icons";
import { useBack } from "./use-back";

const words = phoneWords.exporting;
const PERCENT = 100;
const MS_PER_SECOND = 1000;
const BYTES_PER_MB = 1_000_000;
/** As on the website: counted this long before a time left is said, said in steps, and higher again only by a real jump. */
const RATE_AFTER_MS = 3000;
const LEFT_STEP_S = 5;
const LEFT_RISE = 0.25;

/** What the screen shows; `null` when there is no export to speak of. */
export type ExportView = { state: "working" } | { state: "ready"; short: ReadyShort } | { state: "failed" } | null;

export function useExportView(): ExportView {
  const status = useExportStore((s) => s.status);
  const refused = useExportStore((s) => s.gateFailure !== undefined);
  const short = useReadyStore((s) => s.ready);
  if (exportRunning(status)) {
    return { state: "working" };
  }
  if (status === "failed" || refused) {
    return { state: "failed" };
  }
  return status === "done" && short !== null ? { state: "ready", short } : null;
}

/** The short's opening is a blur that clears (offcut-scene, `REVEAL_MS`), and a video never played stands in it. */
const OPENING_MS = 500;

/** The short as the editor showed it when Export was tapped: copied small from the video's own canvas; in its opening, the video's first picture instead, which is sharp. */
function Picture() {
  const exportId = useExportStore((s) => s.exportId);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [drawn, setDrawn] = useState(false);
  const [blurred, setBlurred] = useState(false);
  const first = useBlobUrl(useIntakeStore((s) => s.picture) ?? undefined);
  const fromList = useShortsStore((s) => s.open !== null);
  useLayoutEffect(() => {
    const shown = document.querySelector<HTMLCanvasElement>('[data-testid="preview-canvas"]');
    const pen = canvas.current?.getContext("2d") ?? null;
    if (shown === null || pen === null) {
      return;
    }
    const { width, height } = pen.canvas;
    setBlurred((usePreviewStore.getState().position ?? 0) < OPENING_MS);
    try {
      pen.drawImage(shown, 0, 0, width, height);
      // A canvas nothing was drawn on yet gives an empty picture.
      setDrawn((pen.getImageData(width / 2, height / 2, 1, 1).data[3] ?? 0) > 0);
    } catch {
      setDrawn(false);
    }
  }, [exportId]);
  const own = drawn && !(blurred && first !== undefined && !fromList);
  return (
    <div className={styles.picture}>
      <canvas ref={canvas} width={360} height={640} aria-hidden="true" data-drawn={own ? "" : undefined} />
      {own ? null : first === undefined || fromList ? <PictureIcon /> : <img src={first} alt="" />}
    </div>
  );
}

/** How far it is, in whole percents: it never goes back, also when the phone starts the frames again (D-238). */
function usePercent(): number {
  const exportId = useExportStore((s) => s.exportId);
  const now = useExportStore((s) => (s.total > 0 ? Math.floor((Math.min(s.done, s.total) / s.total) * PERCENT) : 0));
  const most = useRef({ exportId, percent: 0 });
  if (most.current.exportId !== exportId) {
    most.current = { exportId, percent: 0 };
  }
  most.current.percent = Math.max(most.current.percent, now);
  return most.current.percent;
}

/** The seconds left, or `null` while it is not known. Looked at once a percent: the phone's strength is the export's. */
function useTimeLeft(percent: number, rendering: boolean): number | null {
  const first = useRef<{ at: number; done: number } | undefined>(undefined);
  const [shown, setShown] = useState<number | null>(null);
  useEffect(() => {
    const { done, total } = useExportStore.getState();
    if (!rendering || total === 0 || done >= total) {
      first.current = undefined;
      setShown(null);
      return;
    }
    if (first.current !== undefined && done < first.current.done) {
      first.current = undefined;
      setShown(null);
    }
    const now = performance.now();
    first.current ??= { at: now, done };
    const start = first.current;
    if (now - start.at < RATE_AFTER_MS || done <= start.done) {
      return;
    }
    const perSecond = ((done - start.done) * MS_PER_SECOND) / (now - start.at);
    const stepped = Math.ceil((total - done) / perSecond / LEFT_STEP_S) * LEFT_STEP_S;
    setShown((last) => (last === null || stepped < last || stepped > last * (1 + LEFT_RISE) ? stepped : last));
  }, [percent, rendering]);
  return shown;
}

/** `title`: of kept shorts, which one it is; then it can be stopped at every moment, also between two of them. */
export function Working({ onCancel, stopping, title, again }: { onCancel: () => void; stopping: boolean; title?: string; again?: ReactNode }) {
  const status = useExportStore((s) => s.status);
  const music = useExportStore((s) => s.gettingMusic === true);
  const far = usePercent();
  // Between two kept shorts the last one's numbers still stand in the store.
  const percent = exportRunning(status) ? far : 0;
  const left = useTimeLeft(percent, status === "rendering");
  const one = useShortsStore(oneVideoOpen);
  const bar = useRef<HTMLElement>(null);
  // Through a custom property: the page's rules allow no style attribute.
  useEffect(() => { bar.current?.style.setProperty("--far", String(percent / PERCENT)); }, [percent]);
  const begun = percent > 0 && !music;
  const stage = stopping ? words.stopping : status === "muxing" || status === "saving" ? words.finishing : music ? soundCopy.export.gettingMusic : begun ? words.making : words.preparing;
  return (
    <>
      <h1 className={styles.title}>{title ?? (one ? phoneWords.oneVideo.exporting : words.title)}</h1>
      <div className={styles.how}>
        <p className={styles.howLine}><span data-testid="export-stage">{stage}</span><span className={styles.number}>{begun ? messages.export.percent(percent) : ""}</span></p>
        <div className={styles.track} data-waits={begun ? undefined : ""} role="progressbar" aria-label={one ? phoneWords.oneVideo.exporting : words.title} aria-valuetext={stage} aria-valuemin={0} aria-valuemax={PERCENT} aria-valuenow={percent} data-testid="export-progress"><i ref={bar} /></div>
        <p className={styles.small}><span className={styles.number}>{left === null ? "" : messages.export.timeLeft(left)}</span>{upright720Only() ? <span>{words.size720}</span> : null}</p>
      </div>
      <p className={styles.keep} data-foot="">{phoneWords.work.keepOpen}</p>
      <div className={styles.foot}>
        {again}
        <Button variant="ghost" busy={stopping} disabled={stopping || (title === undefined && !stoppable(status))} onClick={onCancel} data-testid="export-cancel">{messages.cancel.button}</Button>
      </div>
    </>
  );
}

/** The person may say "stop": only a file that is being saved is whole. On a phone the time before the job begins is long enough to change one's mind in, and a back that does nothing is not Android's. */
const stoppable = (status: ExportStatus): boolean => exportRunning(status) && status !== "saving";

/** What could not be done stands in the website's list too; here it gets no tick. */
const MISSED: readonly string[] = [soundCopy.export.voiceAlone, soundCopy.export.musicAlone, soundCopy.states.ownGone];

/** The same of one video, which is not called a short. */
const ofOne = (row: string): string => row === soundCopy.export.voiceAlone ? phoneWords.oneVideo.voiceAlone : row === soundCopy.export.musicAlone ? phoneWords.oneVideo.musicAlone : row;

/** "Saved", before the button can save another copy. */
const SAVED_MS = 5000;

function Ready({ short }: { short: ReadyShort }) {
  const summary = useExportStore((s) => s.summary);
  const parts = useExportStore((s) => s.partsRemoved) ?? 0;
  const lengthMs = useClipStore((s) => (s.cuts === undefined || s.timeMap === undefined ? s.clipInfo?.duration : programLength(s.timeMap)));
  const [saved, setSaved] = useState(false);
  // Android would not take it: Save has its place, as for one that is too large.
  const [refused, setRefused] = useState(false);
  const sharing = useRef(false);
  // Chrome may ask where to save, in a window of its own, and tells the page nothing of it (read on the phone: no focus
  // event either). So "Saved" stands long enough that a second tap makes no second copy; then one can be asked for.
  const [again, setAgain] = useState(false);
  useEffect(() => {
    if (!saved || again) return undefined;
    const timer = window.setTimeout(() => { setAgain(true); }, SAVED_MS);
    return () => { window.clearTimeout(timer); };
  }, [saved, again]);
  const done = saved && !again;
  const one = useShortsStore(oneVideoOpen);
  const [canShare] = useState(() => { const file = readyFile(); return file !== undefined && canShareFile(file); });
  const shares = canShare && !refused;
  const rows = summary === undefined ? [] : summaryRows(summary, parts);
  const share = (): void => {
    const file = readyFile();
    if (file === undefined || sharing.current) {
      return;
    }
    // Nothing is waited for between the tap and Android's sheet.
    sharing.current = true;
    void shareFile(file).then((answer) => {
      sharing.current = false;
      if (answer === "failed") setRefused(true);
    });
  };
  const facts = [
    ...(lengthMs === undefined ? [] : [one ? messages.preview.clock(lengthMs) : phoneWords.home.seconds(Math.max(1, Math.round(lengthMs / MS_PER_SECOND)))]),
    words.megabytes(Math.max(1, Math.round(short.bytes / BYTES_PER_MB))),
  ];
  return (
    <>
      <h1 className={styles.moment} data-testid="export-ready">{one ? phoneWords.oneVideo.ready : words.ready}</h1>
      <p className={styles.facts}>{facts.join(" · ")}</p>
      {shares ? null : <p className={styles.large} data-testid="export-too-large">{one ? phoneWords.oneVideo.tooLarge : words.tooLarge}</p>}
      <div className={styles.actions} data-foot="">
        {shares ? <Button variant="primary" onClick={share} data-testid="export-share">{words.share}</Button> : null}
        <Button variant={shares ? "secondary" : "primary"} disabled={done} {...(done && { icon: <CheckIcon /> })} onClick={() => { saveToPhone(); setSaved(true); setAgain(false); }} data-testid="export-save">{done ? words.saved : saved ? words.saveAgain : words.save}</Button>
        <p className={styles.said} role="status">{saved ? words.look : ""}</p>
      </div>
      <section className={styles.changed} data-testid="export-outcome">
        {rows.length === 0 ? null : (
          <>
            <h2 className={styles.head}>{messages.export.summary.title}</h2>
            <ul className={styles.rows}>{rows.map((row) => MISSED.includes(row) ? <li key={row} data-missed="">{one ? ofOne(row) : row}</li> : <li key={row}><CheckIcon size={20} />{row}</li>)}</ul>
          </>
        )}
        <PhoneLimitNote />
        <PostExportQuestion />
      </section>
    </>
  );
}

const ERRORS: Partial<Record<ErrorCode, { title: string; body: string; action: string }>> = messages.errors;
/** Failures of an export whose reason helps a person: there is something to do about each. */
const HELPS: readonly ErrorCode[] = ["E_STORAGE_QUOTA", "E_ENCODE_VIDEO", "E_GPU_INIT"];

function Failed() {
  const clipId = useClipStore((s) => s.clipId);
  // The gate could not ask the server: nothing began, and today's words say why.
  const refused = useExportStore((s) => (s.status === "failed" ? undefined : s.gateFailure));
  const failure = useExportStore((s) => (s.status === "failed" ? s.failure : s.gateFailure));
  const [trying, setTrying] = useState(false);
  useEffect(() => {
    // Told once, by the screen that shows it first (D-153).
    if (failure !== undefined) failureShown(failure);
  }, [failure]);
  const known = failure === undefined ? undefined : ERRORS[failure.code];
  const why = refused !== undefined || (failure !== undefined && HELPS.includes(failure.code)) ? known : undefined;
  const lines = why === undefined ? [words.failedBody] : [why.body, why.action].filter((line) => line !== "");
  return (
    <>
      <div role="alert" data-testid="export-failed" data-code={failure?.code}>
        <h1 className={styles.title}>{refused === undefined ? words.failed : (known?.title ?? words.failed)}</h1>
        {lines.map((line) => <p key={line} className={styles.facts}>{line}</p>)}
      </div>
      <div className={styles.choices} data-foot="">
        <Button variant="primary" busy={trying} disabled={clipId === undefined} onClick={() => { if (clipId !== undefined) { setTrying(true); void startExport(clipId).finally(() => { setTrying(false); }); } }} data-testid="export-again">{messages.recovery.tryAgain}</Button>
        <Button onClick={dismissExport} data-testid="export-close">{messages.recovery.close}</Button>
      </div>
    </>
  );
}

/** The screen itself: `view` is what it showed last while it is on its way out. */
export function PhoneExport({ view, shown }: { view: Exclude<ExportView, null>; shown: boolean }) {
  const status = useExportStore((s) => s.status);
  const running = exportRunning(status);
  const [asking, setAsking] = useState(false);
  const [stopping, setStopping] = useState(false);
  useEffect(() => {
    if (!running) return undefined;
    const awake = holdAwake(() => undefined);
    return () => { awake.release(); };
  }, [running]);
  // A question that can no longer be kept goes by itself.
  const ask = asking && stoppable(status);
  useEffect(() => { if (asking && !stoppable(status)) setAsking(false); }, [asking, status]);

  useBack(shown, () => {
    if (view.state === "ready") letGoReady();
    else if (view.state === "failed") dismissExport();
    else if (!stopping && stoppable(useExportStore.getState().status)) setAsking(true);
  });
  const stop = (): void => {
    setAsking(false);
    setStopping(true);
    // At once, also before the job has begun (D-1095).
    void cancelJob("export").finally(() => { setStopping(false); });
  };
  let content: ReactNode;
  if (view.state === "working") content = <Working onCancel={() => { setAsking(true); }} stopping={stopping} />;
  else if (view.state === "ready") content = <Ready key={view.short.name} short={view.short} />;
  else content = <Failed />;
  return (
    <main className={styles.export} data-testid="phone-export" data-state={view.state}>
      <header className={styles.bar}>
        {view.state === "ready" ? <Button variant="ghost" onClick={letGoReady} data-testid="export-finish">{words.done}</Button> : null}
      </header>
      <Picture />
      {content}
      <PhoneAsk question="stopExport" open={ask} onYes={stop} onNo={() => { setAsking(false); }} />
    </main>
  );
}

/** For the page that mounts it: from now on a finished export is shown here. */
export function useReadyScreen(): void {
  useEffect(() => readyScreen(), []);
}
