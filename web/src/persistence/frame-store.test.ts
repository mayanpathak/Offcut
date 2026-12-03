// V6.5 (v6.5implementation D-643, §11; P278): a clip's path as a file, on an
// origin private file system kept in memory: written under another name and
// moved, never made for a clip that is gone, and read back only when it is a
// path of this version.

import { beforeEach, describe, expect, it, vi } from "vitest";

import type { ClipId, FrameKey } from "../gen/domain";
import { FRAME_FILE_VERSION, read, type StoredFrame, write } from "./frame-store";
import { paths, remove } from "./opfs";

type Dir = { dirs: Map<string, Dir>; files: Map<string, string> };

const root: Dir = { dirs: new Map(), files: new Map() };
/** Every name a file was written or moved under, in order. */
const log: string[] = [];
const fail = { write: false, move: false };

const absent = (): DOMException => new DOMException("absent", "NotFoundError");

function fileHandle(dir: Dir, name: string) {
  return {
    kind: "file",
    getFile: () => {
      const text = dir.files.get(name);
      return text === undefined ? Promise.reject(absent()) : Promise.resolve({ text: () => Promise.resolve(text) });
    },
    createWritable: () => {
      let pending = "";
      return Promise.resolve({
        write: (data: string) => {
          if (fail.write) {
            return Promise.reject(new DOMException("full", "QuotaExceededError"));
          }
          pending = data;
          return Promise.resolve();
        },
        close: () => {
          dir.files.set(name, pending);
          log.push(`write ${name}`);
          return Promise.resolve();
        },
        abort: () => Promise.resolve(),
      });
    },
    move: (to: { dir: Dir }, as: string) => {
      const text = dir.files.get(name);
      if (fail.move || text === undefined) {
        return Promise.reject(absent());
      }
      dir.files.delete(name);
      to.dir.files.set(as, text);
      log.push(`move ${name} ${as}`);
      return Promise.resolve();
    },
  };
}

function dirHandle(dir: Dir): unknown {
  return {
    kind: "directory",
    dir,
    getDirectoryHandle: (name: string, o?: { create?: boolean }) => {
      let inner = dir.dirs.get(name);
      if (inner === undefined) {
        if (o?.create !== true) {
          return Promise.reject(absent());
        }
        inner = { dirs: new Map(), files: new Map() };
        dir.dirs.set(name, inner);
      }
      return Promise.resolve(dirHandle(inner));
    },
    getFileHandle: (name: string, o?: { create?: boolean }) => {
      if (!dir.files.has(name)) {
        if (o?.create !== true) {
          return Promise.reject(absent());
        }
        dir.files.set(name, "");
      }
      return Promise.resolve(fileHandle(dir, name));
    },
    removeEntry: (name: string) => {
      if (!dir.dirs.delete(name) && !dir.files.delete(name)) {
        return Promise.reject(absent());
      }
      return Promise.resolve();
    },
  };
}

const CLIP = ({ id: "clip-1" } as unknown as { id: ClipId }).id;
const KEYS = [
  { at: 0, cx: 0.3, cut: true, layout: { kind: "single" }, zone: { eyes_y: 0.3, mouth_y: 0.45, height: 0.4 } },
  { at: 4_000, cx: 0.62, cut: false, layout: { kind: "single" }, zone: null },
] as unknown as FrameKey[];
const FRAME: StoredFrame = { keys: KEYS, outcome: "ok", found: [0, 1_000, 2_000] };

/** The clip's directory, as the import made it: its source file is there. */
function clipDir(): Dir {
  const dir: Dir = { dirs: new Map(), files: new Map([["source", "video"]]) };
  root.dirs.set("clips", { dirs: new Map([[CLIP, dir]]), files: new Map() });
  return dir;
}

beforeEach(() => {
  root.dirs.clear();
  root.files.clear();
  log.length = 0;
  fail.write = false;
  fail.move = false;
  vi.stubGlobal("navigator", { storage: { getDirectory: () => Promise.resolve(dirHandle(root)) } });
});

