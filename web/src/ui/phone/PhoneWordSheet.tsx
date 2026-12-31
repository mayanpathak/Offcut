// App (docs/app §9.2, D-1033, D-1055): a word of the captions, fixed by touch: a surface over the lower part of the editor,
// just above the keyboard. The field is the editor's own (`CaptionEditor.tsx`): rules in `panel.module.css` place it in
// here, and it keeps the focus while the buttons are tapped. They send it the keys the desktop sends, so the commit, the
// next word, "Change all" and "hidden" with its Undo are the website's. Android's back leaves the word as it was.

import { type MouseEvent, useEffect } from "react";

import { FEATURES } from "../../config/features";
import { broll } from "../../copy/broll";
import { phoneWords } from "../../copy/phone-words";
import { useClipStore } from "../../state/clip-store";
import { useUiStore } from "../../state/ui-store";
import { brollHere } from "../../usecases/edit-broll";
import { Button } from "../primitives/Button";
import type { Detent } from "./BottomSheet";
import styles from "./editor.module.css";
import { useBack } from "./use-back";
import { useInsets } from "./use-insets";

const TRANSCRIPT = '[data-testid="caption-editor"]';
const field = (): HTMLInputElement | null => document.querySelector<HTMLInputElement>(`${TRANSCRIPT} input`);

/** A key for the editor's field, with `text` in it where that is given. */
function send(key: "Enter" | "Tab" | "Escape", text?: string): void {
  const at = field();
  if (at !== null) {
    if (text !== undefined) at.value = text;
    at.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true }));
  }
}

/** The word that is being fixed, while its tab is shown: another tab has no field. */
export function useFixedWord() {
  return useUiStore((s) => (s.tab === "captions" ? s.editingWord : null));
}

/** What this surface needs of the editor's sheet, in px; the video keeps the rest. */
const NEEDS = 128;

/** The height the editor's sheet has while a word is fixed: the middle one, or the whole where the keyboard leaves too little. */
export function useWordDetent(detent: Detent): Detent {
  const fixing = useFixedWord() !== null;
  // The page is drawn again when the keyboard comes or goes.
  useInsets();
  if (!fixing || detent === "full") {
    return detent;
  }
  const half = Number.parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--ph-sheet-half"));
  return half < NEEDS ? "full" : "half";
}

/** A finger is wider than a short word: a tap between two takes the nearer one. */
const NEAR_PX = 24;
export function nearWord(e: MouseEvent): void {
  if (!(e.target instanceof Element) || e.target.closest("button, input") !== null) {
    return;
  }
  let best: { word: HTMLElement; far: number } | undefined;
  for (const word of e.target.closest(TRANSCRIPT)?.querySelectorAll<HTMLElement>("[data-word]") ?? []) {
    const r = word.getBoundingClientRect();
    const far = Math.hypot(Math.max(r.left - e.clientX, 0, e.clientX - r.right), Math.max(r.top - e.clientY, 0, e.clientY - r.bottom));
    if (far <= NEAR_PX && (best === undefined || far < best.far)) {
      best = { word, far };
    }
  }
  best?.word.click();
}

export function PhoneWordSheet() {
  const word = useFixedWord();
  const heard = useClipStore((s) => (word === null ? undefined : s.transcript?.words[word]?.text));
  const edit = useClipStore((s) => (word === null ? undefined : s.edit.word_edits[word]));
  useBack(word !== null, () => { send("Escape"); });
  useEffect(() => {
    const at = word === null ? null : field();
    if (at !== null) {
      at.enterKeyHint = "done";
      at.autocomplete = "off";
      at.autocapitalize = "off";
    }
  }, [word]);
  if (word === null || heard === undefined) {
    return null;
  }
  const words = phoneWords.word;
  const addBroll = (): void => {
    // What was typed stays; a word that was only looked at is left as it is.
    const at = field();
    send(at !== null && at.value !== at.defaultValue ? "Enter" : "Escape");
    void brollHere(word).then((refused) => {
      if (refused !== null) useUiStore.getState().pushToast({ id: "broll", message: broll.noRoom[refused] });
    });
  };
  return (
    // A tap on a button must not take the focus from the field: the keyboard would go, and with it what was typed.
    <div className={styles.word} role="group" data-foot="" aria-label={words.title} data-testid="phone-word" onMouseDown={(e) => { e.preventDefault(); }}>
      <div className={styles.wordMore}>
        <Button disabled={edit === ""} onClick={() => { send("Enter", ""); }} data-testid="word-hide">{words.hide}</Button>
        <Button disabled={edit === undefined} onClick={() => { send("Enter", heard); }} data-testid="word-restore">{words.restore}</Button>
        {FEATURES.layers ? <Button onClick={addBroll} data-testid="word-broll">{words.broll}</Button> : null}
      </div>
      <div className={styles.wordEnd}>
        <Button onClick={() => { send("Tab"); }} data-testid="word-next">{words.next}</Button>
        <Button variant="primary" onClick={() => { send("Enter"); }} data-testid="word-done">{words.done}</Button>
      </div>
    </div>
  );
}
