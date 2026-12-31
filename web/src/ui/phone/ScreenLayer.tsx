// App (docs/app §7, D-1088): one whole screen and how it comes and goes: from a fifth of the width, with a short fade, and
// back the same way. Only `transform` and `opacity` move, and only for that moment. A screen that is away is not seen and
// cannot be reached; it is taken down after it left, unless it says `keep`.

import { type ReactNode, useEffect, useState } from "react";

import styles from "./home.module.css";

/** `--ph-slide-ms`, and a little. */
const GONE_MS = 480;

export function ScreenLayer({ shown, side, keep = false, children }: {
  shown: boolean;
  /** Where it comes from and goes to. */
  side: "left" | "right";
  keep?: boolean;
  children: ReactNode;
}) {
  const [here, setHere] = useState(shown);
  // The first screen of all stands at once; every other is laid out first, and moves two frames later.
  const [settled, setSettled] = useState(shown);
  if (shown && !here) {
    setHere(true);
  }
  useEffect(() => {
    if (shown) {
      let frame = requestAnimationFrame(() => { frame = requestAnimationFrame(() => { setSettled(true); }); });
      return () => { cancelAnimationFrame(frame); };
    }
    setSettled(false);
    const timer = window.setTimeout(() => { setHere(false); }, GONE_MS);
    return () => { window.clearTimeout(timer); };
  }, [shown]);
  return here || keep ? (
    <div className={styles.layer} data-side={side} data-shown={shown && settled ? "" : undefined} inert={!shown}>
      {children}
    </div>
  ) : null;
}
