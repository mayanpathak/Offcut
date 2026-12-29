// V6.11 (P577; D-1178, D-1209, §6.2, §6.4): the record of a short's new background and the sweep, over a clips store,
// folders and Web Locks in memory. The guard is tried member by member: one that is wrong is no record, and then no
// file is swept.

import { beforeEach, describe, expect, it, vi } from "vitest";

import type { ClipId, ClipInfo } from "../gen/domain";
import type { CutFiles, Cutter, TitleRecord } from "../workers/bake/bake-protocol";
import * as opfs from "./opfs";
import {
  type BackgroundRecord,
  changeRoom,
  markRunning,
  newRoomId,
  partTimes,
  readRoom,
  type RoomRecord,
  roomNeeded,
  sweepHeld,
  sweepRoom,
  unmarkRunning,
  whileRoomHeld,
  withBackground,
  withCut,
  withoutBackground,
  withTitle,
} from "./room-files";
import type { ClipRecord } from "./schema";

type Stored = { schemaVersion: number; value: ClipRecord };
const db = vi.hoisted(() => ({ rows: new Map<string, unknown>(), fails: undefined as DOMException | undefined, between: undefined as (() => void) | undefined }));
vi.mock("./db", () => ({
  openDb: () =>
    db.fails !== undefined
      ? Promise.reject(db.fails)
      : Promise.resolve({
          get: (_: string, key: string) => Promise.resolve(structuredClone(db.rows.get(key))),
          delete: (_: string, key: string) => Promise.resolve(void db.rows.delete(key)),
          // IndexedDB runs one writing transaction after the other: another tab's write lies before or after this one.
          transaction: () => {
            db.between?.();
            return {
              store: {
                get: (key: string) => Promise.resolve(structuredClone(db.rows.get(key))),
                put: (value: unknown, key: string) => Promise.resolve(void db.rows.set(key, structuredClone(value))),
              },
              done: Promise.resolve(),
            };
          },
        }),
}));

const disk = vi.hoisted(() => ({ files: new Set<string>(), open: new Set<string>(), removed: [] as string[] }));
vi.mock("./opfs", async (original) => {
  const real = await original<typeof import("./opfs")>();
  return {
    ...real,
    list: (dir: string) => Promise.resolve([...new Set([...disk.files].filter((path) => path.startsWith(`${dir}/`)).map((path) => path.slice(dir.length + 1).split("/")[0]))]),
    size: (path: string) => Promise.resolve(disk.files.has(path) ? 0 : null),
    fileHandle: (path: string) => Promise.resolve(void disk.files.add(path)),
    remove: (path: string) => {
      const under = [...disk.files].filter((file) => file === path || file.startsWith(`${path}/`));
      if (under.some((file) => disk.open.has(file))) {
        return Promise.reject(new real.OpfsError("io", new DOMException("in use", "NoModificationAllowedError")));
      }
      under.forEach((file) => disk.files.delete(file));
      disk.removed.push(path);
      return Promise.resolve();
    },
  };
});

const held = new Set<string>();
vi.stubGlobal("navigator", {
  locks: {
    request: async (name: string, _: object, work: (lock: object | null) => Promise<unknown>) => {
      if (held.has(name)) {
        return work(null);
      }
      held.add(name);
      try {
        return await work({ name });
      } finally {
        held.delete(name);
      }
    },
  },
});

