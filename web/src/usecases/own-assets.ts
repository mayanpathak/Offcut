// V6.8 (v6.8implementation D-862; P399): the person's clips and pictures and
// their account. Signing out leaves them on this computer, and the account page
// says so when there are any. Deleting the account removes them all, as it
// removes the person's own music: the files whatever the flag (after a
// roll-back they are still here and no build shows them), the rows only with it
// (without the flag structure 6 is never opened, DC-50).

import { type FeatureFlags, FEATURES } from "../config/features";
import * as assetsRepo from "../persistence/assets-repo";
import * as opfs from "../persistence/opfs";
import { useBrollStore } from "../state/broll-store";

export type OwnAssetsDeps = {
  flags: Pick<FeatureFlags, "layers">;
  rows: Pick<typeof assetsRepo, "totals" | "clear">;
  /** Removes `assets/` and everything in it. */
  removeAll: () => Promise<void>;
};

export function createOwnAssets(deps: OwnAssetsDeps): {
  assetsKept: () => Promise<boolean>;
  removeOwnAssets: () => Promise<void>;
} {
  /** Whether there is anything in the box; `false` too when it cannot be read. */
  async function assetsKept(): Promise<boolean> {
    if (!deps.flags.layers) {
      return false;
    }
    return deps.rows.totals().then(
      ({ count }) => count > 0,
      () => false,
    );
  }

  /** Both are tried: a file that is open in another tab does not keep the rows, and its folder is the next visit's clean-up's. */
  async function removeOwnAssets(): Promise<void> {
    try {
      await deps.removeAll();
    } finally {
      if (deps.flags.layers) {
        await deps.rows.clear();
        useBrollStore.getState().show([]);
      }
    }
  }

  return { assetsKept, removeOwnAssets };
}

export const { assetsKept, removeOwnAssets } = createOwnAssets({
  flags: FEATURES,
  rows: assetsRepo,
  removeAll: () => opfs.remove(opfs.paths.assetsRoot()),
});
