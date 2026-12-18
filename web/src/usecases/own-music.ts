// V6.7 (v6.7implementation D-739, D-753, D-762; P353): your own tracks as this
// computer keeps them (`import-music.ts` keeps them). The sound program reads
// one to mix it (fitted by time, D-739); the Music row lists them ("Your track
// 1 (2:31)", oldest first); deleting the account removes them all.
//
// A track whose row or whose PCM is gone (data cleared, another browser
// profile, OPFS evicted) reads as none: the clip then plays its suggestion and
// says "Your track is no longer on this computer" (D-753). A storage that
// fails reads the same way: a render never fails because of this release.
// Without the `music` flag nothing here opens structure 5 (D-762); deleting
// the account still removes the kept files (QT8).

import { type FeatureFlags, FEATURES } from "../config/features";
import * as musicTracksRepo from "../persistence/music-tracks-repo";
import * as opfs from "../persistence/opfs";
import type { MusicTrackRow } from "../persistence/schema";

/** Your own track as the mixer takes it: the kept stereo PCM at 48 kHz and its body loudness. */
export type OwnMusic = { left: Float32Array<ArrayBuffer>; right: Float32Array<ArrayBuffer>; bodyLufs: number };

export type OwnMusicDeps = {
  flags: Pick<FeatureFlags, "music">;
  rows: Pick<typeof musicTracksRepo, "get" | "list" | "clear">;
  read: (id: string) => Promise<{ left: Float32Array<ArrayBuffer>; right: Float32Array<ArrayBuffer> } | undefined>;
  /** Removes `music/` and everything in it. */
  removeAll: () => Promise<void>;
};

export function createOwnMusic(deps: OwnMusicDeps): {
  ownMusicOf: (id: string) => Promise<OwnMusic | undefined>;
  ownTracks: () => Promise<MusicTrackRow[]>;
  removeOwnMusic: () => Promise<void>;
} {
  async function ownMusicOf(id: string): Promise<OwnMusic | undefined> {
    if (!deps.flags.music) {
      return undefined;
    }
    try {
      const row = await deps.rows.get(id);
      if (row === undefined) {
        return undefined;
      }
      const pcm = await deps.read(id);
      if (pcm === undefined || pcm.left.length === 0 || pcm.left.length !== pcm.right.length) {
        return undefined;
      }
      return { left: pcm.left, right: pcm.right, bodyLufs: row.bodyLufs };
    } catch {
      return undefined;
    }
  }

  /** The tracks the list shows, oldest first (so "Your track 1" stays the first one added). None when storage fails. */
  async function ownTracks(): Promise<MusicTrackRow[]> {
    if (!deps.flags.music) {
      return [];
    }
    return deps.rows.list().catch(() => []);
  }

  /**
   * Every own track: the PCM first, then the rows (a row without its PCM reads as gone anyway).
   *
   * V6.7 QT8 (D-762: "deleting the account removes them all"). The PCM goes
   * whatever the flag: after a roll-back (the flag off, §15.6) the files are
   * still on this computer and no build shows them. The rows go only with the
   * flag (without it structure 5 is never opened, D-762). Both are tried: a
   * folder that cannot be removed does not keep the rows, and still rejects.
   */
  async function removeOwnMusic(): Promise<void> {
    try {
      await deps.removeAll();
    } finally {
      if (deps.flags.music) {
        await deps.rows.clear();
      }
    }
  }

  return { ownMusicOf, ownTracks, removeOwnMusic };
}

const own = createOwnMusic({
  flags: FEATURES,
  rows: musicTracksRepo,
  read: (id) => opfs.readOwnMusic(id),
  removeAll: () => opfs.remove(opfs.paths.musicRoot()),
});

export const { ownMusicOf, ownTracks, removeOwnMusic } = own;
