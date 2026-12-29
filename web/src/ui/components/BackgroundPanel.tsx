// V6.11 (P584, v6.11implementation D-1189, D-1206, §10.1): the section "Background" of the Style tab: the wall, the
// still picture of the person in front of it, and three sliders that move them. Loaded by `lazy()`, only with
// `new_background` on. What runs is `still-background.ts`'; it ends when this section goes.

import { useEffect, useId, useRef } from "react";

import { backgroundFailed, backgroundNotes, backgroundPanel as copy, backgroundRun } from "../../copy/background";
import { FEATURES } from "../../config/features";
import { messages } from "../../copy/messages";
import type { ClipInfo } from "../../gen/domain";
import { type ApplyEnd, type Cutter, type Panel, panelOf, type Place, type StillStep, useBackgroundStore } from "../../state/background-store";
import { effectiveNow, forBake } from "../../state/blockers";
import { useBrollStore } from "../../state/broll-store";
import { useClipStore } from "../../state/clip-store";
import { useEntitlementStore } from "../../state/entitlement-store";
import { useExportStore } from "../../state/export-store";
import { usePreviewStore } from "../../state/preview-store";
import { useShortsStore } from "../../state/shorts-store";
import { useSourceStore } from "../../state/source-store";
import { applyBackground, deleteCut, drawingMs, lookAtRoom, minutesOf, spareCut } from "../../usecases/apply-background";
import { closeStill, isSamePlace, movesAside, moveStill, placeWith, showStill, type Sliders, slidersOf, type Times, timesOf, toolMegabytes, refuseEarly, chooseCutter } from "../../usecases/still-background";
import { freshClaims } from "../../usecases/drawn-media";
import { Button } from "../primitives/Button";
import { Slider } from "../primitives/Slider";
import styles from "../styles/background.module.css";
import { BackgroundDone } from "./BackgroundDone";
import { BackgroundNotes, refusalWords } from "./BackgroundNotes";
import { BackgroundWalls } from "./BackgroundWalls";
import { EmptyRoom } from "./EmptyRoom";
import { TitleBehind } from "./TitleBehind";

function stepWords(step: StillStep): string {
  if (step === "reading") {
    return copy.gettingReady;
  }
  return step === "cutting" ? copy.cutting : copy.loadingTool(step.percent);
}

/** Why there is no picture; nothing for one that the person ended. */
function problemWords(problem: NonNullable<Panel["problem"]>): string | null {
  switch (problem) {
    case "cancelled":
      return null;
    case "wall":
      return copy.refused.unreadable;
    case "no_gpu":
      return backgroundNotes.noGraphics;
    case "weights":
      return backgroundFailed.tool;
    case "gpu_lost":
      return backgroundFailed.gpuLost;
    case "too_slow":
      return backgroundNotes.tooSlowAtOnce;
    case "no_room":
      return backgroundFailed.noSpace;
    case "decode":
    case "encode":
    case "failed":
      return backgroundFailed.failed;
  }
}

/** How the last "Apply" ended; nothing for a cancel: the short is as it was. "done" is said by `BackgroundDone`. */
function endWords(end: ApplyEnd, needsMb: number | undefined): string | null {
  switch (end) {
    case "done":
      return null;
    case "busy":
      return copy.busy;
    case "record_gone":
      return backgroundFailed.removed;
    case "held_elsewhere":
      return backgroundFailed.otherTab;
    case "no_space":
      return backgroundFailed.noSpace;
    case "no_room":
      return needsMb === undefined ? backgroundFailed.noSpace : backgroundNotes.noRoom(needsMb);
    case "cancelled":
    case "wall":
    case "no_gpu":
    case "weights":
    case "gpu_lost":
    case "too_slow":
    case "decode":
    case "encode":
    case "failed":
      return problemWords(end);
  }
}

/** What a new background waits for just now, in its words. */
function useWaitsFor(): string | null {
  useClipStore((state) => state.status);
  useExportStore((state) => state.status);
  useShortsStore((state) => state.exporting?.phase);
  useSourceStore((state) => state.status);
  useBrollStore((state) => state.waiting);
  const waits = forBake();
  return waits === null ? null : backgroundNotes.waitFor[waits];
}

/** The two ways to cut a person out, each with its time (D-1181 to D-1183). One that is too slow here cannot be chosen. */
function Cutters({ cutter, times, disabled }: { cutter: Cutter; times: Times; disabled: boolean }) {
  const name = useId();
  const way = (one: Cutter, words: string) => (
    <label className={styles.way} data-testid={`background-cutter-${one}`}>
      <input
        type="radio"
        name={name}
        checked={cutter === one}
        disabled={disabled || times[one].isTooSlow}
        onChange={() => {
          chooseCutter(one);
        }}
      />
      <span>
        {words}
        {times[one].isTooSlow && times[one].ms !== undefined ? <span className={styles.wayNot}>{copy.cutter.tooSlow(minutesOf(times[one].ms))}</span> : null}
      </span>
    </label>
  );
  const { best, fast } = times;
  return (
    <div className={styles.ways} role="radiogroup" aria-label={copy.cutter.name} data-testid="background-cutters">
      {way("best", best.ms === undefined ? copy.cutter.bestUntimed : copy.cutter.best(minutesOf(best.ms)))}
      {way("fast", fast.ms === undefined ? copy.cutter.fasterUntimed : copy.cutter.faster(minutesOf(fast.ms)))}
    </div>
  );
}

