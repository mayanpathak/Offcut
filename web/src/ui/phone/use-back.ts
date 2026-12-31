// App (docs/app §6.4, D-991, D-1034): Android's back. What is open (a sheet, the editor over Home) has one entry in the
// history while it is open; back takes the top one's entry away and closes it. Closed another way, its entry is taken
// back quietly. The address never changes, so the router is not told: it would draw the screen again.
//
// One list for the page, because going back is asynchronous: a sheet that opens while another's entry is still being
// taken away waits for it, and is not closed by it.

import { useEffect, useRef } from "react";

interface Open {
  back: () => void;
}

/** Where our own entries are counted in the entry's state, beside the router's own members. */
const MARK = "offcutBack";

let open: Open[] = [];
/** A step back of our own is on its way: its `popstate` closes nothing. */
let stepping = false;
let planned = false;

function state(): Record<string, unknown> {
  const now: unknown = window.history.state;
  return typeof now === "object" && now !== null ? (now as Record<string, unknown>) : {};
}

/** How many of our entries stand under the page at this moment. */
function depth(): number {
  const mark = state()[MARK];
  return typeof mark === "number" ? mark : 0;
}

/** The router's own number of an entry: ours keep it, another address has another. */
function place(): unknown {
  return state()["idx"];
}

/** The router's entry that ours stand on, and how many of ours the page stands on, both as last agreed. */
let known: unknown;
let stood = 0;
/** A step back that never arrives must not keep the page from listening. */
const LOST_MS = 600;
let lost = 0;

/** Makes the history hold as many of our entries as things are open. */
function agree(): void {
  planned = false;
  if (stepping) {
    return;
  }
  known = place();
  for (let have = depth(); have < open.length; have += 1) {
    window.history.pushState({ ...state(), [MARK]: have + 1 }, "");
  }
  if (depth() > open.length) {
    stepping = true;
    window.history.go(open.length - depth());
    lost = window.setTimeout(() => {
      stepping = false;
      window.history.replaceState({ ...state(), [MARK]: open.length }, "");
      agree();
    }, LOST_MS);
  }
  stood = open.length;
}

/** After the effects of this moment: React's strict mode opens, closes and opens again at once. */
function plan(): void {
  if (!planned) {
    planned = true;
    queueMicrotask(agree);
  }
}

function onPop(event: PopStateEvent): void {
  const ours = place() === known && (stepping || stood > 0);
  if (stepping) {
    stepping = false;
    window.clearTimeout(lost);
    if (ours) {
      event.stopImmediatePropagation();
    }
    agree();
    return;
  }
  if (!ours) {
    // Another address, or a step forward into an entry of ours: the router's matter first.
    plan();
    return;
  }
  event.stopImmediatePropagation();
  if (event.hasUAVisualTransition) {
    // The phone moved the screens itself, under the finger: ours do not slide a second time.
    document.documentElement.dataset["still"] = "";
    setTimeout(() => { delete document.documentElement.dataset["still"]; }, 100);
  }
  stood = Math.min(stood, depth());
  const closing = open.slice(depth()).reverse();
  closing.forEach((one) => { one.back(); });
  // Whoever asks a question first, and stays open, has its entry again.
  setTimeout(agree, 0);
}

let listening = false;

function listen(): void {
  if (!listening) {
    listening = true;
    // Before the router's own listener.
    window.addEventListener("popstate", onPop, true);
  }
}

/** A page that was loaded again may stand on an entry of the one before it: nothing is open, so it is taken away. */
export function tidyBack(): void {
  if (depth() > open.length) {
    listen();
    plan();
  }
}

/**
 * One history entry while `isOpen`. `onBack` runs when a person goes back; it closes the thing (`isOpen` false) or, to
 * ask first, leaves it open. It does not run when the thing was closed by a tap.
 */
export function useBack(isOpen: boolean, onBack: () => void): void {
  const latest = useRef(onBack);
  useEffect(() => {
    latest.current = onBack;
  });
  useEffect(() => {
    if (!isOpen) {
      return undefined;
    }
    listen();
    const one: Open = { back: () => { latest.current(); } };
    open = [...open, one];
    plan();
    return () => {
      open = open.filter((o) => o !== one);
      plan();
    };
  }, [isOpen]);
}
