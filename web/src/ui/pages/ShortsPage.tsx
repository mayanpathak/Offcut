// V6.4: the list of shorts (v6.4implementation §1.3 steps 3-5, §13). While
// the parts are copied and the shorts prepared, the stage's line, "Keep this
// tab open" until preparing ends (PS L3, A-35) and, from the end of copying,
// the note that the original file is no longer needed; the cards as they
// come; once ready, "Your shorts" and their count. Opening a short pauses
// the queue (F-5 A) and takes the editor; "Back to all shorts" brings it
// back here.

import { useState } from "react";
import { lazy, Suspense } from "react"; // V6.8 (P399)
import { useNavigate } from "react-router";

import { FEATURES } from "../../config/features";
import { messages } from "../../copy/messages";
import { shortsCopy } from "../../copy/shorts";
import { type ListedShort, type ShortsQueueState, useShortsStore } from "../../state/shorts-store";
import type { SourceStatus } from "../../state/machines/source-machine";
import { useSourceStore } from "../../state/source-store";
import { openShortFromList } from "../../usecases/open-short";
import { cancelSource } from "../../usecases/run-source-pipeline";
import { Button } from "../primitives/Button";
import { Spinner } from "../primitives/Spinner";
import styles from "../styles/components.module.css";
import long from "../styles/long.module.css";
import shorts from "../styles/shorts.module.css";
import { FirstRunNote } from "../components/FirstRunNote";
import { ShortCard } from "../components/ShortCard";
// V6.4 (P265): "Export kept shorts" above the list.
import { ExportShortsBar } from "../components/ExportShortsBar";

// V6.8 (P399, v6.8implementation D-882): that a batch's shorts show the speaker instead of a clip; the editor's messages are not seen here.
const BatchBrollLine = FEATURES.layers ? lazy(() => import("../components/BrollNotes").then((file) => ({ default: file.BatchBrollLine }))) : null;

// V6.10 (P549, D-1127): that a batch's files were made without the person's logo.
const BatchLogoLine = FEATURES.brand_kit ? lazy(() => import("../components/BrandNotes").then((file) => ({ default: file.BatchLogoLine }))) : null;

// V6.9 (P441, D-939): what the last request brought, and the list's buttons; a chunk of its own, which no build without the flag asks for.
const MoreCard = FEATURES.shorts_control ? lazy(() => import("../components/MoreCard").then((file) => ({ default: file.MoreCard }))) : null;
// V6.9 (P444, D-929, DC-64): with the control on, the original video is worth keeping; the words are the control's own chunk's.
const KeepFileNote = FEATURES.shorts_control ? lazy(() => import("../components/MoreCard").then((file) => ({ default: file.KeepFileNote }))) : null;

/** The lines above the list, from the source's stage and the queue (tested without a page). */
export type PageLines = {
  /** The stage's line with its spinner, while working. */
  stage?: string;
  /** "Your shorts" and the count, once every short is prepared. */
  title?: string;
  count?: string;
  /** "Keep this tab open", until preparing ends (A-35). */
  keepOpen: boolean;
  /** "Your original video file is no longer needed." (CP 3, Q4 B), from the end of copying while preparing. */
  fileNote: boolean;
  /** The queue waits for "Back to all shorts" (F-5 A). */
  paused: boolean;
};

export function pageLines(status: SourceStatus, rows: readonly ListedShort[], queue: ShortsQueueState): PageLines {
  const copy = messages.long.stage;
  const ready = rows.filter((row) => row.state === "ready").length;
  if (status === "copying_parts") {
    return { stage: copy.copying, keepOpen: true, fileNote: false, paused: false };
  }
  if (status === "preparing_shorts") {
    return { stage: copy.preparing(ready, rows.length), keepOpen: true, fileNote: true, paused: queue === "paused" };
  }
  const listed = rows.filter((row) => !row.deleted).length;
  return { title: shortsCopy.title, count: shortsCopy.count(listed), keepOpen: false, fileNote: false, paused: false };
}

export function ShortsPage({ appPath }: { appPath: string }) {
  const navigate = useNavigate();
  const status = useSourceStore((state) => state.status);
  const rows = useShortsStore((state) => state.rows);
  const queue = useShortsStore((state) => state.queue);
  const [opening, setOpening] = useState<number | null>(null);
  const lines = pageLines(status, rows, queue);
  const working = status === "copying_parts" || status === "preparing_shorts";

  // V6.4 (P265): while "Export kept shorts" runs, the batch has the shorts: no Open, no Start over.
  const exporting = useShortsStore((state) => state.exporting);
  // V6.9 (D-938): and while a later batch asks or copies (never with `shorts_control` off).
  const later = useShortsStore((state) => state.later === true);
  const busy = later || (exporting !== null && exporting.phase !== "confirm" && exporting.phase !== "done");

  const open = (row: ListedShort): void => {
    if (busy) {
      return;
    }
    setOpening(row.shortId);
    if (FEATURES.shorts_control) {
      // V6.9 (P454, D-957): from this press until the short is open, the gate of a later batch reads it as open.
      useShortsStore.getState().setOpening(true);
    }
    void openShortFromList(row.shortId)
      .then((outcome) => {
        if (outcome !== "ignored") {
          void navigate(appPath);
        }
      })
      .finally(() => {
        setOpening(null);
        if (FEATURES.shorts_control) {
          useShortsStore.getState().setOpening(false);
        }
      });
  };

  return (
    <section className={styles.card} data-testid="shorts-page" data-status={status}>
      {lines.title === undefined ? null : <h2 className={styles.cardTitle}>{lines.title}</h2>}
      {lines.count === undefined ? null : <p className={long.hint}>{lines.count}</p>}
      {lines.stage === undefined ? null : (
        <p className={styles.cardText} role="status" data-testid="shorts-stage">
          <Spinner /> {lines.stage}
        </p>
      )}
      {lines.stage === undefined ? null : <FirstRunNote />}
      {lines.keepOpen ? <p className={long.hint}>{messages.long.keepOpen}</p> : null}
      {lines.fileNote ? (
        <p className={long.hint} data-testid="shorts-file-note">
          {KeepFileNote === null ? messages.long.stage.copyingNote : <Suspense fallback={null}><KeepFileNote /></Suspense>}
        </p>
      ) : null}
      {lines.paused && !later ? <p className={long.hint}>{shortsCopy.paused}</p> : null}
      <ExportShortsBar />
      {BatchBrollLine === null ? null : (
        <Suspense fallback={null}>
          <BatchBrollLine />
        </Suspense>
      )}
      {BatchLogoLine === null ? null : (
        <Suspense fallback={null}>
          <BatchLogoLine />
        </Suspense>
      )}
      {MoreCard === null ? null : (
        <Suspense fallback={null}>
          <MoreCard />
        </Suspense>
      )}
      <ul className={shorts.list} data-testid="shorts-list">
        {rows.map((row) => (
          <ShortCard key={row.shortId} row={row} onOpen={open} opening={opening === row.shortId} />
        ))}
      </ul>
      <div className={styles.cardActions}>
        <Button
          variant="secondary"
          disabled={busy}
          data-testid="shorts-start-over"
          onClick={() => {
            if (working) {
              void cancelSource().finally(() => {
                useSourceStore.getState().clear();
              });
            } else {
              useSourceStore.getState().clear();
            }
          }}
        >
          {messages.editor.startOver}
        </Button>
      </div>
    </section>
  );
}
