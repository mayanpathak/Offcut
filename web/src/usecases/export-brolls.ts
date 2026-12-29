// V6.8 (v6.8implementation §6.4 "Export", §15.5, D-861, D-882; P399): what is
// said when an export could not show every B-roll. The worker's answer says how
// many gave way to the speaker; here it becomes one line, and `start-export.ts`
// learns that the file is not to be kept: the same short exported again must
// try again. An export of a batch on the list of shorts is told there, where
// the editor's short messages are not seen.

import { FEATURES } from "../config/features";
import { broll } from "../copy/broll";
import * as assetsRepo from "../persistence/assets-repo";
// V6.11 (P578b).
import { useBackgroundStore } from "../state/background-store";
import { useBrandStore } from "../state/brand-store";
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

/** V6.10 (P549, v6.10implementation D-1127): the file was made without the person's logo, because it could not be read. */
async function sayNoLogo(): Promise<void> {
  const batch = useShortsStore.getState().exporting?.phase;
  if (batch === "running" || batch === "waiting") {
    useBrandStore.setState(({ logosLost }) => ({ logosLost: logosLost + 1 }));
    return;
  }
  if (FEATURES.brand_kit) {
    // The brand's words are fetched only when there is a brand.
    const { brandExport } = await import("../copy/brand");
    useUiStore.getState().pushToast({ id: "export-logo", message: brandExport.noLogo });
  }
}

/** V6.11 (P578b, D-1177): the file shows the own room, because the new background could not be opened. */
async function sayNoRoom(): Promise<void> {
  const batch = useShortsStore.getState().exporting?.phase;
  if (batch === "running" || batch === "waiting") {
    useBackgroundStore.setState(({ roomsLost }) => ({ roomsLost: roomsLost + 1 }));
    return;
  }
  if (FEATURES.new_background) {
    const { backgroundExport } = await import("../copy/background");
    useUiStore.getState().pushToast({ id: "export-room", message: backgroundExport.missing });
  }
}

/** V6.11 (P600c, D-1202): the title was to stand behind the person and stands in front. */
async function sayTitleInFront(): Promise<void> {
  const batch = useShortsStore.getState().exporting?.phase;
  if (batch === "running" || batch === "waiting") {
    useBackgroundStore.setState(({ titlesLost }) => ({ titlesLost: titlesLost + 1 }));
    return;
  }
  if (FEATURES.words_behind) {
    const { backgroundFailed } = await import("../copy/background");
    useUiStore.getState().pushToast({ id: "export-title", message: backgroundFailed.title });
  }
}

/** Whether every B-roll of the export is in its file, the logo, the new background and the title behind the person; when not, it is said. */
export function brollsWhole({ brollsMissing = 0, logoMissing, roomMissing, titleInFront }: ExportedBrolls & { opfsPath: string }): boolean {
  if (roomMissing === true) {
    void sayNoRoom();
  }
  if (titleInFront === true) {
    void sayTitleInFront();
  }
  if (logoMissing === true) {
    void sayNoLogo();
  }
  if (brollsMissing > 0) {
    void say(brollsMissing);
  }
  return brollsMissing === 0 && logoMissing !== true && roomMissing !== true && titleInFront !== true;
}
