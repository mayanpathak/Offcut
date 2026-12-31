// App (docs/app §6.4, §7, D-1088): what moves a sheet: a finger, then a spring that keeps the finger's speed, and a
// finger again that catches it on its way. It writes `transform` and nothing else, so the page is never laid out again
// while the sheet moves. No React here: `BottomSheet` and `ModalSheet` hold one each.

import { Pace, SHEET, spring, type Motion, type SpringKind } from "./spring";

/** How far a finger goes before it is a drag, how far or how fast it must go for the next stop (D-1088). */
export const DRAG_FROM = 8;
export const NEXT_AFTER = 56;
export const NEXT_SPEED = 125;

/** Something that moves with the sheet: where the sheet stands (px from the top of its way) gives a `transform`. */
export interface Follower {
  el(): HTMLElement | null;
  transform(y: number): string;
}

const still = (): boolean => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Holds the place of a sheet, in px down from its highest stop, and moves its followers there. */
export class Mover {
  readonly #followers: readonly Follower[];
  #y = 0;
  #run: { motion: Motion; from: number; animations: Animation[]; done: () => void } | undefined;

  constructor(followers: readonly Follower[]) {
    this.#followers = followers;
  }

  /** Where it stands now, also on its way. */
  now(): { place: number; speed: number } {
    return this.#run === undefined ? { place: this.#y, speed: 0 } : this.#run.motion.at(performance.now() - this.#run.from);
  }

  /** Puts it at a place at once; one that was on its way stops there. */
  put(y: number): void {
    const run = this.#run;
    this.#run = undefined;
    this.#y = y;
    for (const follower of this.#followers) {
      follower.el()?.style.setProperty("transform", follower.transform(y));
    }
    // After the place is written, or the sheet would jump back for a frame.
    run?.animations.forEach((a) => { a.cancel(); });
  }

  /** A finger takes hold of it where it is. */
  hold(): number {
    const { place } = this.now();
    this.put(place);
    return place;
  }

  /** Lets it go to a place with the speed it has. `done` runs once it is there, not when it was caught. */
  go(to: number, speed: number, kind: SpringKind = SHEET, done: () => void = () => undefined): void {
    const from = this.hold();
    const motion = still() ? undefined : spring(from, to, speed, kind);
    const moved = this.#followers.flatMap((f) => { const el = f.el(); return el === null ? [] : [{ f, el }]; });
    if (motion === undefined || moved.length === 0 || typeof moved[0]?.el.animate !== "function") {
      this.put(to);
      done();
      return;
    }
    const animations = moved.map(({ f, el }) =>
      el.animate([{ transform: f.transform(from) }, { transform: f.transform(to) }], { duration: motion.duration, easing: motion.easing }),
    );
    const run = { motion, from: performance.now(), animations, done };
    this.#run = run;
    this.#y = to;
    // Under the animation the end is written already: when it is over, nothing has to be done in time.
    moved.forEach(({ f, el }) => { el.style.setProperty("transform", f.transform(to)); });
    animations[0]?.finished.then(
      () => {
        if (this.#run === run) {
          this.#run = undefined;
          run.done();
        }
      },
      () => undefined, // Caught on its way.
    );
  }
}

/**
 * Which stop a released sheet goes to: `stops` are its places from the highest (0) down, `from` the stop it was taken
 * from, `y` where it was let go, `speed` how fast, down the screen. Past 56 px, or thrown, it is the next one that way;
 * else it goes back. A long drag ends at the nearest stop.
 */
export function settleAt(stops: readonly number[], from: number, y: number, speed: number): number {
  const nearest = stops.reduce((best, stop) => (Math.abs(stop - y) < Math.abs(best - y) ? stop : best), stops[0] ?? 0);
  const thrown = Math.abs(speed) > NEXT_SPEED;
  const down = thrown ? speed > 0 : y > from;
  if (!thrown && Math.abs(y - from) < NEXT_AFTER) {
    return from;
  }
  const onward = down ? stops.filter((s) => s > (thrown ? y : from)) : stops.filter((s) => s < (thrown ? y : from));
  if (onward.length === 0) {
    return down ? Math.max(...stops) : Math.min(...stops);
  }
  const next = down ? Math.min(...onward) : Math.max(...onward);
  if (thrown) {
    return next;
  }
  // Slowly: at least the next one that way, or a farther one that is nearer.
  return (down ? nearest > from : nearest < from) ? nearest : next;
}

export interface DragHooks {
  /** The sheet's place when a finger takes it. */
  hold(): number;
  move(y: number): void;
  drop(y: number, speed: number): void;
}

/** Lets a finger drag `handle`. Taps on what stands in it still work: a drag begins after 8 px. Answers its undoing. */
export function dragBy(handle: HTMLElement, hooks: DragHooks): () => void {
  let on: { id: number; y0: number; held: number; dragging: boolean; pace: Pace } | undefined;
  const down = (e: PointerEvent): void => {
    if (on === undefined && e.isPrimary && e.button === 0) {
      on = { id: e.pointerId, y0: e.clientY, held: hooks.hold(), dragging: false, pace: new Pace() };
      on.pace.mark(e.timeStamp, e.clientY);
    }
  };
  const move = (e: PointerEvent): void => {
    if (on?.id !== e.pointerId) {
      return;
    }
    on.pace.mark(e.timeStamp, e.clientY);
    if (!on.dragging && Math.abs(e.clientY - on.y0) >= DRAG_FROM) {
      on.dragging = true;
      // From here the finger is where it is: without this the sheet would jump the first 8 px.
      on.y0 = e.clientY;
      // The tab under the finger gets no click after this.
      handle.setPointerCapture(e.pointerId);
    }
    if (on.dragging) {
      hooks.move(on.held + e.clientY - on.y0);
    }
  };
  const up = (e: PointerEvent): void => {
    if (on?.id !== e.pointerId) {
      return;
    }
    const { held, y0, dragging, pace } = on;
    on = undefined;
    hooks.drop(dragging ? held + e.clientY - y0 : held, dragging && e.type === "pointerup" ? pace.speed(e.timeStamp) : 0);
  };
  handle.addEventListener("pointerdown", down);
  handle.addEventListener("pointermove", move);
  handle.addEventListener("pointerup", up);
  handle.addEventListener("pointercancel", up);
  return () => {
    handle.removeEventListener("pointerdown", down);
    handle.removeEventListener("pointermove", move);
    handle.removeEventListener("pointerup", up);
    handle.removeEventListener("pointercancel", up);
  };
}
