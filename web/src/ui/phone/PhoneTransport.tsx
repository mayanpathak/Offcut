// App (docs/app §7 "Transport", §8.4, D-1080; P480): what stands under the video, in two rows: the scrub bar between its
// two times; play, one frame back and forward, undo and redo, and at the right end the B-roll button (P498).
// In place of `PreviewTransport` on a phone; the watermark is said in the bar above.

import { type PointerEvent, type ReactNode, useEffect, useRef, useState } from "react";

import { FEATURES } from "../../config/features";
import { messages } from "../../copy/messages";
import { phoneWords } from "../../copy/phone-words";
import { programLength, useClipStore } from "../../state/clip-store";
import { usePreviewStore } from "../../state/preview-store";
import { stepFrame } from "../../usecases/control-preview";
import { IconButton } from "../primitives/IconButton";
import { ChevronIcon, PauseIcon, PlayIcon } from "./phone-icons";
import { PhoneBrollButton } from "./PhoneBrollButton";
import { PhoneScrub } from "./PhoneScrub";
import { PhoneUndo } from "./PhoneUndo";
import styles from "./transport.module.css";
import { holdStill, togglePlaying, useFollowPlay, usePlays } from "./use-play";

/** A finger that stays this long repeats, and then no faster than this. */
const HOLD_MS = 400;
const REPEAT_MS = 80;

const wait = (ms: number): Promise<void> => new Promise((done) => { setTimeout(done, ms); });

/** One frame, and frame after frame while the finger stays on it. Each waits for the picture of the one before. */
function StepButton({ by, label, off, icon }: { by: -1 | 1; label: string; off: boolean; icon: ReactNode }) {
  const held = useRef<{ timer: number; repeats: boolean } | null>(null);
  const [repeated, setRepeated] = useState(false);
  const letGo = (): void => {
    window.clearTimeout(held.current?.timer);
    held.current = null;
  };
  useEffect(() => letGo, []);
  const down = (e: PointerEvent<HTMLButtonElement>): void => {
    setRepeated(false);
    if (off || !e.isPrimary) {
      return;
    }
    const now = { timer: 0, repeats: true };
    held.current = now;
    now.timer = window.setTimeout(() => {
      setRepeated(true);
      void (async () => {
        await holdStill();
        while (held.current === now) {
          await Promise.all([stepFrame(by), wait(REPEAT_MS)]);
        }
      })();
    }, HOLD_MS);
  };
  // A finger keeps the button it began on, wherever it goes: whether it has left is asked of the place.
  const move = (e: PointerEvent<HTMLButtonElement>): void => {
    const box = e.currentTarget.getBoundingClientRect();
    if (held.current !== null && (e.clientX < box.left || e.clientX > box.right || e.clientY < box.top || e.clientY > box.bottom)) {
      letGo();
    }
  };
  return (
    <button
      type="button"
      className={`${styles.step ?? ""} ${by < 0 ? (styles.back ?? "") : ""}`}
      aria-label={label}
      disabled={off}
      onPointerDown={down}
      onPointerMove={move}
      onPointerUp={letGo}
      onPointerCancel={letGo}
      onClick={() => {
        // The lift that ends a long press is no tap of its own.
        if (repeated) setRepeated(false);
        else void holdStill().then(() => stepFrame(by));
      }}
      data-testid={by < 0 ? "step-back" : "step-forward"}
    >
      {icon}
    </button>
  );
}

export function PhoneTransport() {
  useFollowPlay();
  const plays = usePlays();
  const status = usePreviewStore((s) => s.status);
  const playedOnce = usePreviewStore((s) => s.playedOnce);
  const position = usePreviewStore((s) => s.position) ?? 0;
  const length = useClipStore((s) => (s.cuts === undefined || s.timeMap === undefined ? s.clipInfo?.duration : programLength(s.timeMap))) ?? 0;
  const [live, setLive] = useState<number | null>(null);
  const locked = status === "locked";
  const away = locked || status === "detached";
  const { play, pause, replay } = messages.preview;
  return (
    <div className={styles.transport}>
      <div className={styles.first}>
        <span className={styles.time} data-testid="preview-time">{messages.preview.clock(live ?? position)}</span>
        <PhoneScrub position={position} length={length} off={away} onLive={setLive} />
        <span className={styles.time}>{messages.preview.clock(length)}</span>
      </div>
      <div className={styles.second}>
        <IconButton
          icon={plays ? <PauseIcon size={28} /> : <PlayIcon size={28} />}
          label={plays ? pause : status === "stopped" && playedOnce ? replay : play}
          disabled={locked}
          {...(locked ? { disabledReason: messages.editor.availableAfterExport } : {})}
          onClick={togglePlaying}
          data-testid="play"
        />
        <StepButton by={-1} label={phoneWords.editor.frameBack} off={away} icon={<ChevronIcon />} />
        <StepButton by={1} label={phoneWords.editor.frameForward} off={away} icon={<ChevronIcon />} />
        <PhoneUndo />
        {/* D-1021: always there, in every kind of video. */}
        <span className={styles.place}>{FEATURES.layers ? <PhoneBrollButton /> : null}</span>
      </div>
    </div>
  );
}
