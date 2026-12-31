// App (docs/app D-1041, D-1074, §12.3c; P517, P518): one video from its transcript to the editor, in the place of the list,
// which one video never has. The editor opens by itself, once, when the video is ready; a video that could not be made has
// its own card here, because the list's card, which says it for a short, is never drawn.

import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router";

import { messages } from "../../copy/messages";
import { phoneWords } from "../../copy/phone-words";
import { useClipStore } from "../../state/clip-store";
import { useIntakeStore } from "../../state/phone-intake-store";
import { type ListedShort, useShortsStore } from "../../state/shorts-store";
import { useSourceStore } from "../../state/source-store";
import { copyAgain } from "../../usecases/one-video";
import { openShort } from "../../usecases/open-short";
import { retryShortAt } from "../../usecases/run-source-pipeline";
import { FirstRunNote } from "../components/FirstRunNote";
import { Button } from "../primitives/Button";
import { Spinner } from "../primitives/Spinner";
import shared from "../styles/components.module.css";
import long from "../styles/long.module.css";
import styles from "./long-video.module.css";
import { cameFromOurs } from "./PhoneChrome";

const words = phoneWords.oneVideo;

/** Opens the ready video and goes to it. A person who went Home meanwhile stays there, with the video behind "Continue". */
function useOpens(ready: ListedShort | undefined, appPath: string): void {
  const navigate = useNavigate();
  const begun = useRef(false);
  const here = useRef(false);
  useEffect(() => {
    here.current = true;
    return () => { here.current = false; };
  }, []);
  const shortId = ready?.shortId;
  useEffect(() => {
    if (shortId === undefined || begun.current) return;
    begun.current = true;
    void openShort(shortId).then((outcome) => {
      if (outcome === "ignored") {
        begun.current = false;
      } else if (!here.current) {
        useIntakeStore.setState({ away: useClipStore.getState().clipId ?? null });
      } else {
        useIntakeStore.setState({ away: null });
        // Home is the entry before this one, and the editor stands over it.
        if (cameFromOurs()) void navigate(-1);
        else void navigate(appPath, { replace: true });
      }
    });
  }, [shortId, navigate, appPath]);
}

function Failed({ row, onOver }: { row: ListedShort; onOver: () => void }) {
  const field = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const run = (job: Promise<void>): void => { setBusy(true); void job.finally(() => { setBusy(false); }); };
  // Its captions are kept: only the picture and the sound are taken from the file once more.
  const copy = row.failure === "E_SOURCE_PART_COPY";
  return (
    <section role="alert" data-testid="one-video-failed" data-code={row.failure}>
      <h2 className={shared.cardTitle}>{words.failed}</h2>
      <input
        ref={field}
        className={styles.unseen}
        type="file"
        accept="video/mp4,video/quicktime,.mp4,.mov"
        tabIndex={-1}
        aria-hidden="true"
        data-testid="one-video-file"
        onChange={(event) => {
          const file = event.currentTarget.files?.[0];
          event.currentTarget.value = "";
          if (file !== undefined) run(copyAgain(file));
        }}
      />
      <div className={shared.cardActions}>
        <Button variant="primary" busy={busy} onClick={() => { if (copy) field.current?.click(); else run(retryShortAt(row.shortId)); }} data-testid="one-video-again">
          {copy ? words.chooseAgain : phoneWords.home.tryAgain}
        </Button>
        <Button onClick={onOver} data-testid="source-over">{messages.editor.startOver}</Button>
      </div>
    </section>
  );
}

export function PhoneOneVideo({ appPath, onOver }: { appPath: string; onOver: () => void }) {
  const done = useSourceStore((s) => s.status === "shorts_ready");
  const row = useShortsStore((s) => s.rows[0]);
  const ready = done && row?.state === "ready" ? row : undefined;
  useOpens(ready, appPath);
  if (done && row?.state === "failed") {
    return <Failed row={row} onOver={onOver} />;
  }
  return (
    <section data-testid="one-video-work" aria-busy="true">
      <p className={shared.cardText} role="status"><Spinner /> {ready === undefined ? words.making : phoneWords.home.opening}</p>
      <FirstRunNote />
      <p className={long.hint}>{messages.long.keepOpen}</p>
      <div className={shared.cardActions}><Button onClick={onOver} data-testid="source-over">{messages.editor.startOver}</Button></div>
    </section>
  );
}
