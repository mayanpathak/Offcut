// App (docs/app §9.1, D-997; P484): the fingers on the video. The captions drag up and down with the desktop's snaps and
// their line, a wide video drags sideways, a tap on a caption word opens the word, and any other tap plays or pauses.
// What is under the finger, where a drag leads and what is stored are the desktop's own (`preview-interact.ts`); a mouse
// finds out by hovering, a finger asks when it comes down. One drag is one change, stored when the finger goes up.

import { type PointerEvent, useEffect, useLayoutEffect, useRef, useState } from "react";

import { useClipStore } from "../../state/clip-store";
import { usePreviewStore } from "../../state/preview-store";
import { useUiStore } from "../../state/ui-store";
import { type CaptionGuide, captionGuide, clickAt, dragCaptions, dragOf, dragVideo, type Hit, hitAt, interactive, type VideoGuide, videoMoves } from "../../usecases/preview-interact";
import { setCaptionPosition } from "../../usecases/set-caption-position";
import { setCropOffset } from "../../usecases/set-crop-offset";
import { useSpeakerHidden } from "../hooks/use-broll-report";
import styles from "../styles/preview.module.css";
import { holdStill, togglePlaying } from "./use-play";

/** A finger that moves less than this is a tap (P484). */
const TAP_PX = 8;
/** Longer than this it was held, and is no tap. */
const TAP_MS = 400;

interface Finger { id: number; x: number; y: number; since: number; at: { x: number; y: number; height: number }; hit: Promise<Hit | null>; moved: boolean }
type Drag = { kind: "captions"; fromY: number; guide: CaptionGuide } | { kind: "video"; fromX: number; guide: VideoGuide };

const pct = (part: number): string => `${String(part * 100)}%`;

/** A mark over the video, placed by custom properties: the page allows no inline style. */
function Mark({ className, vars, testId }: { className: string | undefined; vars: Record<string, string>; testId?: string }) {
  const element = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => {
    for (const [name, value] of Object.entries(vars)) element.current?.style.setProperty(name, value);
  });
  return <span ref={element} className={className} aria-hidden="true" data-testid={testId} />;
}

/** The point as parts of the layer, which covers the video, and the layer's height on the screen. */
function where(e: PointerEvent): { x: number; y: number; height: number } {
  const box = e.currentTarget.getBoundingClientRect();
  return { x: (e.clientX - box.left) / box.width, y: (e.clientY - box.top) / box.height, height: box.height };
}

/** Whether a drag that begins at `y` of a playing video has something to move: only then does it stop the video. */
function worthStopping(y: number): boolean {
  const { centre, height } = captionGuide(useClipStore.getState().edit.caption_position);
  return videoMoves() || Math.abs(y - centre) <= height / 2;
}

export function PhonePreviewTouch() {
  const [drag, setDrag] = useState<Drag | null>(null);
  const finger = useRef<Finger | null>(null);
  /** The last place of the finger, for a drag that had to wait for the video to stand still. */
  const last = useRef({ x: 0, y: 0, height: 1 });
  /** The last tap was on a word. */
  const opened = useRef(false);
  // Under a B-roll there is no picture of the speaker to drag.
  const hidden = useSpeakerHidden();
  const status = usePreviewStore((s) => s.status);

  const drop = (): void => { finger.current = null; setDrag(null); };
  // An export takes the video: a drag under way is dropped, nothing is stored.
  useEffect(() => { if (status === "locked" || status === "detached") drop(); }, [status]);

  const follow = (now: Drag, to: { x: number; y: number; height: number }): Drag | null => {
    if (now.kind === "captions") return { ...now, guide: dragCaptions(now.fromY, to.y, to.height) };
    const guide = dragVideo(now.fromX, to.x);
    return guide === null ? null : { ...now, guide };
  };

  /** The finger has moved: finds out what it holds, and lets that follow. */
  const begin = async (mine: Finger): Promise<void> => {
    if (usePreviewStore.getState().status === "playing") {
      if (!worthStopping(mine.at.y)) return;
      await holdStill();
      mine.hit = hitAt(mine.at.x, mine.at.y);
    }
    // The worker was drawing a picture and could not say: asked once more.
    const hit = await mine.hit ?? await hitAt(mine.at.x, mine.at.y);
    if (finger.current !== mine || hit === null || !interactive()) return;
    const what = dragOf(hit);
    if (what === "captions") {
      setDrag(follow({ kind: "captions", fromY: mine.at.y, guide: dragCaptions(mine.at.y, mine.at.y, mine.at.height) }, last.current));
    } else if (what === "video" && !hidden) {
      const guide = dragVideo(mine.at.x, last.current.x);
      if (guide !== null) setDrag({ kind: "video", fromX: mine.at.x, guide });
    }
  };

  const down = (e: PointerEvent): void => {
    opened.current = false;
    if (!e.isPrimary) {
      // A second finger: neither a tap nor a drag.
      drop();
      return;
    }
    // Beside an open word a tap only leaves the word, as it was.
    if (e.button !== 0 || useUiStore.getState().editingWord !== null) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const at = where(e);
    last.current = at;
    finger.current = { id: e.pointerId, x: e.clientX, y: e.clientY, since: performance.now(), at, hit: hitAt(at.x, at.y), moved: false };
  };

  const move = (e: PointerEvent): void => {
    const mine = finger.current;
    if (mine?.id !== e.pointerId) return;
    const to = where(e);
    last.current = to;
    if (drag !== null) {
      setDrag(follow(drag, to));
    } else if (!mine.moved && Math.hypot(e.clientX - mine.x, e.clientY - mine.y) >= TAP_PX) {
      mine.moved = true;
      void begin(mine);
    }
  };

  const up = (e: PointerEvent): void => {
    const mine = finger.current;
    if (mine?.id !== e.pointerId) return;
    const ended = drag === null ? null : follow(drag, where(e));
    drop();
    if (ended?.kind === "captions") {
      void setCaptionPosition(ended.guide.placement);
    } else if (ended?.kind === "video") {
      void setCropOffset(ended.guide.offset);
    } else if (!mine.moved && performance.now() - mine.since < TAP_MS) {
      void mine.hit.then((hit) => {
        opened.current = hit?.kind === "word";
        return opened.current ? clickAt(mine.at.x, mine.at.y) : togglePlaying();
      });
    }
  };

  return (
    <>
      <div
        className={styles.pointerLayer}
        aria-hidden="true"
        data-testid="preview-touch"
        data-drag={drag?.kind}
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={up}
        onPointerCancel={drop}
        // The mouse event a browser makes out of a tap would take the focus from the word that the tap has just opened.
        onMouseDown={(e) => { if (opened.current) e.preventDefault(); }}
      />
      {drag?.kind === "captions" ? (
        <>
          <Mark className={styles.blockGhost} vars={{ "--top": pct(drag.guide.centre - drag.guide.height / 2), "--height": pct(drag.guide.height) }} testId="caption-ghost" />
          {drag.guide.snap === null ? null : <Mark className={styles.snapGuide} vars={{ "--top": pct(drag.guide.centre) }} testId="snap-guide" />}
        </>
      ) : null}
      {drag?.kind === "video" ? (
        <>
          <span className={styles.frameOutline} aria-hidden="true" data-testid="frame-outline" />
          <span className={styles.cropMap} aria-hidden="true"><Mark className={styles.cropWindow} vars={{ "--left": pct(drag.guide.left), "--width": pct(drag.guide.width) }} /></span>
        </>
      ) : null}
    </>
  );
}
