// App (docs/app §6.4, D-1088): the editor's panel: a sheet that is always there, with three heights. A finger drags it by
// its handle and header; let go, it settles by a spring with the finger's speed, and can be caught on its way. Only
// `transform` moves: the sheet is laid out once at its full height and pushed down, and what stands above it (`follower`,
// the video) is laid out at the size it has over the lowest stop and only made smaller. The content scrolls inside
// itself; its height is set once, after the sheet has settled.

import { type ReactNode, type RefObject, useEffect, useLayoutEffect, useRef } from "react";

import { phoneWords } from "../../copy/phone-words";
import styles from "./phone.module.css";
import { dragBy, Mover, settleAt } from "./sheet-drag";

export type Detent = "peek" | "half" | "full";

export interface BottomSheetProps {
  detent: Detent;
  onDetent: (next: Detent) => void;
  /** Default: all three. */
  detents?: readonly Detent[];
  /** Its accessible name. */
  label: string;
  /** Between the video and the sheet: it moves with the sheet. */
  above?: ReactNode;
  /** Under the handle, and part of what a finger drags: the tabs. */
  header?: ReactNode;
  children: ReactNode;
  /** What gets smaller as the sheet rises: it stands above, laid out at its size over the lowest stop. */
  follower?: RefObject<HTMLElement | null>;
  /** The sheet begins or stops to move: the video may rest meanwhile. */
  onMoving?: (moving: boolean) => void;
}

const ALL: readonly Detent[] = ["peek", "half", "full"];
const LENGTH: Readonly<Record<Detent, string>> = { peek: "--ph-sheet-peek", half: "--ph-sheet-half", full: "--ph-sheet-full" };

export function BottomSheet({ detent, onDetent, detents = ALL, label, above, header, children, follower, onMoving }: BottomSheetProps) {
  const sheet = useRef<HTMLDivElement>(null);
  const over = useRef<HTMLDivElement>(null);
  const grip = useRef<HTMLDivElement>(null);
  const content = useRef<HTMLDivElement>(null);
  const latest = useRef({ detent, onDetent, detents, onMoving });
  /** The stop it stands at or is on its way to. */
  const goal = useRef(detent);
  const send = useRef<((to: Detent) => void) | undefined>(undefined);

  useLayoutEffect(() => {
    latest.current = { detent, onDetent, detents, onMoving };
  });

  useLayoutEffect(() => {
    const el = sheet.current;
    const handle = grip.current;
    if (el === null || handle === null) {
      return undefined;
    }
    let full = 0;
    /** The room above the sheet's top, if the sheet had no height: what the follower is measured against. */
    let room = 0;
    let heights: Record<Detent, number> = { peek: 0, half: 0, full: 0 };
    const measure = (): void => {
      const style = getComputedStyle(el);
      const px = (d: Detent): number => Number.parseFloat(style.getPropertyValue(LENGTH[d])) || 0;
      heights = { peek: px("peek"), half: px("half"), full: px("full") };
      full = heights.full;
      room = (el.parentElement?.clientHeight ?? 0) - (follower?.current?.offsetTop ?? 0) - (over.current?.offsetHeight ?? 0);
    };
    const down = (d: Detent): number => full - heights[d];
    /** The content is as tall as what is seen of it; while the sheet moves, as tall as it can get. */
    const fit = (shown: number): void => {
      content.current?.style.setProperty("height", `${String(Math.max(0, Math.round(shown - handle.offsetHeight)))}px`);
    };
    const mover = new Mover([
      { el: () => el, transform: (y) => `translateY(${y.toFixed(2)}px)` },
      {
        el: () => follower?.current ?? null,
        transform: (y) => `scale(${Math.min(1, Math.max(0, room - (full - y)) / Math.max(1, room - heights.peek)).toFixed(4)})`,
      },
    ]);
    const moving = (is: boolean): void => {
      el.toggleAttribute("data-moving", is);
      latest.current.onMoving?.(is);
    };
    const settle = (to: Detent, speed: number): void => {
      goal.current = to;
      moving(true);
      fit(full);
      mover.go(down(to), speed, undefined, () => {
        fit(heights[to]);
        moving(false);
      });
    };
    /** At a stop, at once. */
    const stand = (to: Detent): void => {
      goal.current = to;
      measure();
      mover.put(down(to));
      fit(heights[to]);
      moving(false);
    };
    stand(latest.current.detent);
    send.current = (to) => { settle(to, mover.now().speed); };

    let from = 0;
    const undo = dragBy(handle, {
      hold: () => {
        measure();
        from = down(goal.current);
        return mover.hold();
      },
      move: (y) => {
        if (!el.hasAttribute("data-moving")) {
          fit(full);
          moving(true);
        }
        const stops = latest.current.detents.map(down);
        mover.put(Math.max(Math.min(...stops), Math.min(Math.max(...stops), y)));
      },
      drop: (y, speed) => {
        const stops = latest.current.detents.map(down).sort((a, b) => a - b);
        const to = settleAt(stops, from, y, speed);
        const next = latest.current.detents.find((d) => down(d) === to) ?? latest.current.detent;
        if (Math.abs(mover.now().place - to) >= 1) {
          settle(next, speed);
        } else if (el.hasAttribute("data-moving")) {
          stand(next);
        }
        if (next !== latest.current.detent) {
          latest.current = { ...latest.current, detent: next };
          latest.current.onDetent(next);
        }
      },
    });
    // The keyboard comes, or the phone is unfolded: the same stop on another height, at once.
    const again = (): void => { stand(goal.current); };
    window.addEventListener("resize", again);
    return () => {
      undo();
      window.removeEventListener("resize", again);
      mover.hold();
      send.current = undefined;
    };
  }, [follower]);

  // Asked for by the page (the handle's tap, a tab that opens higher); a finger's own way is on already.
  useEffect(() => {
    if (goal.current !== detent) {
      send.current?.(detent);
    }
  }, [detent]);

  const at = detents.indexOf(detent);
  const up = at < detents.length - 1;
  return (
    <div ref={sheet} className={styles.sheet} data-detent={detent}>
      {above === undefined ? null : <div ref={over} className={styles.sheetAbove}>{above}</div>}
      <section className={styles.sheetBody} aria-label={label}>
        <div ref={grip} className={styles.sheetGrip}>
          <button
            type="button"
            className={styles.sheetHandle}
            aria-label={up ? phoneWords.sheet.larger : phoneWords.sheet.smaller}
            data-testid="sheet-handle"
            onClick={() => {
              onDetent(detents[up ? at + 1 : 0] ?? detent);
            }}
          />
          {header}
        </div>
        <div ref={content} className={styles.sheetContent}>{children}</div>
      </section>
    </div>
  );
}
