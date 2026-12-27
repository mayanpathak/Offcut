// V6.11 (P578; §6.5, D-1170, D-1174, D-1212): what a session of a clip opens: its original, or the finished files of
// its new background. The store is set at every opening, for an own room too. (Whose plan it takes: P578b.)

import { FEATURES } from "../config/features";
import type { ClipId, ClipInfo } from "../gen/domain";
import * as clipsRepo from "../persistence/clips-repo";
import * as opfs from "../persistence/opfs";
import { type BackgroundRecord, readRoom } from "../persistence/room-files";
import { show, useBackgroundStore } from "../state/background-store";
import { wholePart } from "../workers/render/baked";
import type { OpenedAs } from "./opened-as";

/** Every file there, and as long as it was when it was finished. Whether it can be read is only seen when it is. */
async function isWhole({ partFiles, sizes }: BackgroundRecord): Promise<boolean> {
  const now = await Promise.all(partFiles.map(({ path }) => opfs.size(path)));
  return now.every((size, n) => size === sizes[n]);
}

/** `clipInfo`: the original's. `owed` where a background is on and the original is what opens. */
export async function drawnMedia(clipId: ClipId, clipInfo: ClipInfo): Promise<OpenedAs> {
  const background = FEATURES.new_background ? (await readRoom(clipId))?.background : undefined;
  if (background?.on !== true) {
    show({ clipId, background: null });
    return {};
  }
  const { id, place, partFiles } = background;
  if (useBackgroundStore.getState().broken.has(id) || !(await isWhole(background))) {
    show({ clipId, background: { id }, owed: "gone" });
    return { owed: "gone" };
  }
  const { assembly } = (await clipsRepo.get(clipId))?.short ?? wholePart(clipInfo, opfs.paths.clipSource(clipId));
  show({ clipId, background: { id } });
  return { baked: { clipInfo: background.clipInfo, media: { assembly, partFiles }, place, source: { w: clipInfo.display_width, h: clipInfo.display_height } } };
}
