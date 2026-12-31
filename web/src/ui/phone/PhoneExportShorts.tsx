// App (docs/app §8.6, D-1030, D-1056; P507): the kept shorts on a phone, in place of `ExportShortsBar.tsx`: one button at the
// thumb while something is kept; then a screen that makes one short after the other, and waits at each for Save or Share.

import { type ReactNode, useEffect, useRef, useState } from "react";

import { FEATURES } from "../../config/features";
import { fasterCopy } from "../../copy/look";
import { phoneWords } from "../../copy/phone-words";
import { shortsCopy } from "../../copy/shorts";
import { upright720Only } from "../../platform/phone";
import { canShareFile, shareFile } from "../../platform/phone-share";
import { holdAwake } from "../../platform/wake-lock";
import { useEntitlementStore } from "../../state/entitlement-store";
import { type ExportBatch, useShortsStore } from "../../state/shorts-store";
import { useUiStore } from "../../state/ui-store";
import { afterBrand } from "../../usecases/after-brand";
import { letGoWaiting } from "../../usecases/export-delivery";
import { beginExport, closeExport, confirmExport, exportsLeft, keptShorts, retryFailed } from "../../usecases/export-shorts";
import { endBatch, saveWaiting, stopBatch, takeWaiting, type Waiting } from "../../usecases/phone-batch";
import { handToPhone } from "../../usecases/phone-deliver";
import { Button } from "../primitives/Button";
import { PhoneAsk, PhoneTell } from "./PhoneAsk";
import styles from "./export.module.css";
import { Working } from "./PhoneExport";
import { useUsedUp } from "./PhoneLimitNote";
import { CheckIcon, PictureIcon } from "./phone-icons";
import { ScreenLayer } from "./ScreenLayer";
import { SeePlans } from "./SeePlans";
import { useBack } from "./use-back";
import { usePosterFile } from "./use-poster-file";

const words = phoneWords.kept;
const done = phoneWords.exporting;
const BYTES_PER_MB = 1_000_000;

/** One that is finished and waits for the person. Saving goes on to the next by itself; sharing stays, for they may want both. */
function Ready({ n, of, title, onHanded, onSaved }: { n: number; of: number; title: string; onHanded: () => void; onSaved: (it: Waiting) => void }) {
  const [waiting, setWaiting] = useState<Waiting>();
  const [handed, setHanded] = useState(false);
  const [refused, setRefused] = useState(false);
  const sharing = useRef(false);
  useEffect(() => {
    let live = true;
    void takeWaiting().then((taken) => { if (live) setWaiting(taken); });
    return () => { live = false; };
  }, []);
  const one = (): void => {
    if (!handed) onHanded();
    setHanded(true);
  };
  const share = (): void => {
    if (waiting === undefined || sharing.current) return;
    // Nothing is waited for between the tap and Android's sheet.
    sharing.current = true;
    void shareFile(waiting.file).then((answer) => {
      sharing.current = false;
      if (answer === "failed") setRefused(true);
      if (answer === "shared") one();
    });
  };
  const save = (): void => {
    if (waiting === undefined) return;
    one();
    if (saveWaiting(waiting)) onSaved(waiting);
    useUiStore.getState().pushToast({ id: "kept-saved", message: done.look });
  };
  const shares = waiting !== undefined && !refused && canShareFile(waiting.file);
  return (
    <>
      <h1 className={styles.title} data-testid="kept-ready">{words.ready(n, of)}</h1>
      <p className={styles.facts}>{title}{waiting === undefined ? "" : ` · ${done.megabytes(Math.max(1, Math.round(waiting.file.size / BYTES_PER_MB)))}`}</p>
      {waiting === undefined || shares ? null : <p className={styles.large}>{done.tooLarge}</p>}
      <div className={styles.choices} data-foot="">
        <Button variant="primary" disabled={waiting === undefined} onClick={save} data-testid="shorts-export-download">{done.save}</Button>
        {waiting !== undefined && !shares ? null : <Button disabled={waiting === undefined} onClick={share} data-testid="kept-share">{done.share}</Button>}
        <Button variant="ghost" onClick={letGoWaiting} data-testid="kept-next">{handed ? (n < of ? words.next : words.finish) : words.skip}</Button>
      </div>
    </>
  );
}

function Summary({ batch, handed, again, onRetry }: { batch: ExportBatch; handed: number; again: ReactNode; onRetry: () => void }) {
  const { title, body } = useUsedUp();
  const failed = batch.failed.length;
  return (
    <>
      <h1 className={styles.moment} role="status" data-testid="kept-done">{words.saved(handed)}</h1>
      {failed === 0 ? null : <p className={styles.large} data-testid="kept-failed">{words.failed(failed)}</p>}
      {batch.skipped === 0 ? null : <p className={styles.large} data-testid="kept-limit">{title}. {body} <SeePlans /></p>}
      <div className={styles.choices} data-foot="">
        {failed === 0 ? null : <Button variant="primary" onClick={() => { afterBrand(() => { onRetry(); void retryFailed(); }); }} data-testid="shorts-export-retry">{shortsCopy.card.retry}</Button>}
        <Button variant={failed === 0 ? "primary" : "secondary"} onClick={endBatch} data-testid="shorts-export-close">{done.done}</Button>
        {again}
      </div>
    </>
  );
}

