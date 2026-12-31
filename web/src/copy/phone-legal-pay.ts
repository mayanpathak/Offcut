// App (docs/app P531, D-996): the one sentence of the website's legal pages that names buying, and its words wherever
// prices are hidden. A phone's own words are laid by `phone-overlay.ts`; this file is for a visit that shows the
// website's own pages with prices hidden: a phone whose screens did not load, and the package on a device that is no
// phone. `LegalPage.tsx` calls it there. Fetched by every computer with the legal page; there nothing calls it.

import { messages } from "./messages";

/** The Refund Policy, "What you pay": from the website's words to the app's. */
export const CHARGED: readonly [string, string] = ["Creator is charged when you buy it, and again", "Creator is charged when the plan starts, and again"];

/** Lays that sentence over the Refund Policy. */
export function layCharged(): void {
  for (const section of messages.legal.docs.refunds.sections) {
    const body = section.body;
    body.forEach((paragraph, at) => {
      body[at] = paragraph.replace(CHARGED[0], CHARGED[1]);
    });
  }
}
