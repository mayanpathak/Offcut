// V6.11 (P582; D-1192, §6.2, §15.3): a person's own pictures for the wall. They
// stay on this device, each a JPEG under its hash, and are for every short. The
// files' own dates are their order; there is no list beside them. Six stay: one
// more pushes out the oldest that no short uses.

import * as clipsRepo from "./clips-repo";
import { changeRoom } from "./room-files";
import * as opfs from "./opfs";

export const WALLS_MAX = 6;
const NAME = /^([0-9a-f]{16})\.jpg$/u;

/** Their hashes, the newest first. */
export async function listWalls(): Promise<string[]> {
  const names = (await opfs.list(opfs.paths.wallsRoot())).flatMap((name) => NAME.exec(name)?.[1] ?? []);
  const dated = await Promise.all(names.map(async (sha16) => ({ sha16, at: await opfs.getFile(opfs.paths.wall(sha16)).then((file) => file.lastModified, () => undefined) }))); // prettier-ignore
  return dated
    .flatMap(({ sha16, at }) => (at === undefined ? [] : [{ sha16, at }]))
    .sort((a, b) => b.at - a.at || a.sha16.localeCompare(b.sha16))
    .map(({ sha16 }) => sha16);
}

/** `null` when it was removed. */
export const openWall = (sha16: string): Promise<Blob | null> => opfs.getFile(opfs.paths.wall(sha16)).catch(() => null);

/** A short that was made with it keeps its finished background. */
export const removeWall = (sha16: string): Promise<void> => opfs.remove(opfs.paths.wall(sha16));

/** Keeps a picture, as the newest also when it was there already; what is over the six and in no use goes. */
export async function keepWall(sha16: string, jpeg: Blob): Promise<void> {
  await opfs.writePoster(opfs.paths.wall(sha16), jpeg);
  // The picture is kept: one too many is no reason to say that it is not.
  await pushOut(sha16).catch(() => undefined);
}

async function pushOut(newest: string): Promise<void> {
  const over = (await listWalls()).slice(WALLS_MAX);
  if (over.length > 0) {
    // Any record that has the hash in it counts, also one that this version cannot read.
    const rooms = (await clipsRepo.all()).map(({ room }) => JSON.stringify(room ?? null));
    for (const old of over.filter((one) => one !== newest && !rooms.some((room) => room.includes(one)))) {
      await removeWall(old).catch(() => undefined);
    }
  }
}

/** The account goes: every wall, and of every short what was made for a new background, first in its record. The videos stay. */
export async function removeWallsAndRooms(): Promise<void> {
  await opfs.remove(opfs.paths.wallsRoot()).catch(() => undefined);
  for (const { clipId, room } of await clipsRepo.all()) {
    if (room !== undefined) {
      await changeRoom(clipId, ({ v }) => ({ v })).catch(() => false);
    }
    await opfs.remove(opfs.paths.roomDir(clipId)).catch(() => undefined);
  }
}
