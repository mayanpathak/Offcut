// V6.9 (v6.9implementation §12 "The list of shorts", §6.4 "Later batches", D-927, D-929, D-938, D-939; P441,
// P444): the block above the list of shorts with `shorts_control` on. It says honestly what the last request
// brought (`noteLines`, worded here from `copy/control.ts`), and holds the list's buttons. The note is the wish
// entry's, so it comes back after a reload. A ready list with no short is this block and "Start over": a page to
// go on from, not a dead end. **"Ask for more shorts"** opens the card: the line to type in first, the first
// card's controls under it, the counter. **"Best moments without AI"** is a later batch made by the rules. Both
// are held back, with one line of why, while a later batch could meet another job at a worker (D-938). While a
// batch runs the block says where it stands, and that it waits while the queue ends the short in hand.
// **P445 (D-929):** new shorts that wait for the original video ask for it here ("Choose the video"); another
// file is refused in words; shown again after a reload, rows a batch left waiting ask for the file by themselves.
// "Pick a short yourself" opens the picker (P446, `TranscriptPicker.tsx`, by `lazy()`; alive since P447 set
// `PICK_MYSELF`); it stays while its own batch waits for the door, so a refusal is shown where the pick was made. Loaded by `lazy()` only.

import { lazy, Suspense, useEffect, useId, useRef, useState } from "react";

import { listNote, meterCopy, moreCard, pickerCopy, wishCard } from "../../copy/control";
import { messages } from "../../copy/messages";
import { useClipStore } from "../../state/clip-store";
import { meterHolds, type MeterState } from "../../state/meter-store";
import { moreRuns, useMoreStore } from "../../state/more-store";
import { useShortsStore } from "../../state/shorts-store";
import { useSourceStore } from "../../state/source-store";
import { newDraft, shownWish, useWishStore } from "../../state/wish-store";
import { askMore, cancelMore, giveFile, moreBlock, restoreMore, retryMore, rulesMore } from "../../usecases/ask-more";
import { type NoteLine, noteLines } from "../../usecases/ask-note";
import { cutAsk, unmarkAsking } from "../../usecases/cut-ask";
import { ASK_SUMMARY, holdsBack, PICK_MYSELF, wishRest } from "../../usecases/wish-text";
import { Button } from "../primitives/Button";
import { Spinner } from "../primitives/Spinner";
import control from "../styles/control.module.css";
import { MeterLine, useMeter } from "./MeterLine";
import { Tell, useNoAsk } from "./WishCard";

/** P446: the picker, fetched when "Pick a short yourself" is pressed. */
const TranscriptPicker = lazy(() => import("./TranscriptPicker").then((file) => ({ default: file.TranscriptPicker })));

/** P447 (D-932): the `why` line of a short picked by hand, for `ShortCard.tsx` (by `lazy()`, so the words stay the control's). */
export function PickedWhy() {
  return (
    <p className={control.pickedWhy} data-testid="short-picked">
      {pickerCopy.onCard}
    </p>
  );
}

/** What a source with no entry shows in the card: nothing is written until a click or a key. */
const FIRST = newDraft();

/** What the note's words need of the meter; without it nothing is said of what was used. */
type Meter = Pick<MeterState, "on" | "usage" | "unused">;
const NO_METER: Meter = { on: null, usage: null, unused: null };

/**
 * One line's words. P442 (D-930): "This request was used." ends a "none" line only while the meter is on;
 * "Nothing was used." ends "The AI could not be reached." only when the count was read and did not move; at
 * the money stop the limit's line says that the AI is paused.
 */
export function noteText(line: NoteLine, meter: Meter = NO_METER): string {
  switch (line.key) {
    case "fewer":
      return listNote.fewer(line.asked, line.got, line.topic);
    case "none":
      return meter.on === true ? `${listNote.none(line.topic)} ${listNote.used}` : listNote.none(line.topic);
    case "left_length":
      return listNote.leftLength(line.count);
    case "left_have":
      return listNote.leftHave(line.count);
    case "picking":
      return listNote.picking;
    case "have":
      return listNote.have;
    case "unreachable":
      return meter.unused === true ? `${listNote.unreachable} ${meterCopy.nothingUsed}` : listNote.unreachable;
    case "too_large":
      return listNote.tooLarge;
    case "limit":
      return meter.usage?.stopped === true ? meterCopy.stopped : listNote.limit(meter.usage?.requests.limit ?? null);
    case "off":
    case "signed_out":
    case "offline":
      return wishCard.cannotAsk[line.key];
  }
}

