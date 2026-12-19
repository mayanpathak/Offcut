// What the long page says of a link's video beside its own content, whatever that shows: after a reload the video
// goes on by itself (docs/link D-801), with a card when the browser no longer keeps it; and one line when its words
// are YouTube's captions (D-808a).

import { useEffect, useState } from "react";

import { linkCopy } from "../../copy/link";
import { useSourceStore } from "../../state/source-store";
import { CAPTIONS_MODEL } from "../../usecases/captions-config";
import { cleanStale, supplyStoredFile } from "../../usecases/resume-link";
import { cancelSource } from "../../usecases/run-source-pipeline";
import { Button } from "../primitives/Button";
import styles from "../styles/link.module.css";

export function LinkResume() {
  const waits = useSourceStore((state) => state.status === "awaiting_file");
  const captioned = useSourceStore((state) => state.transcript?.model_version === CAPTIONS_MODEL);
  const [gone, setGone] = useState(false);

  useEffect(() => {
    void cleanStale();
  }, []);

  useEffect(() => {
    if (!waits) {
      setGone(false);
      return;
    }
    void supplyStoredFile().then(
      (answer) => setGone(answer === "gone"),
      // The storage could not be read: the page asks for the file, as it does today.
      () => setGone(false),
    );
  }, [waits]);

  if (!gone || !waits) {
    return captioned ? (
      <p className={styles.text} data-testid="link-captions">
        {linkCopy.transcriptLine}
      </p>
    ) : null;
  }
  return (
    <section className={styles.box} data-testid="link-gone">
      <p className={styles.text} role="alert">
        {linkCopy.gone.text}
      </p>
      <div className={styles.actions}>
        <Button variant="primary" onClick={() => void cancelSource()} data-testid="link-start-again">
          {linkCopy.gone.button}
        </Button>
      </div>
    </section>
  );
}