/** "Apply": with a still of what it will make, never without one. */
function Apply({ reason, disabled }: { reason: string | undefined; disabled: boolean }) {
  const waits = useWaitsFor();
  const why = reason ?? waits ?? undefined;
  return (
    <Button
      variant="primary"
      disabled={disabled || why !== undefined}
      {...(why === undefined ? {} : { disabledReason: why })}
      onClick={() => {
        void applyBackground();
      }}
      data-testid="background-apply"
    >
      {copy.apply}
    </Button>
  );
}

/** The page where Creator is bought. */
const PLANS_PATH = "/account";

/** On Free, in the place of "Apply": what it is part of, and the way there (D-1177). Whoever comes back with Creator finds "Apply". */
function OnFree() {
  useEffect(() => {
    const again = (): void => {
      if (document.visibilityState === "visible") {
        void freshClaims();
      }
    };
    document.addEventListener("visibilitychange", again);
    return () => {
      document.removeEventListener("visibilitychange", again);
    };
  }, []);
  return (
    <>
      <p className={styles.hint} data-testid="background-on-free">
        {copy.onFree}
      </p>
      <Button
        size="sm"
        onClick={() => {
          window.open(PLANS_PATH, "_blank", "noopener");
        }}
        data-testid="background-plans"
      >
        {copy.plans}
      </Button>
    </>
  );
}

function Picture({ picture }: { picture: ImageBitmap }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const el = canvas.current;
    if (el !== null) {
      el.width = picture.width;
      el.height = picture.height;
      el.getContext("2d")?.drawImage(picture, 0, 0);
    }
  }, [picture]);
  return <canvas ref={canvas} role="img" aria-label={copy.stillName} className={styles.still} data-testid="background-still" />;
}

/** The value for a screen reader; on the page a slider shows none (D-1189). */
const percent = (value: number): string => `${String(value)}%`;

function PlaceSliders({ place, auto, video, disabled, reason }: { place: Place; auto: Place | undefined; video: ClipInfo; disabled: boolean; reason: string | undefined }) {
  const at = slidersOf(place, video);
  const slider = (key: keyof Sliders, label: string, still = false) => (
    <div className={styles.slider}>
      <span className={styles.name} aria-hidden="true">
        {label}
      </span>
      <Slider
        label={label}
        labelHidden
        min={0}
        max={100}
        step={1}
        value={at[key]}
        format={percent}
        disabled={disabled || still}
        {...(reason === undefined ? {} : { disabledReason: reason })}
        onInput={(value) => {
          moveStill(placeWith(place, video, { [key]: value }));
        }}
        // Each value was sent while the thumb moved.
        onCommit={() => undefined}
        data-testid={`background-${key}`}
      />
    </div>
  );
  return (
    <div className={styles.sliders}>
      {slider("size", copy.sliders.size)}
      {slider("side", copy.sliders.side, !movesAside(place, video))}
      {slider("bottom", copy.sliders.bottom)}
      <p className={styles.hint}>{copy.sliders.bottomHint}</p>
      <button
        type="button"
        className={styles.textButton}
        disabled={disabled || auto === undefined || isSamePlace(auto, place)}
        onClick={() => {
          if (auto !== undefined) {
            moveStill(auto);
          }
        }}
        data-testid="background-automatic"
      >
        {copy.sliders.automatic}
      </button>
    </div>
  );
}

