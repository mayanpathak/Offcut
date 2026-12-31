// App (docs/app D-995): the mail's link may open in Chrome and not in the app. Both have one storage, so the session is
// there: while a sign-in is waited for, the page asks for it each time it comes forward. Once signed in it asks no more.

import { refresh } from "../net/api-client";
import { useAuthStore } from "../state/auth-store";
import { marked, setMark, unmark } from "./phone-marks";
import { waitsElsewhere } from "./phone-waiting";

/** Starts asking; the answer ends it. */
export function watchReturn(): () => void {
  let asking = false;
  const ask = (): void => {
    if (asking || document.visibilityState !== "visible" || useAuthStore.getState().status === "signed_in") {
      return;
    }
    asking = true;
    // The answer reaches the account's own store by itself (`connectAccount`).
    void refresh().finally(() => { asking = false; });
  };
  document.addEventListener("visibilitychange", ask);
  window.addEventListener("pageshow", ask);
  return () => {
    document.removeEventListener("visibilitychange", ask);
    window.removeEventListener("pageshow", ask);
  };
}

const LINK_MARK = "offcut.phone.link";

/** This very window asked for a link: the page the link opens here has Home behind it. */
export function linkIsOut(): void {
  setMark(LINK_MARK);
}

/** How long the way back to Home may take before Home is simply opened. */
const BACK_MS = 1_500;

/**
 * The link's own page is no end of the road (D-1089): once it has signed the person in, Home comes by itself. In the window
 * that asked for the link it is one step back, so that no second Home stands behind the first. Beside a page that still
 * has the video, the link's page stays and says where to go.
 */
export async function leaveCallback(goHome: () => void): Promise<void> {
  if (await waitsElsewhere()) {
    return;
  }
  const here = marked(LINK_MARK) && window.history.length > 1;
  unmark(LINK_MARK);
  if (!here) {
    goHome();
    return;
  }
  const timer = window.setTimeout(goHome, BACK_MS);
  window.addEventListener("pagehide", () => { window.clearTimeout(timer); }, { once: true });
  window.history.back();
}
