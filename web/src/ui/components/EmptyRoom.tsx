// V6.11 (P584, v6.11implementation D-1194, D-1195, §10.4): how a person gets a picture of their own room: three steps,
// the text for ChatGPT and the empty room out of this video. Offcut sends nothing: the text is copied, the picture is a
// download.

import { useEffect, useRef, useState } from "react";

import { chatGptText, emptyRoom as copy } from "../../copy/background";
import { saveRoom } from "../../usecases/still-background";
import { Button } from "../primitives/Button";
import styles from "../styles/background.module.css";

const COPIED_MS = 2_000;

/** The text to copy by hand, where the browser refuses the clipboard: selected as it appears. */
function ByHand() {
  const field = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    field.current?.focus();
    field.current?.select();
  }, []);
  return <textarea ref={field} className={styles.byHand} aria-label={copy.copy} readOnly rows={6} value={chatGptText} data-testid="background-text" />;
}

/** `step`: how far the picture is; `problem`: why there is none. */
export type EmptyRoomProps = { disabled: boolean; step: string | null; problem: string | null };

export function EmptyRoom({ disabled, step: runs, problem }: EmptyRoomProps) {
  const [copied, setCopied] = useState(false);
  const [byHand, setByHand] = useState(false);
  useEffect(() => {
    if (!copied) {
      return undefined;
    }
    const timer = window.setTimeout(() => {
      setCopied(false);
    }, COPIED_MS);
    return () => {
      window.clearTimeout(timer);
    };
  }, [copied]);

  const copyText = async (): Promise<void> => {
    try {
      await navigator.clipboard.writeText(chatGptText);
      setByHand(false);
      setCopied(true);
    } catch {
      setByHand(true);
    }
  };
  return (
    <details className={styles.room} data-testid="empty-room">
      <summary>{copy.title}</summary>
      <ol className={styles.steps}>
        {copy.steps.map((step) => (
          <li key={step}>{step}</li>
        ))}
      </ol>
      <div className={styles.row}>
        <Button size="sm" onClick={() => void copyText()} data-testid="background-copy">
          {copied ? copy.copied : copy.copy}
        </Button>
        <Button size="sm" disabled={disabled} onClick={() => void saveRoom()} data-testid="background-save-room">
          {copy.save}
        </Button>
      </div>
      {byHand ? <ByHand /> : null}
      <div role="status">
        {copied ? <span className={styles.srOnly}>{copy.copied}</span> : null}
        {runs === null ? null : <p className={styles.hint}>{runs}</p>}
        {problem === null ? null : <p className={styles.problem}>{problem}</p>}
      </div>
      <p className={styles.hint}>{copy.honest}</p>
    </details>
  );
}
