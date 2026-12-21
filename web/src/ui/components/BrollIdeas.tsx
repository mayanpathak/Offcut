// V6.8 (v6.8implementation D-880, §12; P407): the AI's suggestions, below the
// rows of B-roll and like them: "Show something over “{words}”?" and "Find a
// clip on Pixabay". Asked again after every change of the edit, so an undo that
// gives the words back brings the suggestion back. Loaded only with
// `stock_broll`.

import { useEffect, useState } from "react";

import { broll } from "../../copy/broll";
import { messages } from "../../copy/messages";
import { useClipStore } from "../../state/clip-store";
import { usePreviewStore } from "../../state/preview-store";
import { findClip, type IdeaShown, ideasShown } from "../../usecases/broll-ideas";
import { textOf } from "../../usecases/edit-broll";
import { Sparkles } from "../icons";
import { Button } from "../primitives/Button";
import styles from "../styles/broll.module.css";
import panel from "../styles/panel.module.css";

const NONE: readonly IdeaShown[] = [];

export function BrollIdeas() {
  const edit = useClipStore((state) => state.edit);
  const ready = useClipStore((state) => state.status === "ready");
  const locked = usePreviewStore((state) => state.status === "locked");
  const [shown, setShown] = useState(NONE);
  useEffect(() => {
    // During an export nobody can say; asked again when it ends.
    if (!ready || locked) {
      return undefined;
    }
    let live = true;
    const show = (ideas: readonly IdeaShown[] | null): void => {
      if (live) {
        setShown(ideas ?? NONE);
      }
    };
    void ideasShown(edit).then(show, () => show(null));
    return () => {
      live = false;
    };
  }, [edit, ready, locked]);
  if (shown.length === 0) {
    return null;
  }
  const off = { disabled: locked, ...(locked && { disabledReason: messages.editor.availableAfterExport }) };
  return (
    <ul className={[panel.rows, styles.rows].join(" ")} aria-label={broll.ideas.title} data-testid="broll-ideas">
      {shown.map((one) => {
        const ask = broll.ideas.ask(textOf(one.idea.at));
        return (
          <li key={`${one.idea.at.start}-${one.idea.search}`} className={styles.row} data-testid="broll-idea">
            <div className={panel.row}>
              <span className={[styles.rowPicture, styles.ideaPicture].join(" ")} aria-hidden="true">
                <Sparkles size={16} />
              </span>
              <span className={[panel.rowSwitch, styles.ideaAsk].join(" ")}>{ask}</span>
            </div>
            <div className={styles.rowActions} role="group" aria-label={ask}>
              <Button variant="ghost" size="sm" {...off} data-testid="broll-idea-find" onClick={() => void findClip(one)}>
                {broll.ideas.find}
              </Button>
            </div>
          </li>
        );
      })}
    </ul>
  );
}
