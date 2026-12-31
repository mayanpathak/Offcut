// App (docs/app D-1023, D-1078, D-1247, §9.4; P499): the picker's second step on a phone: the clip as it will be shown, the
// words it is shown over, where it starts, how it fills the frame. A new one is added only on words the scene has room
// for. A placed one closes the picker only when the scene shows it there; otherwise nothing has changed and the reason
// stands beside the steps. The clip's loop is the website's own.

import { type ComponentType, useEffect, useRef, useState } from "react";

import { broll } from "../../copy/broll";
import type { BrollAt, BrollFit } from "../../gen/domain";
import { type BoxItem, type BrollSpot, useBrollStore } from "../../state/broll-store";
import { addBroll, defaultFit } from "../../usecases/edit-broll";
import { moveSpot, type NoTiming, retimeBroll, shownLength } from "../../usecases/retime-broll";
import { Button } from "../primitives/Button";
import { SegmentedControl } from "../primitives/SegmentedControl";
import { Slider } from "../primitives/Slider";
import { PhoneBrollTiming } from "./PhoneBrollTiming";
import styles from "./phone-broll.module.css";

export interface PhoneBrollStartProps {
  spot: BrollSpot;
  item: BoxItem;
  Part: ComponentType<{ item: BoxItem; startMs: number; lengthMs: number; fit: BrollFit }>;
  onAnother: () => void;
  onDone: () => void;
}

const copy = broll.picker;
const START_STEP_MS = 100;
const sameWords = (a: BrollAt, b: BrollAt | undefined): boolean => a.start === b?.start && a.end === b.end;

export function PhoneBrollStart({ spot, item, Part, onAnother, onDone }: PhoneBrollStartProps) {
  const placed = spot.changes;
  const own = placed?.asset.id === item.id ? placed : undefined;
  const [startMs, setStartMs] = useState<number>(Math.min(own?.asset.start ?? 0, item.duration));
  const [fit, setFit] = useState<BrollFit>(own?.fit ?? defaultFit(item));
  const [refused, setRefused] = useState<NoTiming | null>(null);
  const [busy, setBusy] = useState(false);
  /** What the scene says to the newest words of a new one: "Add" waits for it. */
  const answer = useRef<ReturnType<typeof moveSpot>>(Promise.resolve(null));
  const whole = useRef<HTMLDivElement>(null);

  const move = (at: BrollAt): void => {
    if (placed !== undefined) {
      setRefused(null);
    }
    answer.current = moveSpot(at);
    void answer.current.then((why) => { if (why !== undefined) setRefused(why); });
  };
  // Asked again for each clip: after "Choose another" the words may be ones that were refused. The focus was on a clip that is gone.
  const first = useRef(() => { move(spot.at); });
  useEffect(() => {
    first.current();
    whole.current?.focus({ preventScroll: true });
  }, []);

  // A placed one's own time is the scene's; on other words, or with another clip, it is reckoned until it is written.
  const known = placed === undefined || (own !== undefined && sameWords(spot.at, placed.at)) ? spot.span : undefined;
  const room = known === undefined ? shownLength(spot.at, Number.POSITIVE_INFINITY) : known.end - known.start;
  const lengthMs = item.picture ? room : Math.min(room, item.duration - startMs);
  /** The last place it can start at and still fill its words. */
  const latest = Math.max(0, Math.floor((item.duration - room) / START_STEP_MS) * START_STEP_MS);

  const add = async (): Promise<void> => {
    if (((await answer.current) ?? null) !== null) {
      return;
    }
    const now = useBrollStore.getState().picking;
    if (now !== null) {
      onDone();
      await addBroll(now, item, startMs, fit);
    }
  };
  const retime = async (id: string): Promise<void> => {
    const why = await retimeBroll(id, spot.at, { item, startMs, fit });
    if (why !== null) {
      setRefused(why);
    } else if (useBrollStore.getState().picking?.changes?.id === id) {
      onDone();
    }
  };
  const done = (): void => {
    if (!busy) {
      setBusy(true);
      void (placed === undefined ? add() : retime(placed.id)).finally(() => { setBusy(false); });
    }
  };

  return (
    <div ref={whole} tabIndex={-1} className={styles.start} data-step="start">
      <div className={styles.shows}>
        <Part item={item} startMs={startMs} lengthMs={lengthMs} fit={fit} />
      </div>
      <PhoneBrollTiming at={spot.at} lengthMs={lengthMs} refused={refused} busy={busy} onStep={move} />
      {item.picture || latest === 0 ? null : (
        <Slider label={copy.start} min={0} max={Math.max(latest, startMs)} step={START_STEP_MS} value={startMs} format={copy.startsAt} onInput={setStartMs} onCommit={setStartMs} data-testid="broll-start" />
      )}
      <SegmentedControl
        label={copy.fit}
        value={fit}
        onChange={setFit}
        options={[
          { value: "cover", label: copy.cover },
          { value: "whole", label: copy.whole },
        ]}
      />
      <div className={styles.actions}>
        <Button variant="ghost" onClick={onAnother} data-testid="broll-another">{copy.another}</Button>
        <Button variant="primary" busy={busy} disabled={placed === undefined && refused !== null} onClick={done} data-testid="broll-add">
          {placed === undefined ? copy.add : copy.done}
        </Button>
      </div>
    </div>
  );
}
