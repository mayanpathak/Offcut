// App (docs/app §6.4, D-1088): a sheet over a screen, for whatever asks or lists; never a box in the middle. It comes up
// from the edge by a spring, is pulled down or tapped away, and closes on Android's back. While it is open nothing under
// it can be reached. As tall as what is in it, and at most to under the app bar; `tall` fills that.

import { type ReactNode, useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

import styles from "./phone.module.css";
import { dragBy, Mover, settleAt } from "./sheet-drag";
import { CLOSE } from "./spring";
import { useBack } from "./use-back";

export interface ModalSheetProps {
  open: boolean;
  /** A pull down, a tap beside it, or back. */
  onClose: () => void;
  /** Its accessible name. */
  label: string;
  tall?: boolean;
  children: ReactNode;
  "data-testid"?: string;
}

/** Only the top sheet can be reached, by a finger or by a screen reader. */
let layers: readonly HTMLElement[] = [];

function reach(next: readonly HTMLElement[]): void {
  document.getElementById("root")?.toggleAttribute("inert", next.length > 0);
  next.forEach((layer, i) => { layer.toggleAttribute("inert", i < next.length - 1); });
  layers = next;
}

function Sheet({ label, tall = false, leaving, onClose, onGone, children, testId }: {
  label: string;
  tall?: boolean;
  leaving: boolean;
  onClose: () => void;
  onGone: () => void;
  children: ReactNode;
  testId: string | undefined;
}) {
  const layer = useRef<HTMLDivElement>(null);
  const scrim = useRef<HTMLDivElement>(null);
  const sheet = useRef<HTMLDivElement>(null);
  const grip = useRef<HTMLDivElement>(null);
  const mover = useRef<Mover | undefined>(undefined);
  const left = useRef(false);
  const latest = useRef({ onClose, onGone });
  useLayoutEffect(() => {
    latest.current = { onClose, onGone };
  });

  useLayoutEffect(() => {
    const el = sheet.current;
    const handle = grip.current;
    const whole = layer.current;
    if (el === null || handle === null || whole === null) {
      return undefined;
    }
    const before = document.activeElement;
    reach([...layers, whole]);
    const one = new Mover([{ el: () => el, transform: (y) => `translateY(${y.toFixed(2)}px)` }]);
    mover.current = one;
    one.put(el.offsetHeight);
    scrim.current?.animate?.([{ opacity: 0 }, { opacity: 1 }], { duration: 150 });
    // It is laid out first, then it moves: the work of drawing it does not eat its first steps.
    const frame = requestAnimationFrame(() => { one.go(0, 0); });
    el.focus({ preventScroll: true });
    const undo = dragBy(handle, {
      hold: () => one.hold(),
      move: (y) => { one.put(Math.max(0, y)); },
      drop: (y, speed) => {
        if (settleAt([0, el.offsetHeight], 0, Math.max(0, y), speed) === 0) {
          one.go(0, speed);
        } else {
          latest.current.onClose();
        }
      },
    });
    return () => {
      cancelAnimationFrame(frame);
      undo();
      reach(layers.filter((l) => l !== whole));
      if (before instanceof HTMLElement && before.isConnected) {
        before.focus({ preventScroll: true });
      }
    };
  }, []);

  useEffect(() => {
    const el = sheet.current;
    if (el === null || mover.current === undefined || (!leaving && !left.current)) {
      return;
    }
    left.current = leaving;
    if (!leaving) {
      // Asked for again while it was on its way down.
      mover.current.go(0, mover.current.now().speed);
      return;
    }
    const fade = scrim.current?.animate?.([{ opacity: 1 }, { opacity: 0 }], { duration: 150, fill: "forwards" });
    mover.current.go(el.offsetHeight, mover.current.now().speed, CLOSE, () => {
      fade?.cancel();
      latest.current.onGone();
    });
  }, [leaving]);

  return (
    <div ref={layer} className={styles.modalLayer} data-theme="dark" data-leaving={leaving ? "" : undefined}>
      <div ref={scrim} className={styles.scrim} data-testid="sheet-scrim" onClick={() => { if (!leaving) onClose(); }} />
      <div ref={sheet} role="dialog" data-foot="" aria-modal="true" aria-label={label} tabIndex={-1} className={tall ? styles.modalTall : styles.modal} data-testid={testId}>
        <div ref={grip} className={styles.modalGrip}><span className={styles.gripBar} /></div>
        <div className={styles.modalContent}>{children}</div>
      </div>
    </div>
  );
}

export function ModalSheet({ open, onClose, label, tall, children, "data-testid": testId }: ModalSheetProps) {
  const [here, setHere] = useState(open);
  // What it showed when it was closed stays in it on its way down.
  const [last, setLast] = useState(children);
  if (open && !here) {
    setHere(true);
  }
  if (open && last !== children) {
    setLast(children);
  }
  useBack(open, onClose);
  const gone = useCallback(() => { setHere(false); }, []);
  return here || open
    ? createPortal(
        <Sheet label={label} {...(tall === undefined ? {} : { tall })} leaving={!open} onClose={onClose} onGone={gone} testId={testId}>
          {open ? children : last}
        </Sheet>,
        document.body,
      )
    : null;
}
