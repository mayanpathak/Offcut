// V6.9 P446 (v6.9implementation §8.4, §12 "The picker", D-931, D-933, AB-5, AB-24): a short picked by hand. The
// person finds a place by a word or a phrase, by a click on the first and the last word, or by two typed times,
// and sees its length before anything is made. Everything here is arithmetic on the transcript the page holds:
// no worker, no request. **How it is drawn:** rows are sentences, as text, with their times; a click on a
// sentence opens its words; **one click handler serves the whole list**; rows off screen are skipped by the
// browser (`content-visibility`, `picker.module.css`); no list library. **Keyboard:** the list is one stop of
// Tab; Up and Down move by sentence, Left and Right by word; Enter marks the first and the last word; Tab leaves.
// The search box holds its own state, so typing in it does not draw the transcript again.
// **P447:** "Make this short" hands the pick to `pickShort` (a later batch; no request leaves the device). A
// refusal of the door is shown here, in §12's words; a title with a number nobody said in the pick is refused
// before the button. Once the row is stored the picker closes and the list's block says where the batch stands.
// Loaded by `lazy()` only.

import { type KeyboardEvent, memo, type MouseEvent, useEffect, useId, useMemo, useRef, useState } from "react";

import { pickerCopy } from "../../copy/control";
import { messages } from "../../copy/messages";
import type { Transcript, Word } from "../../gen/domain";
import { useSourceStore } from "../../state/source-store";
import {
  clockText,
  findWords,
  type Marks,
  markWord,
  PICK_LIMITS,
  pickLength,
  pickRefusal,
  searchable,
  sentenceOf,
  shownSeconds,
  titleNumberSaid,
  wordAt,
} from "../../usecases/find-words";
import { type PickRefused, pickShort } from "../../usecases/pick-short";
import { readClock } from "../../usecases/wish-text";
import { Button } from "../primitives/Button";
import control from "../styles/control.module.css";
import css from "../styles/picker.module.css";
import { phoneState } from "../../state/phone-store"; // App (P506, D-1049)

/** One sentence as the list draws it: its words (half-open), its text, its time. */
type Row = { start: number; end: number; text: string; clock: string };

/** Where the keyboard stands: a sentence, or one of its words. */
type Cursor = { s: number; w: number | null };

/** The words around a found place that its line shows. */
const AROUND = 4;

function rowsOf(transcript: Transcript): Row[] {
  return transcript.sentences.map((sentence) => {
    const texts: string[] = [];
    for (let index: number = sentence.words.start; index < sentence.words.end; index += 1) {
      const word = transcript.words[index];
      if (word !== undefined) texts.push(word.text);
    }
    return { start: sentence.words.start, end: sentence.words.end, text: texts.join(" "), clock: clockText(sentence.start_ms) };
  });
}

const joined = (words: readonly Word[], from: number, to: number): string =>
  words
    .slice(Math.max(0, from), Math.max(0, to))
    .map((word) => word.text)
    .join(" ");

/** The number in an element's attribute, from the click's target up to the list. */
function numberAt(target: EventTarget, attribute: string): number | undefined {
  const holder = target instanceof Element ? target.closest(`[${attribute}]`) : null;
  const value = holder?.getAttribute(attribute);
  return value === null || value === undefined ? undefined : Number.parseInt(value, 10);
}

type RowProps = {
  base: string;
  index: number;
  row: Row;
  words: readonly Word[];
  open: boolean;
  /** The sentence is inside a whole pick. */
  inside: boolean;
  /** The marked words (both inside); -1 where there is none. Only an open row is given them. */
  first: number;
  last: number;
  /** -1: the keyboard is elsewhere; -2: on this sentence; else on this word. */
  cursor: number;
};

