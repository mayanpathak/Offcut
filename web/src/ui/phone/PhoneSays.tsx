// App (docs/app §9.8): what the desktop's frame says without being asked, for the phone's screens: the one live region with
// the steps as they change and a finished export's outcome, the toasts, and the sign-in a toast opens. It stands beside the
// page, not in it (D-1097): an open sheet makes the page unreachable, and a message under it would be neither seen nor said.

import { useEffect, useRef } from "react";
import { createPortal } from "react-dom";

import { useAuthStore } from "../../state/auth-store";
import { useClipStore } from "../../state/clip-store";
import { useExportStore } from "../../state/export-store";
import { useUiStore } from "../../state/ui-store";
import { outcomeAnnouncement } from "../components/ChangeSummary";
import { usePlanFallbackToast } from "../components/ProcessingCard";
import { shownSteps, stepLabel } from "../components/processing-steps";
import { ToastHost } from "../components/ToastHost";
import type { StageView } from "../layout/Stage";
import styles from "./home.module.css";
import { PhoneSignIn } from "./PhoneSignIn";
import { useInsets } from "./use-insets";

/** What has its buttons at the bottom edge and marks itself so: a sheet, the word's surface, a screen's last lines and button. */
const AT_FOOT = "[data-foot]";
/** A sheet that has just been asked for, or the editor's that goes to another height, stands by then. */
const SETTLED_MS = 450;
/** A message with two lines, and its distance to the edge. */
const MESSAGE_PX = 88;

/** How far up a message must stand to leave what is at the bottom edge free, in px, on a page `height` tall without Android's own bar; never so far that it leaves the screen. */
export function liftOver(foot: { top: number; bottom: number } | undefined, height: number): number {
  return foot === undefined || foot.bottom < height - MESSAGE_PX || foot.top >= height ? 0 : Math.max(0, Math.min(height - foot.top, height - 2 * MESSAGE_PX));
}

function footNow(): { top: number; bottom: number } | undefined {
  const at = [...document.querySelectorAll<HTMLElement>(AT_FOOT)].filter((el) => el.closest("[inert], [data-leaving]") === null).at(-1);
  if (at === undefined) return undefined;
  // A sheet is measured where it will stand, not where it is on its way up.
  return at.role === "dialog" ? { top: at.offsetTop, bottom: window.innerHeight } : at.getBoundingClientRect();
}

/** Keeps the messages over what is at the bottom edge, while there are any. */
function useLift(view: StageView) {
  const box = useRef<HTMLDivElement>(null);
  const shown = useUiStore((s) => s.toasts.length > 0);
  const word = useUiStore((s) => s.editingWord);
  const exported = useExportStore((s) => s.status);
  const { keyboard, bottom } = useInsets();
  useEffect(() => {
    if (!shown) return undefined;
    const place = (): void => { box.current?.style.setProperty("--ph-lift", `${liftOver(footNow(), window.innerHeight - bottom).toFixed(0)}px`); };
    place();
    const settled = window.setTimeout(place, SETTLED_MS);
    // A sheet over the screen is a child of the page's body.
    const sheets = new MutationObserver(place);
    sheets.observe(document.body, { childList: true });
    return () => {
      window.clearTimeout(settled);
      sheets.disconnect();
    };
  }, [shown, word, exported, keyboard, bottom, view]);
  return box;
}

function Announcement({ view }: { view: StageView }) {
  const stage = useClipStore((s) => s.stage);
  const feed = useClipStore((s) => s.feed);
  const planning = useClipStore((s) => s.planning);
  const exported = useExportStore((s) => s.status);
  const summary = useExportStore((s) => s.summary);
  const answered = useExportStore((s) => s.answered);
  let text = "";
  if (view === "processing") {
    text = shownSteps(stage, feed, planning).filter(({ state }) => state === "running").map(({ step }) => stepLabel(step)).join(", ");
  } else if (exported === "done" && summary !== undefined) {
    text = outcomeAnnouncement(summary, answered);
  }
  return <span className={styles.unseen}>{text}</span>;
}

export function PhoneSays({ view }: { view: StageView }) {
  usePlanFallbackToast();
  const asked = useUiStore((s) => s.signIn);
  const show = useUiStore((s) => s.showSignIn);
  const signedIn = useAuthStore((s) => s.status === "signed_in");
  useEffect(() => {
    if (asked && signedIn) show(false);
  }, [asked, signedIn, show]);
  const box = useLift(view);
  return (
    <>
      {createPortal(
        // A tap on a message leaves the focus where it is: a word that is being typed would be lost with it.
        <div ref={box} className={styles.says} data-theme="dark" aria-live="polite" onMouseDown={(e) => { e.preventDefault(); }}>
          <Announcement view={view} />
          <ToastHost />
        </div>,
        document.body,
      )}
      <PhoneSignIn open={asked && !signedIn} onClose={() => { show(false); }} />
    </>
  );
}
