// App (docs/app §8.4, §9.1, D-1088): the editor's bar: back, whether the work is saved, Export.

import { messages } from "../../copy/messages";
import { phoneWords } from "../../copy/phone-words";
import { useUiStore } from "../../state/ui-store";
import { IconButton } from "../primitives/IconButton";
import styles from "./editor.module.css";
import { ExportLine, PhoneExportButton, useExportsLeft } from "./PhoneExportButton";
import { BackIcon } from "./phone-icons";

export function PhoneAppBar({ onBack }: { onBack: () => void }) {
  const saving = useUiStore((s) => s.save === "saving");
  const left = useExportsLeft();
  return (
    <>
      <header className={styles.bar}>
        <IconButton icon={<BackIcon />} label={phoneWords.editor.back} onClick={onBack} data-testid="editor-back" />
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
