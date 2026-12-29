// V6.11 (P582; D-1192, §15.3): a person's walls over folders in memory: their
// order, the six that stay, the ones a short uses; and what goes with an account.

import { beforeEach, expect, it, vi } from "vitest";

import { keepWall, listWalls, openWall, removeWall, removeWallsAndRooms } from "./walls-repo";

const disk = vi.hoisted(() => ({ files: new Map<string, { at: number }>(), clock: 0, locked: "" }));
vi.mock("./opfs", async (original) => {
  const real = await original<typeof import("./opfs")>();
  return {
    ...real,
    list: (dir: string) => Promise.resolve([...new Set([...disk.files.keys()].filter((path) => path.startsWith(`${dir}/`)).map((path) => path.slice(dir.length + 1).split("/")[0]))]),
    getFile: (path: string) => {
      const file = disk.files.get(path);
      return file === undefined ? Promise.reject(new Error("gone")) : Promise.resolve({ lastModified: file.at, path });
    },
    writePoster: (path: string) => {
      disk.clock += 1;
      disk.files.set(path, { at: disk.clock });
      return Promise.resolve();
    },
    remove: (path: string) => {
      if (path === disk.locked) {
        return Promise.reject(new Error("open"));
      }
      [...disk.files.keys()].filter((one) => one === path || one.startsWith(`${path}/`)).forEach((one) => disk.files.delete(one));
      return Promise.resolve();
    },
  };
});
const clips = vi.hoisted(() => ({ all: [] as { clipId: string; room?: unknown }[], fails: false }));
vi.mock("./clips-repo", () => ({ all: () => (clips.fails ? Promise.reject(new Error("no storage")) : Promise.resolve(clips.all)) }));
vi.mock("./room-files", () => ({
  changeRoom: (clipId: string, change: (room: { v: 1 }) => object) => {
    const clip = clips.all.find((one) => one.clipId === clipId);
    expect(change({ v: 1, background: {} } as { v: 1 })).toEqual({ v: 1 });
    delete clip?.room;
    return Promise.resolve(true);
  },
}));

const sha = (n: number): string => n.toString(16).padStart(16, "0");
const JPEG = {} as Blob;
const keep = async (...n: number[]): Promise<void> => {
  for (const one of n) {
    await keepWall(sha(one), JPEG);
  }
};
beforeEach(() => {
  disk.files.clear();
  [disk.clock, disk.locked, clips.all, clips.fails] = [0, "", [], false];
});

it("the newest first; the same picture again is the newest again; what is no wall is not listed", async () => {
  await keep(1, 2, 3, 1);
  disk.files.set("walls/notes.txt", { at: 99 });
  expect(await listWalls()).toEqual([sha(1), sha(3), sha(2)]);
  expect(await openWall(sha(2))).toMatchObject({ path: `walls/${sha(2)}.jpg` });
  await removeWall(sha(2));
  expect([await openWall(sha(2)), await listWalls()]).toEqual([null, [sha(1), sha(3)]]);
});

it("the seventh pushes out the first, unless a short uses it: also one whose record this version cannot read", async () => {
  await keep(1, 2, 3, 4, 5, 6, 7);
  expect(await listWalls()).toEqual([7, 6, 5, 4, 3, 2].map(sha));
  clips.all = [
    { clipId: "a", room: { v: 1, background: { wall: { kind: "own", sha16: sha(2) } } } },
    { clipId: "b", room: { v: 9, later: [sha(3)] } },
    { clipId: "c" },
  ];
  await keep(8);
  expect(await listWalls()).toEqual([8, 7, 6, 5, 4, 3, 2].map(sha));
  await keep(9, 10);
  expect(await listWalls()).toEqual([10, 9, 8, 7, 6, 5, 3, 2].map(sha));
});

it("the shorts cannot be read: nothing is pushed out, and the picture is kept", async () => {
  await keep(1, 2, 3, 4, 5, 6);
  clips.fails = true;
  await keep(7);
  expect(await listWalls()).toHaveLength(7);
});

it("the account goes: the walls, and every room with its member in the record; the videos stay, and one open file stops nothing", async () => {
  await keep(1);
  clips.all = [{ clipId: "a", room: { v: 1 } }, { clipId: "b" }, { clipId: "c", room: { v: 1 } }];
  for (const path of ["clips/a/source.mp4", "clips/a/room/x/0.mp4", "clips/b/parts/0.mp4", "clips/b/room/running", "clips/c/room/cut-best/0.fix"]) {
    disk.files.set(path, { at: 1 });
  }
  disk.locked = "clips/a/room";
  await removeWallsAndRooms();
  expect([...disk.files.keys()]).toEqual(["clips/a/source.mp4", "clips/a/room/x/0.mp4", "clips/b/parts/0.mp4"]);
  expect(clips.all).toEqual([{ clipId: "a" }, { clipId: "b" }, { clipId: "c" }]);
});
