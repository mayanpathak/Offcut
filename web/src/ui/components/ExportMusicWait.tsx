// V6.7 (v6.7implementation D-759, P344b): the export's pill before rendering,
// while the track and the sounds are got: "Getting the music…" and Cancel, as
// the rendering pill has them. The wait ends in at most `MUSIC_WAIT_S`; the
// rendering pill (`ExportProgress`) then takes its place.

import { useId, useState } from "react";

import { messages } from "../../copy/messages";
import { soundCopy } from "../../copy/sound";
import { cancelJob } from "../../usecases/cancel-job";
import { Button } from "../primitives/Button";
import styles from "../styles/components.module.css";

/** The pill while the export waits for its music. */
export function ExportMusicWait() {
  const [cancelling, setCancelling] = useState(false);
  const stageId = useId();
  return (
    <section className={styles.pill} aria-label={messages.export.label} data-testid="export-progress">
      <div className={styles.pillBody}>
        <p className={styles.pillLine}>
          <span id={stageId} className={styles.pillStage} data-testid="export-stage" role="status">
            {soundCopy.export.gettingMusic}
          </span>
        </p>
      </div>
      <Button
        variant="ghost"
        size="sm"
        busy={cancelling}
        disabled={cancelling}
        onClick={() => {
          setCancelling(true);
          void cancelJob("export").finally(() => {
            setCancelling(false);
          });
        }}
        data-testid="export-cancel"
      >
        {messages.cancel.button}
      </Button>
    </section>
  );
}
