// App (docs/app P525c, §12.4; D-1235, D-1237, D-1239): the way to `/plans`. In a phone's ordinary Chrome it is a link. Inside the
// app there is none, and no button either: Google lets an app say where plans are managed, and not lead there.

import type { ReactNode } from "react";

import { phoneWords } from "../../copy/phone-words";
import { phoneState } from "../../state/phone-store";
import styles from "./phone.module.css";

/** Not a route of ours to walk to: it opens beside this page, because paying leaves the page, and an open video would go with it. */
const PLANS = "/plans";

/** Nothing at all inside the app. `button`: in a sheet, over the one that closes it. `className` and `children`: as a row of a card. */
export function SeePlans({ button = false, className = button ? styles.linkButton : styles.quietLink, children }: { button?: boolean; className?: string | undefined; children?: ReactNode }) {
  return phoneState().inApp ? null : <a className={className} href={PLANS} target="_blank" rel="noopener" data-testid="see-plans">{phoneWords.plans.see}{children}</a>;
}

/** Under a used-up long video, where the website has its two offers: the app's sentence, or the link. */
export function PlansHere() {
  return <p className={styles.small} data-testid="plans-here">{phoneState().inApp ? phoneWords.usedUp.goOn : <SeePlans />}</p>;
}
