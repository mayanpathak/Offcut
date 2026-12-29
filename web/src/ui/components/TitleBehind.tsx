// V6.11 (P601, v6.11implementation D-1204, §10.5): the switch "Title behind you", under the title's own row and in the
// section "Background": one state in both places. With a new background it is on by itself; on the own room it makes the
// person's cutouts once. When the title stays in front, it says why. On Free: one still picture. Loaded only with
// `words_behind` on.

import { useEffect, useRef } from "react";

import { backgroundFailed, backgroundRun, titleBehind as copy } from "../../copy/background";
import { messages } from "../../copy/messages";
import { panelOf, stopBake, type Title, titleOf, useBackgroundStore } from "../../state/background-store";
import { effectiveNow } from "../../state/blockers";
import { useClipStore } from "../../state/clip-store";
import { useEntitlementStore } from "../../state/entitlement-store";
import { usePreviewStore } from "../../state/preview-store";
import { toolMegabytes } from "../../usecases/still-background";
import { hasTitle, lookAtTitle, seeTitle, setTitleBehind } from "../../usecases/title-behind";
import { Button } from "../primitives/Button";
import { Switch } from "../primitives/Switch";
import styles from "../styles/background.module.css";

const inSeconds = (ms: number): number => Math.max(Math.ceil(ms / 1000), 1);

/** Why the title stays in front; `again`: it can be cut out anew. */
function whyOf({ state, ended }: Title): { words: string; again?: true } | null {
  switch (ended) {
    case undefined:
      break;
    case "too_big":
      return { words: copy.tooLong };
    case "no_gpu":
      return { words: copy.refusedHere };
    case "weights":
      return { words: backgroundFailed.tool };
    case "gpu_lost":
      return { words: backgroundFailed.gpuLost };
    case "held_elsewhere":
      return { words: backgroundFailed.otherTab };
    // "Try again": none of these is the title's own fault.
    case "busy":
    case "decode":
    case "encode":
    case "failed":
    case "no_room":
    case "no_space":
    case "record_gone":
    case "too_slow":
    case "wall":
      return { words: backgroundFailed.title };
  }
  switch (state) {
    case "too_close":
      return { words: copy.tooClose };
    case "no_reach":
      return { words: copy.nothingToHide };
    case "other_shot":
      return { words: copy.shownDifferently };
    case "in_the_way":
      return { words: copy.inTheWay };
    case "other_seconds":
      return { words: copy.otherSeconds, again: true };
    case "refused":
      return { words: copy.refusedHere };
    case "unreadable":
      return { words: backgroundFailed.title, again: true };
    case "behind":
    case "not_asked":
    case undefined:
      return null;
  }
}

function Still({ picture }: { picture: ImageBitmap }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const el = canvas.current;
    if (el !== null) {
      el.width = picture.width;
      el.height = picture.height;
      el.getContext("2d")?.drawImage(picture, 0, 0);
    }
  }, [picture]);
  return <canvas ref={canvas} role="img" aria-label={copy.stillName} className={styles.still} />;
}

/** `place`: the section it stands in; "background" shows it only for the new room that is on the screen. */
export function TitleBehind({ place }: { place: "visuals" | "background" }) {
  const clipId = useClipStore((state) => state.clipId);
  // A new object with every scene that was set: the place is asked anew.
  const chunks = useClipStore((state) => state.chunks);
  const status = useClipStore((state) => state.status);
  const shown = useBackgroundStore((state) => state.shown);
  const held = useBackgroundStore((state) => state.title);
  const bake = useBackgroundStore((state) => state.bake);
  const panel = useBackgroundStore((state) => state.panel);
  const ms = useBackgroundStore((state) => state.titleMs);
  const locked = usePreviewStore((state) => state.status === "locked");
  useEntitlementStore((state) => state.claims);
  const isThere = useClipStore(hasTitle);
  useEffect(() => {
    if (clipId !== undefined && status === "ready" && !locked) {
      void lookAtTitle();
    }
  }, [clipId, chunks, status, shown, locked]);

  if (clipId === undefined || !isThere) {
    return null;
  }
  const isNew = shown?.clipId === clipId && shown.background !== null && shown.owed === undefined;
  if (place === "background" && !isNew) {
    return null;
  }
  const title = titleOf(clipId, { title: held });
  const isFree = effectiveNow()?.plan !== "creator";
  const runs = bake?.clipId === clipId && bake.stage === "title";
  const { cutter } = panelOf(clipId, { panel });
  const why = isFree || title.on || title.ended !== undefined ? whyOf(title) : null;
  const isFirst = !isNew && !title.hasCutouts && !runs;
  const again = why?.again === true && !isFree;
  return (
    <div className={styles.titleBehind} data-testid={`title-behind-${place}`}>
      {isFree ? (
        <>
          <p className={styles.hint}>{copy.label}</p>
          <Button size="sm" disabled={locked || runs} onClick={() => void seeTitle()} data-testid="title-see">
            {copy.see}
          </Button>
        </>
      ) : (
        <Switch
          checked={title.on || runs}
          label={copy.label}
          disabled={locked || runs}
          {...(locked && !runs ? { disabledReason: messages.editor.availableAfterExport } : {})}
          onChange={(on) => void setTitleBehind(on)}
        />
      )}
      {isFirst ? (
        <p className={styles.hint} data-testid="title-once">
          {ms === undefined ? `${copy.toolFirst(toolMegabytes(cutter))} ${copy.once}` : copy.onceIn(inSeconds(ms))}
        </p>
      ) : null}
      <div role="status">
        {runs ? <p className={styles.hint}>{bake.leftMs === undefined ? copy.runningFirst : copy.running(inSeconds(bake.leftMs))}</p> : null}
        {why === null || runs ? null : (
          <p className={styles.hint} data-testid="title-why">
            {why.words}
          </p>
        )}
      </div>
      {runs ? (
        <button type="button" className={styles.textButton} onClick={stopBake} data-testid="title-cancel">
          {backgroundRun.cancel}
        </button>
      ) : null}
      {again && !runs ? (
        <button type="button" className={styles.textButton} disabled={locked} onClick={() => void setTitleBehind(true, true)} data-testid="title-again">
          {copy.again}
        </button>
      ) : null}
      {isFree && title.still !== undefined ? <Still picture={title.still} /> : null}
      {isFree && (title.still !== undefined || isNew) ? <p className={styles.hint}>{copy.onFree}</p> : null}
    </div>
  );
}
