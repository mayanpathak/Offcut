// App (docs/app §8.4, D-1088): undo and redo, in the row under the video. Copied from `TopBar.tsx` (`UndoRedo`), where they
// are private to the desktop's bar: each works while the history has a step and no export has the preview.

import { messages } from "../../copy/messages";
import { useHistoryStore } from "../../state/history";
import { usePreviewStore } from "../../state/preview-store";
import { stepHistory } from "../components/ToastHost";
import { IconButton } from "../primitives/IconButton";
import styles from "./editor.module.css";
import { RedoIcon, UndoIcon } from "./phone-icons";

export function PhoneUndo() {
  const canUndo = useHistoryStore((s) => s.canUndo);
  const canRedo = useHistoryStore((s) => s.canRedo);
  const locked = usePreviewStore((s) => s.status === "locked");
  const reason = locked ? { disabledReason: messages.editor.availableAfterExport } : {};
  return (
    <div className={styles.undo}>
      <IconButton icon={<UndoIcon />} label={messages.editor.undo} disabled={locked || !canUndo} {...reason} onClick={() => { void stepHistory("undo"); }} data-testid="undo" />
      <IconButton icon={<RedoIcon />} label={messages.editor.redo} disabled={locked || !canRedo} {...reason} onClick={() => { void stepHistory("redo"); }} data-testid="redo" />
    </div>
  );
}
