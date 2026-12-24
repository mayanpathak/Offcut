// V6.1's end screen (v6.1implementation §10.4): the video is transcribed,
// with its length and its sentences at their times, on screen only. V6.4
// replaces it with the list of shorts; until then, with `director` on, a
// source a V6.1-era job left here gets "Make shorts from it" (D-600), with
// the gate's line on the month's long video above it (D-591, P266).

import { useEffect, useId } from "react";

import { FEATURES } from "../../config/features";
import { messages } from "../../copy/messages";
import { useSourceStore } from "../../state/source-store";
import { shortsCopy } from "../../copy/shorts";
import { makeShortsFrom, readMakeShortsAllowance } from "../../usecases/continue-source";
import { AllowanceOffers, AllowanceText } from "./AllowanceLine";
import { Button } from "../primitives/Button";
import styles from "../styles/components.module.css";
import long from "../styles/long.module.css";
import { WishCardSlot } from "./WishCardSlot";

export function SourceTranscript() {
  const transcript = useSourceStore((state) => state.transcript);
  const info = useSourceStore((state) => state.info);
  const transcribed = useSourceStore((state) => state.status === "transcribed");
  const allowance = useSourceStore((state) => state.allowance);
  const copy = messages.long.done;
  const heading = useId();
  // V6.9 (D-923): with the control on, the card's "Make shorts" is the one, and this screen reads no allowance line.
  const offered = FEATURES.director && transcribed && !FEATURES.shorts_control;
  const noneLeft = offered && allowance?.kind === "none";
  useEffect(() => {
    if (offered) {
      void readMakeShortsAllowance();
    }
  }, [offered]);
  if (transcript === null) {
    return null;
  }
  return (
    <section className={styles.card} data-testid="source-transcript">
      <h2 id={heading} className={styles.cardTitle}>
        {copy.title}
      </h2>
      {info === null ? null : <span className={long.duration}>{messages.preview.clock(info.duration)}</span>}
      {/* It scrolls, so the keyboard can reach it: named by the heading. */}
      <ol className={long.sentences} data-testid="source-sentences" tabIndex={0} aria-labelledby={heading}>
        {transcript.sentences.map((sentence) => (
          <li key={sentence.start_ms} className={long.sentence}>
            <span className={long.time}>{messages.preview.clock(sentence.start_ms)}</span>
            <span>
              {transcript.words
                .slice(sentence.words.start, sentence.words.end)
                .map((word) => word.text)
                .join(" ")}
            </span>
          </li>
        ))}
      </ol>
      <p className={long.hint}>{copy.next}</p>
      {offered ? <AllowanceText line={allowance} /> : null}
      {noneLeft ? <AllowanceOffers /> : null}
      {FEATURES.shorts_control && FEATURES.director && transcribed ? <WishCardSlot place="waiting" /> : null}
      <div className={styles.cardActions}>
        {offered ? (
          <Button
            variant={noneLeft ? "secondary" : "primary"}
            onClick={() => {
              void makeShortsFrom();
            }}
            data-testid="source-make-shorts"
          >
            {noneLeft ? shortsCopy.gate.rules : messages.long.makeShorts}
          </Button>
        ) : null}
        <Button
          variant="secondary"
          onClick={() => {
            const waiting = useSourceStore.getState().sourceId;
            if (FEATURES.shorts_control && transcribed && waiting !== null) {
              // V6.9 (D-937): the wish is kept as touched and not asked, so the next visit shows the card and waits.
              void import("../../state/wish-store").then((wish) => wish.startOverWish(waiting)).catch(() => undefined);
            }
            useSourceStore.getState().clear();
          }}
        >
          {messages.editor.startOver}
        </Button>
      </div>
    </section>
  );
}