/** One sentence: its time, and its text or, open, its words. It has no handler of its own. */
const SentenceRow = memo(function SentenceRow({ base, index, row, words, open, inside, first, last, cursor }: RowProps) {
  const marked = (word: number): boolean => (first >= 0 && last >= 0 ? word >= first && word <= last : word === first || word === last);
  return (
    <li
      id={`${base}-s${String(index)}`}
      role="treeitem"
      aria-expanded={open}
      aria-selected={inside}
      className={[css.row, inside ? css.inside : "", cursor === -2 ? css.cursor : ""].join(" ")}
      data-s={index}
    >
      <span className={css.clock}>{row.clock}</span>
      {open ? (
        <span role="group" className={css.words}>
          {words.slice(row.start, row.end).map((word, offset) => {
            const at = row.start + offset;
            return (
              <span
                key={at}
                id={`${base}-w${String(at)}`}
                role="treeitem"
                aria-selected={marked(at)}
                className={[css.word, marked(at) ? css.marked : "", cursor === at ? css.cursor : ""].join(" ")}
                data-w={at}
              >
                {word.text}
              </span>
            );
          })}
        </span>
      ) : (
        <span className={css.text}>{row.text}</span>
      )}
    </li>
  );
});

/** The search: its own state, so a keystroke draws this box and its places, never the transcript. */
function Search({ words, onGo }: { words: readonly Word[]; onGo: (word: number) => void }) {
  const [query, setQuery] = useState("");
  const places = useMemo(() => findWords(words, query), [words, query]);
  const went = (event: MouseEvent<HTMLUListElement>): void => {
    const word = numberAt(event.target, "data-first");
    if (word !== undefined) onGo(word);
  };
  return (
    <>
      <label className={control.field}>
        <span className={control.label}>{pickerCopy.search}</span>
        <input
          type="search"
          className={control.input}
          value={query}
          autoComplete="off"
          onChange={(event) => {
            setQuery(event.target.value);
          }}
          data-testid="picker-search"
        />
      </label>
      {searchable(query) ? (
        <p className={control.line} role="status" data-testid="picker-count">
          {places.length >= PICK_LIMITS.FIND_MAX_PLACES ? pickerCopy.firstPlaces(places.length) : pickerCopy.places(places.length)}
        </p>
      ) : null}
      {places.length > 0 ? (
        <ul className={css.places} onClick={went} data-testid="picker-places">
          {places.map((place) => (
            <li key={place.first}>
              <button type="button" className={css.place} data-first={place.first}>
                {clockText(words[place.first]?.start_ms ?? 0)} {joined(words, place.first - AROUND, place.first)}{" "}
                <mark className={css.hit}>{joined(words, place.first, place.last + 1)}</mark> {joined(words, place.last + 1, place.last + 1 + AROUND)}
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </>
  );
}

type PickerProps = { transcript: Transcript; durationMs: number; held: boolean; onClose: () => void };

function Picker({ transcript, durationMs, held, onClose }: PickerProps) {
  const base = useId();
  const heading = useId();
  const words = transcript.words;
  const rows = useMemo(() => rowsOf(transcript), [transcript]);
  const starts = useMemo(() => rows.map((row) => row.start), [rows]);
  const [marks, setMarks] = useState<Marks>({ first: null, last: null });
  const [cursor, setCursor] = useState<Cursor>({ s: 0, w: null });
  const [fromText, setFromText] = useState("");
  const [toText, setToText] = useState("");
  const [outside, setOutside] = useState(false);
  const [title, setTitle] = useState("");
  /** P447: the pick is with the door; and what the door said of the last one, if it refused. */
  const [busy, setBusy] = useState(false);
  const [door, setDoor] = useState<PickRefused>();
  const moved = useRef(false);

  const active = cursor.w === null ? `${base}-s${String(cursor.s)}` : `${base}-w${String(cursor.w)}`;
  useEffect(() => {
    // Not when the picker opens: only once the person moved.
    if (moved.current) document.getElementById(active)?.scrollIntoView({ block: "nearest" });
  }, [active]);

  const go = (next: Cursor): void => {
    moved.current = true;
    setCursor(next);
  };
  const goWord = (word: number): void => {
    go({ s: sentenceOf(starts, word), w: word });
  };
  /** A click or Enter on a word: the marks, the two times as text, the keyboard's place. */
  const mark = (word: number): void => {
    const next = markWord(marks, word);
    setMarks(next);
    setOutside(false);
    setDoor(undefined);
    const first = next.first === null ? undefined : words[next.first];
    const last = next.last === null ? undefined : words[next.last];
    setFromText(first === undefined ? "" : clockText(first.start_ms));
    setToText(last === undefined ? "" : clockText(last.end_ms));
    goWord(word);
  };
  /** A typed time, once it reads as one: snapped to the nearest word edge. The other edge stays if it still fits. */
  const typed = (edge: "from" | "to", text: string): void => {
    (edge === "from" ? setFromText : setToText)(text);
    const ms = text.includes(":") ? readClock(text) : null;
    if (ms === null) return;
    setDoor(undefined);
    const word = wordAt(words, ms, edge, durationMs);
    if (word === undefined) {
      setOutside(true);
      setMarks(edge === "from" ? { first: null, last: marks.last } : { first: marks.first, last: null });
      return;
    }
    setOutside(false);
    if (edge === "from") {
      const keeps = marks.last !== null && marks.last >= word;
      setMarks({ first: word, last: keeps ? marks.last : null });
      if (!keeps) setToText("");
    } else {
      const keeps = marks.first !== null && marks.first <= word;
      setMarks({ first: keeps ? marks.first : null, last: word });
      if (!keeps) setFromText("");
    }
    goWord(word);
  };

  const clicked = (event: MouseEvent<HTMLUListElement>): void => {
    const word = numberAt(event.target, "data-w");
    if (word !== undefined) {
      mark(word);
      return;
    }
    const sentence = numberAt(event.target, "data-s");
    const row = sentence === undefined ? undefined : rows[sentence];
    if (sentence !== undefined && row !== undefined && row.end > row.start) {
      go({ s: sentence, w: row.start });
    }
  };
  const keyed = (event: KeyboardEvent<HTMLUListElement>): void => {
    const row = rows[cursor.s];
    if (row === undefined) return;
    if (event.key === "ArrowDown") {
      go({ s: Math.min(rows.length - 1, cursor.s + 1), w: null });
    } else if (event.key === "ArrowUp") {
      go({ s: Math.max(0, cursor.s - 1), w: null });
    } else if (event.key === "ArrowRight") {
      if (row.end > row.start || cursor.w !== null) goWord(cursor.w === null ? row.start : Math.min(words.length - 1, cursor.w + 1));
    } else if (event.key === "ArrowLeft") {
      if (cursor.w !== null) goWord(Math.max(0, cursor.w - 1));
    } else if (event.key === "Enter" || event.key === " ") {
      // On a sentence: its first word starts a pick, its last word ends one.
      if (cursor.w !== null) mark(cursor.w);
      else if (row.end > row.start) mark(marks.first !== null && marks.last === null ? row.end - 1 : row.start);
    } else {
      return;
    }
    event.preventDefault();
  };

  const whole = marks.first !== null && marks.last !== null;
  const length = marks.first !== null && marks.last !== null ? pickLength(words, marks.first, marks.last) : 0;
  const refused = outside ? "outside" : marks.first !== null && marks.last !== null ? (pickRefusal(words, marks.first, marks.last) ?? door) : undefined;
  const numberSaid = marks.first === null || marks.last === null || titleNumberSaid(words, marks.first, marks.last, title);
  const make = (): void => {
    if (marks.first === null || marks.last === null) return;
    setBusy(true);
    setDoor(undefined);
    void pickShort({ first: marks.first, last: marks.last }, title).then((said) => {
      setBusy(false);
      if (said === "made") onClose();
      else if (said !== "held") setDoor(said);
    });
  };
  const firstRow = marks.first === null ? -1 : sentenceOf(starts, marks.first);
  const lastRow = marks.last === null ? -1 : sentenceOf(starts, marks.last);

  return (
    <section className={control.card} aria-labelledby={heading} data-testid="picker">
      <h3 id={heading} className={control.title}>
        {pickerCopy.title}
      </h3>
      <p className={control.line}>{pickerCopy.help}</p>
      <Search words={words} onGo={goWord} />
      <div className={css.times}>
        <label className={control.field}>
          <span className={control.label}>{pickerCopy.from}</span>
          <input
            className={`${control.input} ${css.time}`}
            inputMode="numeric"
            {...(phoneState().phone && { inputMode: "text" as const })} // App (P506): a phone's number keys have no ":"
            autoComplete="off"
            placeholder={pickerCopy.timeExample}
            value={fromText}
            onChange={(event) => {
              typed("from", event.target.value);
            }}
            data-testid="picker-from"
          />
        </label>
        <label className={control.field}>
          <span className={control.label}>{pickerCopy.to}</span>
          <input
            className={`${control.input} ${css.time}`}
            inputMode="numeric"
            {...(phoneState().phone && { inputMode: "text" as const })} // App (P506): a phone's number keys have no ":"
            autoComplete="off"
            placeholder={pickerCopy.timeExample}
            value={toText}
            onChange={(event) => {
              typed("to", event.target.value);
            }}
            data-testid="picker-to"
          />
        </label>
        <p className={css.length} role="status" data-testid="picker-length">
          {whole ? pickerCopy.seconds(shownSeconds(length)) : ""}
        </p>
      </div>
      {refused === undefined ? null : (
        <p className={control.problem} role="alert" data-testid="picker-refused" data-why={refused}>
          {pickerCopy.refused[refused]}
        </p>
      )}
      <ul
        className={css.list}
        role="tree"
        aria-label={pickerCopy.transcript}
        aria-multiselectable="true"
        aria-activedescendant={active}
        tabIndex={0}
        onClick={clicked}
        onKeyDown={keyed}
        data-testid="picker-list"
      >
        {rows.map((row, index) => {
          const open = index === firstRow || index === lastRow || (cursor.w !== null && cursor.s === index);
          return (
            <SentenceRow
              key={row.start}
              base={base}
              index={index}
              row={row}
              words={words}
              open={open}
              inside={whole && index >= firstRow && index <= lastRow}
              first={open ? (marks.first ?? -1) : -1}
              last={open ? (marks.last ?? -1) : -1}
              cursor={cursor.s !== index ? -1 : (cursor.w ?? -2)}
            />
          );
        })}
      </ul>
      <label className={control.field}>
        <span className={control.label}>{pickerCopy.titleBox}</span>
        <input
          className={control.input}
          value={title}
          maxLength={PICK_LIMITS.TITLE_MAX_CHARS}
          autoComplete="off"
          onChange={(event) => {
            setTitle(event.target.value);
          }}
          data-testid="picker-title"
        />
      </label>
      {numberSaid ? null : (
        <p className={control.problem} role="alert" data-testid="picker-title-number">
          {pickerCopy.titleNumber}
        </p>
      )}
      <div className={control.actions}>
        <Button variant="primary" busy={busy} disabled={!whole || refused !== undefined || !numberSaid || held || busy} onClick={make} data-testid="picker-make">
          {pickerCopy.make}
        </Button>
        <Button variant="secondary" onClick={onClose} data-testid="picker-close">
          {messages.cancel.button}
        </Button>
      </div>
    </section>
  );
}

/**
 * The picker of the source the page holds. Without a transcript there is nothing to pick from. `held`: a later
 * batch cannot start now (D-938; the list's block says why), so "Make this short" waits.
 */
export function TranscriptPicker({ held, onClose }: { held: boolean; onClose: () => void }) {
  const transcript = useSourceStore((state) => state.transcript);
  const durationMs = useSourceStore((state) => state.info?.duration ?? 0);
  return transcript === null ? null : <Picker transcript={transcript} durationMs={durationMs} held={held} onClose={onClose} />;
}
