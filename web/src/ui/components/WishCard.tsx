// V6.9 (v6.9implementation §1.4, §6.4 "The wait", §8.1, §12; D-923, D-924): the card on which a person says what
// they want from a long video. It shows while the video is read, transcribed or downloaded, and on the waiting
// screen. Way 1, "Best moments", is chosen already: untouched, the job goes on by itself with today's request.
// Way 2 is a wish, filled by controls or in one typed line that is read on the device (`readWish`); what was
// read shows as labels. Any click or key inside the card makes the draft touched, and then nothing starts and
// nothing is sent until "Make shorts". Every word is `copy/control.ts`'. Loaded by `lazy()` only.

import { useId, useMemo, useRef, useState, useSyncExternalStore } from "react";

import { meterCopy, wishCard } from "../../copy/control";
import { messages } from "../../copy/messages";
import { WISH_LIMITS, type WishLength } from "../../gen/domain";
import { useAuthStore } from "../../state/auth-store";
import { useLinkStore } from "../../state/link-store";
import { meterHolds, useMeterStore } from "../../state/meter-store";
import { usePlanStore } from "../../state/plan-store";
import { useSourceStore } from "../../state/source-store";
import { askWish, editWish, newDraft, shownWish, touchWish, useWishStore, WISH_COUNT_MAX, WISH_COUNT_MIN, WISH_COUNT_START, type WishDraft } from "../../state/wish-store";
import { makeShortsFrom } from "../../usecases/continue-source";
import { reasonNotToAsk } from "../../usecases/request-plan";
import { ASK_SUMMARY, type BeforeLine, holdsBack, PICK_MYSELF, readClock, shownLabels, typeLine, type WishLabel, wishRest } from "../../usecases/wish-text";
import { MeterLine } from "./MeterLine";
import { phoneState } from "../../state/phone-store"; // App (P504, D-1049)
import { Button } from "../primitives/Button";
import control from "../styles/control.module.css";

/** Where the card stands. A link that downloads has no source yet: its draft waits in memory. */
export type WishCardProps = { place: "reading" | "transcribing" | "downloading" | "waiting" };

/** What a source that has no entry shows: nothing is written until a click or a key. */
const FIRST = newDraft();
const COUNTS = Array.from({ length: WISH_COUNT_MAX - WISH_COUNT_MIN + 1 }, (_, index) => WISH_COUNT_MIN + index);
const LENGTHS = ["any", "under_30", "from_30_to_60", "from_60_to_90", "about"] as const;
type LengthChoice = (typeof LENGTHS)[number];
/** "Exact" starts here. */
const EXACT_START_S = 45;
/** What a label taken away puts back. */
const BACK = { count: { count: WISH_COUNT_START }, length: { length: null }, part: { part: null }, summary: { kind: "moments" } } as const;

const clock = (ms: number): string => messages.preview.clock(ms);
const isChoice = (value: string): value is LengthChoice => (LENGTHS as readonly string[]).includes(value);
const exact = (seconds: number): number => Math.min(WISH_LIMITS.WISH_ABOUT_MAX_S, Math.max(WISH_LIMITS.WISH_ABOUT_MIN_S, Math.round(seconds)));

function lengthOf(choice: LengthChoice, seconds: number): WishLength | null {
  if (choice === "any") return null;
  return choice === "about" ? { kind: "about", seconds: exact(seconds) } : { kind: choice };
}

function labelText(label: WishLabel): string {
  const words = wishCard.labels;
  switch (label.key) {
    case "count":
      return label.capped ? words.capped(label.count) : words.count(label.count);
    case "length":
      if (label.under !== null) return words.under(label.under);
      return label.length.kind === "about" ? words.about(label.length.seconds) : wishCard.lengths[label.length.kind];
    case "part":
      return words.part(clock(label.fromMs), clock(label.toMs));
    case "summary":
      return words.summary;
  }
}

/** The video's length where the card stands: the source's, or the part of a link's video that is downloaded. */
function useDurationMs(place: WishCardProps["place"]): number {
  const info = useSourceStore((state) => state.info);
  const details = useLinkStore((state) => state.details);
  if (place === "downloading") {
    return details === null ? 0 : Math.min(details.durationMs, details.limitMs);
  }
  return info?.duration ?? 0;
}

/** `first` (P444, the "Ask for more" card): the line to type in stands first, named by that card's title, with its own example. */
type TellProps = { sourceId: string | null; draft: WishDraft; durationMs: number; tooShort: boolean; first?: { labelledBy: string; example: string } };

