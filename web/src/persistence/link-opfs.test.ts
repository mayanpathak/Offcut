import { beforeEach, describe, expect, it, vi } from "vitest";

import { empty, linkPaths, readCaptions, readMeta, videoFile, withFolder, writeCaptions, writeMeta, writtenFile } from "./link-opfs";

const files = new Map<string, Blob>();
const folders = new Set<string>();
const absent = (): DOMException => new DOMException("absent", "NotFoundError");

/** The part of the storage API that `opfs.ts` uses, over a map of paths. */
function folder(at: string): unknown {
  return {
    getDirectoryHandle: (name: string, o?: { create?: boolean }) => {
      const path = `${at}${name}`;
      if (!folders.has(path)) {
        if (o?.create !== true) return Promise.reject(absent());
        folders.add(path);
      }
      return Promise.resolve(folder(`${path}/`));
    },
    getFileHandle: (name: string, o?: { create?: boolean }) => {
      const path = `${at}${name}`;
      if (!files.has(path)) {
        if (o?.create !== true) return Promise.reject(absent());
        files.set(path, new Blob([]));
      }
      return Promise.resolve({
        getFile: () => Promise.resolve(new File([files.get(path) ?? ""], name)),
        createWritable: () => {
          let next = new Blob([]);
          return Promise.resolve({
            write: (data: Blob) => Promise.resolve(void (next = data)),
            close: () => Promise.resolve(void files.set(path, next)),
            abort: () => Promise.resolve(),
          });
        },
      });
    },
    removeEntry: (name: string) => {
      const path = `${at}${name}`;
      if (!folders.delete(path) && !files.has(path)) return Promise.reject(absent());
      for (const key of [...files.keys()]) {
        if (key === path || key.startsWith(`${path}/`)) files.delete(key);
      }
      return Promise.resolve();
    },
  };
}

beforeEach(() => {
  files.clear();
  folders.clear();
  vi.stubGlobal("navigator", { storage: { getDirectory: () => Promise.resolve(folder("")) } });
});

const META = { hashPrefix: "00ff", bytes: 5, madeAt: 1_766_000_000_000, captions: "kept", language: "en" } as const;

function video(text: string): void {
  folders.add("link");
  files.set(linkPaths.video, new Blob([text]));
}

describe("the link folder (D-798)", () => {
  it("holds three files, and each comes back as it was written", async () => {
    expect(Object.values(linkPaths)).toEqual(["link/video.mp4", "link/captions.json", "link/meta.json"]);
    await writeMeta(META);
    expect(await readMeta()).toEqual({ format: 1, ...META });
    const track = { language: "en", words: [{ text: "So,", start_ms: 1, end_ms: 2 }] };
    await writeCaptions(track);
    expect(await readCaptions()).toEqual(track);
    video("video");
    expect(await (await videoFile())?.text()).toBe("video");
    expect(await (await writtenFile()).text()).toBe("video");
  });

  it("the meta holds its fields and nothing that is given beside them", async () => {
    await writeMeta({ ...META, title: "A title", url: "a link" } as typeof META);
    expect(JSON.parse((await files.get(linkPaths.meta)?.text()) ?? "")).toEqual({ format: 1, ...META });
  });

  it("a video that is absent, or not as long as the meta says, is no video", async () => {
    expect(await videoFile()).toBeUndefined();
    await writeMeta(META);
    expect(await videoFile()).toBeUndefined();
    video("vide");
    expect(await videoFile()).toBeUndefined();
  });

  it("another format, half a file and a missing field read as absent", async () => {
    folders.add("link");
    for (const text of [JSON.stringify({ format: 2, ...META }), '{"format":1,"hash', "null", JSON.stringify({ format: 1, bytes: 5 }), JSON.stringify({ format: 1, ...META, captions: "fine" })]) {
      files.set(linkPaths.meta, new Blob([text]));
      expect(await readMeta(), text).toBeUndefined();
    }
    expect(await readCaptions()).toBeUndefined();
  });

  it("`empty` removes everything, and an absent folder is no error", async () => {
    await writeMeta(META);
    video("video");
    await empty();
    expect(files.size).toBe(0);
    await empty();
    expect(await readMeta()).toBeUndefined();
  });
});

describe("withFolder (D-819)", () => {
  it("runs the work while no other tab holds the folder, and says so when one does", async () => {
    const asked: unknown[] = [];
    let free = true;
    const request = (name: string, options: unknown, run: (lock: object | null) => Promise<unknown>) => {
      asked.push([name, options]);
      return run(free ? {} : null);
    };
    vi.stubGlobal("navigator", { ...navigator, locks: { request } });
    const work = vi.fn(() => Promise.resolve("done"));
    expect(await withFolder(work)).toBe("done");
    free = false;
    expect(await withFolder(work)).toBe("taken");
    expect(work).toHaveBeenCalledOnce();
    expect(asked[0]).toEqual(["offcut-link-folder", { ifAvailable: true }]);
  });
});
