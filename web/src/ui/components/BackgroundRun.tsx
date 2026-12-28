// V6.11 (P586, v6.11implementation D-1173, §10.1 "Running"): what lies over the player while a new background is made
// and until the short is open again: the still picture of what comes, how far it is, how long it takes, "Cancel". It is
// there whatever tab of the panel is open. Loaded by `lazy()`, only with `new_background` on.

import { useEffect, useRef, useState } from "react";

import { backgroundPanel, backgroundRun as copy } from "../../copy/background";
import { type Bake, stopBake, useBackgroundStore } from "../../state/background-store";
import { minutesOf } from "../../usecases/apply-background";
import { Button } from "../primitives/Button";
import styles from "../styles/background.module.css";

function Bar({ bake: { done, total } }: { bake: Bake }) {
  const bar = useRef<HTMLDivElement>(null);
  const percent = total > 0 ? Math.min(Math.floor((100 * done) / total), 100) : 0;
  useEffect(() => {
    bar.current?.style.setProperty("--progress", `${String(percent)}%`);
  }, [percent]);
  return (
    <div className={styles.runBar} role="progressbar" aria-label={copy.making} aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent}>
      <div ref={bar} className={styles.runDone} />
    </div>
  );
}

function Still({ picture }: { picture: ImageBitmap }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const el = canvas.current;
    if (el !== null) {
      el.width = picture.width;
      el.height = picture.height;
      el.getContext("2d")?.drawImage(picture, 0, 0);
    }
  }, [picture]);
  return <canvas ref={canvas} role="img" aria-label={backgroundPanel.stillName} className={styles.runStill} />;
}

export function BackgroundRun() {
  const bake = useBackgroundStore((state) => state.bake);
  const picture = useBackgroundStore((state) => (state.panel?.clipId === state.bake?.clipId ? state.panel?.still?.picture : undefined));
  const [isEnding, setIsEnding] = useState(false);
  const runs = bake !== null;
  useEffect(() => {
    if (!runs) {
      setIsEnding(false);
    }
  }, [runs]);
  // The title's own run says it in its row (§10.5); the other room is there in a moment.
  if (bake === null || bake.stage === "title" || bake.stage === "swap") {
    return null;
  }
  const { leftMs, done, total } = bake;
  const isWhole = total > 0 && done >= total;
  return (
    <div className={styles.run} role="group" aria-label={copy.making} data-testid="background-run">
      {picture === undefined ? null : <Still picture={picture} />}
      <div className={styles.runCard}>
        <p className={styles.runWords}>
          {copy.making}
          {leftMs === undefined || isWhole || isEnding ? null : ` ${copy.left(minutesOf(leftMs))}`}
        </p>
        <Bar bake={bake} />
        <p className={styles.hint}>{copy.keepOpen}</p>
        <Button
          size="sm"
          disabled={isEnding || isWhole}
          onClick={() => {
            setIsEnding(true);
            stopBake();
          }}
          data-testid="background-cancel"
        >
          {copy.cancel}
        </Button>
      </div>
    </div>
  );
}