/** The screen itself; `batch` is what it showed last while it is on its way out. */
function Batch({ batch, shown }: { batch: ExportBatch; shown: boolean }) {
  const row = useShortsStore((s) => s.rows.find(({ shortId }) => shortId === batch.shortIds[batch.at - 1]));
  const poster = usePosterFile(row?.posterPath);
  const [handed, setHanded] = useState(0);
  // The last one saved stays at hand while the next is made: Chrome's own question may have been cancelled (D-1256).
  const [saved, setSaved] = useState<{ n: number; it: Waiting }>();
  const [asking, setAsking] = useState(false);
  const [stopping, setStopping] = useState(false);
  const works = batch.phase !== "done";
  // Awake while a short is being made, and not while one waits for the person's tap (P531, the audit's 5.2; D-1000).
  const making = batch.phase === "running";
  useEffect(() => {
    if (!making) return undefined;
    const awake = holdAwake(() => undefined);
    return () => { awake.release(); };
  }, [making]);
  useBack(shown, () => {
    if (!works) endBatch();
    else if (!stopping) setAsking(true);
  });
  const of = batch.shortIds.length;
  const again = saved === undefined ? null : <Button variant="ghost" onClick={() => { handToPhone(saved.it.file); }} data-testid="kept-save-again">{words.saveAgain(saved.n)}</Button>;
  let content: ReactNode;
  if (!works) content = <Summary batch={batch} handed={handed} again={again} onRetry={() => { setSaved(undefined); }} />;
  else if (batch.phase === "waiting" && !stopping) content = <Ready key={batch.at} n={batch.at} of={of} title={row?.spec.title ?? ""} onHanded={() => { setHanded((n) => n + 1); }} onSaved={(it) => { setSaved({ n: batch.at, it }); }} />;
  else content = <Working title={words.making(Math.max(1, batch.at), of)} stopping={stopping} again={stopping ? null : again} onCancel={() => { setAsking(true); }} />;
  return (
    <section className={styles.export} role="dialog" aria-modal="true" aria-label={shortsCopy.export.button(of)} data-theme="dark" data-testid="shorts-export" data-phase={batch.phase} data-at={batch.at}>
      <header className={styles.bar} />
      <div className={styles.picture}>{works ? poster === undefined ? <PictureIcon /> : <img src={poster} alt="" /> : <CheckIcon size={64} />}</div>
      {content}
      <PhoneAsk
        question="stopKept"
        open={asking && works}
        onNo={() => { setAsking(false); }}
        onYes={() => {
          setAsking(false);
          setStopping(true);
          void stopBatch().finally(() => { setStopping(false); });
        }}
      />
    </section>
  );
}

export function PhoneExportShorts() {
  const rows = useShortsStore((s) => s.rows);
  const batch = useShortsStore((s) => s.exporting);
  const later = useShortsStore((s) => s.later === true);
  // Read so that the count left is drawn again when the entitlement changes.
  useEntitlementStore((s) => s.claims);
  useEntitlementStore((s) => s.outboxFree);
  const usedUp = useUsedUp();
  const [none, setNone] = useState(false);
  const kept = keptShorts(rows).length;
  const left = exportsLeft();
  const going = batch !== null && batch.phase !== "confirm";
  const [last, setLast] = useState<ExportBatch | null>(null);
  if (going && batch !== last) setLast(batch);
  const begin = (faster?: true): void => {
    if (left === 0) setNone(true);
    else afterBrand(() => void beginExport(undefined, faster));
  };
  return (
    <>
      {kept === 0 ? null : (
        <div className={styles.keptBar} data-foot="" data-testid="kept-bar">
          <Button variant="primary" disabled={later} onClick={() => { begin(); }} data-testid="shorts-export-start">{shortsCopy.export.button(kept)}</Button>
          {FEATURES.finished_look && left === null && !upright720Only() ? <Button variant="ghost" size="sm" disabled={later} onClick={() => { begin(true); }} data-testid="shorts-export-faster">{fasterCopy.button}</Button> : null}
          {left === null ? null : <p className={styles.said} data-testid="shorts-export-free">{shortsCopy.export.free(left)}</p>}
        </div>
      )}
      <PhoneAsk
        question="lastExport"
        says={{ title: shortsCopy.export.button(batch?.shortIds.length ?? kept), body: shortsCopy.export.confirmFree(batch?.shortIds.length ?? kept, batch?.left ?? 0) }}
        open={batch?.phase === "confirm"}
        onNo={closeExport}
        onYes={() => { afterBrand(() => void confirmExport()); }}
      />
      <PhoneTell open={none} {...usedUp} close={phoneWords.usedUp.close} more={<SeePlans button />} onClose={() => { setNone(false); }} />
      <div className={styles.over}>
        <ScreenLayer shown={going} side="right">{last === null ? null : <Batch batch={last} shown={going} />}</ScreenLayer>
      </div>
    </>
  );
}