const clipOf = (name: string): ClipId => ({ id: name } as unknown as { id: ClipId }).id;
const ID = clipOf("a-clip");
const ROOM = `clips/${ID}/room`;
const NEW = "00112233445566ff";
const OLD = "ffeeddccbbaa0099";
const cutOf = (cutter: Cutter): CutFiles => ({
  cutter,
  parts: [0, 1].map((n) => ({ matte: `${ROOM}/cut-${cutter}/${String(n)}.mp4`, fix: `${ROOM}/cut-${cutter}/${String(n)}.fix`, frames: 2, width: 1920, height: 1080, shift: [[0, 0], [0.5, -0.25]] })), // prettier-ignore
  bytes: 1000,
});
const clipInfo = { duration: 9000, display_width: 1088, display_height: 1920, rotation: "r0", orientation: "portrait", is_vfr: false, video_codec_string: "avc1.640C28", audio_codec_string: "mp4a.40.2", audio_sample_rate: 48000, audio_channels: 2 } as unknown as ClipInfo; // prettier-ignore
const backgroundOf = (id: string, cutter: Cutter = "best"): BackgroundRecord => ({
  id,
  on: true,
  wall: { kind: "ready", name: "shelf" },
  place: { s: 1.25, cx: 960, foot: 1000 },
  cutter,
  clipInfo,
  partFiles: [0, 1].map((n) => ({ covers: { start: n * 5000, end: n * 5000 + 5000 }, starts_at: n * 5000, path: `${ROOM}/${id}/${String(n)}.mp4` })) as unknown as BackgroundRecord["partFiles"],
  sizes: [500, 600],
  light: [0.3, 0.2, 0.1],
  bytes: 1100,
});
const titleIn = (folder: string): TitleRecord => ({ on: true, path: `${ROOM}/${folder}/title.bin`, spans: [{ part: 0, fromUs: 0, toUs: 5 }], grid: { w: 27, h: 48, at: [{ atMs: 40, cells: "00ff" }] } });
const whole = (): RoomRecord => ({ v: 1, cuts: { best: cutOf("best") }, background: backgroundOf(NEW), titles: { own: titleIn("title-1"), background: titleIn(NEW) } });
const FILES = [...["0.mp4", "0.fix", "1.mp4", "1.fix"].map((name) => `cut-best/${name}`), `${NEW}/0.mp4`, `${NEW}/1.mp4`, `${NEW}/title.bin`, "title-1/title.bin"].map((name) => `${ROOM}/${name}`);
const SOURCE = [`clips/${ID}/source`, `clips/${ID}/parts/0.mp4`, `clips/${ID}/out48.f32`, "clips/another/room/cut-best/0.mp4"];

function store(room?: unknown, more: Partial<Stored> = {}): void {
  db.rows.set(ID, { schemaVersion: 1, value: { clipId: ID, createdAt: 5, clipInfo, ...(room === undefined ? {} : { room }) }, ...more });
}
const stored = (): (ClipRecord & { soundBed?: unknown }) | undefined => (db.rows.get(ID) as Stored | undefined)?.value;

beforeEach(() => {
  db.rows.clear();
  db.fails = undefined;
  db.between = undefined;
  disk.files = new Set([...SOURCE, ...FILES]);
  disk.open.clear();
  disk.removed = [];
  held.clear();
});

