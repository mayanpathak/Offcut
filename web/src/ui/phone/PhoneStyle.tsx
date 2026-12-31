// App (docs/app §9.3, D-1088; P485, P486): the Style tab on a phone: today's two panels. The styles stand in one row that is
// pushed sideways, so the chosen one can be out of sight: the row brings it to its middle when the tab opens, and when
// another is chosen, by a tap or by Undo. The list of tracks opens on a surface from the video down, with a title and a
// way out: rules in `panel.module.css` place the panel's own list on it. Android's back closes it, as Escape does.

import { lazy, Suspense, useEffect, useRef, useState } from "react";

import { FEATURES } from "../../config/features";
import { phoneWords } from "../../copy/phone-words";
import { soundCopy } from "../../copy/sound";
import { useClipStore } from "../../state/clip-store";
import { EnhancePanel } from "../components/EnhancePanel";
import { StylePanel } from "../components/StylePanel";
import { IconButton } from "../primitives/IconButton";
import styles from "./editor.module.css";
import { late } from "./late";
import { CloseIcon } from "./phone-icons";
import { useBack } from "./use-back";

// Fetched with the editor, and asked for again if the network missed it (P531).
const loadBrand = late(() => import("./PhoneBrand"));
const PhoneBrand = FEATURES.brand_kit ? lazy(() => loadBrand().then((file) => ({ default: file.PhoneBrand }))) : null;

const LIST = '[data-testid="sound-list"]';

export function PhoneStyle() {
  const root = useRef<HTMLDivElement>(null);
  const style = useClipStore((s) => s.edit.style);
  const shown = useRef<string | null>(null);
  useEffect(() => {
    const row = root.current?.querySelector('[data-testid="style-cards"]');
    const card = row?.querySelector('[aria-pressed="true"]');
    if (row == null || card == null) return;
    const [r, c] = [row.getBoundingClientRect(), card.getBoundingClientRect()];
    const still = shown.current === null || window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    row.scrollTo({ left: row.scrollLeft + c.left + c.width / 2 - r.left - r.width / 2, behavior: still ? "instant" : "smooth" });
    shown.current = style;
  }, [style]);

  // Whether the list is open is the panel's own state: seen by its coming and going.
  const [list, setList] = useState(false);
  useEffect(() => {
    const el = root.current;
    if (el === null) return undefined;
    const seen = new MutationObserver(() => { setList(el.querySelector(LIST) !== null); });
    seen.observe(el, { childList: true, subtree: true });
    return () => { seen.disconnect(); };
  }, []);
  const close = (): void => {
    root.current?.querySelector(LIST)?.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true }));
  };
  useBack(list, close);

  const [brand, setBrand] = useState(false);

  return (
    <div ref={root} data-brand={brand ? "open" : undefined}>
      <StylePanel />
      {PhoneBrand === null ? null : <Suspense fallback={null}><PhoneBrand open={brand} onOpen={setBrand} /></Suspense>}
      {FEATURES.motion ? <EnhancePanel /> : null}
      {list ? (
        <div className={styles.music} data-testid="phone-music">
          <h3>{soundCopy.panel.music}</h3>
          <IconButton icon={<CloseIcon />} label={phoneWords.style.close} onClick={close} data-testid="music-close" />
        </div>
      ) : null}
    </div>
  );
}
