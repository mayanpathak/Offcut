// App (docs/app §9.7, §12.4; D-991, AP-1): what a phone says where the website offers the paid plan: what is used up and the
// day it comes back. No price, no button, no pointer to a plan.

import { phoneWords } from "../../copy/phone-words";
import { LIMITS } from "../../gen/domain";
import { effectiveNow } from "../../state/blockers";
import { useEntitlementStore } from "../../state/entitlement-store";
import styles from "./phone.module.css";

const MS_PER_SECOND = 1000;
/** "1 January": the day after the month the token counts, which ends with its last second in UTC. */
const comeBackOn = (periodEnd: number): string => new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long", timeZone: "UTC" }).format((periodEnd + 1) * MS_PER_SECOND);

/** The two sentences of a used-up month, for a sheet's title and body. */
export function useUsedUp(): { title: string; body: string } {
  const claims = useEntitlementStore((s) => s.claims);
  return { title: phoneWords.usedUp.exports(LIMITS.FREE_EXPORTS_PER_MONTH), body: claims === null ? "" : phoneWords.usedUp.comeBack(comeBackOn(claims.period_end)) };
}

/** The same as a line on a screen, while none is left. */
export function PhoneLimitNote() {
  const { title, body } = useUsedUp();
  // Read so that it is drawn again when what `effectiveNow()` asks about changes.
  useEntitlementStore((s) => s.outboxFree);
  const now = effectiveNow();
  return now?.plan === "free" && now.freeExportsRemaining === 0 ? <p className={styles.small} data-testid="limit-note">{title}. {body}</p> : null;
}