/** Way 2's controls: From, To, How many, How long, About, and the line to type in with its labels. */
export function Tell({ sourceId, draft, durationMs, tooShort, first }: TellProps) {
  const id = useId();
  const part = draft.part;
  // While a box is typed in it shows the typing as it is; when it is left, what the draft holds.
  const [times, setTimes] = useState<{ from: string; to: string } | null>(null);
  const [seconds, setSeconds] = useState<string | null>(null);
  const about = draft.length?.kind === "about" ? draft.length.seconds : null;
  const labels = useMemo(() => shownLabels(draft, durationMs), [draft, durationMs]);

  const fromText = times?.from ?? (part === null || part.fromMs === 0 ? "" : clock(part.fromMs));
  const toText = times?.to ?? (part === null || (durationMs > 0 && part.toMs >= durationMs) ? "" : clock(part.toMs));
  const secondsText = seconds ?? (about === null ? "" : String(about));

  /** An empty box is the video's start or its end; both empty is the whole video. What cannot be read changes nothing. */
  const typeTimes = (from: string, to: string): void => {
    const fromMs = from.trim() === "" ? 0 : readClock(from);
    const toMs = to.trim() === "" ? (durationMs > 0 ? durationMs : null) : readClock(to);
    setTimes({ from, to });
    if (from.trim() === "" && to.trim() === "") {
      editWish(sourceId, { part: null });
    } else if (fromMs !== null && toMs !== null) {
      editWish(sourceId, { part: { fromMs, toMs } });
    }
  };
  /** What the controls held before the line filled them: a word half typed, or taken out, gives them back. */
  const before = useRef<BeforeLine>({});
  const typeInLine = (typed: string): void => {
    const read = typeLine(draft, typed, durationMs, before.current);
    before.current = read.before;
    editWish(sourceId, read.patch);
  };
  const choice: LengthChoice = draft.length === null ? "any" : draft.length.kind;
  // P448 (D-936): a summary is one short of 45 to 90 s, so "How many" and "How long" are not asked.
  const summary = ASK_SUMMARY && draft.kind === "summary";
  /** Unticked, the line is no longer read for "summary", as when its label is taken away. */
  const chooseSummary = (chosen: boolean): void => {
    const unread = draft.unread.filter((key) => key !== "summary");
    editWish(sourceId, chosen ? { kind: "summary", unread } : { kind: "moments", unread: [...unread, "summary"] });
  };
  const line = (
    <div className={`${control.field} ${control.wide}`}>
      {first === undefined ? (
        <label className={control.label} htmlFor={`${id}-line`}>
          {wishCard.line}
        </label>
      ) : null}
      <input
        id={`${id}-line`}
        className={control.input}
        type="text"
        autoComplete="off"
        maxLength={WISH_LIMITS.WISH_TEXT_MAX_CHARS}
        placeholder={first?.example ?? wishCard.lineExample}
        aria-labelledby={first?.labelledBy}
        value={draft.text}
        onChange={(event) => typeInLine(event.target.value)}
        data-testid="wish-line"
      />
    </div>
  );

  return (
    <div className={control.controls} data-testid="wish-tell">
      {first === undefined ? null : line}
      <div className={control.field}>
        <label className={control.label} htmlFor={`${id}-from`}>
          {wishCard.from}
        </label>
        <input
          id={`${id}-from`}
          className={control.input}
          type="text"
          inputMode="numeric"
          {...(phoneState().phone && { inputMode: "text" as const })} // App (P504): a phone's number keys have no ":"
          autoComplete="off"
          placeholder={clock(0)}
          value={fromText}
          aria-invalid={tooShort}
          aria-describedby={tooShort ? `${id}-part` : undefined}
          onChange={(event) => typeTimes(event.target.value, toText)}
          onBlur={() => setTimes(null)}
          data-testid="wish-from"
        />
      </div>
      <div className={control.field}>
        <label className={control.label} htmlFor={`${id}-to`}>
          {wishCard.to}
        </label>
        <input
          id={`${id}-to`}
          className={control.input}
          type="text"
          inputMode="numeric"
          {...(phoneState().phone && { inputMode: "text" as const })} // App (P504): a phone's number keys have no ":"
          autoComplete="off"
          placeholder={durationMs > 0 ? clock(durationMs) : undefined}
          value={toText}
          aria-invalid={tooShort}
          aria-describedby={tooShort ? `${id}-part` : undefined}
          onChange={(event) => typeTimes(fromText, event.target.value)}
          onBlur={() => setTimes(null)}
          data-testid="wish-to"
        />
      </div>
      {ASK_SUMMARY ? (
        <label className={`${control.way} ${control.wide}`} data-testid="wish-summary">
          <input type="checkbox" checked={summary} onChange={(event) => chooseSummary(event.target.checked)} />
          <span>
            <span className={control.wayName}>{wishCard.summary.name}</span>
            <span className={control.wayDetail}> · {wishCard.summary.detail}</span>
          </span>
        </label>
      ) : null}
      <div className={control.field} hidden={summary}>
        <label className={control.label} htmlFor={`${id}-count`}>
          {wishCard.count}
        </label>
        <select
          id={`${id}-count`}
          className={control.input}
          value={draft.count}
          onChange={(event) => editWish(sourceId, { count: Number(event.target.value) })}
          data-testid="wish-count"
        >
          {COUNTS.map((count) => (
            <option key={count} value={count}>
              {count}
            </option>
          ))}
        </select>
      </div>
      <div className={control.field} hidden={summary}>
        <label className={control.label} htmlFor={`${id}-length`}>
          {wishCard.length}
        </label>
        <div className={control.fieldRow}>
          <select
            id={`${id}-length`}
            className={`${control.input} ${control.grow}`}
            value={choice}
            onChange={(event) => {
              if (isChoice(event.target.value)) {
                setSeconds(null);
                editWish(sourceId, { length: lengthOf(event.target.value, about ?? EXACT_START_S) });
              }
            }}
            data-testid="wish-length"
          >
            {LENGTHS.map((length) => (
              <option key={length} value={length}>
                {wishCard.lengths[length]}
              </option>
            ))}
          </select>
          {about === null ? null : (
            <input
              className={`${control.input} ${control.seconds}`}
              type="number"
              inputMode="numeric"
              min={WISH_LIMITS.WISH_ABOUT_MIN_S}
              max={WISH_LIMITS.WISH_ABOUT_MAX_S}
              step={1}
              aria-label={wishCard.exactSeconds}
              value={secondsText}
              onChange={(event) => {
                setSeconds(event.target.value);
                if (event.target.value.trim() !== "" && Number.isFinite(Number(event.target.value))) {
                  editWish(sourceId, { length: lengthOf("about", Number(event.target.value)) });
                }
              }}
              onBlur={() => setSeconds(null)}
              data-testid="wish-seconds"
            />
          )}
        </div>
      </div>
      <div className={`${control.field} ${control.wide}`}>
        <label className={control.label} htmlFor={`${id}-topic`}>
          {wishCard.topic}
        </label>
        <input
          id={`${id}-topic`}
          className={control.input}
          type="text"
          autoComplete="off"
          maxLength={WISH_LIMITS.WISH_TOPIC_MAX_CHARS}
          value={draft.topic}
          onChange={(event) => editWish(sourceId, { topic: event.target.value.slice(0, WISH_LIMITS.WISH_TOPIC_MAX_CHARS) })}
          data-testid="wish-topic"
        />
      </div>
      {first === undefined ? line : null}
      {labels.length === 0 ? null : (
        <ul className={`${control.labels} ${control.wide}`} aria-label={wishCard.labels.heading} data-testid="wish-labels">
          {labels.map((label) => (
            <li key={label.key} className={control.chip} data-key={label.key}>
              {labelText(label)}
              <button
                type="button"
                className={control.chipRemove}
                aria-label={wishCard.labels.remove(labelText(label))}
                onClick={() => editWish(sourceId, { unread: [...draft.unread, label.key], ...BACK[label.key] })}
                data-testid={`wish-label-remove-${label.key}`}
              >
                {wishCard.labels.cross}
              </button>
            </li>
          ))}
        </ul>
      )}
      {tooShort ? (
        <p id={`${id}-part`} className={`${control.problem} ${control.wide}`} role="alert" data-testid="wish-part-short">
          {wishCard.partTooShort}
        </p>
      ) : null}
      <p className={`${control.line} ${control.wide}`} data-testid="wish-may-miss">
        {wishCard.mayMiss}
      </p>
    </div>
  );
}

