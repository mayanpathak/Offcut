// V6.11 (P587, v6.11implementation D-1208, §10.1 "Done", "Own room again"): what the short shows now, and the way to
// the other room: "Use my own room", "Use the new background", "Change it", "Delete the new background". And the one
// sentence where the crop of the recording has nothing to move. Loaded only with `new_background` on.

import { backgroundDone as copy, backgroundExport, backgroundFailed } from "../../copy/background";
import { panelOf, useBackgroundStore } from "../../state/background-store";
import { effectiveNow } from "../../state/blockers";
import { useClipStore } from "../../state/clip-store";
import { useEntitlementStore } from "../../state/entitlement-store";
import { changeIt, deleteBackground, newRoomAgain, ownRoom, roomBytes } from "../../usecases/apply-background";
import { Button } from "../primitives/Button";
import styles from "../styles/background.module.css";

export function BackgroundDone({ disabled }: { disabled: boolean }) {
  const clipId = useClipStore((state) => state.clipId);
  const held = useBackgroundStore((state) => state.panel);
  const shown = useBackgroundStore((state) => state.shown);
  // Asked again whenever the token changes.
  useEntitlementStore((state) => state.claims);
  if (clipId === undefined) {
    return null;
  }
  const isFree = effectiveNow()?.plan !== "creator";
  const { room, applied } = panelOf(clipId, { panel: held });
  if (room?.background === undefined) {
    return null;
  }
  const act = (label: string, does: () => Promise<void>, id: string) => (
    <Button
      size="sm"
      disabled={disabled}
      onClick={() => {
        void does();
      }}
      data-testid={id}
    >
      {label}
    </Button>
  );
  const isGone = shown?.owed === "gone";
  // Opened while the token had run out: the own room is on the screen, and the new one is one press away.
  const isKept = shown?.owed === "plan";
  const { on } = room.background;
  const remove = act(copy.removeSized(Math.max(Math.round(roomBytes(room) / 1e6), 1)), deleteBackground, "background-delete");
  // The plan has ended (P590, AC-31): the own room is what there is, the new one is kept and comes back with Creator. Only its space can be had back.
  if (isFree) {
    return (
      <div className={styles.done} data-testid="background-done">
        <div className={styles.row}>{remove}</div>
      </div>
    );
  }
  const said = !on || isKept ? copy.ownRoomBack : isGone ? backgroundFailed.gone : applied === "done" ? copy.done : null;
  return (
    <div className={styles.done} data-testid="background-done">
      <p className={on && isGone ? styles.problem : styles.hint} role="status">
        {said}
      </p>
      <div className={styles.row}>
        {on && !isKept ? act(copy.ownRoom, ownRoom, "background-own-room") : act(copy.useNew, newRoomAgain, "background-use-new")}
        {on && !isKept ? act(copy.change, changeIt, "background-change") : remove}
      </div>
    </div>
  );
}

/** Beside the crop's slider, which is locked while the new room is shown (§10.3). */
export function FramingLocked() {
  return (
    <p className={styles.hint} data-testid="framing-locked">
      {backgroundExport.framing}
    </p>
  );
}
