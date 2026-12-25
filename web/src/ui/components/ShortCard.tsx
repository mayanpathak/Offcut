// V6.4: one short of the list (v6.4implementation §1.3 steps 3-5, §13): its
// poster, title, length, parts and why it was chosen, "Picked without AI"
// for the rules' picks, and Keep, Delete or Restore, and Open once it is
// ready. While it is being prepared it says so; a short that failed says
// why, with Try again where preparing it again can help (a part that could
// not be copied cannot: the file is no longer needed, D-603).

import { useEffect, useState } from "react";
// V6.9 (P447, D-932): a hand-picked short's why line is the control's, fetched with it.
import { lazy, Suspense } from "react";

import { FEATURES } from "../../config/features";
import { longErrors } from "../../copy/long";
import { shortsCopy } from "../../copy/shorts";
import type { ListedShort } from "../../state/shorts-store";
import { markShortRow } from "../../usecases/prepare-shorts";
import { retryShortAt } from "../../usecases/run-source-pipeline";
import { posterUrl } from "../../usecases/short-poster";
import { Button } from "../primitives/Button";
import { Spinner } from "../primitives/Spinner";
import { Switch } from "../primitives/Switch";
import styles from "../styles/shorts.module.css";

/** V6.9 (P447, D-932): "Picked by you". With `shorts_control` off it is never fetched. */
const PickedWhy = FEATURES.shorts_control ? lazy(() => import("./MoreCard").then((file) => ({ default: file.PickedWhy }))) : null;

/** What a card shows, from its row alone (tested without a page). */
export type CardView = {
  title: string;
  why: string;
  /** "{seconds} s": the sum of its parts, to the second. */
  length: string;
  parts: string;
  /** The rules' pick (D-595): "Picked without AI". */
  rules: boolean;
  /** V6.9 (D-932, D-934): picked by hand: "Picked by you" in the why line, and not the rules' label. */
  picked?: true;
  phase: "preparing" | "ready" | "failed";
  /** A failed card's words, and whether Try again is offered. */
  failure?: { text: string; retry: boolean };
  kept: boolean;
  deleted: boolean;
  /** Open is offered for a ready short that is not deleted. */
  openable: boolean;
};

export function cardView(row: ListedShort): CardView {
  const parts = row.spec.assembly.parts;
  const ms = parts.reduce((sum, part) => sum + (part.src.end - part.src.start), 0);
  const phase = row.state === "ready" ? "ready" : row.state === "failed" ? "failed" : "preparing";
  const partCopy = row.failure === "E_SOURCE_PART_COPY";
  return {
    title: row.spec.title,
    why: row.spec.why,
    length: shortsCopy.card.length(Math.max(1, Math.round(ms / 1000))),
    parts: shortsCopy.card.parts(parts.length),
    rules: row.spec.source.kind === "rules" && row.picked !== true,
    ...(row.picked === true && { picked: true as const }),
    phase,
    ...(phase === "failed" && {
      failure: partCopy ? { text: longErrors.E_SOURCE_PART_COPY.body, retry: false } : { text: shortsCopy.card.failed, retry: true },
    }),
    kept: row.kept,
    deleted: row.deleted,
    openable: phase === "ready" && !row.deleted,
  };
}

/** The poster's address while the card is on screen; let go of after. `drawn` (V6.5, P286): the file was drawn again, and is read again. */
function usePoster(path: string | undefined, drawn: number | undefined): string | undefined {
  const [url, setUrl] = useState<string>();
  useEffect(() => {
    if (path === undefined) {
      return undefined;
    }
    let made: string | undefined;
    let live = true;
    void posterUrl(path).then((u) => {
      made = u;
      if (live) {
        setUrl(u);
      } else if (u !== undefined) {
        URL.revokeObjectURL(u);
      }
    });
    return () => {
      live = false;
      if (made !== undefined) {
        URL.revokeObjectURL(made);
      }
    };
  }, [path, drawn]);
  return url;
}

export function ShortCard({ row, onOpen, opening }: { row: ListedShort; onOpen: (row: ListedShort) => void; opening: boolean }) {
  const view = cardView(row);
  const poster = usePoster(row.posterPath, row.posterDrawn);
  const copy = shortsCopy.card;
  return (
    <li className={view.deleted ? styles.cardDeleted : styles.card} data-testid="short-card" data-state={row.state} data-short={row.shortId}>
      <div className={styles.poster}>
        {poster === undefined ? (
          <span className={styles.posterEmpty}>{view.phase === "preparing" ? <Spinner size="sm" /> : null}</span>
        ) : (
          <img className={styles.posterImage} src={poster} alt="" width={360} height={640} />
        )}
      </div>
      <div className={styles.body}>
        <h3 className={styles.title}>{view.title}</h3>
        <p className={styles.meta}>
          <span>{view.length}</span>
          <span aria-hidden="true">·</span>
          <span>{view.parts}</span>
          {view.rules ? (
            <span className={styles.rules} data-testid="short-rules">
              {copy.rules}
            </span>
          ) : null}
        </p>
        <p className={styles.why}>{view.why}</p>
        {view.picked === true && PickedWhy !== null ? (
          <Suspense fallback={null}>
            <PickedWhy />
          </Suspense>
        ) : null}
        {view.phase === "preparing" ? (
          <p className={styles.state} role="status">
            {copy.preparing}
          </p>
        ) : null}
        {view.failure === undefined ? null : (
          <p className={styles.failed} role="alert">
            {view.failure.text}
          </p>
        )}
        <div className={styles.actions}>
          {view.openable ? (
            <Button
              variant="primary"
              busy={opening}
              onClick={() => {
                onOpen(row);
              }}
              data-testid="short-open"
            >
              {copy.open}
            </Button>
          ) : null}
          {view.failure?.retry === true ? (
            <Button
              variant="secondary"
              onClick={() => {
                void retryShortAt(row.shortId);
              }}
              data-testid="short-retry"
            >
              {copy.retry}
            </Button>
          ) : null}
          {view.deleted ? (
            <Button
              variant="secondary"
              onClick={() => {
                void markShortRow(row.shortId, { deleted: false });
              }}
              data-testid="short-restore"
            >
              {copy.restore}
            </Button>
          ) : (
            <Button
              variant="ghost"
              onClick={() => {
                void markShortRow(row.shortId, { deleted: true });
              }}
              data-testid="short-delete"
            >
              {copy.delete}
            </Button>
          )}
        </div>
        {view.deleted ? null : (
          <div className={styles.keep}>
            <Switch
              checked={view.kept}
              label={copy.keep}
              onChange={(kept) => {
                void markShortRow(row.shortId, { kept });
              }}
              data-testid="short-keep"
            />
          </div>
        )}
      </div>
    </li>
  );
}
