// V6.4 (D-589, D-590, AQ-6, §12; P265): "Export kept shorts" on the list.
// Before: the button with the kept shorts' count and, on Free, the exports
// left. Then the one Free confirm, the folder being chosen, the short being
// exported, the "Download short n of m" button when no folder was chosen,
// and the summary with "Try again" for the failed ones and, when Free left
// some out, the upgrade prompt.

import { lazy, Suspense } from "react";

import { FEATURES } from "../../config/features";
import { fasterCopy } from "../../copy/look";
import { shortsCopy } from "../../copy/shorts";
import { messages } from "../../copy/messages";
import { useEntitlementStore } from "../../state/entitlement-store";
import { type ExportBatch, useShortsStore } from "../../state/shorts-store";
import { downloadWaiting } from "../../usecases/export-delivery";
import { afterBrand } from "../../usecases/after-brand";
import { beginExport, closeExport, confirmExport, exportsLeft, keptShorts, retryFailed } from "../../usecases/export-shorts";
import { Button } from "../primitives/Button";
import { Spinner } from "../primitives/Spinner";
import styles from "../styles/components.module.css";
import long from "../styles/long.module.css";
import { GateDialog } from "./SignInDialog";
import { UpgradePrompt } from "./UpgradePrompt";
import { phoneState } from "../../state/phone-store"; // App (P507)

// V6.10 (P550, §10.3): on Free, that the brand is exported on Creator.
const BrandExportNote = FEATURES.brand_kit ? lazy(() => import("./BrandExportNote").then((file) => ({ default: file.BrandExportNote }))) : null;

// V6.11 (P590, §10.3): how many videos show the own room, because the new background could not be opened.
const BatchRoomLine = FEATURES.new_background || FEATURES.words_behind ? lazy(() => import("./BackgroundExportNote").then((file) => ({ default: file.BatchRoomLine }))) : null;

/** The bar's line while a batch runs or after it (pure, for its test); `undefined` before. */
export function batchLine(b: ExportBatch): string | undefined {
  const copy = shortsCopy.export;
  const total = b.shortIds.length;
  switch (b.phase) {
    case "confirm":
      return undefined;
    case "choosing":
      return copy.folder;
    case "running":
      return copy.progress(b.at, total);
    case "waiting":
      return undefined;
    case "done":
      return copy.summary(b.done, b.failed.length);
  }
}

function Confirm({ batch }: { batch: ExportBatch }) {
  const { go, notNow } = messages.export.lastFree;
  return (
    <GateDialog title={shortsCopy.export.button(batch.shortIds.length)} testId="shorts-export-confirm" onClose={closeExport}>
      <p className={styles.cardText}>{shortsCopy.export.confirmFree(batch.shortIds.length, batch.left ?? 0)}</p>
      <div className={styles.cardActions}>
        <Button
          variant="primary"
          onClick={() => {
            afterBrand(() => void confirmExport(), "list");
          }}
        >
          {go}
        </Button>
        <Button variant="secondary" onClick={closeExport}>
          {notNow}
        </Button>
      </div>
    </GateDialog>
  );
}

export function ExportShortsBar() {
  const rows = useShortsStore((s) => s.rows);
  const batch = useShortsStore((s) => s.exporting);
  // V6.9 (D-938): while a later batch asks or copies, no export starts (never with `shorts_control` off).
  const later = useShortsStore((s) => s.later === true);
  // Read so that the count left is drawn again when the entitlement changes.
  useEntitlementStore((s) => s.claims);
  useEntitlementStore((s) => s.outboxFree);
  if (phoneState().phone) return null; // App (P507, D-1056): `PhoneExportShorts` stands in its place
  const kept = keptShorts(rows).length;
  const left = exportsLeft();
  const copy = shortsCopy.export;
  if (batch === null || batch.phase === "confirm") {
    if (kept === 0) {
      return null;
    }
    return (
      <div className={styles.cardActions} data-testid="shorts-export">
        <Button
          variant="primary"
          data-testid="shorts-export-start"
          disabled={later}
          onClick={() => {
            afterBrand(() => void beginExport(), "list");
          }}
        >
          {copy.button(kept)}
        </Button>
        {/* V6.6b (QT22): "Faster: 720p" for a Creator (no count left: Creator), with the finished look. */}
        {FEATURES.finished_look && left === null ? (
          <Button
            variant="secondary"
            size="sm"
            data-testid="shorts-export-faster"
            disabled={later}
            onClick={() => {
              afterBrand(() => void beginExport(undefined, true), "list");
            }}
          >
            {fasterCopy.button}
          </Button>
        ) : null}
        {left === null ? null : (
          <p className={long.hint} data-testid="shorts-export-free">
            {copy.free(left)}
          </p>
        )}
        {BrandExportNote === null ? null : (
          <Suspense fallback={null}>
            <BrandExportNote list />
          </Suspense>
        )}
        {batch?.phase === "confirm" ? <Confirm batch={batch} /> : null}
      </div>
    );
  }
  const line = batchLine(batch);
  const working = batch.phase === "choosing" || batch.phase === "running";
  return (
    <div className={styles.cardActions} data-testid="shorts-export" data-phase={batch.phase}>
      {line === undefined ? null : (
        <p className={styles.cardText} role="status" data-testid="shorts-export-status">
          {working ? <Spinner /> : null} {line}
        </p>
      )}
      {BatchRoomLine === null ? null : (
        <Suspense fallback={null}>
          <BatchRoomLine />
        </Suspense>
      )}
      {batch.phase === "waiting" ? (
        <Button
          variant="primary"
          data-testid="shorts-export-download"
          onClick={() => {
            downloadWaiting();
          }}
        >
          {copy.download(batch.at, batch.shortIds.length)}
        </Button>
      ) : null}
      {batch.phase === "done" && batch.folder !== undefined && batch.done > 0 ? <p className={long.hint}>{copy.savedIn(batch.folder)}</p> : null}
      {batch.phase === "done" && batch.failed.length > 0 ? (
        <Button
          variant="primary"
          data-testid="shorts-export-retry"
          onClick={() => {
            afterBrand(() => void retryFailed(), "list");
          }}
        >
          {shortsCopy.card.retry}
        </Button>
      ) : null}
      {batch.phase === "done" ? (
        <Button variant="secondary" data-testid="shorts-export-close" onClick={closeExport}>
          {messages.export.summary.close}
        </Button>
      ) : null}
      {batch.phase === "done" && batch.skipped > 0 ? <UpgradePrompt /> : null}
    </div>
  );
}
