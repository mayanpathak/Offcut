// App (docs/app §8.4; P480): the video in the editor: today's preview, a tap on it that plays and pauses, and the clip's
// first picture until the video has drawn its own. A drag and a second finger are no tap; what they do comes with P484.

import { type PointerEvent, type RefObject, useRef } from "react";

import { useIntakeStore } from "../../state/phone-intake-store";
import { usePreviewStore } from "../../state/preview-store";
import { useShortsStore } from "../../state/shorts-store";
import { useUiStore } from "../../state/ui-store";
import { PreviewPlayer } from "../components/PreviewPlayer";
import { useBlobUrl } from "../hooks/use-blob-url";
import styles from "./editor.module.css";
import { togglePlaying } from "./use-play";

const TAP_PX = 10;
const TAP_MS = 400;

export function PhoneVideo({ box }: { /** What the sheet makes smaller. */ box: RefObject<HTMLDivElement | null> }) {
  const canvas = usePreviewStore((s) => s.canvas);
  // A preview that was loaded again after a fault starts without the first picture: the clip was seen already.
  const empty = usePreviewStore((s) => s.status === "detached" && s.canvas === 0);
  const fromList = useShortsStore((s) => s.open !== null);
  const first = useBlobUrl(useIntakeStore((s) => s.picture) ?? undefined);
  const finger = useRef<{ id: number; x: number; y: number; since: number } | null>(null);

  const down = (e: PointerEvent): void => {
    // Beside an open word a tap only leaves the word, as it was.
    finger.current = e.isPrimary && e.button === 0 && useUiStore.getState().editingWord === null ? { id: e.pointerId, x: e.clientX, y: e.clientY, since: performance.now() } : null;
  };
  const move = (e: PointerEvent): void => {
    const now = finger.current;
    if (now?.id === e.pointerId && Math.hypot(e.clientX - now.x, e.clientY - now.y) > TAP_PX) {
      finger.current = null;
    }
  };
  const up = (e: PointerEvent): void => {
    const now = finger.current;
    finger.current = null;
    if (now?.id === e.pointerId && performance.now() - now.since < TAP_MS) {
      togglePlaying();
    }
  };

  return (
    // The button under it does the same for a keyboard and a screen reader.
    <div ref={box} className={styles.video} onPointerDownCapture={down} onPointerMoveCapture={move} onPointerUpCapture={up} onPointerCancelCapture={() => { finger.current = null; }} data-testid="phone-video">
      <PreviewPlayer key={canvas} />
      {first === undefined || fromList ? null : <img className={styles.first} src={first} alt="" data-gone={empty ? undefined : ""} />}
    </div>
  );
}