describe("the record", () => {
  it("reads back what was written; a record of before V6.11 has none", async () => {
    store();
    expect(await readRoom(ID)).toBeUndefined();
    expect(await changeRoom(ID, () => whole())).toBe(true);
    expect(await readRoom(ID)).toEqual(whole());
    expect(stored()?.createdAt).toBe(5);
  });

  it.each<[string, (room: RoomRecord & Record<string, unknown>) => unknown]>([
    ["a later version", (r) => ({ ...r, v: 2 })],
    ["no version", ({ v: _v, ...r }) => (_v === 1 ? r : r)],
    ["not an object", () => "room"],
    ["a list", () => []],
    ["a cut under the other cutter's name", (r) => ({ ...r, cuts: { fast: r.cuts?.best } })],
    ["a cut without parts", (r) => ({ ...r, cuts: { best: { ...cutOf("best"), parts: [] } } })],
    ["a shift with one number", (r) => ({ ...r, cuts: { best: { ...cutOf("best"), parts: [{ ...cutOf("best").parts[0], shift: [[1]] }] } } })],
    ["a cutout's path in another clip", (r) => ({ ...r, cuts: { best: { ...cutOf("best"), parts: [{ ...cutOf("best").parts[0], matte: "clips/b/room/cut-best/0.mp4" }] } } })],
    ["a path that climbs out", (r) => ({ ...r, titles: { own: { ...titleIn("x"), path: `${ROOM}/../source` } } })],
    ["a background's file that is the recording's", (r) => ({ ...r, background: { ...backgroundOf(NEW), partFiles: [{ ...backgroundOf(NEW).partFiles[0], path: `clips/${ID}/source` }], sizes: [1] } })],
    ["an id that is none", (r) => ({ ...r, background: { ...backgroundOf(NEW), id: "../x" } })],
    ["no `on`", (r) => ({ ...r, background: { ...backgroundOf(NEW), on: undefined } })],
    ["an unknown wall", (r) => ({ ...r, background: { ...backgroundOf(NEW), wall: { kind: "ready", name: "beach" } } })],
    ["an own wall without its hash", (r) => ({ ...r, background: { ...backgroundOf(NEW), wall: { kind: "own" } } })],
    ["a head without a face", (r) => ({ ...r, background: { ...backgroundOf(NEW), place: { s: 1, cx: 1, foot: 1, head: { top: 1, eyes: 2, mouth: 3, face: 0 } } } })],
    ["a place of no size", (r) => ({ ...r, background: { ...backgroundOf(NEW), place: { s: 0, cx: 1, foot: 1 } } })],
    ["fewer sizes than files", (r) => ({ ...r, background: { ...backgroundOf(NEW), sizes: [500] } })],
    ["a light of two numbers", (r) => ({ ...r, background: { ...backgroundOf(NEW), light: [1, 1] } })],
    ["a light that is no number", (r) => ({ ...r, background: { ...backgroundOf(NEW), light: [1, 1, NaN] } })],
    ["no facts of the files", (r) => ({ ...r, background: { ...backgroundOf(NEW), clipInfo: { duration: 1 } } })],
    ["a title without its grid", (r) => ({ ...r, titles: { background: { ...titleIn(NEW), grid: undefined } } })],
  ])("%s is no record, and nothing is swept", async (_, broken) => {
    store(broken(whole()));
    expect(await readRoom(ID)).toBeUndefined();
    const before = [...disk.files];
    await sweepRoom(ID);
    expect([...disk.files]).toEqual(before);
  });

  it("what it does not know of a room it leaves out", async () => {
    store({ ...whole(), extra: 1 });
    expect(await readRoom(ID)).toEqual(whole());
  });

  it("a change is made on what the record holds at that moment, and the rest of the record stays", async () => {
    store();
    db.between = () => {
      const row = db.rows.get(ID) as Stored;
      db.rows.set(ID, { ...row, value: { ...row.value, soundBed: "music", room: { v: 1, cuts: { best: cutOf("best") } } } });
    };
    await changeRoom(ID, (room) => ({ ...room, background: backgroundOf(NEW) }));
    expect(stored()).toMatchObject({ soundBed: "music", createdAt: 5, room: { cuts: { best: { bytes: 1000 } }, background: { id: NEW } } });
  });

  it("nothing is written when the clip is gone, or its room or its record is a later version's", async () => {
    expect(await changeRoom(ID, () => whole())).toBe(false);
    expect(db.rows.size).toBe(0);
    store({ v: 2, more: "of it" });
    expect(await changeRoom(ID, () => whole())).toBe(false);
    expect(stored()?.room).toEqual({ v: 2, more: "of it" });
    store(undefined, { schemaVersion: 2 });
    expect(await changeRoom(ID, () => whole())).toBe(false);
  });

  it("a damaged room of this version is written over; an empty one leaves no member behind", async () => {
    store({ v: 1, cuts: 7 });
    expect(await changeRoom(ID, (room) => ({ ...room, cuts: { fast: cutOf("fast") } }))).toBe(true);
    expect(await readRoom(ID)).toEqual({ v: 1, cuts: { fast: cutOf("fast") } });
    await changeRoom(ID, withoutBackground);
    expect(stored()).not.toHaveProperty("room");
  });

  it("a disk that is full says so", async () => {
    db.fails = new DOMException("", "QuotaExceededError");
    await expect(changeRoom(ID, () => whole())).rejects.toMatchObject({ kind: "quota" });
  });
});

describe("what goes when something new is whole", () => {
  it("a cut without any background is kept", async () => {
    store();
    await changeRoom(ID, (room) => withCut(room, cutOf("fast")));
    expect(await readRoom(ID)).toEqual({ v: 1, cuts: { fast: cutOf("fast") } });
  });

  it("another cutter's cut: the unused one goes, the one that the background uses stays", () => {
    expect(withCut({ v: 1, cuts: { best: cutOf("best") } }, cutOf("fast")).cuts).toEqual({ fast: cutOf("fast") });
    expect(withCut(whole(), cutOf("fast")).cuts).toEqual({ best: cutOf("best"), fast: cutOf("fast") });
    expect(withCut(whole(), { ...cutOf("best"), bytes: 7 }).cuts).toEqual({ best: { ...cutOf("best"), bytes: 7 } });
  });

  it("a new background: the other cutter's cut and the title over the old room go, the own room's title stays", () => {
    const both = withCut(whole(), cutOf("fast"));
    expect(withBackground(both, backgroundOf(OLD, "fast"))).toEqual({ v: 1, cuts: { fast: cutOf("fast") }, background: backgroundOf(OLD, "fast"), titles: { own: titleIn("title-1") } });
  });

  it("a title of one room leaves the other room's", () => {
    const { own } = whole().titles ?? {};
    expect(withTitle({ v: 1, titles: { ...(own === undefined ? {} : { own }) } }, "background", titleIn("title-2")).titles).toEqual({ own, background: titleIn("title-2") });
    expect(withTitle({ v: 1 }, "own", titleIn("title-1"))).toEqual({ v: 1, titles: { own: titleIn("title-1") } });
  });

  // P601 (4A-11): "off" is the person's word for this short, not for one wall.
  it("a title that was switched off is off over the next background too", () => {
    const room = { ...whole(), titles: { own: titleIn("title-1"), background: { ...titleIn(OLD), on: false } } };
    expect(withBackground(room, backgroundOf(OLD, "fast")).titles).toEqual(room.titles);
    expect(withBackground({ ...room, titles: { background: room.titles.background } }, backgroundOf(OLD, "fast")).titles).toEqual({ background: room.titles.background });
  });

  it("the background deleted: its cuts and its title go, the own room's title stays", () => {
    expect(withoutBackground(whole())).toEqual({ v: 1, titles: { own: titleIn("title-1") } });
  });
});

