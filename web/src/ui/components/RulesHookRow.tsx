// V6.7 QT14 (the audit's item 19): the Visuals tab's row for the hook title of a short planned
// by the rules. The scene adds that title (P359), so the plan's own rows never listed it and it
// could not be switched off. One row as the list's: the kind's icon, its time (a seek to the
// start), its words and a switch. Nothing for every other clip.

import { FEATURES } from "../../config/features";
import { messages } from "../../copy/messages";
import { useClipStore } from "../../state/clip-store";
import { usePreviewStore } from "../../state/preview-store";
import { pause, scrub } from "../../usecases/control-preview";
import { effectiveLook } from "../../usecases/look-defaults";
import { rulesHookRow, toggleRulesHook } from "../../usecases/toggle-rules-hook";
import { Heading } from "../icons";
import { Switch } from "../primitives/Switch";
import styles from "../styles/panel.module.css";

export function RulesHookRow() {
  const plan = useClipStore((state) => state.plan);
  const kept = useClipStore((state) => state.planKept);
  const edit = useClipStore((state) => state.edit);
  const startMs = useClipStore((state) => state.transcript?.words[0]?.start_ms) ?? 0;
  const locked = usePreviewStore((state) => state.status === "locked");
  // The clip's drawn look, as the scene reads it (P362b).
  const look = effectiveLook(FEATURES, edit.look) !== undefined;
  const row = rulesHookRow(plan, kept, edit, look);
  if (row === undefined) {
    return null;
  }
  const time = messages.preview.clock(startMs);
  return (
    <ul className={styles.rows} data-testid="rules-hook">
      <li className={styles.row} data-kind="hook_title">
        <span className={styles.rowIcon} aria-hidden="true">
          <Heading />
        </span>
        <button
          type="button"
          className={styles.rowTime}
          aria-label={messages.visuals.goTo(time)}
          onClick={() => {
            void pause().then(() => scrub(startMs));
          }}
        >
          {time}
        </button>
        <span className={styles.rowSwitch}>
          <Switch
            checked={row.on}
            label={messages.visuals.kind.hook_title}
            hint={row.hook}
            disabled={locked}
            {...(locked ? { disabledReason: messages.editor.availableAfterExport } : {})}
            onChange={(checked) => {
              void toggleRulesHook(checked, look);
            }}
          />
        </span>
      </li>
    </ul>
  );
}
