// V6.11 (P590, v6.11implementation D-1207, §10.3, AC-35): the quiet lines beside Export, each only when it is true. In
// the editor: on Free, that a new background is not in the file; on Creator, with the new room shown, that some apps
// ask for a label. In the bar of a batch: how many videos show the own room, because the new one could not be opened.
// And of a title behind the person (P601): on Free, that it is in front in the file; how many of a batch have it in front.
// Loaded only with `new_background` or `words_behind` on.

import { useEffect } from "react";

import { backgroundExport as copy } from "../../copy/background";
import { panelOf, showsNewRoom, titleOf, useBackgroundStore } from "../../state/background-store";
import { effectiveNow } from "../../state/blockers";
import { useClipStore } from "../../state/clip-store";
import { useEntitlementStore } from "../../state/entitlement-store";
import { useShortsStore } from "../../state/shorts-store";
import styles from "../styles/background.module.css";

export function BackgroundExportNote() {
  const clipId = useClipStore((state) => state.clipId);
  const shown = useBackgroundStore((state) => state.shown);
  const panel = useBackgroundStore((state) => state.panel);
  const title = useBackgroundStore((state) => state.title);
  // Read so that the line comes and goes with the plan while the page is open.
  useEntitlementStore((state) => state.claims);
  if (clipId === undefined) {
    return null;
  }
  const isCreator = effectiveNow()?.plan === "creator";
  const here = shown?.clipId === clipId ? shown : null;
  // Free: one was made for this short, or was just looked at.
  const isOwed = (here !== null && here.background !== null) || panelOf(clipId, { panel }).still !== undefined;
  // Free (P601): a title that was to stand behind, or was just looked at there. One line is enough: the background's first.
  const isTitleOwed = here?.titleOwed === true || here?.behind !== undefined || titleOf(clipId, { title }).still !== undefined;
  const line = isCreator ? (showsNewRoom({ shown: here }) ? copy.label : null) : isOwed ? copy.free : isTitleOwed ? copy.freeTitle : null;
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
  const titles = useBackgroundStore((state) => state.titlesLost);
  // A batch that is closed, or a new one, starts again at none.
  const before = batch === undefined || batch === "confirm" || batch === "choosing";
  useEffect(() => {
    if (before) {
      useBackgroundStore.setState({ roomsLost: 0, titlesLost: 0 });
    }
  }, [before]);
  return before || videos + titles === 0 ? null : (
    <p className={styles.hint} role="status" data-testid="batch-room">
      {[videos === 0 ? null : copy.missingIn(videos), titles === 0 ? null : copy.titleIn(titles)].filter((said) => said !== null).join(" ")}
    </p>
  );
}
