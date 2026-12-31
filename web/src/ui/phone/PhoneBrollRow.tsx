// App (docs/app D-1024, D-1248, §12.3a; P500): under a B-roll's row on a phone: when it is shown, and one tap to change it.
// Its sheet holds the words, the fit, another clip and "Remove", in place of the row's three small buttons. The sheet and
// the picker are never open together: what leaves the sheet starts once it is gone. A row that disappears takes its
// sheet with it.

import { useEffect, useRef, useState } from "react";

import { broll } from "../../copy/broll";
import { messages } from "../../copy/messages";
import { phoneWords } from "../../copy/phone-words";
import type { Broll, BrollAt, OutSpan } from "../../gen/domain";
import { changeHere, removeBroll, setBrollFit, textOf } from "../../usecases/edit-broll";
import { moveSpot, type NoTiming, retimeBroll, shownLength } from "../../usecases/retime-broll";
import { Button } from "../primitives/Button";
import { SegmentedControl } from "../primitives/SegmentedControl";
import { ModalSheet } from "./ModalSheet";
import { PhoneBrollTiming } from "./PhoneBrollTiming";
import { ChevronIcon } from "./phone-icons";
import styles from "./phone-broll.module.css";

export interface PhoneBrollRowProps {
  row: Broll;
  /** Where it is shown; a row that is off or refused has none. */
  span: OutSpan | undefined;
  /** During an export. */
  off: { disabled: boolean; disabledReason?: string };
  onRemoved: () => void;
}

const copy = phoneWords.broll;
const SECOND_MS = 1_000;

/** "0:12 to 0:16"; one that begins and ends in the same second ends with the next. */
function times({ start, end }: OutSpan): string {
  const { clock } = messages.preview;
  return copy.times(clock(start), clock(clock(start) === clock(end) ? start + SECOND_MS : end));
}

type InsideProps = Pick<PhoneBrollRowProps, "row" | "span"> & {
  onClose: () => void;
  /** Closes, and then does this. */
  onLeave: (then: () => void) => void;
  onGone: () => void;
  onRemoved: () => void;
};

function Inside({ row, span, onClose, onLeave, onGone, onRemoved }: InsideProps) {
  const [at, setAt] = useState<BrollAt>(row.at);
  const [refused, setRefused] = useState<NoTiming | null>(null);
  const [busy, setBusy] = useState(false);
  const gone = useRef(onGone);
  useEffect(() => {
    const now = gone.current;
    return () => { now(); };
  }, []);
  const same = at.start === row.at.start && at.end === row.at.end;
  const left = row.asset.picture ? Number.POSITIVE_INFINITY : row.asset.duration - row.asset.start;
  const done = (): void => {
    if (busy) {
      return;
    }
    setBusy(true);
    void retimeBroll(row.id, at)
      .then((why) => {
        if (why === null) {
          onClose();
        } else {
          setRefused(why);
        }
      })
      .finally(() => { setBusy(false); });
  };
  return (
    <div className={styles.edit}>
      <h2 className={styles.editTitle}>{broll.picker.title(textOf(at))}</h2>
      <PhoneBrollTiming at={at} lengthMs={same && span !== undefined ? span.end - span.start : shownLength(at, left)} refused={refused} busy={busy} onStep={(to) => { setAt(to); setRefused(null); }} />
      <SegmentedControl
        label={broll.picker.fit}
        value={row.fit}
        onChange={(fit) => { void setBrollFit(row.id, fit); }}
        options={[
          { value: "cover", label: broll.picker.cover },
          { value: "whole", label: broll.picker.whole },
        ]}
      />
      <div className={styles.editActions}>
        {/* Words that were moved and not yet taken go with it: "Done" there takes both. */}
        <Button onClick={() => { onLeave(() => void changeHere(row.id).then(() => (same ? undefined : moveSpot(at)))); }} data-testid="broll-edit-change">{copy.change}</Button>
        <Button onClick={() => { onLeave(() => void removeBroll(row.id).then(onRemoved)); }} data-testid="broll-edit-remove">{broll.rows.remove}</Button>
        <Button variant="primary" busy={busy} onClick={done} data-testid="broll-edit-done">{broll.picker.done}</Button>
      </div>
    </div>
  );
}

export function PhoneBrollRow({ row, span, off, onRemoved }: PhoneBrollRowProps) {
  const [open, setOpen] = useState(false);
  const next = useRef<(() => void) | undefined>(undefined);
  const close = (): void => { setOpen(false); };
  return (
    <div className={styles.when}>
      <Button {...off} onClick={() => { setOpen(true); }} data-testid="broll-times">
        <span className={styles.whenWords}>
          {span === undefined ? null : <span data-testid="broll-when">{times(span)}</span>}
          <b>{copy.edit}</b>
          <ChevronIcon size={20} />
        </span>
      </Button>
      <ModalSheet open={open} onClose={close} label={broll.rows.title} data-testid="broll-edit">
        <Inside
          row={row}
          span={span}
          onClose={close}
          onLeave={(then) => { next.current = then; close(); }}
          onGone={() => {
            const then = next.current;
            next.current = undefined;
            then?.();
          }}
          onRemoved={onRemoved}
        />
      </ModalSheet>
    </div>
  );
}
