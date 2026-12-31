// App (docs/app §7, §8.4, D-1088): the five tabs on the sheet's edge, an icon over its word, the chosen one in a pill. A tap
// on the chosen one is told too: it brings a low sheet up.

import { type KeyboardEvent, useRef } from "react";

import { FEATURES } from "../../config/features";
import { messages } from "../../copy/messages";
import type { Tab } from "../../state/ui-store";
import styles from "./editor.module.css";
import { TabIcon } from "./phone-icons";

export const TAB_PANEL_ID = "phone-tab-panel";

const TABS: readonly { id: Tab; label: string }[] = [
  { id: "captions", label: messages.panel.captions },
  { id: "style", label: messages.panel.style },
  { id: "visuals", label: messages.panel.visuals },
  { id: "framing", label: messages.panel.framing },
  ...(FEATURES.cuts ? [{ id: "cuts" as const, label: messages.cuts.title }] : []),
];

export function PhoneTabs({ selected, onSelect }: { selected: Tab; onSelect: (tab: Tab) => void }) {
  const list = useRef<HTMLDivElement>(null);
  const onKeyDown = (event: KeyboardEvent): void => {
    const way = event.key === "ArrowRight" ? 1 : event.key === "ArrowLeft" ? -1 : 0;
    if (way !== 0) {
      event.preventDefault();
      const all = [...(list.current?.querySelectorAll<HTMLButtonElement>('[role="tab"]') ?? [])];
      const at = all.findIndex((one) => one === document.activeElement);
      all[(at + way + all.length) % all.length]?.focus();
    }
  };
  return (
    <div ref={list} role="tablist" aria-label={messages.panel.label} className={styles.tabs} onKeyDown={onKeyDown}>
      {TABS.map(({ id, label }) => (
        <button
          key={id}
          type="button"
          role="tab"
          id={`phone-tab-${id}`}
          className={styles.tab}
          aria-selected={id === selected}
          aria-controls={TAB_PANEL_ID}
          tabIndex={id === selected ? 0 : -1}
          onClick={() => { onSelect(id); }}
        >
          <span className={styles.tabPill}><TabIcon name={id} chosen={id === selected} /></span>
          {label}
        </button>
      ))}
    </div>
  );
}
