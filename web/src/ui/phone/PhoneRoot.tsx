// App (docs/app §6.3, D-990, D-1051, D-1052): the root of a phone's page: the boundary and the router. It says "phone" on
// `<html>`, where every phone style rule begins, and gives the page the phone's viewport, while the address is not the
// landing page: a phone's ordinary Chrome draws that one as today. Inside the app there is no landing page.

import "../styles/phone-shell.css";

import { useEffect, useInsertionEffect, useLayoutEffect, useSyncExternalStore } from "react";
import type { DataRouter } from "react-router";
import { RouterProvider } from "react-router";

import { useAuthStore } from "../../state/auth-store";
import { phoneState } from "../../state/phone-store";
import { watchFront } from "../../usecases/phone-front";
import { leaveCallback } from "../../usecases/phone-signin-return";
import { PhoneBoundary } from "./PhoneBoundary";
import { PhoneChrome } from "./PhoneChrome";
import { answerPresses } from "./press";
import { tidyBack } from "./use-back";

const LANDING = "/";
const CALLBACK = "/auth/callback";
const HOME = "/app";
/** The page reaches under the cut-out and the gesture bar, and the keyboard makes it shorter instead of covering it. */
const PHONE_VIEWPORT = "viewport-fit=cover, interactive-widget=resizes-content";

/** Dresses the page as a phone's; the answer takes it all away again. */
function dress(): () => void {
  const html = document.documentElement;
  const viewport = document.querySelector<HTMLMetaElement>('meta[name="viewport"]');
  const before = viewport?.content ?? "";
  html.dataset["device"] = "phone";
  if (viewport !== null) {
    viewport.content = `${before}, ${PHONE_VIEWPORT}`;
  }
  return () => {
    delete html.dataset["device"];
    if (viewport !== null) {
      viewport.content = before;
    }
  };
}

export function PhoneRoot({ router }: { router: DataRouter }) {
  const path = useSyncExternalStore(
    (changed) => router.subscribe(changed),
    () => router.state.location.pathname,
  );
  const landing = path === LANDING;
  // Before any effect of the screens below, which measure themselves.
  useInsertionEffect(() => (landing ? undefined : dress()), [landing]);
  useEffect(() => (landing ? undefined : answerPresses(document)), [landing]);

  // What an earlier load of this window left open is closed.
  useEffect(tidyBack, []);
  // What was paid for on another page is there when this one comes back to the front (D-1238): the read keeps it itself.
  useEffect(() => watchFront(() => undefined), []);
  const signedIn = useAuthStore((state) => state.status === "signed_in");
  const back = path === CALLBACK && signedIn;
  useEffect(() => {
    if (back) void leaveCallback(() => void router.navigate(HOME, { replace: true }));
  }, [back, router]);

  // An address nobody knows leads to the landing page (`routes.tsx`), and so ends here as well.
  const away = landing && phoneState().inApp;
  useLayoutEffect(() => {
    if (away) {
      // In a microtask: the router may be in the middle of telling its listeners about this very move.
      queueMicrotask(() => void router.navigate(HOME, { replace: true }));
    }
  }, [away, router]);

  return <PhoneBoundary>{away ? null : <><PhoneChrome router={router} /><RouterProvider router={router} /></>}</PhoneBoundary>;
}