describe("the sweep", () => {
  it("removes what no record names, a folder at a time or a single file, and nothing outside `room/`", async () => {
    const left = [`${OLD}/0.mp4`, "cut-fast/0.mp4", "cut-fast/0.fix", "cut-best/2.mp4", "title-9/title.bin"].map((name) => `${ROOM}/${name}`);
    left.forEach((path) => disk.files.add(path));
    store(whole());
    expect(await sweepRoom(ID)).toBe("swept");
    expect([...disk.files].sort()).toEqual([...SOURCE, ...FILES].sort());
    expect(disk.removed.sort()).toEqual([`${ROOM}/${OLD}`, `${ROOM}/cut-fast`, `${ROOM}/cut-best/2.mp4`, `${ROOM}/title-9`].sort());
  });

  it("a clip without any room: the whole of what an unfinished bake left goes", async () => {
    store();
    await sweepRoom(ID);
    expect([...disk.files]).toEqual(SOURCE);
  });

  it("nothing is swept when the clip's record is gone, or cannot be read", async () => {
    await sweepRoom(ID);
    expect(disk.files.size).toBe(SOURCE.length + FILES.length);
    db.fails = new DOMException("", "UnknownError");
    await expect(sweepRoom(ID)).rejects.toMatchObject({ kind: "io" });
    expect(disk.files.size).toBe(SOURCE.length + FILES.length);
    expect(held.size).toBe(0);
  });

  it("only the tab that gets the room at once: a bake that runs elsewhere keeps its files", async () => {
    store();
    const done = await whileRoomHeld(ID, async () => {
      await markRunning(ID);
      const other = await sweepRoom(ID);
      return [other, disk.files.size];
    });
    expect(done).toEqual(["taken", SOURCE.length + FILES.length + 1]);
  });

  it("a mark that is found means that a bake was not finished; it is said once", async () => {
    store();
    await markRunning(ID);
    expect(await sweepRoom(ID)).toBe("unfinished");
    expect(await sweepRoom(ID)).toBe("swept");
  });

  it("the sweep of the tab that is baking leaves its own mark", async () => {
    store(whole());
    await markRunning(ID);
    await sweepHeld(ID);
    expect(disk.files.has(`${ROOM}/running`)).toBe(true);
    await unmarkRunning(ID);
    expect(disk.files.has(`${ROOM}/running`)).toBe(false);
  });

  it("a file that is open stays, and the others go", async () => {
    [`${OLD}/0.mp4`, "cut-fast/0.mp4"].forEach((name) => disk.files.add(`${ROOM}/${name}`));
    disk.open.add(`${ROOM}/${OLD}/0.mp4`);
    store(whole());
    expect(await sweepRoom(ID)).toBe("swept");
    expect([...disk.files].filter((path) => !SOURCE.includes(path) && !FILES.includes(path))).toEqual([`${ROOM}/${OLD}/0.mp4`]);
  });
});

describe("the numbers", () => {
  it("a minute asks for 195 MB, 156 with a cut that is there", () => {
    expect([roomNeeded(60_000, false), roomNeeded(60_000, true), roomNeeded(0, false)]).toEqual([195_000_000, 156_000_000, 0]);
  });

  it("a stretch of the source in each file that holds it, by where the file starts", () => {
    const files = [
      { covers: { start: 1000, end: 6000 }, starts_at: 800 },
      { covers: { start: 9000, end: 12_000 }, starts_at: 9000 },
    ] as unknown as Parameters<typeof partTimes>[0];
    expect(partTimes(files, 1000, 2000)).toEqual([{ part: 0, fromUs: 200_000, toUs: 1_200_000 }]);
    expect(partTimes(files, 5000, 10_000)).toEqual([
      { part: 0, fromUs: 4_200_000, toUs: 5_200_000 },
      { part: 1, fromUs: 0, toUs: 1_000_000 },
    ]);
    expect(partTimes(files, 6000, 9000)).toEqual([]);
  });

  it("an id is 16 hex digits that a path takes", () => {
    const id = newRoomId();
    expect(id).toMatch(/^[0-9a-f]{16}$/);
    expect(opfs.paths.roomBake(ID, id)).toBe(`${ROOM}/${id}`);
  });
});
