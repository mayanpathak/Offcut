// App (docs/app §8.4, §9.1, D-1088): the editor's bar: back, whether the work is saved, Export. Copied, because they are
// private to `TopBar.tsx` (plan §21): `SaveState`, the words of `StartOver` and `BackToShorts`. Where
// back leads, and what it asks first, is `use-leave.ts`'.

import { lazy, Suspense } from "react";

import { FEATURES } from "../../config/features";
import { messages } from "../../copy/messages";
import { phoneWords } from "../../copy/phone-words";
import { shortsCopy } from "../../copy/shorts";
import { useUiStore } from "../../state/ui-store";
import { IconButton } from "../primitives/IconButton";
import styles from "./editor.module.css";
import { ExportLine, PhoneExportButton, useExportsLeft } from "./PhoneExportButton";
import { late } from "./late";
import { BackIcon } from "./phone-icons";

/** P488b: on Free, that the brand is exported on Creator; it takes the place of "Saved", which a phone's bar has no third line for. */
const loadNote = late(() => import("../components/BrandExportNote"));
const BrandExportNote = FEATURES.brand_kit ? lazy(() => loadNote().then((file) => ({ default: file.BrandExportNote }))) : null;

export function PhoneAppBar({ onBack, toList }: { onBack: () => void; toList: boolean }) {
  const saving = useUiStore((s) => s.save === "saving");
  const left = useExportsLeft();
  return (
    <>
      <header className={styles.bar}>
        <IconButton
          icon={<BackIcon />}
          label={toList ? shortsCopy.back : phoneWords.editor.back}
          onClick={onBack}
          data-testid={toList ? "shorts-back" : "editor-back"}
        />
        <p className={styles.state}>
          <span>{saving ? messages.editor.saving : messages.editor.saved}</span>
          {left === undefined ? null : <span className={styles.left} data-testid="export-counter">{left}</span>}
          {BrandExportNote === null ? null : <Suspense fallback={null}><BrandExportNote /></Suspense>}
        </p>
        <PhoneExportButton />
      </header>
      <ExportLine />
    </>
  );
}
