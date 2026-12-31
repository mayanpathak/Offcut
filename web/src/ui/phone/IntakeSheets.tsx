// App (docs/app §8.1, D-1089): what stops a chosen video, as a sheet over Home: it cannot be taken, and why, or the captions
// service cannot be reached. The video stays held in the second case, and "Try again" takes the same one.

import { longErrors, longPageDuration } from "../../copy/long";
import { messages } from "../../copy/messages";
import { phoneWords } from "../../copy/phone-words";
import { useIntakeStore } from "../../state/phone-intake-store";
import { goOn, letGo } from "../../usecases/phone-intake";
import { Button } from "../primitives/Button";
import { ModalSheet } from "./ModalSheet";
import styles from "./phone.module.css";

type Words = { title: string; body: string; action: string };

/** A refusal's words, from where the long page has them. */
export function refusalWords(code: string): Words {
  if (code === "REJECT_DURATION") {
    return longPageDuration;
  }
  if (code === "E_SOURCE_READ" || code === "E_SOURCE_AUDIO") {
    return longErrors[code];
  }
  const errors: Partial<Record<string, Words>> = messages.errors;
  const rejections: Partial<Record<string, Words>> = messages.rejections;
  return errors[code] ?? rejections[code] ?? messages.errors.E_INTERNAL;
}

export function IntakeSheets() {
  const step = useIntakeStore((s) => s.step);
  const code = useIntakeStore((s) => s.code);
  const refused = step === "refused";
  const words = phoneWords.home;
  const said = refused ? refusalWords(code ?? "") : { ...words.noCaptions, action: "" };
  const main = messages.errors.E_INTERNAL.title === said.title ? words.tryAgain : words.another;
  // What only repeats the title or the button is not said twice.
  const lines = [said.body, said.action].filter((line) => line !== "" && ![said.title, main].includes(line.replace(/\.$/, "")));
  return (
    <ModalSheet open={refused || step === "no_captions"} onClose={letGo} label={said.title} data-testid="intake-sheet">
      <div className={styles.ask} data-code={code ?? undefined}>
        <h2 className={styles.askTitle}>{said.title}</h2>
        {lines.map((line) => <p key={line} className={styles.askBody}>{line}</p>)}
        <div className={styles.actions}>
          {refused ? (
            <Button variant="primary" onClick={letGo} data-testid="intake-close">{main}</Button>
          ) : (
            <>
              <Button variant="primary" onClick={() => { void goOn(); }} data-testid="intake-again">{words.tryAgain}</Button>
              <Button onClick={letGo}>{words.notNow}</Button>
            </>
          )}
        </div>
      </div>
    </ModalSheet>
  );
}
