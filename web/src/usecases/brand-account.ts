// V6.10 (P544, v6.10implementation D-1124, D-1130, D-1131): the brand follows the account. Another account has its
// own kit or none; signing out hides the kit and leaves the record where it is, so that it is there again at the
// next sign-in. An expired session keeps its token (D-291), and so the kit. **The empty first moment of a page, in
// which no token was read yet, is not a sign-out:** only an account that was there and is gone is one.

import { changeKit, readKit } from "../persistence/brand-repo";
import { useBrandStore } from "../state/brand-store";
import { useEntitlementStore } from "../state/entitlement-store";
import { applyBrand } from "./apply-brand";

const accountNow = (): string | null => useEntitlementStore.getState().claims?.sub ?? null;

/** The kit of `sub`, unless another account has come, or this one has gone, while it was read. */
async function take(sub: string): Promise<void> {
  // A storage that cannot be read holds no kit: the form is empty, and saying so is the write's part.
  const kit = await readKit(sub).catch(() => null);
  if (accountNow() === sub) {
    useBrandStore.setState({ sub, kit });
    applyBrand();
  }
}

/** From the account `before` to the one of now. */
function changed(before: string | null): void {
  const now = accountNow();
  if (now === before || now === useBrandStore.getState().sub) {
    return;
  }
  // Until the new one's kit is read there is none: never the other person's, and none of theirs to go back to.
  useBrandStore.setState({ sub: null, kit: null, applied: null });
  applyBrand();
  if (now !== null) {
    void take(now);
  }
}

/** The tab is looked at again: a kit that another tab set meanwhile is this one's too (D-1131). */
async function again(): Promise<void> {
  const { sub, kit } = useBrandStore.getState();
  if (document.visibilityState !== "visible" || sub === null) {
    return;
  }
  // Asked after this tab's own writes, and nothing is written.
  const stored = await changeKit(sub, (held) => held).catch(() => kit);
  const now = useBrandStore.getState();
  // Not over what the person did meanwhile; and the same kit is no change.
  if (now.sub === sub && now.kit === kit && JSON.stringify(stored) !== JSON.stringify(kit)) {
    useBrandStore.setState({ kit: stored, notDrawn: false });
    applyBrand();
  }
}

let following = false;

/** From here on, for as long as the page lives. A second call changes nothing. */
export function followAccount(): void {
  if (following) {
    return;
  }
  following = true;
  useEntitlementStore.subscribe((state, previous) => {
    if (state.claims !== previous.claims) {
      changed(previous.claims?.sub ?? null);
    }
  });
  if (typeof document !== "undefined") {
    document.addEventListener("visibilitychange", () => void again());
  }
  // An account that was there before this began.
  changed(null);
  // The kit `device-account.ts` read while a clip was already at work is still to be drawn; else this does nothing.
  applyBrand();
}
