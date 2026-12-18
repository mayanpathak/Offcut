// V6.7 (v6.7implementation D-739, D-753, D-762; P353): your own tracks as this
// computer keeps them: read for the mix, listed, gone, and removed with the
// account, with the storage a fake.

import { describe, expect, it, vi } from "vitest";

import type { MusicTrackRow } from "../persistence/schema";
import { createOwnMusic, type OwnMusicDeps } from "./own-music";

const ID = "0123456789abcdef";
const row = (id: string, addedAt: number): MusicTrackRow => ({ id, durationMs: 151_000, bodyLufs: -16.5, addedAt });
const planes = () => ({ left: new Float32Array(4_800).fill(0.25), right: new Float32Array(4_800).fill(-0.25) });

/** A computer's storage: rows by id and PCM by id, `music/` removed as a whole. */
function storage(music = true) {
  const rows = new Map<string, MusicTrackRow>([[ID, row(ID, 2)], ["fedcba9876543210", row("fedcba9876543210", 1)]]);
  const pcm = new Map<string, ReturnType<typeof planes>>([[ID, planes()], ["fedcba9876543210", planes()]]);
  const order: string[] = [];
  const deps: OwnMusicDeps = {
    flags: { music },
    rows: {
      get: vi.fn((id: string) => Promise.resolve(rows.get(id))),
      list: vi.fn(() => Promise.resolve([...rows.values()].sort((a, b) => a.addedAt - b.addedAt))),
      clear: vi.fn(() => {
        order.push("rows");
        rows.clear();
        return Promise.resolve();
      }),
    },
    read: vi.fn((id: string) => Promise.resolve(pcm.get(id))),
    removeAll: vi.fn(() => {
      order.push("pcm");
      pcm.clear();
      return Promise.resolve();
    }),
  };
  return { deps, rows, pcm, order };
}

describe("own-music (P353)", () => {
  it("reads your track's kept PCM with its row's loudness", async () => {
    const { deps } = storage();
    const own = await createOwnMusic(deps).ownMusicOf(ID);
    expect(own?.bodyLufs).toBe(-16.5);
    expect(own?.left.length).toBe(4_800);
    expect(own?.right[0]).toBe(-0.25);
  });

  it("gone when its row, its PCM or both are gone, or the storage fails (D-753)", async () => {
    const noRow = storage();
    noRow.rows.delete(ID);
    expect(await createOwnMusic(noRow.deps).ownMusicOf(ID)).toBeUndefined();
    const noPcm = storage();
    noPcm.pcm.delete(ID);
    expect(await createOwnMusic(noPcm.deps).ownMusicOf(ID)).toBeUndefined();
    const torn = storage();
    torn.pcm.set(ID, { left: new Float32Array(10), right: new Float32Array(9) });
    expect(await createOwnMusic(torn.deps).ownMusicOf(ID)).toBeUndefined();
    const failing = storage();
    failing.deps.read = () => Promise.reject(new Error("io"));
    expect(await createOwnMusic(failing.deps).ownMusicOf(ID)).toBeUndefined();
  });

  it("lists your tracks oldest first; none when the storage fails", async () => {
    const { deps } = storage();
    expect((await createOwnMusic(deps).ownTracks()).map((t) => t.id)).toEqual(["fedcba9876543210", ID]);
    deps.rows.list = () => Promise.reject(new Error("io"));
    expect(await createOwnMusic(deps).ownTracks()).toEqual([]);
  });

  it("removing your music (the account deleted) takes the PCM, then the rows; every track then reads as gone", async () => {
    const s = storage();
    const own = createOwnMusic(s.deps);
    await own.removeOwnMusic();
    expect(s.order).toEqual(["pcm", "rows"]);
    expect(await own.ownMusicOf(ID)).toBeUndefined();
    expect(await own.ownTracks()).toEqual([]);
  });

  it("without the flag nothing is read or listed, and structure 5 is never opened (D-762)", async () => {
    const { deps } = storage(false);
    const own = createOwnMusic(deps);
    expect(await own.ownMusicOf(ID)).toBeUndefined();
    expect(await own.ownTracks()).toEqual([]);
    await own.removeOwnMusic();
    expect(deps.rows.get).not.toHaveBeenCalled();
    expect(deps.rows.list).not.toHaveBeenCalled();
    expect(deps.rows.clear).not.toHaveBeenCalled();
  });

  it("the account deleted on a build without the flag (a roll-back): the kept files still go, the rows are not touched (QT8)", async () => {
    const s = storage(false);
    await createOwnMusic(s.deps).removeOwnMusic();
    expect(s.order).toEqual(["pcm"]);
    expect(s.deps.removeAll).toHaveBeenCalledTimes(1);
    expect(s.deps.rows.clear).not.toHaveBeenCalled();
  });

  it("a folder that cannot be removed does not keep the rows, and the removal still rejects (QT8)", async () => {
    const s = storage();
    s.deps.removeAll = vi.fn(() => Promise.reject(new Error("io")));
    const own = createOwnMusic(s.deps);
    await expect(own.removeOwnMusic()).rejects.toThrow("io");
    expect(s.order).toEqual(["rows"]);
    expect(await own.ownTracks()).toEqual([]);
  });
});
