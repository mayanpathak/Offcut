// App (docs/app §6.4): what the phone's own parts take from the page's edges, in px: the cut-out above, the gesture bar
// below, and the keyboard. The page gets shorter when the keyboard comes (`PhoneRoot`'s viewport), so the keyboard's
// height is what the page has lost since it was last tall.

import { useSyncExternalStore } from "react";

export interface Insets {
  readonly top: number;
  readonly bottom: number;
  readonly keyboard: number;
}

/** Less than this is a browser's bar that came or went, not a keyboard. */
const KEYBOARD_FROM = 120;

let now: Insets = { top: 0, bottom: 0, keyboard: 0 };
let tall = { width: 0, height: 0 };

function px(name: string): number {
  return Number.parseFloat(getComputedStyle(document.documentElement).getPropertyValue(name)) || 0;
}

function read(): Insets {
  const height = window.visualViewport?.height ?? window.innerHeight;
  const width = window.innerWidth;
  // Turned, or a window of another size: the old height says nothing any more.
  tall = width === tall.width ? { width, height: Math.max(tall.height, height) } : { width, height };
  const lost = Math.round(tall.height - height);
  const next = { top: px("--ph-safe-top"), bottom: px("--ph-safe-bottom"), keyboard: lost >= KEYBOARD_FROM ? lost : 0 };
  // The same object while nothing changed, or React would draw for ever.
  if (next.top !== now.top || next.bottom !== now.bottom || next.keyboard !== now.keyboard) {
    now = next;
  }
  return now;
}

function listen(changed: () => void): () => void {
  window.addEventListener("resize", changed);
  window.visualViewport?.addEventListener("resize", changed);
  return () => {
    window.removeEventListener("resize", changed);
    window.visualViewport?.removeEventListener("resize", changed);
  };
}

export function useInsets(): Insets {
  return useSyncExternalStore(listen, read);
}