describe("frame-store", () => {
  it("writes the path under a temporary name, moves it into place, and reads it back", async () => {
    const dir = clipDir();
    expect(await write(CLIP, FRAME)).toBe(true);
    expect(log).toEqual(["write frame.json.tmp", "move frame.json.tmp frame.json"]);
    expect([...dir.files.keys()].sort()).toEqual(["frame.json", "source"]);
    expect(JSON.parse(dir.files.get("frame.json") ?? "")).toEqual({ v: FRAME_FILE_VERSION, keys: KEYS, outcome: "ok", found: [0, 1_000, 2_000] });
    expect(paths.clipFrame(CLIP)).toBe("clips/clip-1/frame.json");
    expect(await read(CLIP)).toEqual(FRAME);
    // A late path says so, and a path with no key is a file too.
    expect(await write(CLIP, { keys: [], outcome: "none", found: [], late: true })).toBe(true);
    expect(await read(CLIP)).toEqual({ keys: [], outcome: "none", found: [], late: true });
  });

  it("P280a: a path the unhurried pass has read again says so, and only `true` says it", async () => {
    clipDir();
    const whole: StoredFrame = { keys: [], outcome: "partial", found: [0, 5_000], late: true, finished: true };
    expect(await write(CLIP, whole)).toBe(true);
    expect(await read(CLIP)).toEqual(whole);
    // A file that does not say it, or says anything else, is a path not read again yet.
    expect(await write(CLIP, { keys: [], outcome: "partial", found: [], finished: false })).toBe(true);
    expect(await read(CLIP)).toEqual({ keys: [], outcome: "partial", found: [] });
  });

  it("a second write replaces the first, whole", async () => {
    clipDir();
    await write(CLIP, FRAME);
    await write(CLIP, { ...FRAME, keys: KEYS.slice(0, 1), outcome: "partial" });
    expect(await read(CLIP)).toEqual({ keys: KEYS.slice(0, 1), outcome: "partial", found: [0, 1_000, 2_000] });
  });

  it("writes nothing for a clip whose directory is gone, and does not make the directory again", async () => {
    expect(await write(CLIP, FRAME)).toBe(false);
    expect(root.dirs.size).toBe(0);
    // Removed between the pass and its file: the same.
    clipDir();
    await remove(paths.clipDir(CLIP));
    expect(await write(CLIP, FRAME)).toBe(false);
    expect(root.dirs.get("clips")?.dirs.size).toBe(0);
    expect(await read(CLIP)).toBeUndefined();
  });

  it("a device that refuses the write, or the move, leaves no file and is not a failure", async () => {
    const dir = clipDir();
    fail.write = true;
    expect(await write(CLIP, FRAME)).toBe(false);
    fail.write = false;
    fail.move = true;
    expect(await write(CLIP, FRAME)).toBe(false);
    expect([...dir.files.keys()]).toEqual(["source"]);
    expect(await read(CLIP)).toBeUndefined();
    // And a path that was there stays the one that is read.
    fail.move = false;
    await write(CLIP, FRAME);
    fail.move = true;
    expect(await write(CLIP, { ...FRAME, outcome: "partial" })).toBe(false);
    expect(await read(CLIP)).toEqual(FRAME);
  });

  it("removing the clip's directory removes its path", async () => {
    clipDir();
    await write(CLIP, FRAME);
    await remove(paths.clipDir(CLIP));
    expect(await read(CLIP)).toBeUndefined();
  });

  it.each<[string, string]>([
    ["no file", ""],
    ["a torn file", '{"v":1,"keys":[{"at":0,"cx":0.3'],
    ["another version", JSON.stringify({ v: 2, keys: KEYS, outcome: "ok", found: [] })],
    ["no version", JSON.stringify({ keys: KEYS, outcome: "ok", found: [] })],
    ["keys that are not a list", JSON.stringify({ v: 1, keys: "left", outcome: "ok", found: [] })],
    ["a key without its centre", JSON.stringify({ v: 1, keys: [{ at: 0, cut: true }], outcome: "ok", found: [] })],
    ["a key whose time is not a number", JSON.stringify({ v: 1, keys: [{ at: "0", cx: 0.5, cut: true }], outcome: "ok", found: [] })],
    ["an outcome this build does not know", JSON.stringify({ v: 1, keys: KEYS, outcome: "great", found: [] })],
    ["found times that are not numbers", JSON.stringify({ v: 1, keys: KEYS, outcome: "ok", found: ["0"] })],
    ["no found times", JSON.stringify({ v: 1, keys: KEYS, outcome: "ok" })],
    ["not an object", "[]"],
  ])("%s is read as no path", async (_what, text) => {
    const dir = clipDir();
    if (text !== "") {
      dir.files.set("frame.json", text);
    }
    expect(await read(CLIP)).toBeUndefined();
  });
});
