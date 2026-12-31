// App (docs/app §9.7, §12.4; D-991, AP-1): what a phone says where the website offers the paid plan: what is used up and the
// day it comes back. No price. Inside the app one sentence says where to go on, without a link; in Chrome it is a link (P525c).

import { phoneWords } from "../../copy/phone-words";
import { LIMITS } from "../../gen/domain";
import { effectiveNow } from "../../state/blockers";
import { useEntitlementStore } from "../../state/entitlement-store";
import { phoneState } from "../../state/phone-store";
import styles from "./phone.module.css";
import { SeePlans } from "./SeePlans";

const MS_PER_SECOND = 1000;
/** "1 January": the day after the month the token counts, which ends with its last second in UTC. */
const comeBackOn = (periodEnd: number): string => new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long", timeZone: "UTC" }).format((periodEnd + 1) * MS_PER_SECOND);

/** The two sentences of a used-up month, for a sheet's title and body. */
export function useUsedUp(): { title: string; body: string } {
  const claims = useEntitlementStore((s) => s.claims);
  const { exports, comeBack, goOn } = phoneWords.usedUp;
  const back = claims === null ? "" : comeBack(comeBackOn(claims.period_end));
  return { title: exports(LIMITS.FREE_EXPORTS_PER_MONTH), body: phoneState().inApp ? `${back} ${goOn}`.trim() : back };
}

/** The same as a line on a screen, while none is left. */
export function PhoneLimitNote() {
  const { title, body } = useUsedUp();
  // Read so that it is drawn again when what `effectiveNow()` asks about changes.
  useEntitlementStore((s) => s.outboxFree);
  const now = effectiveNow();
  return now?.plan === "free" && now.freeExportsRemaining === 0 ? <p className={styles.small} data-testid="limit-note">{title}. {body} <SeePlans /></p> : null;
}
