// App (docs/app §9.3, D-1088; P485): the Style tab on a phone: today's two panels. The styles stand in one row that is
// pushed sideways, so the chosen one can be out of sight: the row brings it to its middle when the tab opens, and when
// another is chosen, by a tap or by Undo.

import { useEffect, useRef } from "react";

import { FEATURES } from "../../config/features";
import { useClipStore } from "../../state/clip-store";
import { EnhancePanel } from "../components/EnhancePanel";
import { StylePanel } from "../components/StylePanel";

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

  return (
    <div ref={root}>
      <StylePanel />
      {FEATURES.motion ? <EnhancePanel /> : null}
    </div>
  );
}
