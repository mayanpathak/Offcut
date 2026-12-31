// App (docs/app P525b, D-1238): paying and cancelling happen on another page, in another window or in the merchant's own. When
// a phone's page comes back to the front the account is read again, so that what was bought is there without a restart.

import type { MeResponse } from "../gen/api";
import { useAuthStore } from "../state/auth-store";
import { readAccount } from "./confirm-checkout";

/** Nobody pays in less; a look at a message asks the server nothing. */
export const AWAY_MS = 5_000;

type Tell = (me: MeResponse) => void;
const told = new Set<Tell>();
let leftAt: number | null = null;
let asking = false;

function changed(): void {
  if (document.visibilityState !== "visible") {
    leftAt = Date.now();
    return;
  }
  const away = leftAt === null ? 0 : Date.now() - leftAt;
  leftAt = null;
  if (away < AWAY_MS || asking || useAuthStore.getState().status !== "signed_in") {
    return;
  }
  asking = true;
  // A read that fails changes nothing: the page goes on with what it knew, and the next return asks again.
  void readAccount()
    .then((read) => { if (read.ok) told.forEach((tell) => { tell(read.me); }); })
    .finally(() => { asking = false; });
}

/** Tells each time the account was read again. However many watch, it is read once. The answer ends it. */
export function watchFront(tell: Tell): () => void {
  // Each call is a watcher of its own, also with the same function.
  const one: Tell = (me) => { tell(me); };
  if (told.size === 0) {
    leftAt = null;
    document.addEventListener("visibilitychange", changed);
  }
  told.add(one);
  return () => {
    told.delete(one);
    if (told.size === 0) document.removeEventListener("visibilitychange", changed);
  };
}