/** DC-64 (D-929): with the control on, in place of "Your original video file is no longer needed." */
export function KeepFileNote() {
  return <>{moreCard.keepFile}</>;
}

export function MoreCard() {
  const sourceId = useSourceStore((state) => state.sourceId);
  const status = useSourceStore((state) => state.status);
  const durationMs = useSourceStore((state) => state.info?.duration ?? 0);
  const saved = useWishStore((state) => shownWish(state, sourceId));
  const note = saved?.note ?? null;
  const draft = saved?.draft ?? FIRST;
  // D-939: "Best moments without AI" is offered only while the list holds no short the rules chose (a pick is the person's).
  const rulesChose = useShortsStore((state) => state.rows.some((row) => !row.deleted && row.spec.source.kind === "rules" && row.picked !== true));
  const open = useShortsStore((state) => state.open);
  const opening = useShortsStore((state) => state.opening === true);
  const exporting = useShortsStore((state) => state.exporting);
  const clip = useClipStore((state) => state.status);
  const phase = useMoreStore((state) => state.phase);
  const waits = useMoreStore((state) => state.waits);
  // P447: "No shorts yet. Pick one…" is said only while the list has none: a pick leaves the note as it was.
  const hasShort = useShortsStore((state) => state.rows.some((row) => !row.deleted));
  const lines = note === null || (note.why === "picking" && hasShort) ? [] : noteLines(note);
  // P442: the note's words on what was used need the meter; it is read when the list is first shown, and again
  // when the sign-in changes (after a reload the list is drawn before the session is back).
  const meter = useMeter();
  const noAsk = useNoAsk();
  const heading = useId();
  const [form, setForm] = useState(false);
  // V6.10 (P557, D-1108): a reload cut a request off: the form is open with the wish as it was, and one sentence says so.
  const [cut, setCut] = useState(false);
  const [picking, setPicking] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [different, setDifferent] = useState(false);
  const picker = useRef<HTMLInputElement>(null);
  const { buttons } = listNote;

  // P445 (§6.4): shown after a reload in the middle of a later batch: its rows that are still queued ask for the file.
  useEffect(() => {
    void restoreMore();
  }, [sourceId, status]);
  useEffect(() => {
    if (sourceId !== null && (status === "preparing_shorts" || status === "shorts_ready") && cutAsk(sourceId)) {
      setForm(true);
      setCut(true);
    }
  }, [sourceId, status]);
  const settleCut = (): void => {
    setCut(false);
    unmarkAsking();
  };

  // D-938: what holds a later batch back now, and the one line of why. A batch of this card says where it stands instead.
  const runs = moreRuns(phase);
  const block = moreBlock({ status, open, opening, exporting, clip, phase });
  const stopped = meterHolds(meter.usage);
  const cannotAsk = noAsk !== undefined || stopped;
  const held = holdsBack(draft, durationMs);
  const counted = meter.usage !== null && !cannotAsk;
  const about = draft.topic.trim() !== "" || wishRest(draft, durationMs).trim() !== "";
  let why: string | null = null;
  if (block !== null && !runs) {
    why = moreCard.blocked[block];
  } else if (noAsk !== undefined) {
    why = wishCard.cannotAsk[noAsk];
  } else if (stopped && note?.why !== "limit" && meter.usage !== null) {
    why = meter.usage.stopped ? meterCopy.stopped : meterCopy.limit(meter.usage.requests.limit);
  }

  const cancel = (): void => {
    setDifferent(false);
    setCancelling(true);
    void cancelMore().finally(() => {
      setCancelling(false);
    });
  };
  const cancelButton = (
    <Button variant="secondary" disabled={cancelling} onClick={cancel} data-testid="more-cancel">
      {messages.cancel.button}
    </Button>
  );

  return (
    <div className={control.more} data-testid="more-card" data-phase={phase.kind}>
      {note === null || lines.length === 0 ? null : (
        <div className={control.note} role="status" aria-label={listNote.heading} data-testid="list-note" data-why={note.why}>
          {lines.map((line) => (
            <p key={line.key} className={control.line} data-key={line.key}>
              {noteText(line, meter)}
            </p>
          ))}
        </div>
      )}
      {phase.kind === "asking" || phase.kind === "copying" ? (
        <div className={control.actions}>
          <p className={control.line} role="status" data-testid="more-status" data-waits={waits}>
            <Spinner /> {waits ? moreCard.waits : phase.kind === "asking" ? messages.long.stage.directing : messages.long.stage.copying}
          </p>
          {cancelButton}
        </div>
      ) : null}
      {phase.kind === "need_file" ? (
        <div className={control.actions}>
          <p className={control.line} role="status" data-testid="more-file">
            {moreCard.fileAgain}
          </p>
          {different ? (
            <p className={control.problem} role="alert" data-testid="more-file-different">
              {moreCard.differentFile}
            </p>
          ) : null}
          <input
            ref={picker}
            type="file"
            accept="video/*"
            hidden
            aria-label={moreCard.chooseVideo}
            onChange={(event) => {
              const file = event.target.files?.[0];
              event.target.value = "";
              if (file !== undefined) {
                void giveFile(file).then((taken) => {
                  setDifferent(taken === "different");
                });
              }
            }}
            data-testid="more-file-input"
          />
          <Button variant="primary" disabled={block !== null && block !== "making"} onClick={() => picker.current?.click()} data-testid="more-file-choose">
            {moreCard.chooseVideo}
          </Button>
          {cancelButton}
        </div>
      ) : null}
      {phase.kind === "failed" ? (
        <div className={control.actions}>
          <p className={control.problem} role="alert" data-testid="more-failed" data-why={phase.why}>
            {moreCard.failed[phase.why]}
          </p>
          <Button variant="secondary" disabled={block !== null && block !== "making"} onClick={() => void retryMore()} data-testid="more-retry">
            {moreCard.tryAgain}
          </Button>
          {cancelButton}
        </div>
      ) : null}
      {form && !runs && cut ? (
        <p className={control.line} role="status" data-testid="more-cut">
          {counted ? `${moreCard.cut} ${moreCard.cutOnce}` : moreCard.cut}
        </p>
      ) : null}
      {form && !runs ? (
        <section className={control.card} aria-labelledby={heading} data-testid="more-form">
          <h3 id={heading} className={control.title}>
            {moreCard.title}
          </h3>
          <Tell sourceId={sourceId} draft={draft} durationMs={durationMs} tooShort={held === "part"} first={{ labelledBy: heading, example: moreCard.lineExample }} />
          {counted && about ? (
            <p className={control.line} data-testid="more-topic-used">
              {meterCopy.topicUsed}
            </p>
          ) : null}
          {counted && ASK_SUMMARY && draft.kind === "summary" ? (
            <p className={control.line} data-testid="more-summary-used">
              {meterCopy.summaryUsed}
            </p>
          ) : null}
          <div className={control.actions}>
            <Button
              variant="primary"
              disabled={held !== null || block !== null || cannotAsk}
              onClick={() => {
                setForm(false);
                settleCut();
                void askMore(draft);
              }}
              data-testid="more-make"
            >
              {wishCard.make}
            </Button>
            <Button
              variant="secondary"
              onClick={() => {
                setForm(false);
                settleCut();
              }}
              data-testid="more-close"
            >
              {messages.cancel.button}
            </Button>
            {counted ? (
              <span className={control.line} data-testid="more-uses">
                {meterCopy.uses}
              </span>
            ) : null}
            <MeterLine />
          </div>
        </section>
      ) : null}
      {picking ? (
        <Suspense fallback={null}>
          <TranscriptPicker
            held={block !== null}
            onClose={() => {
              setPicking(false);
            }}
          />
        </Suspense>
      ) : null}
      <div className={control.actions}>
        <Button
          variant="secondary"
          disabled={block !== null || cannotAsk || form}
          onClick={() => {
            setPicking(false);
            setForm(true);
          }}
          data-testid="more-ask"
        >
          {buttons.askMore}
        </Button>
        <Button
          variant="secondary"
          disabled={!PICK_MYSELF || block !== null || picking}
          onClick={() => {
            setForm(false);
            settleCut();
            setPicking(true);
          }}
          data-testid="more-pick"
        >
          {buttons.pick}
        </Button>
        {rulesChose ? null : (
          <Button variant="secondary" disabled={block !== null} onClick={() => void rulesMore()} data-testid="more-rules">
            {buttons.rules}
          </Button>
        )}
      </div>
      {why === null ? null : (
        <p className={control.line} data-testid="more-why">
          {why}
        </p>
      )}
    </div>
  );
}
