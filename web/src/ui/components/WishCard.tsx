// V6.9 (v6.9implementation §1.4, §6.4 "The wait", §12; D-923): the card on which a person says what they want
// from a long video. It shows while the video is read, transcribed or downloaded, and on the waiting screen.
// Untouched, the job goes on by itself with today's request; any click or key inside it makes the draft touched,
// and then nothing starts until "Make shorts". P438 makes this shell; P439 fills it. Loaded by `lazy()` only.

import { useEffect, useId, useRef } from "react";

import { wishCard } from "../../copy/control";
import { useSourceStore } from "../../state/source-store";
import { askWish, shownWish, touchWish, useWishStore } from "../../state/wish-store";
import { makeShortsFrom } from "../../usecases/continue-source";
import { Button } from "../primitives/Button";
import control from "../styles/control.module.css";

/** Where the card stands. A link that downloads has no source yet: its draft waits in memory. */
export type WishCardProps = { place: "reading" | "transcribing" | "downloading" | "waiting" };

export function WishCard({ place }: WishCardProps) {
  const current = useSourceStore((state) => state.sourceId);
  const sourceId = place === "downloading" ? null : current;
  const asked = useWishStore((state) => shownWish(state, sourceId)?.asked === true);
  const heading = useId();
  const card = useRef<HTMLElement>(null);

  // Any click or key inside the card (D-923), heard before the control it lands on.
  useEffect(() => {
    const node = card.current;
    if (node === null) {
      return undefined;
    }
    const touch = (): void => touchWish(sourceId);
    node.addEventListener("click", touch, true);
    node.addEventListener("keydown", touch, true);
    return () => {
      node.removeEventListener("click", touch, true);
      node.removeEventListener("keydown", touch, true);
    };
  }, [sourceId]);

  // While the video is still worked on the press only saves, and the job goes on when the transcript is ready.
  // On the waiting screen the job has ended, so it is started as today's button starts it.
  const make = (): void => {
    askWish(sourceId);
    if (place === "waiting") {
      void makeShortsFrom();
    }
  };

  return (
    <section ref={card} className={control.card} aria-labelledby={heading} data-testid="wish-card" data-place={place}>
      <h3 id={heading} className={control.title}>
        {wishCard.title}
      </h3>
      {place === "waiting" ? (
        <p className={control.line} role="status" data-testid="wish-waiting">
          {wishCard.waiting}
        </p>
      ) : null}
      <div className={control.actions}>
        <Button variant="primary" disabled={asked && place !== "waiting"} onClick={make} data-testid="wish-make" data-asked={asked}>
          {wishCard.make}
        </Button>
      </div>
    </section>
  );
}
