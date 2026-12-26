// App (docs/app §8.4, §9.1, D-1088): the editor's bar: back, whether the work is saved, Export. Copied, because they are
// private to `TopBar.tsx` (plan §21): `SaveState`, the words of `StartOver` and `BackToShorts` for an export that runs. Where
// back leads, and what it asks first, is `use-leave.ts`'.

import { messages } from "../../copy/messages";
import { phoneWords } from "../../copy/phone-words";
import { shortsCopy } from "../../copy/shorts";
import { useExportStore } from "../../state/export-store";
import { useUiStore } from "../../state/ui-store";
import { exportRunning } from "../components/ExportProgress";
import { IconButton } from "../primitives/IconButton";
import styles from "./editor.module.css";
import { ExportLine, PhoneExportButton, useExportsLeft } from "./PhoneExportButton";
import { BackIcon } from "./phone-icons";

export function PhoneAppBar({ onBack, toList }: { onBack: () => void; toList: boolean }) {
  const saving = useUiStore((s) => s.save === "saving");
  const left = useExportsLeft();
  const running = useExportStore((s) => exportRunning(s.status));
  return (
    <>
      <header className={styles.bar}>
        <IconButton
          icon={<BackIcon />}
          label={toList ? shortsCopy.back : phoneWords.editor.back}
          disabled={running}
          disabledReason={messages.editor.availableAfterExport}
          onClick={onBack}
          data-testid={toList ? "shorts-back" : "editor-back"}
        />
        <p className={styles.state}>
          <span>{saving ? messages.editor.saving : messages.editor.saved}</span>
          {left === undefined ? null : <span className={styles.left} data-testid="export-counter">{left}</span>}
        </p>
        <PhoneExportButton />
      </header>
      <ExportLine />
    </>
  );
}
