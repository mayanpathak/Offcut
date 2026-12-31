// App (docs/app P472, D-1089): the copy that lives through the sign-in. Node's own locks stand for the browser's; each
// "page" is the module loaded anew, and the storage behind them is one.
import { beforeEach, expect, it, vi } from "vitest";

import type * as Waiting from "./phone-waiting";

const disk = vi.hoisted((): { files: Map<string, Blob>; free: number | null; slow: Promise<void> | undefined } => ({ files: new Map(), free: null, slow: undefined }));
vi.mock("../persistence/opfs", () => ({
  freeBytes: () => Promise.resolve(disk.free),
  fileHandle: (path: string) => Promise.resolve({
    createWritable: () => {
      const parts: BlobPart[] = [];
      return Promise.resolve(new WritableStream<BlobPart>({ write: async (part) => { await disk.slow; parts.push(part); }, close: () => { disk.files.set(path, new Blob(parts)); } }));
    },
  }),
  readText: async (path: string) => disk.files.get(path)?.text(),
  getFile: (path: string) => { const file = disk.files.get(path); return file === undefined ? Promise.reject(new Error("no such file")) : Promise.resolve(file); },
  remove: (path: string) => { for (const key of [...disk.files.keys()]) if (key.startsWith(path)) disk.files.delete(key); return Promise.resolve(); },
}));

const pages: (typeof Waiting)[] = [];
/** A page of its own, with the store it reads. */
async function page() {
  vi.resetModules();
  const made = await import("./phone-waiting");
  const { useSourceStore } = await import("../state/source-store");
  pages.push(made);
  return Object.assign({}, made, { source: useSourceStore });
}
const kept = () => [...disk.files.keys()].sort();
const film = new File(["the film"], "holiday.mp4", { type: "video/mp4" });
const still = new Blob(["still"]);
/** The page is closed: the browser gives its lock back. Here the copy goes with it, so it is laid back. */
async function closed(one: typeof Waiting) {
  const files = new Map(disk.files);
  await one.dropWaiting();
  disk.files = files;
}

beforeEach(async () => {
  for (const one of pages.splice(0)) await one.dropWaiting();
  disk.files.clear();
  disk.free = 10 * 1024 ** 3;
  disk.slow = undefined;
  vi.useRealTimers();
});

it("the next page finds the video with its picture, but never its name", async () => {
  const one = await page();
  await one.keepWaiting(film, still);
  expect(kept()).toEqual(["phone-waiting/note.json", "phone-waiting/picture", "phone-waiting/video"]);
  await closed(one);
  const two = await page();
  const found = await two.findWaiting();
  if (found === undefined || found === "not_kept") throw new Error("nothing was found");
  expect(await found.file.text()).toBe("the film");
  expect([found.file.type, found.file.name]).toEqual(["video/mp4", "video"]);
  expect(await found.picture?.text()).toBe("still");
  // On its way: a third page would find nothing, though the file is still there to be read.
  await two.takenWaiting();
  expect(kept()).toEqual(["phone-waiting/picture", "phone-waiting/video"]);
  await two.dropWaiting();
  expect(kept()).toEqual([]);
});

it("a page beside the one that waits takes nothing and removes nothing", async () => {
  const one = await page();
  await one.keepWaiting(film, null);
  const two = await page();
  expect(await two.waitsElsewhere()).toBe(true);
  expect(await one.waitsElsewhere()).toBe(false);
  expect(await two.findWaiting()).toBeUndefined();
  await two.dropWaiting();
  expect(kept()).toContain("phone-waiting/video");
  await one.dropWaiting();
  expect(await two.waitsElsewhere()).toBe(false);
});

it.each([
  ["too large", () => Object.defineProperty(new File(["x"], "a.mp4"), "size", { value: 501 * 1024 ** 2 }), 10 * 1024 ** 3],
  ["no room", () => film, 200 * 1024 ** 2],
  ["a phone that does not say how much room it has", () => film, null],
])("%s: only a note, and the next page asks for the video again", async (_, video, free) => {
  disk.free = free;
  const one = await page();
  await one.keepWaiting(video(), null);
  expect(kept()).toEqual(["phone-waiting/note.json"]);
  await closed(one);
  const two = await page();
  expect(await two.findWaiting()).toBe("not_kept");
  expect(kept()).toEqual([]);
});

it("a page closed in the middle of the copy leaves a note that says so", async () => {
  const one = await page();
  await one.keepWaiting(film, null);
  // As it stands before the last line is written.
  disk.files.set("phone-waiting/note.json", new Blob([JSON.stringify({ at: Date.now(), kept: false, type: "video/mp4" })]));
  await closed(one);
  expect(await (await page()).findWaiting()).toBe("not_kept");
});

it("older than a day: gone at the next start", async () => {
  const one = await page();
  await one.keepWaiting(film, null);
  await closed(one);
  disk.files.set("phone-waiting/note.json", new Blob([JSON.stringify({ at: Date.now() - one.DAY_MS - 1, kept: true, type: "" })]));
  expect(await (await page()).findWaiting()).toBeUndefined();
  expect(kept()).toEqual([]);
});

it("another choice in the middle of a copy: one video, the new one, still held", async () => {
  const one = await page();
  let go = (): void => undefined;
  disk.slow = new Promise((resolve) => { go = resolve; });
  const first = one.keepWaiting(new File(["old"], "a.mp4"), null);
  await new Promise((r) => setTimeout(r, 5));
  void one.dropWaiting();
  const second = one.keepWaiting(film, null);
  go();
  await Promise.all([first, second]);
  expect(await disk.files.get("phone-waiting/video")?.text()).toBe("the film");
  expect(await (await page()).waitsElsewhere()).toBe(true);
});

it("a long video's copy stays until its shorts have their parts", async () => {
  const one = await page();
  await one.keepWaiting(film, null);
  one.source.setState({ status: "gated" });
  one.dropWhenRead();
  for (const status of ["extracting_audio", "transcribing", "paused", "directing", "copying_parts"] as const) one.source.setState({ status });
  await new Promise((r) => setTimeout(r, 5));
  expect(kept()).toContain("phone-waiting/video");
  one.source.setState({ status: "preparing_shorts" });
  await vi.waitFor(() => { expect(kept()).toEqual([]); });
});
