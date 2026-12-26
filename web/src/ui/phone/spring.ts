// App (docs/app §7, D-1088): springs without a library. A spring that starts with the finger's speed is worked out here
// and handed to the browser as a curve, so it runs beside the page's own work; and where it stands at any moment can be
// asked, so that a finger can catch it.

export interface SpringKind {
  readonly stiffness: number;
  /** The damping ratio: 1 never swings over, less does. */
  readonly damping: number;
}

/** Compose's own numbers (D-1088): a sheet that opens or settles, and one that closes. */
export const SHEET: SpringKind = { stiffness: 380, damping: 0.8 };
export const CLOSE: SpringKind = { stiffness: 3800, damping: 1 };

export interface Motion {
  /** The curve from start to end, for the Web Animations API. */
  readonly easing: string;
  /** In milliseconds. */
  readonly duration: number;
  /** Where it stands this many milliseconds after its start, in px, and how fast it goes, in px a second. */
  at(ms: number): { place: number; speed: number };
}

const STEP = 1 / 60;
/** Settled: within this part of the way, and at most this long. */
const NEAR = 0.002;
const LONGEST = 1.2;
/** A tiny way with a fast finger would swing wildly: the speed is held to this many ways a second. */
const FASTEST = 24;

/** How much of the way is left after `t` seconds, from 1 to 0, for a start at `speed` ways a second. */
function left({ stiffness, damping }: SpringKind, speed: number): (t: number) => number {
  const w = Math.sqrt(stiffness);
  if (damping >= 1) {
    return (t) => Math.exp(-w * t) * (1 + (w - speed) * t);
  }
  const swing = w * Math.sqrt(1 - damping * damping);
  return (t) => Math.exp(-damping * w * t) * (Math.cos(swing * t) + ((damping * w - speed) / swing) * Math.sin(swing * t));
}

/** A spring from one place to another, starting at `speed` px a second. Undefined for a way too short to be seen. */
export function spring(from: number, to: number, speed: number, kind: SpringKind = SHEET): Motion | undefined {
  const way = to - from;
  if (Math.abs(way) < 1) {
    return undefined;
  }
  const rest = left(kind, Math.max(-FASTEST, Math.min(FASTEST, speed / way)));
  let end = STEP;
  for (let t = STEP; t <= LONGEST; t += STEP) {
    if (Math.abs(rest(t)) > NEAR) {
      end = t + STEP;
    }
  }
  const steps = Math.max(8, Math.min(40, Math.round(end * 60)));
  const stops = Array.from({ length: steps + 1 }, (_, i) => (i === steps ? 1 : Number((1 - rest((end * i) / steps)).toFixed(4))));
  const place = (t: number): number => (t >= end ? to : to - way * rest(Math.max(0, t)));
  return {
    easing: `linear(${stops.join(", ")})`,
    duration: Math.round(end * 1000),
    at: (ms) => {
      const t = ms / 1000;
      return { place: place(t), speed: t >= end ? 0 : (place(t + 0.001) - place(t)) / 0.001 };
    },
  };
}

/** The speed of a finger, from its last moments: px a second, down the screen. */
export class Pace {
  #marks: { at: number; y: number }[] = [];

  mark(at: number, y: number): void {
    this.#marks.push({ at, y });
    this.#marks = this.#marks.filter((m) => at - m.at <= 80);
  }

  /** A finger that rested before it was lifted has no speed. */
  speed(now: number): number {
    const first = this.#marks[0];
    const last = this.#marks.at(-1);
    return first === undefined || last === undefined || last.at <= first.at || now - last.at > 80
      ? 0
      : ((last.y - first.y) / (last.at - first.at)) * 1000;
  }
}
