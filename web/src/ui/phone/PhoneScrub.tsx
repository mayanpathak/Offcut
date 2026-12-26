// App (docs/app §7 "Transport", §8.4, D-1080; P480): the scrub bar. A finger takes it anywhere on its 48 px and the line
// follows; the handle grows under it. Pictures come while the finger moves: `scrub` draws one at a time and the newest
// place is the next. What played before plays on from the new place.

import { type KeyboardEvent, type PointerEvent, useEffect, useRef, useState } from "react";

import { messages } from "../../copy/messages";
import { scrub, seekDone, seekStart } from "../../usecases/control-preview";
import styles from "./transport.module.css";
import { holdStill, isStopping } from "./use-play";

const FRAME_MS = 1000 / 30;
const STEP_MS = 1000;

/** The finger that has the bar, the video's coming to a stop, which the first picture waits for, and the place asked for last. */
interface Hold { id: number; still: Promise<void>; at: number; asked: number | undefined }

/** Asks for the place the finger is at by now, once. */
async function ask(hold: Hold): Promise<void> {
  await hold.still;
  if (hold.asked !== hold.at) {
    hold.asked = hold.at;
    await scrub(hold.at);
  }
}

export function PhoneScrub({ position, length, off, onLive }: {
  position: number;
  length: number;
  off: boolean;
  /** The place under the finger, for the time beside it; `null` when it is let go. */
  onLive: (ms: number | null) => void;
}) {
  const bar = useRef<HTMLDivElement>(null);
  const line = useRef<HTMLSpanElement>(null);
  const [held, setHeld] = useState<number | null>(null);
  const hold = useRef<Hold | null>(null);
  const at = held ?? position;

  useEffect(() => {
    bar.current?.style.setProperty("--at", String(length > 0 ? Math.min(1, Math.max(0, at / length)) : 0));
  }, [at, length]);

  const place = (e: PointerEvent): number => {
    const box = line.current?.getBoundingClientRect();
    const share = box === undefined || box.width === 0 ? 0 : (e.clientX - box.left) / box.width;
    return Math.round((Math.min(1, Math.max(0, share)) * length) / FRAME_MS) * FRAME_MS;
  };
  const show = (ms: number): void => {
    setHeld(ms);
    onLive(ms);
  };
  const down = (e: PointerEvent<HTMLDivElement>): void => {
    if (off || !e.isPrimary || hold.current !== null) {
      return;
    }
    e.currentTarget.setPointerCapture(e.pointerId);
    const now: Hold = { id: e.pointerId, still: isStopping() ? holdStill().then(seekStart) : seekStart(), at: place(e), asked: undefined };
    hold.current = now;
    show(now.at);
    void ask(now);
  };
  const move = (e: PointerEvent<HTMLDivElement>): void => {
    const now = hold.current;
    if (now?.id !== e.pointerId) {
      return;
    }
    const next = place(e);
    if (next !== now.at) {
      now.at = next;
      show(next);
      void ask(now);
    }
  };
  const up = (e: PointerEvent<HTMLDivElement>): void => {
    const now = hold.current;
    if (now?.id !== e.pointerId) {
      return;
    }
    hold.current = null;
    void ask(now).then(seekDone).finally(() => {
      if (hold.current === null) {
        setHeld(null);
        onLive(null);
      }
    });
  };
  // A screen reader's swipes come as arrow keys.
  const key = (e: KeyboardEvent): void => {
    const by = { ArrowLeft: -STEP_MS, ArrowDown: -STEP_MS, ArrowRight: STEP_MS, ArrowUp: STEP_MS, Home: -length, End: length }[e.key];
    if (by !== undefined && !off) {
      e.preventDefault();
      e.stopPropagation();
      void scrub(Math.min(length, Math.max(0, position + by)));
    }
  };

  return (
    <div
      ref={bar}
      className={styles.scrub}
      role="slider"
      tabIndex={0}
      aria-label={messages.preview.seek}
      aria-valuemin={0}
      aria-valuemax={Math.round(length)}
      aria-valuenow={Math.round(at)}
      aria-valuetext={messages.preview.clock(at)}
      aria-disabled={off || undefined}
      data-held={held === null ? undefined : ""}
      data-testid="preview-scrub"
      onPointerDown={down}
      onPointerMove={move}
      onPointerUp={up}
      onPointerCancel={up}
      onKeyDown={key}
    >
      <span ref={line} className={styles.line}><i /><b /></span>
    </div>
  );
}
