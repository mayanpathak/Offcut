// App (docs/app §8.4, §9.1; plan §21): Export in the app bar. Copied from `ExportButton.tsx` (its blockers, its counter, the
// two gates, where "Faster: 720p" stands). The gates are the phone's own sheets, so no price is shown. Once it runs, `PhoneExport` has the screen.

import { useEffect, useState } from "react";

import { FEATURES } from "../../config/features";
import { messages } from "../../copy/messages";
import { phoneWords } from "../../copy/phone-words";
import { LIMITS } from "../../gen/domain";
import { upright720Only } from "../../platform/phone";
import { useAuthStore } from "../../state/auth-store";
import { type BlockerCode, disablesExport, effectiveNow, forExport } from "../../state/blockers";
import { programLength, useClipStore } from "../../state/clip-store";
import { useEntitlementStore } from "../../state/entitlement-store";
import { useExportStore } from "../../state/export-store";
import { useReadyStore } from "../../state/phone-ready-store";
import { useShortsStore } from "../../state/shorts-store";
import { exportMinutes, oneVideoOpen } from "../../usecases/one-video";
import { editNow } from "../../usecases/phone-deliver";
import { closeGate, confirmLastExport, downloadAgain, startExport } from "../../usecases/start-export";
import { exportRunning } from "../components/ExportProgress";
import { FasterExport } from "../components/FasterExport";
import { Button } from "../primitives/Button";
import styles from "./editor.module.css";
import { PhoneAsk, PhoneTell } from "./PhoneAsk";
import { ChevronIcon } from "./phone-icons";
import { useUsedUp } from "./PhoneLimitNote";
import { PhoneSignIn } from "./PhoneSignIn";
import { SeePlans } from "./SeePlans";

const blockerText = (code: BlockerCode): string => messages.blockers[code];

/** On Free: how many exports are left, and that they carry the watermark (the line under the website's preview). */
export function useExportsLeft(): string | undefined {
  const auth = useAuthStore((s) => s.status);
  // Read so that it is drawn again when what `effectiveNow()` asks about changes.
  useEntitlementStore((s) => s.claims);
  useEntitlementStore((s) => s.outboxFree);
  const now = effectiveNow();
  return now?.plan === "free" && (auth === "signed_in" || auth === "anonymous_offline")
    ? phoneWords.editor.left(messages.export.counter(now.freeExportsRemaining, LIMITS.FREE_EXPORTS_PER_MONTH))
    : undefined;
}

/** One video's export takes minutes (D-1026): the sentence that says how many. `undefined` for a short. */
function useTakes(): string | undefined {
  const one = useShortsStore(oneVideoOpen);
  const lengthMs = useClipStore((s) => (s.cuts === undefined || s.timeMap === undefined ? s.clipInfo?.duration : programLength(s.timeMap)));
  return one && lengthMs !== undefined ? phoneWords.oneVideo.takes(exportMinutes(lengthMs)) : undefined;
}

export function PhoneExportButton() {
  const clipId = useClipStore((s) => s.clipId);
  const running = useExportStore((s) => exportRunning(s.status));
  const gate = useExportStore((s) => s.gate);
  const signedIn = useAuthStore((s) => s.status === "signed_in");
  // Read so that the button is drawn again when what `forExport()` asks about changes.
  useClipStore((s) => s.status);
  useEntitlementStore((s) => s.claims);
  useEntitlementStore((s) => s.outboxFree);
  const usedUp = useUsedUp();
  const blocker = forExport();
  const held = blocker !== null && disablesExport(blocker) ? { disabled: true, disabledReason: blockerText(blocker) } : { disabled: clipId === undefined };
  // The server may be asked first, which can take seconds: the tap is answered meanwhile.
  const [asked, setAsked] = useState(false);
  const begin = (start: () => Promise<void>): void => {
    setAsked(true);
    void start().finally(() => { setAsked(false); });
  };
  useEffect(() => {
    if (gate === "sign_in" && signedIn) closeGate();
  }, [gate, signedIn]);
  const takes = useTakes();
  const [asking, setAsking] = useState(false);
  const last = phoneWords.ask.lastExport;
  const tapped = (): void => {
    if (clipId === undefined) return;
    // The month's last free export asks a question of its own, which says the time too; a file that is at hand takes none.
    const now = effectiveNow();
    const { ready, kept } = useReadyStore.getState();
    const isLast = now?.plan === "free" && now.freeExportsRemaining === 1;
    const isAtHand = ready === null && kept !== null && kept === editNow() && useExportStore.getState().status === "done";
    if (takes === undefined || isLast || isAtHand) begin(() => startExport(clipId));
    else setAsking(true);
  };
  return (
    <>
      {FEATURES.finished_look === true && !upright720Only() ? <FasterExport clipId={clipId} disabled={held.disabled || running || asked} /> : null}
      <Button variant="primary" size="sm" {...held} busy={running || asked} onClick={tapped} data-testid="export">
        {messages.export.button}
      </Button>
      <PhoneSignIn open={gate === "sign_in" && !signedIn} onClose={closeGate} />
      <PhoneAsk question="exportVideo" {...(takes !== undefined && { says: { title: phoneWords.ask.exportVideo.title, body: takes } })} open={asking} onNo={() => { setAsking(false); }} onYes={() => { setAsking(false); if (clipId !== undefined) begin(() => startExport(clipId)); }} />
      <PhoneAsk question="lastExport" {...(takes !== undefined && { says: { title: last.title, body: `${last.body} ${takes}` } })} open={gate === "confirm_last" && clipId !== undefined} onNo={closeGate} onYes={() => { if (clipId !== undefined) begin(() => confirmLastExport(clipId)); }} />
      <PhoneTell open={gate === "upgrade"} {...usedUp} close={phoneWords.usedUp.close} more={<SeePlans button />} onClose={closeGate} />
    </>
  );
}

/** On a card under the bar: why the last tap on Export started none. */
export function ExportLine() {
  const stopped = useExportStore((s) => s.blocker);
  return (
    <div className={styles.line} role="status" data-testid="export-status">
      {stopped === undefined ? null : <p className={styles.lineWords}>{blockerText(stopped)}</p>}
    </div>
  );
}

/** After "Done": back to the finished short, while its file is there and shows what the editor shows. */
export function KeptShort() {
  const done = useExportStore((s) => s.status === "done");
  const waits = useReadyStore((s) => s.ready === null);
  const kept = useReadyStore((s) => s.kept);
  const one = useShortsStore(oneVideoOpen);
  useClipStore((s) => s.edit);
  useClipStore((s) => s.plan);
  if (!done || !waits || kept === null || kept !== editNow()) {
    return null;
  }
  return (
    <button type="button" className={styles.kept} onClick={() => { void downloadAgain(); }} data-testid="export-kept">
      <span><b>{one ? phoneWords.oneVideo.ready : phoneWords.exporting.ready}</b><span>{phoneWords.exporting.again}</span></span>
      <ChevronIcon />
    </button>
  );
}
