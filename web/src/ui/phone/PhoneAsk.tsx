// App (docs/app §12.3c, D-1034): the questions only a phone asks, each a sheet with its own words: back from an edited
// video, back during an export, one more plan, the last free export of the month. Beside it, a pull down and back mean
// the quiet answer: nothing is lost by them.

import type { ReactNode } from "react";

import { phoneWords } from "../../copy/phone-words";
import { Button } from "../primitives/Button";
import { ModalSheet } from "./ModalSheet";
import styles from "./phone.module.css";

/** Something to be told in the same place, with nothing to choose. `more`: what else there is to tap, over the button that closes it. */
export function PhoneTell({ open, title, body, close, more, onClose }: { open: boolean; title: string; body: string; close: string; more?: ReactNode; onClose: () => void }) {
  return (
    <ModalSheet open={open} onClose={onClose} label={title} data-testid="phone-tell">
      <div className={styles.ask}>
        <h2 className={styles.askTitle}>{title}</h2>
        <p className={styles.askBody}>{body}</p>
        <div className={styles.actions}>{more}<Button onClick={onClose} data-testid="tell-close">{close}</Button></div>
      </div>
    </ModalSheet>
  );
}

export type Question = "startOver" | "leaveList" | "stopExport" | "stopKept" | "newPlan" | "exportVideo" | "lastExport";

/** `says`: its own title and body, where they count something. */
export function PhoneAsk({ question, says, open, onYes, onNo }: { question: Question; says?: { title: string; body: string }; open: boolean; onYes: () => void; onNo: () => void }) {
  const words = { ...phoneWords.ask[question], ...says };
  return (
    <ModalSheet open={open} onClose={onNo} label={words.title} data-testid="phone-ask">
      <div className={styles.ask}>
        <h2 className={styles.askTitle}>{words.title}</h2>
        <p className={styles.askBody}>{words.body}</p>
        <div className={styles.actions}>
          <Button variant="primary" onClick={onYes} data-testid="ask-yes">{words.yes}</Button>
          <Button onClick={onNo} data-testid="ask-no">{words.no}</Button>
        </div>
      </div>
    </ModalSheet>
  );
}
