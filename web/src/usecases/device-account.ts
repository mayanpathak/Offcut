// V6.10 (P544, v6.10implementation D-1148, §6.7): whose brand this browser holds, known before the first short of a
// page. Only the device is asked: the stored token names the account, and it is trusted for nothing but which
// record to show (what an export is allowed comes from the worker's own check, INV-9). Without this the first
// shorts after a reload would miss the brand by chance. It never holds the page for longer than `DEVICE_ACCOUNT_MS`
// and never rejects: a storage that does not answer is a person without a brand, until `brand-account.ts` knows more.

import { readKit, sweepLogos } from "../persistence/brand-repo";
import * as entitlementRepo from "../persistence/entitlement-repo";
import { useBrandStore } from "../state/brand-store";
import { useClipStore } from "../state/clip-store";
import { decodeClaims } from "../state/entitlement-store";
import { drawnOf } from "./brand-colors";

export const DEVICE_ACCOUNT_MS = 2000;

let first: Promise<void> | undefined;

async function read(inTime: () => boolean): Promise<void> {
  const record = await entitlementRepo.get();
  const sub = record === undefined ? undefined : decodeClaims(record.token)?.sub;
  if (sub === undefined) {
    return;
  }
  const kit = await readKit(sub);
  // Too late, or the account was found another way meanwhile: this answer is not the newest.
  if (inTime() && useBrandStore.getState().sub === null) {
    // No clip is at work yet, so the brand is drawn from here on. A clip dropped in this very moment takes it as a
    // change of the kit does (`brand-account.ts` asks for one at its start).
    const free = useClipStore.getState().status === "idle";
    useBrandStore.setState({ sub, kit, ...(free && { drawn: drawnOf(kit), applied: kit }) });
  }
}

function withinTheLimit(): Promise<void> {
  return new Promise((resolve) => {
    let waiting = true;
    const end = (): void => {
      waiting = false;
      clearTimeout(timer);
      resolve();
    };
    const timer = setTimeout(end, DEVICE_ACCOUNT_MS);
    // A storage that refuses holds no brand: the page starts as without one.
    void read(() => waiting)
      .then(end, end)
      // After it, and only in this first moment of the page: the logo files that no kit names. Nobody waits for it.
      .then(sweepLogos)
      .catch(() => undefined);
  });
}

/** Before the first short: the stored token's account and its kit, from the device only. One promise a page. */
export function deviceAccount(): Promise<void> {
  first ??= withinTheLimit();
  return first;
}