function onNetwork(change: () => void): () => void {
  window.addEventListener("online", change);
  window.addEventListener("offline", change);
  return () => {
    window.removeEventListener("online", change);
    window.removeEventListener("offline", change);
  };
}

/**
 * P440 (§6.4): why the AI cannot be asked now (its switch in Settings, nobody signed in, offline), as the request
 * itself will read it; `undefined` when it can. The card does not offer what cannot work.
 */
export function useNoAsk(): ReturnType<typeof reasonNotToAsk> {
  const switchOn = usePlanStore((state) => state.switchOn);
  // Read so that the card is drawn again when either changes; `reasonNotToAsk` reads them itself.
  useAuthStore((state) => state.status);
  useSyncExternalStore(onNetwork, () => navigator.onLine);
  return reasonNotToAsk(switchOn);
}

export function WishCard({ place }: WishCardProps) {
  const current = useSourceStore((state) => state.sourceId);
  const sourceId = place === "downloading" ? null : current;
  const saved = useWishStore((state) => shownWish(state, sourceId));
  const draft = saved?.draft ?? FIRST;
  const asked = saved?.asked === true;
  const durationMs = useDurationMs(place);
  const heading = useId();
  const ways = useId();
  const held = holdsBack(draft, durationMs);
  const noAsk = useNoAsk();
  // P442 (D-935, AB-17): the month's numbers, when the meter is on and they were read (`MeterLine` reads them).
  // With no request left, or at the money stop, way 2 cannot work either; way 1 still gives the rules' list.
  const usage = useMeterStore((state) => state.usage);
  const held2 = noAsk !== undefined || meterHolds(usage);
  const counted = usage !== null && !meterHolds(usage) && noAsk === undefined;
  const about = draft.way === "tell" && (draft.topic.trim() !== "" || wishRest(draft, durationMs).trim() !== "");
  // Any click or key inside the card (D-923). It is heard as the event comes up from the control, in the same turn
  // of React as the control's own change. Heard on the way down (a capture handler, or a listener of the page's
  // own), the card would be drawn again in the middle of a click, and a radio button so drawn does not change.
  const touch = (): void => touchWish(sourceId);

  // While the video is still worked on the press only saves, and the job goes on when the transcript is ready.
  // On the waiting screen the job has ended, so it is started as today's button starts it.
  const make = (): void => {
    askWish(sourceId);
    if (place === "waiting") {
      void makeShortsFrom();
    }
  };
  const way = (name: WishDraft["way"], title: string, detail: string | null, off = false) => (
    <label className={control.way} data-testid={`wish-way-${name}`}>
      <input type="radio" name={ways} checked={draft.way === name} disabled={off} onChange={() => editWish(sourceId, { way: name })} />
      <span>
        <span className={control.wayName}>{title}</span>
        {detail === null ? null : <span className={control.wayDetail}> · {detail}</span>}
      </span>
    </label>
  );
  const best = wishCard.ways.best;

  return (
    <section
      className={control.card}
      aria-labelledby={heading}
      data-testid="wish-card"
      data-place={place}
      data-way={draft.way}
      onClick={touch}
      onKeyDown={touch}
    >
      <h3 id={heading} className={control.title}>
        {wishCard.title}
      </h3>
      <div className={control.ways} role="radiogroup" aria-labelledby={heading}>
        {way("best", best.name, draft.touched ? best.detail(WISH_COUNT_START) : `${best.detail(WISH_COUNT_START)} · ${best.auto}`)}
        {way("tell", wishCard.ways.tell.name, null, held2)}
        {noAsk === undefined ? null : (
          <p className={control.line} data-testid="wish-no-ask" data-why={noAsk}>
            {wishCard.cannotAsk[noAsk]}
          </p>
        )}
        {PICK_MYSELF ? way("pick", wishCard.ways.pick.name, wishCard.ways.pick.detail) : null}
      </div>
      {draft.way === "tell" ? <Tell sourceId={sourceId} draft={draft} durationMs={durationMs} tooShort={held === "part"} /> : null}
      {counted && about ? (
        <p className={control.line} data-testid="wish-topic-used">
          {meterCopy.topicUsed}
        </p>
      ) : null}
      {counted && ASK_SUMMARY && draft.way === "tell" && draft.kind === "summary" ? (
        <p className={control.line} data-testid="wish-summary-used">
          {meterCopy.summaryUsed}
        </p>
      ) : null}
      {place === "waiting" ? (
        <p className={control.line} role="status" data-testid="wish-waiting">
          {wishCard.waiting}
        </p>
      ) : null}
      <div className={control.actions}>
        <Button
          variant="primary"
          disabled={held !== null || (asked && place !== "waiting") || (draft.way === "tell" && held2)}
          onClick={make}
          data-testid="wish-make"
        >
          {draft.way === "pick" ? wishCard.pick : wishCard.make}
        </Button>
        {draft.way === "pick" ? <span className={control.line}>{wishCard.pickHint}</span> : null}
        {counted && draft.way !== "pick" ? (
          <span className={control.line} data-testid="wish-uses">
            {meterCopy.uses}
          </span>
        ) : null}
        <MeterLine />
      </div>
    </section>
  );
}
