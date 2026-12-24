// @vitest-environment jsdom
// V6.9 P438 (D-937): `startSource()` is the one place a source's wish is made, with `shorts_control` on: untouched
// for a dropped file, the link's waiting draft for a file that came from that link, and before the job starts.

import { beforeEach, expect, it, vi } from "vitest";

import type { SourceInfo } from "../gen/domain";
import type { SavedWish } from "../state/wish-store";

type World = {
  features: Record<"long_video" | "high_res" | "finished_look" | "link_source" | "director" | "shorts_control", boolean>;
  /** The wish in memory at the moment the job starts, by source. */
  atStart: { sourceId: string; saved: unknown }[];
  read: (sourceId: string) => unknown;
};
const world = vi.hoisted(
  (): World => ({
    features: { long_video: true, high_res: true, finished_look: true, link_source: true, director: true, shorts_control: true },
    atStart: [],
    read: () => null,
  }),
);
const LONG = { duration: 1_200_000 } as SourceInfo;
vi.mock("../config/features", () => ({ FEATURES: world.features }));
vi.mock("../workers/pool", () => {
  const long = () => Promise.resolve({ long: LONG });
  return { pool: { media: { routeFile: long, routeConvertFile: long, routeLinkFile: long } }, WorkerCallError: class extends Error {} };
});
vi.mock("../persistence/clips-repo", () => ({ hashPrefix: () => Promise.resolve("hash") }));
vi.mock("../persistence/opfs", () => ({ freeBytes: () => Promise.resolve(100e9) }));
vi.mock("../persistence/sources-repo", () => ({ removeAll: () => Promise.resolve(), put: () => Promise.resolve() }));
vi.mock("../persistence/source-shorts", () => ({ currentShorts: () => Promise.resolve(null), removeReplacedShorts: () => Promise.resolve() }));
vi.mock("../state/cloud-store", () => ({ settledAvailability: () => Promise.resolve("available") }));
vi.mock("./cancel-job", () => ({ releaseClipIfOpen: () => Promise.resolve() }));
vi.mock("./run-source-pipeline", () => ({
  runSourcePipeline: (record: { sourceId: string }) => {
    world.atStart.push({ sourceId: record.sourceId, saved: world.read(record.sourceId) });
    return Promise.resolve();
  },
}));
vi.mock("../analytics/client", () => ({ track: () => undefined }));
vi.mock("./request-shorts", () => ({ gateAllowance: () => Promise.resolve(null) }));

const { dropSource, startSource } = await import("./import-source");
const { useSourceStore } = await import("../state/source-store");
const { useAuthStore } = await import("../state/auth-store");
const { useCapabilityStore } = await import("../state/capability-store");
const wish = await import("../state/wish-store");
world.read = (sourceId) => wish.savedWish(sourceId);

const file = new File([new Uint8Array(8)], "never-read.mp4");
const UNTOUCHED: SavedWish = { draft: wish.newDraft(), askId: null, askedBody: null, asked: false, note: null };

async function start(origin?: "link"): Promise<string> {
  expect(await dropSource(file, origin)).toBe("gated");
  await startSource();
  const started = world.atStart.at(-1);
  expect(started).toBeDefined();
  return started?.sourceId ?? "";
}

beforeEach(() => {
  world.features.shorts_control = true;
  world.atStart.length = 0;
  localStorage.clear();
  wish.useWishStore.setState({ sourceId: null, saved: null, waiting: null });
  useSourceStore.setState({ status: "idle" });
  useSourceStore.getState().clear();
  useCapabilityStore.setState({ status: "supported" });
  useAuthStore.setState({ status: "signed_in" });
});

it("the entry is made with the source, untouched, before the job starts", async () => {
  const sourceId = await start();
  expect(world.atStart).toEqual([{ sourceId, saved: UNTOUCHED }]);
  expect(localStorage.getItem(wish.WISH_KEY + sourceId)).toBe(JSON.stringify(UNTOUCHED));
  expect(wish.goesOnByItself(wish.savedWish(sourceId))).toBe(true);
});

it("a link's waiting draft goes to that link's source", async () => {
  wish.editWish(null, { way: "tell", topic: "the demo", count: 2 });
  const waiting = wish.useWishStore.getState().waiting;
  const sourceId = await start("link");
  expect(world.atStart.at(-1)?.saved).toEqual(waiting);
  expect(wish.goesOnByItself(wish.savedWish(sourceId))).toBe(false);
  expect(wish.useWishStore.getState().waiting).toBeNull();
});

it("a dropped file never takes a link's waiting draft", async () => {
  wish.editWish(null, { way: "tell", topic: "the demo", count: 2 });
  await start();
  expect(world.atStart.at(-1)?.saved).toEqual(UNTOUCHED);
  expect(wish.useWishStore.getState().waiting).toBeNull();
});

it("a file dropped after a link's file was put down is a dropped file", async () => {
  expect(await dropSource(file, "link")).toBe("gated");
  wish.editWish(null, { way: "tell", topic: "the demo" });
  await start();
  expect(world.atStart.at(-1)?.saved).toEqual(UNTOUCHED);
});

it("another video removes the old entry", async () => {
  const first = await start();
  wish.editWish(first, { way: "tell", count: 4 });
  useSourceStore.setState({ status: "idle" });
  useSourceStore.getState().clear();
  const second = await start();
  expect(second).not.toBe(first);
  expect(localStorage.getItem(wish.WISH_KEY + first)).toBeNull();
  expect(world.atStart.at(-1)?.saved).toEqual(UNTOUCHED);
});

it("with the flag off nothing is made and nothing is kept on the device", async () => {
  world.features.shorts_control = false;
  const sourceId = await start();
  expect(world.atStart).toEqual([{ sourceId, saved: null }]);
  expect(localStorage.length).toBe(0);
});