export function BackgroundPanel() {
  const clipId = useClipStore((state) => state.clipId);
  const video = useClipStore((state) => state.clipInfo);
  const isDropped = useClipStore((state) => state.short !== true);
  const locked = usePreviewStore((state) => state.status === "locked");
  const held = useBackgroundStore((state) => state.panel);
  const paces = useBackgroundStore((state) => state.paces);
  // Asked again whenever the token or what was used of it changes.
  useEntitlementStore((state) => state.claims);
  const isFree = effectiveNow()?.plan !== "creator";

  // Another tab of the panel, another page: the job ends, the last still stays.
  useEffect(() => closeStill, []);
  // What the record names: a cut that is kept is said (D-1209).
  useEffect(() => {
    if (clipId !== undefined) {
      void lookAtRoom(clipId);
      void refuseEarly(clipId);
    }
  }, [clipId]);

  if (clipId === undefined || video === undefined) {
    return null;
  }
  const { wall, cutter, place, auto, still, step, saving, problem, saveProblem, room, applied, needsMb, unfinished, refused } = panelOf(clipId, { panel: held });
  const spare = spareCut(room);
  const ended = applied === undefined ? null : endWords(applied, needsMb);
  const runs = step !== undefined || saving !== undefined;
  const times = timesOf({ ...(still === undefined ? {} : { still }), room }, video, paces);
  const isTooSlow = times.best.isTooSlow && times.fast.isTooSlow;
  // The picture there is was cut by the other one: nothing of the chosen one is loaded until it is asked for.
  const isOther = still !== undefined && problem === undefined && still.cutter !== cutter;
  const said = problem === undefined ? null : problemWords(problem);
  const why = locked ? messages.editor.availableAfterExport : wall === null ? copy.sliders.wallGone : undefined;
  const showMe = (
    <>
      {(still === undefined || isOther) && step === undefined && room?.cuts?.[cutter] === undefined ? <p className={styles.hint}>{copy.toolFirst(toolMegabytes(cutter))}</p> : null}
      <Button
        disabled={why !== undefined || runs}
        {...(why === undefined ? {} : { disabledReason: why })}
        onClick={() => {
          if (wall !== null) {
            if (isTooSlow) {
              // Timed anew: the computer may have been busy.
              closeStill();
            }
            void showStill(wall, cutter);
          }
        }}
        data-testid="background-show"
      >
        {copy.show}
      </Button>
    </>
  );
  const head = (
    <div className={styles.head}>
      <h2 className={styles.title}>{copy.title}</h2>
      {isFree ? <span className={styles.plan}>{copy.plan}</span> : null}
    </div>
  );
  // Nothing is offered here: no wall, no picture, no "Apply" (D-1190, D-1191).
  if (refused !== undefined) {
    return (
      <section className={styles.panel} aria-label={copy.title} data-testid="background-panel">
        {head}
        <p className={styles.hint}>{copy.line}</p>
        <p className={styles.problem} role="status" data-testid="background-refused">
          {refusalWords(refused)}
        </p>
      </section>
    );
  }
  return (
    <section className={styles.panel} aria-label={copy.title} data-testid="background-panel">
      {head}
      <p className={styles.hint}>{copy.line}</p>
      <BackgroundWalls wall={wall} disabled={locked} />
      {wall === null ? <p className={styles.hint}>{copy.sliders.wallGone}</p> : null}
      <EmptyRoom disabled={locked || runs} step={saving === undefined ? null : stepWords(saving)} problem={saveProblem === undefined ? null : problemWords(saveProblem)} />
      {still === undefined ? null : (
        <>
          <Picture picture={still.picture} />
          <p className={styles.hint}>{copy.stillNote}</p>
          <BackgroundNotes facts={still.facts} />
        </>
      )}
      <div role="status">
        {step === undefined ? null : <p className={styles.hint}>{stepWords(step)}</p>}
        {said === null ? null : <p className={styles.problem}>{said}</p>}
      </div>
      {still !== undefined && problem === undefined ? null : showMe}
      {still === undefined || place === undefined ? null : <PlaceSliders place={place} auto={auto} video={video} disabled={why !== undefined || saving !== undefined} reason={why} />}
      {still === undefined ? null : isTooSlow ? (
        <>
          <p className={styles.problem} data-testid="background-too-slow">
            {backgroundNotes.tooSlow(minutesOf(Math.min(times.best.ms ?? Infinity, times.fast.ms ?? Infinity)))}
          </p>
          {showMe}
        </>
      ) : (
        <Cutters cutter={cutter} times={times} disabled={why !== undefined || runs} />
      )}
      {isOther && !isTooSlow ? showMe : null}
      {spare === undefined ? null : (
        <>
          {spare.cutter === cutter ? <p className={styles.hint}>{copy.cutKept.line(minutesOf(drawingMs(spare, paces)))}</p> : null}
          <button
            type="button"
            className={styles.textButton}
            disabled={locked || runs}
            onClick={() => {
              void deleteCut();
            }}
            data-testid="background-delete-cut"
          >
            {copy.cutKept.remove(Math.max(Math.round(spare.bytes / 1e6), 1))}
          </button>
        </>
      )}
      {/* D-1217: a video that was dropped in is gone after a reload, its background with it, as today with every edit. */}
      {isDropped && !isFree && still !== undefined && !isTooSlow ? (
        <p className={styles.hint} data-testid="background-dropped">
          {copy.dropped}
        </p>
      ) : null}
      {isFree ? <OnFree /> : <Apply reason={why} disabled={still === undefined || place === undefined || runs || problem !== undefined || isTooSlow} />}
      <BackgroundDone disabled={locked || runs} />
      {FEATURES.words_behind ? <TitleBehind place="background" /> : null}
      <div role="status">
        {unfinished === true ? <p className={styles.hint}>{backgroundRun.notFinished}</p> : null}
        {ended === null || locked || applied === "done" ? null : <p className={applied === "busy" ? styles.hint : styles.problem}>{ended}</p>}
      </div>
    </section>
  );
}
