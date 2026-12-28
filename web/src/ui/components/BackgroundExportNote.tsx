// V6.11 (P590, v6.11implementation D-1207, §10.3, AC-35): the quiet lines beside Export, each only when it is true. In
// the editor: on Free, that a new background is not in the file; on Creator, with the new room shown, that some apps
// ask for a label. In the bar of a batch: how many videos show the own room, because the new one could not be opened.
// Loaded only with `new_background` on.

import { useEffect } from "react";

import { backgroundExport as copy } from "../../copy/background";
import { panelOf, showsNewRoom, useBackgroundStore } from "../../state/background-store";
import { effectiveNow } from "../../state/blockers";
import { useClipStore } from "../../state/clip-store";
import { useEntitlementStore } from "../../state/entitlement-store";
import { useShortsStore } from "../../state/shorts-store";
import styles from "../styles/background.module.css";

export function BackgroundExportNote() {
  const clipId = useClipStore((state) => state.clipId);
  const shown = useBackgroundStore((state) => state.shown);
  const panel = useBackgroundStore((state) => state.panel);
  // Read so that the line comes and goes with the plan while the page is open.
  useEntitlementStore((state) => state.claims);
  if (clipId === undefined) {
    return null;
  }
  const isCreator = effectiveNow()?.plan === "creator";
  const here = shown?.clipId === clipId ? shown : null;
  // Free: one was made for this short, or was just looked at.
  const isOwed = (here !== null && here.background !== null) || panelOf(clipId, { panel }).still !== undefined;
  const line = isCreator ? (showsNewRoom({ shown: here }) ? copy.label : null) : isOwed ? copy.free : null;
  return line === null ? null : (
    <span className={styles.exportNote} data-testid="background-export-note">
      {line}
    </span>
  );
}

/** In the bar of the batch, as `BatchLogoLine` is for the logo. */
export function BatchRoomLine() {
  const batch = useShortsStore((state) => state.exporting?.phase);
  const videos = useBackgroundStore((state) => state.roomsLost);
  // A batch that is closed, or a new one, starts again at none.
  const before = batch === undefined || batch === "confirm" || batch === "choosing";
  useEffect(() => {
    if (before) {
      useBackgroundStore.setState({ roomsLost: 0 });
    }
  }, [before]);
  return before || videos === 0 ? null : (
    <p className={styles.hint} role="status" data-testid="batch-room">
      {copy.missingIn(videos)}
    </p>
  );
}
