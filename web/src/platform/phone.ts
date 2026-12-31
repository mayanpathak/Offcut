// App (docs/app/appimplementation.md §6.2): what an Android phone is, and what the page may do on one. Decided once,
// before the first render, by `usecases/start-phone.ts`; on a computer nothing here is ever set. Plain functions, not
// hooks: nothing changes after the first render, so a component may read them anywhere below its last hook. It
// imports nothing from `config` (the layer rule), so the flag is asked where the decision is made.

/** The package's own name, and the test package's, begin with this (D-1051). */
const APP_REFERRER = "android-app://com.offcut.app";

/** An Android phone, by the browser's own hints. A tablet and an iPhone are not one: the first is not `mobile`, the second gives no hints. */
export function isAndroidPhone(hints: { mobile: boolean | undefined; platform: string | undefined }): boolean {
  return hints.mobile === true && hints.platform === "Android";
}

/**
 * Whether the page is shown by the Android package: by its display mode, by who opened it, or because this visit
 * was seen inside it before (a Back link loses the first two signs, D-1051).
 */
export function shownAsApp(match: (query: string) => boolean, referrer: string, marked: boolean): boolean {
  return (
    marked ||
    match("(display-mode: standalone)") ||
    match("(display-mode: fullscreen)") ||
    referrer.startsWith(APP_REFERRER)
  );
}

/**
 * Whether the Android package shows a page that is no phone's: on a tablet, a Chromebook, or with Chrome's "Desktop
 * site" on (P531, the audit's 1.1). Only the package's own two signs count: a computer's own window is "standalone"
 * too, and keeps its prices.
 */
export function openedByApp(referrer: string, marked: boolean): boolean {
  return marked || referrer.startsWith(APP_REFERRER);
}

let allowed = false;
let hidden = false;
let insideApp = false;

/** Lets this phone past the gate's first check. Called once, by `decidePhone`. */
export function allowPhone(): void {
  allowed = true;
}

/** The boot failed before the app started: the gate answers as on any phone today. */
export function withdrawPhone(): void {
  allowed = false;
}

/** What the gate's one line reads (D-988). */
export function phoneAllowed(): boolean {
  return allowed;
}

/** No price from now on (D-996). Called once, by `decidePhone`, and never withdrawn: also a phone that is refused sees none. */
export function hidePrices(inApp: boolean): void {
  hidden = true;
  insideApp = inApp;
}

/** The flag is on and the browser is an Android phone's. */
export function pricesHidden(): boolean {
  return hidden;
}

/** The landing page keeps its prices in a phone's ordinary Chrome and loses them inside the app (D-1051). */
export function landingPricesHidden(): boolean {
  return hidden && insideApp;
}

let plansOpen = 0;

/** `/plans` stands: the one page where a phone's own browser may pay (D-1235, D-1236). The answer ends it. */
export function openPaying(): () => void {
  plansOpen += 1;
  let open = true;
  return () => {
    if (open) plansOpen -= 1;
    open = false;
  };
}

/** Whether the two paying functions let a call through although prices are hidden: on `/plans`, and never inside the app. */
export function payingOpen(): boolean {
  return hidden && !insideApp && plansOpen > 0;
}

let upright720 = false;

/** This phone's encoder takes no upright Full HD, and takes 720 x 1280 (D-1084). Called by the gate's check of the encoder. */
export function limitTo720(): void {
  upright720 = true;
}

/** Every export of this phone is 720 x 1280, whatever the account may have. Never true on a computer (D-1084). */
export function upright720Only(): boolean {
  return upright720;
}
