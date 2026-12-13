// V6.6b (QT30, known issue 4): one line on the processing card while an AV1 or
// VP9 clip is converted to H.264 before it is used, with the finished look:
// how far it is and, after 5 s, about how long is left. Nothing without the
// flag: the store's `converting` is set by the conversion only.

import { convertCopy } from "../../copy/look";
import { useClipStore } from "../../state/clip-store";
import long from "../styles/long.module.css";

/** A time left is shown once the conversion has run this long: before, the rate is noise. */
export const ESTIMATE_AFTER_MS = 5000;

/** The percent done, and the seconds left once the rate is known; `undefined` before. */
export function convertProgress(c: { done: number; total: number; startedAt: number; at: number }): {
  percent: number;
  left: number | undefined;
} {
  const share = c.total > 0 ? Math.min(1, c.done / c.total) : 0;
  const elapsed = c.at - c.startedAt;
  const left = elapsed >= ESTIMATE_AFTER_MS && c.done > 0 ? (elapsed * (c.total - c.done)) / c.done / 1000 : undefined;
  return { percent: Math.floor(share * 100), left };
}

export function ConvertingNote() {
  const converting = useClipStore((state) => state.converting);
  if (converting === undefined) {
    return null;
  }
  const { percent, left } = convertProgress(converting);
  return (
    <p className={long.hint} data-testid="converting" aria-live="polite">
      {convertCopy.converting(percent)}
      {left === undefined ? null : ` ${convertCopy.left(left)}`}
    </p>
  );
}
