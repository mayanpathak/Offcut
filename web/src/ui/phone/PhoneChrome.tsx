// App (docs/app §8.8; D-1052, D-1231): the bar over the plain pages (the account, Settings, the legal pages, the sign-in's
// return) and a long video: back, and the page's name. It stands outside the router's tree and reads `router.state`. Back leads to where
// the person came from; a page that was opened directly has nothing of ours behind it, and leads to Home, by the bar and by
// Android's own back alike. And it says which way the pages move, for `phone-shell.css`.

import { useEffect, useLayoutEffect, useRef, useSyncExternalStore } from "react";
import type { DataRouter } from "react-router";

import { deleteAccountWords } from "../../copy/delete-account";
import { LEGAL_DOCS, messages } from "../../copy/messages";
import { phoneWords } from "../../copy/phone-words";
import styles from "./account.module.css";
import { BackIcon } from "./phone-icons";
import { useBack } from "./use-back";

const HOME = "/app";
const CALLBACK = "/auth/callback";
const LONG = "/app/long";

/** `own`: the page has a heading of its own, which says more than the bar. */
function nameOf(path: string): { name: string; own: boolean } | null {
  switch (path) {
    case "/account":
      return { name: messages.account.title, own: false };
    case "/settings":
      return { name: messages.settings.title, own: false };
    case LONG:
      return { name: phoneWords.home.longTitle, own: false };
    case CALLBACK:
      return { name: phoneWords.account.signIn, own: true };
    // P529a (D-1272): the page hides its own way back on a phone, as the legal pages do; the bar has it.
    case "/delete-account":
      return { name: deleteAccountWords.bar, own: true };
    default: {
      const doc = LEGAL_DOCS.find((known) => path === `/legal/${known}`);
      return doc === undefined ? null : { name: messages.legal.docs[doc].linkLabel, own: true };
    }
  }
}

function entry(): { idx?: unknown; offcutBack?: unknown } {
  const now: unknown = window.history.state;
  return typeof now === "object" && now !== null ? now : {};
}

/** The router counts its entries from the first page of this window. */
export const cameFromOurs = (): boolean => Number(entry().idx ?? 0) > 0;

/** Which way the page that comes now moves; one that the phone moved itself, under the finger, does not move again. */
function useWay(router: DataRouter, path: string): void {
  const before = useRef(path);
  const still = useRef(false);
  useEffect(() => {
    const popped = (event: PopStateEvent): void => { still.current = event.hasUAVisualTransition; };
    window.addEventListener("popstate", popped, true);
    return () => { window.removeEventListener("popstate", popped, true); };
  }, []);
  useLayoutEffect(() => {
    if (before.current === path) {
      return;
    }
    before.current = path;
    const forward = String(router.state.historyAction) === "PUSH";
    document.documentElement.dataset["way"] = forward ? "forward" : still.current ? "still" : "back";
    still.current = false;
    if (forward) {
      // A page begins at its top; on the way back the browser finds the old place itself.
      window.scrollTo(0, 0);
    }
  }, [router, path]);
}

export function PhoneChrome({ router }: { router: DataRouter }) {
  const path = useSyncExternalStore(
    (changed) => router.subscribe(changed),
    () => router.state.location.pathname,
  );
  useWay(router, path);
  const page = nameOf(path);
  const goHome = (): void => { void router.navigate(HOME, { replace: true }); };
  // The mail's link takes no entry of ours: its address still holds the token when it opens, and it leaves by itself.
  const direct = page !== null && path !== CALLBACK && !cameFromOurs();
  useBack(direct, goHome);
  if (page === null) {
    return null;
  }
  const back = (): void => {
    if (direct && Number(entry().offcutBack ?? 0) > 0) window.history.back();
    else if (direct || path === CALLBACK) goHome();
    else void router.navigate(-1);
  };
  const Name = page.own ? "p" : "h1";
  return (
    <header key={path} className={styles.bar} data-theme="dark" data-testid="phone-chrome">
      <button type="button" className={styles.back} aria-label={phoneWords.editor.back} onClick={back} data-testid="page-back"><BackIcon /></button>
      <Name className={styles.name}>{page.name}</Name>
    </header>
  );
}
