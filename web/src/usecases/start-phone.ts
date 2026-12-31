// App (docs/app §6.2, D-1027, D-1050): decides, once and before the first render, whether this visit is an Android
// phone's. `main.tsx` calls it in a build with `phone` on; it is synchronous, asks for no file and draws nothing.

import type { ReactElement } from "react";
import type { DataRouter } from "react-router";

import { DEV_HOOKS } from "../config/env";
import { browserProbe } from "../platform/capability";
import { allowPhone, hidePrices, isAndroidPhone, openedByApp, shownAsApp, withdrawPhone } from "../platform/phone";
import { PHONE_OFF, type PhoneState, setPhoneState } from "../state/phone-store";

// A component may not import `platform`, and `main.tsx` needs two imports only.
export { landingPricesHidden, pricesHidden } from "../platform/phone";
export { PHONE_OFF } from "../state/phone-store";

/** Set by the error boundary when a phone's screen failed to load; for the rest of the visit this is no phone (D-1028). */
export const DENIED_MARK = "offcut.phone.denied";
/** Set once the page was seen inside the Android package (D-1051). */
const IN_APP_MARK = "offcut.phone.app";

/** The phone's root, which stands around the router (D-1052). Drawn by `ui/phone/PhoneRoot.tsx`, returned by `App`. */
export type PhoneRootComponent = (props: { router: DataRouter }) => ReactElement;

let root: PhoneRootComponent | null = null;

/** Called by the phone's boot, before the app starts. */
export function setPhoneRoot(component: PhoneRootComponent): void {
  root = component;
}

export function phoneRoot(): PhoneRootComponent | null {
  return root;
}

/** A page whose storage is closed carries no mark: the storage check refuses it with its own words. */
function marked(name: string): boolean {
  try {
    return window.sessionStorage.getItem(name) !== null;
  } catch {
    return false;
  }
}

/** Whether the mark could be kept. */
export function mark(name: string): boolean {
  try {
    window.sessionStorage.setItem(name, "1");
    return true;
  } catch {
    return false;
  }
}

/**
 * Whether this visit is an Android phone's, and inside the app. Called once, only with the flag on. A phone that
 * carries the "denied" mark is none, and sees no price all the same; so does the package on a device that is no phone.
 */
export function decidePhone(): PhoneState {
  if (!isAndroidPhone({ mobile: browserProbe.mobileHint(), platform: browserProbe.platformHint() })) {
    // P531 (the audit's 1.1): the package on a tablet, a Chromebook or with "Desktop site" on is no phone, and shows
    // no price and takes no payment all the same (AP-1). A computer carries neither sign, and nothing is set there.
    if (openedByApp(document.referrer, marked(IN_APP_MARK))) {
      mark(IN_APP_MARK);
      hidePrices(true);
    }
    return PHONE_OFF;
  }
  // A test forces it before the page loads (`ui/dev-hooks.ts` keeps the seed); a production build has no such branch.
  const seeded = DEV_HOOKS && window.__offcutDev?.phoneSeed?.inApp === true;
  const inApp = shownAsApp((query) => window.matchMedia(query).matches, document.referrer, seeded || marked(IN_APP_MARK));
  if (inApp) {
    mark(IN_APP_MARK);
  }
  hidePrices(inApp);
  if (marked(DENIED_MARK)) {
    return PHONE_OFF;
  }
  const state: PhoneState = { phone: true, inApp };
  allowPhone();
  setPhoneState(state);
  return state;
}

/** The boot did not load: before the app starts, this is a phone as today (the gate refuses it), with no price. */
export function denyPhone(): void {
  withdrawPhone();
  setPhoneState(PHONE_OFF);
  root = null;
}
