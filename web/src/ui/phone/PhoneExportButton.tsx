// App (docs/app §8.4, §9.1; plan §21): Export in the app bar. Copied from `ExportButton.tsx` (its blockers, its counter, the
// two gates). The gates are the phone's own sheets, so no price is shown. Once it runs, `PhoneExport` has the screen.

import { useEffect, useState } from "react";

import { messages } from "../../copy/messages";
import { phoneWords } from "../../copy/phone-words";
import { LIMITS } from "../../gen/domain";
import { useAuthStore } from "../../state/auth-store";
import { type BlockerCode, disablesExport, effectiveNow, forExport } from "../../state/blockers";
import { useClipStore } from "../../state/clip-store";
import { useEntitlementStore } from "../../state/entitlement-store";
import { useExportStore } from "../../state/export-store";
import { closeGate, confirmLastExport, startExport } from "../../usecases/start-export";
import { exportRunning } from "../components/ExportProgress";
import { Button } from "../primitives/Button";
import styles from "./editor.module.css";
import { PhoneAsk } from "./PhoneAsk";
import { PhoneSignIn } from "./PhoneSignIn";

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

export function PhoneExportButton() {
  const clipId = useClipStore((s) => s.clipId);
  const running = useExportStore((s) => exportRunning(s.status));
  const gate = useExportStore((s) => s.gate);
  const signedIn = useAuthStore((s) => s.status === "signed_in");
  // Read so that the button is drawn again when what `forExport()` asks about changes.
  useClipStore((s) => s.status);
  useEntitlementStore((s) => s.claims);
  useEntitlementStore((s) => s.outboxFree);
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
  return (
    <>
      <Button variant="primary" size="sm" {...held} busy={running || asked} onClick={() => { if (clipId !== undefined) begin(() => startExport(clipId)); }} data-testid="export">
        {messages.export.button}
      </Button>
      <PhoneSignIn open={gate === "sign_in" && !signedIn} onClose={closeGate} />
      <PhoneAsk question="lastExport" open={gate === "confirm_last" && clipId !== undefined} onNo={closeGate} onYes={() => { if (clipId !== undefined) begin(() => confirmLastExport(clipId)); }} />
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
