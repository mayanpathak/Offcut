// The stored video of a link after a reload (docs/link D-798, D-801): a source that waits for its file gets it from
// the folder `link/`, through the same `dropSameFile` that a person's own drop goes through, and a folder that
// belongs to no source of this device is emptied.

import * as linkFolder from "../persistence/link-opfs";
import * as sources from "../persistence/sources-repo";
import { forSource } from "../state/blockers";
import { useSourceStore } from "../state/source-store";
import { dropSameFile } from "./continue-source";

/** How often the page looks whether the workers are free again. */
const BLOCKED_LOOK_MS = 1_000;

/**
 * Empties the folder unless its video is the newest source's. Not while another tab, or this one, downloads
 * (D-819); not while a video waits at the gate, where it is no source yet; and not while a clip is read, which may
 * be a short video that came from here (D-799).
 */
export async function cleanStale(): Promise<void> {
  const inUse = (): boolean => {
    const { status } = useSourceStore.getState();
    return status === "probing" || status === "gated" || forSource() !== null;
  };
  await linkFolder.withFolder(async () => {
    try {
      const [meta, newest] = await Promise.all([linkFolder.readMeta(), sources.newest()]);
      if (!inUse() && (meta === undefined || meta.hashPrefix !== newest?.sourceHashPrefix)) {
        await linkFolder.empty();
      }
    } catch {
      // What cannot be read is not deleted: the next visit looks again.
      return;
    }
  });
}

/** `gone`: the source came from a link, and the browser no longer has its video. */
export type Supplied = "continued" | "gone" | "not_a_link";

let running: Promise<Supplied> | undefined;

/** Gives the waiting source its stored file. One at a time: a second call is the first one's. */
export function supplyStoredFile(): Promise<Supplied> {
  running ??= supply().finally(() => {
    running = undefined;
  });
  return running;
}

async function supply(): Promise<Supplied> {
  const waits = (): boolean => useSourceStore.getState().status === "awaiting_file";
  const { sourceId } = useSourceStore.getState();
  if (!waits() || sourceId === null) {
    return "not_a_link";
  }
  const [row, meta] = await Promise.all([sources.get(sourceId), linkFolder.readMeta()]);
  if (row === undefined || meta?.hashPrefix !== row.sourceHashPrefix) {
    return "not_a_link";
  }
  const file = await linkFolder.videoFile();
  if (file === undefined) {
    return "gone";
  }
  // `dropSameFile` refuses while a clip or an export has the workers.
  while (waits() && forSource() !== null) {
    await new Promise((resolve) => setTimeout(resolve, BLOCKED_LOOK_MS));
  }
  return (await dropSameFile(file)) === "different" ? "gone" : "continued";
}
