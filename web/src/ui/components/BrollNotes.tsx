// V6.8 (v6.8implementation §12, D-862, D-882; P399): two single lines of B-roll
// on pages that are not the editor: under the export of a batch of shorts, that
// some show the speaker instead of a clip; and on the account page, that signing
// out leaves the person's clips on this computer. Each is nothing until it is
// true. Loaded only with the `layers` flag.

import { useEffect, useState } from "react";

import { broll } from "../../copy/broll";
import { useBrollStore } from "../../state/broll-store";
import { useShortsStore } from "../../state/shorts-store";
import { assetsKept } from "../../usecases/own-assets";
import styles from "../styles/broll.module.css";

export function BatchBrollLine() {
  const batch = useShortsStore((state) => state.exporting?.phase);
  const shorts = useBrollStore((state) => state.fell);
  // A batch that is closed, or a new one, starts again at none.
  const before = batch === undefined || batch === "confirm" || batch === "choosing";
  useEffect(() => {
    if (before) {
      useBrollStore.getState().fellBack(0);
    }
  }, [before]);
  return before || shorts === 0 ? null : (
    <p className={styles.hint} role="status" data-testid="batch-broll">
      {broll.missingIn(shorts)}
    </p>
  );
}

export function ClipsStayLine() {
  const [kept, setKept] = useState(false);
  useEffect(() => {
    void assetsKept().then(setKept);
  }, []);
  return kept ? (
    <p className={styles.hint} data-testid="clips-stay">
      {broll.stay}
    </p>
  ) : null;
}
