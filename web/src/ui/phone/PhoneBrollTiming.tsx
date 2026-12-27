// App (docs/app D-1023, D-1247, §12.3a; P499): "From … to …": the words a B-roll is shown over, each end moved one word at
// a time, and how long that is. Why a range is not taken stands here, in the length's place, so that it is seen without
// scrolling; the steps go on working, because the next word may fit.

import { useMemo } from "react";

import { broll } from "../../copy/broll";
import { phoneWords } from "../../copy/phone-words";
import type { BrollAt } from "../../gen/domain";
import { useClipStore } from "../../state/clip-store";
import { textOf } from "../../usecases/edit-broll";
import { wordAt } from "../../usecases/replace-all";
import { edgesOf, type NoTiming, stepEdge, stepWords } from "../../usecases/retime-broll";
import { ChevronIcon } from "./phone-icons";
import styles from "./phone-broll.module.css";

export interface PhoneBrollTimingProps {
  at: BrollAt;
  lengthMs: number;
  refused: NoTiming | null;
  /** While a change is being made. */
  busy: boolean;
  onStep: (at: BrollAt) => void;
}

const copy = phoneWords.broll;
const EDGES = [
  { edge: "start", title: copy.from, earlier: copy.startEarlier, later: copy.startLater },
  { edge: "end", title: copy.to, earlier: copy.endEarlier, later: copy.endLater },
] as const;

export function PhoneBrollTiming({ at, lengthMs, refused, busy, onStep }: PhoneBrollTimingProps) {
  const edit = useClipStore((state) => state.edit);
  // Made again when a word is hidden or shown.
  const words = useMemo(() => ({ of: edit, ...stepWords() }), [edit]);
  const { first, last } = edgesOf(at, words);
  return (
    <div className={styles.timing} data-testid="broll-timing">
      {EDGES.map(({ edge, title, earlier, later }) => {
        const shown = wordAt(edge === "start" ? first : last);
        const step = (by: -1 | 1, label: string) => {
          const to = stepEdge(at, edge, by, words);
          return (
            <button type="button" className={by < 0 ? styles.stepBack : styles.step} aria-label={label} disabled={busy || to === at} onClick={() => { onStep(to); }} data-testid={`broll-${edge}${by < 0 ? "-earlier" : "-later"}`}>
              <ChevronIcon />
            </button>
          );
        };
        return (
          <div key={edge} className={styles.edge} role="group" aria-label={title}>
            <span className={styles.edgeName}>{title}</span>
            {step(-1, earlier)}
            <span className={styles.edgeWord} aria-live="polite" data-testid={`broll-${edge}-word`}>{textOf({ ...at, start: shown, end: wordAt(shown + 1) })}</span>
            {step(1, later)}
          </div>
        );
      })}
      {refused === null ? (
        <p className={styles.lasts} data-testid="broll-length">{copy.seconds(lengthMs)}</p>
      ) : (
        <p className={styles.refused} role="alert" data-testid="broll-refused">{refused === "failed" ? broll.box.refused.failed : broll.noRoom[refused]}</p>
      )}
    </div>
  );
}
