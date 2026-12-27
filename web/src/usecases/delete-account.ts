// C-18: the person deletes their account. The server cancels any subscription first,
// and deletes nothing if it cannot (v6implementation D-271); then the session and
// the token leave this device. Unsent receipts stay: they belong to an account that
// is gone, and no other account sends them (D-267).

import { track } from "../analytics/client";
import type { ErrorCode } from "../gen/domain";
import { deleteAccount as sendDelete } from "../net/api-client";
// V6.10 (P551, D-1131): the person's brand goes with the account, whatever the flag says.
import { removeBrand } from "../persistence/brand-repo";
import * as entitlementRepo from "../persistence/entitlement-repo";
import { removeWallsAndRooms } from "../persistence/walls-repo";
import { accountDeleted } from "../state/auth-store";
import { setToken } from "../state/entitlement-store";
import { useEntitlementStore } from "../state/entitlement-store";
import { removeOwnMusic } from "./own-music";
// V6.8 (P399, D-862): your clips and pictures go with the account too.
import { removeOwnAssets } from "./own-assets";

export type DeleteOutcome = { ok: true } | { ok: false; code: ErrorCode };

/** A failure changes nothing here, as it changed nothing at the server. */
export async function deleteAccount(onWaking?: () => void): Promise<DeleteOutcome> {
  const result = await sendDelete(onWaking);
  if (!result.ok) {
    return { ok: false, code: result.failure.code };
  }
  // V6.10 (P551): whose brand it is, asked while the token is still here.
  const sub = useEntitlementStore.getState().claims?.sub;
  accountDeleted();
  setToken(null);
  try {
    await entitlementRepo.clear();
  } catch {
    // The page has forgotten it. A device that kept it exports until its `exp`, as an offline one would.
    track({ name: "client_error", props: { error_code: "E_STORAGE_IO", stage: "api" } });
  }
  // V6.7 (P353, D-762): your own music files go with the account. QT8: the kept files whatever the flag, the rows only with it.
  await removeOwnMusic().catch(() => undefined);
  await removeOwnAssets().catch(() => undefined);
  if (sub !== undefined) {
    await removeBrand(sub).catch(() => undefined);
  }
  // V6.11 (P582, plan §15.3): the person's walls and what was made of their videos go too, whatever the flags say; the videos stay, as before.
  await removeWallsAndRooms().catch(() => undefined);
  return { ok: true };
}
