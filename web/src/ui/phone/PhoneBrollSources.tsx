// App (docs/app D-1021, §9.4; P498): where a B-roll's clip comes from, on a phone: two large choices first. After one is
// chosen both stay in reach above it, so that one tap leads from Stock to My clips and back, and what was found stays
// found. An AI's suggestion comes with its search and begins on Stock. The box and the search are the website's own.

import { type ComponentType, Suspense, useEffect, useRef, useState } from "react";

import { phoneWords } from "../../copy/phone-words";
import type { WordIdx } from "../../gen/domain";
import type { BoxItem } from "../../state/broll-store";
import { AssetBox } from "../components/AssetBox";
import type { StockTabProps } from "../components/StockTab";
import { SegmentedControl } from "../primitives/SegmentedControl";
import { PictureIcon, SearchIcon } from "./phone-icons";
import styles from "./phone-broll.module.css";

export interface PhoneBrollSourcesProps {
  words: string;
  search: string | undefined;
  clicked: WordIdx | undefined;
  onChoose: (item: BoxItem) => void;
  Stock: ComponentType<StockTabProps>;
}

type From = "stock" | "own";
const copy = phoneWords.broll;
const CHOICES = [
  { from: "stock", title: copy.stock, hint: copy.stockHint, icon: <SearchIcon /> },
  { from: "own", title: copy.own, hint: copy.ownHint, icon: <PictureIcon /> },
] as const;

export function PhoneBrollSources({ words, search, clicked, onChoose, Stock }: PhoneBrollSourcesProps) {
  const [from, setFrom] = useState<From | null>(search === undefined ? null : "stock");
  // Opened once, it stays under the other: its results are there again without another search.
  const [searched, setSearched] = useState(search !== undefined);
  const chosen = useRef<HTMLDivElement>(null);
  const first = useRef(from);
  // The choice that had the focus is gone: to what it brought.
  useEffect(() => {
    if (from !== null && first.current === null) {
      first.current = from;
      chosen.current?.focus({ preventScroll: true });
    }
  }, [from]);
  const go = (to: From): void => {
    setFrom(to);
    setSearched(searched || to === "stock");
  };
  if (from === null) {
    return (
      <div className={styles.choices} role="group" aria-label={copy.choose}>
        {CHOICES.map((one) => (
          <button key={one.from} type="button" className={styles.choice} onClick={() => { go(one.from); }} data-testid={`broll-choice-${one.from}`}>
            <span className={styles.choiceIcon}>{one.icon}</span>
            <span className={styles.choiceWords}>
              <b>{one.title}</b>
              <span>{one.hint}</span>
            </span>
          </button>
        ))}
      </div>
    );
  }
  return (
    <div ref={chosen} tabIndex={-1} className={styles.chosen}>
      <SegmentedControl label={copy.choose} value={from} onChange={go} options={CHOICES.map((one) => ({ value: one.from, label: one.title }))} />
      {from === "own" ? <AssetBox onChoose={onChoose} /> : null}
      {searched ? (
        <div hidden={from !== "stock"}>
          <Suspense fallback={null}>
            <Stock words={words} onChoose={onChoose} {...(search !== undefined && { suggested: search })} {...(clicked !== undefined && { clicked })} />
          </Suspense>
        </div>
      ) : null}
    </div>
  );
}
