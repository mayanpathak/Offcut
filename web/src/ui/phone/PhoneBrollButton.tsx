// App (docs/app D-1021, D-1022; P497): "B-roll", always under the video. A tap stops the video and opens the picker for
// the words being said right now. Where that cannot be, a message says why: no sheet is open yet that could.

import { useRef } from "react";

import { broll } from "../../copy/broll";
import { messages } from "../../copy/messages";
import { phoneWords } from "../../copy/phone-words";
import { usePreviewStore } from "../../state/preview-store";
import { useUiStore } from "../../state/ui-store";
import { type AtWatch, brollAtWatch } from "../../usecases/broll-at-time";
import { Button } from "../primitives/Button";
import { AddIcon } from "./phone-icons";
import styles from "./phone-broll.module.css";
import { holdStill } from "./use-play";

/** What is said after a tap that opened nothing. */
function reason(answer: Exclude<AtWatch, "opened">): string {
  if (answer === "no_word") return phoneWords.broll.endCard;
  return answer === "busy" ? broll.box.refused.failed : broll.noRoom[answer];
}

function useWatched() {
  const locked = usePreviewStore((s) => s.status === "locked");
  // The preview's canvas is gone or not there yet: nothing is being watched.
  const away = usePreviewStore((s) => s.status === "detached");
  const asking = useRef(false);
  const tap = async (): Promise<void> => {
    // A second tap while the first is still being answered is the same tap.
    if (asking.current) {
      return;
    }
    asking.current = true;
    try {
      await holdStill();
      const answer = await brollAtWatch();
      if (answer !== "opened") useUiStore.getState().pushToast({ id: "broll", message: reason(answer) });
    } finally {
      asking.current = false;
    }
  };
  return { disabled: locked || away, ...(locked ? { disabledReason: messages.editor.availableAfterExport } : {}), onClick: () => void tap() };
}

export function PhoneBrollButton() {
  return <Button size="sm" icon={<AddIcon size={18} />} {...useWatched()} data-testid="broll-button">{phoneWords.broll.button}</Button>;
}

/** P500 (D-1024): the same, wide, in a Visuals tab without B-roll. */
export function PhoneBrollFirst() {
  return <div className={styles.first}><Button icon={<AddIcon size={18} />} {...useWatched()} data-testid="broll-first">{phoneWords.word.broll}</Button></div>;
}
