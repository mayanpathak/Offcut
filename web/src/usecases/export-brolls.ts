// V6.8 (v6.8implementation §6.4 "Export", §15.5, D-861, D-882; P399): what is
// said when an export could not show every B-roll. The worker's answer says how
// many gave way to the speaker; here it becomes one line, and `start-export.ts`
// learns that the file is not to be kept: the same short exported again must
// try again. An export of a batch on the list of shorts is told there, where
// the editor's short messages are not seen.

import { broll } from "../copy/broll";
import * as assetsRepo from "../persistence/assets-repo";
import { useBrollStore } from "../state/broll-store";
import { useClipStore } from "../state/clip-store";
import { useShortsStore } from "../state/shorts-store";
import { useUiStore } from "../state/ui-store";
import type { ExportedBrolls } from "../workers/protocol";

/** How many of the clips that the open short shows are no longer in the box; `0` too when that cannot be read. */
async function gone(): Promise<number> {
  const shown = (useClipStore.getState().edit.broll ?? []).filter((row) => row.off !== true);
  const ids = [...new Set(shown.map((row) => row.asset.id))];
  const rows = await Promise.all(ids.map((id) => assetsRepo.get(id)));
  return rows.filter((row) => row === undefined).length;
}

async function say(missing: number): Promise<void> {
  const batch = useShortsStore.getState().exporting?.phase;
  if (batch === "running" || batch === "waiting") {
    useBrollStore.getState().fellBack(1);
    return;
  }
  const lost = await gone().catch(() => 0);
  useUiStore.getState().pushToast({ id: "export-broll", message: lost > 0 ? broll.missing(lost) : broll.cannotOpen(missing) });
}

/** Whether every B-roll of the export is in its file; when not, it is said. */
export function brollsWhole({ brollsMissing = 0 }: ExportedBrolls & { opfsPath: string }): boolean {
  if (brollsMissing > 0) {
    void say(brollsMissing);
  }
  return brollsMissing === 0;
}
