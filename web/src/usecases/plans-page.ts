// App (docs/app P525b, §6.8c; D-1235, D-1236, D-1243): what `/plans` asks before it draws anything: whether this visit may
// see a price there at all. It asks nothing of the phone, so it answers in any browser and before the engine's check.

import { landingPricesHidden, openPaying, pricesHidden } from "../platform/phone";

/** An Android phone outside the app. Anything else, the app above all, is sent to the account before a word is drawn. */
export function plansHere(): boolean {
  return pricesHidden() && !landingPricesHidden();
}

/** While the page stands, `startCheckout` and `openBillingPortal` let a call through. The answer ends it. */
export { openPaying };

/** Chrome still answers with the older of the two names. */
const INDIA: readonly string[] = ["Asia/Kolkata", "Asia/Calcutta"];

/** Whether the phone's clock is India's: a UPI app shows its own limit there, which is not the price (D-1243). */
export function inIndia(): boolean {
  return INDIA.includes(Intl.DateTimeFormat().resolvedOptions().timeZone);
}
