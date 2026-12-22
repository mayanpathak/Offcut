// V6.8 (v6.8implementation §10, §12, D-863 to D-867; P403): the picker's
// "Stock" tab. The field starts with the word the person clicked on and what
// it stands with (QT2, `search-start.ts`); nothing is sent before Enter or
// "Search". Then at most twelve small pictures with their lengths, "From
// Pixabay" above them. Choosing one downloads that clip, with Cancel, and hands
// it on as an item of the person's box. The pictures are held in memory and
// released with the tab, which the picker keeps until it closes. Loaded only when the tab is opened, so only with `stock_broll`.

import { useEffect, useId, useRef, useState } from "react";

import { broll } from "../../copy/broll";
import type { WordIdx } from "../../gen/domain";
import type { AssetRefusal, BoxItem } from "../../state/broll-store";
import { startOf } from "../../usecases/search-start";
import { findStock, SEARCH_CHARS, searchWords, type StockClip, type StockFound, stockPicture, takeStock } from "../../usecases/stock";
import { Button } from "../primitives/Button";
import { Spinner } from "../primitives/Spinner";
import styles from "../styles/broll.module.css";
import { ItemPicture } from "./AssetBox";

const copy = broll.stock;

/** Refusals another clip does not meet (QT4): the box's own words for them. Of any other the clip is the cause. */
const NOT_THE_CLIP: readonly AssetRefusal[] = ["no_room", "box_full", "box_heavy", "failed"];

/** A result: its small picture, fetched when it is shown, and its length. */
function Result({ clip, nth, busy, onChoose }: { clip: StockClip; nth: number; busy: boolean; onChoose: () => void }) {
  const [thumb, setThumb] = useState<Blob>();
  useEffect(() => {
    const asking = new AbortController();
    void stockPicture(clip, asking.signal).then((blob) => {
      if (!asking.signal.aborted) {
        setThumb(blob);
      }
    });
    return () => {
      asking.abort();
    };
  }, [clip]);
  return (
    <li className={styles.item}>
      <button
        type="button"
        className={styles.choose}
        aria-label={copy.result(nth, clip.duration_ms)}
        aria-disabled={busy ? true : undefined}
        onClick={busy ? undefined : onChoose}
        data-testid="stock-result"
      >
        <ItemPicture item={{ thumb, picture: false, duration: clip.duration_ms }} />
      </button>
    </li>
  );
}

export type StockTabProps = {
  /** What the field starts with where no word was clicked, or none near it says anything (QT2). */
  words: string;
  clicked?: WordIdx;
  onChoose: (item: BoxItem) => void;
  /** P407: an AI's suggestion, clicked by the person: the field starts with it, and it is searched at once. */
  suggested?: string;
};

export function StockTab({ words, onChoose, suggested, clicked }: StockTabProps) {
  const [text, setText] = useState(() => {
    const start = clicked === undefined ? "" : searchWords(startOf(clicked));
    return searchWords(suggested ?? (start === "" ? words : start));
  });
  const [searching, setSearching] = useState(false);
  const [found, setFound] = useState<Exclude<StockFound, { cancelled: true }> & { words: string }>();
  /** How much of the chosen clip has come, in percent; `undefined` while none is coming. */
  const [share, setShare] = useState<number>();
  const [problem, setProblem] = useState<string>();
  /** What is under way: a search, or the one clip. The next one, Cancel and the picker's end stop it. */
  const work = useRef(new AbortController());
  const id = useId();

  useEffect(
    () => () => {
      work.current.abort();
    },
    [],
  );
  const begin = (): AbortSignal => {
    work.current.abort();
    work.current = new AbortController();
    setProblem(undefined);
    return work.current.signal;
  };

  const search = async (): Promise<void> => {
    const asked = searchWords(text);
    if (asked === "" || share !== undefined) {
      return;
    }
    const signal = begin();
    setSearching(true);
    const answer = await findStock(asked, signal);
    if ("cancelled" in answer) {
      return;
    }
    setSearching(false);
    setFound({ ...answer, words: asked });
  };

  const take = async (clip: StockClip, label: string): Promise<void> => {
    const signal = begin();
    setSearching(false);
    setShare(0);
    const result = await takeStock(clip, label, signal, setShare);
    if (signal.aborted) {
      return;
    }
    setShare(undefined);
    if ("item" in result) {
      onChoose(result.item);
    } else if ("refused" in result) {
      setProblem(NOT_THE_CLIP.includes(result.refused) ? broll.box.refused[result.refused] : copy.unusable);
    } else if ("failed" in result) {
      setProblem(copy.failed[result.failed]);
    }
  };

  // P407: the click on the suggestion was the person's search; the tab opens with it made.
  useEffect(() => {
    if (suggested !== undefined) {
      void search();
    }
    // Once, as the tab opens: `search` is new at every draw.
  }, [suggested]);

  const clips = found !== undefined && "clips" in found ? found.clips : [];
  return (
    <section className={styles.stock} aria-label={copy.label} data-testid="stock-tab">
      <form
        autoComplete="off"
        onSubmit={(event) => {
          event.preventDefault();
          void search();
        }}
      >
        <label className={styles.hint} htmlFor={id}>
          {copy.label}
        </label>
        <div className={styles.search}>
          <input
            id={id}
            className={styles.searchWords}
            type="search"
            enterKeyHint="search"
            maxLength={SEARCH_CHARS}
            aria-describedby={`${id}-where`}
            value={text}
            onChange={(event) => setText(event.target.value)}
            data-testid="stock-words"
          />
          <Button variant="secondary" onClick={() => void search()} data-testid="stock-search">
            {copy.search}
          </Button>
        </div>
      </form>
      <div className={styles.work}>
        <div className={styles.line} role="status" data-testid="stock-line">
          {searching || share !== undefined ? (
            <>
              <Spinner size="sm" />
              <span>{searching ? copy.searching : copy.getting}</span>
              {share === undefined ? null : <span aria-hidden="true">{copy.percent(share)}</span>}
            </>
          ) : found !== undefined && clips.length === 0 ? (
            <span data-testid="stock-none">{"clips" in found ? copy.nothing : copy.unavailable}</span>
          ) : null}
        </div>
        {share === undefined ? null : (
          <Button
            size="sm"
            variant="secondary"
            onClick={() => {
              work.current.abort();
              setShare(undefined);
            }}
            data-testid="stock-cancel"
          >
            {copy.cancel}
          </Button>
        )}
      </div>
      {problem === undefined ? null : (
        <p className={styles.problem} role="alert" data-testid="stock-problem">
          {problem}
        </p>
      )}
      {clips.length === 0 ? null : (
        <>
          <p className={styles.hint} data-testid="stock-from">
            {broll.fromPixabay}
          </p>
          <ul className={styles.items} data-testid="stock-results">
            {clips.map((clip, i) => (
              <Result key={clip.id} clip={clip} nth={i + 1} busy={share !== undefined} onChoose={() => void take(clip, found?.words ?? "")} />
            ))}
          </ul>
        </>
      )}
      <p className={styles.hint} id={`${id}-where`}>
        {copy.where}
      </p>
    </section>
  );
}
