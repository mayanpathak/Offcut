// V6.11 (P582; D-1192, D-1193, §9.2): what is taken as a wall and what is
// refused, and why; the size it is kept at; the two ready walls. The browser's
// own reading of a turned photo is looked at in a browser.

import { afterEach, describe, expect, it, vi } from "vitest";

import { createTakeWall, type OpenedWall, WALL_MAX_BYTES, wallSize, wallToDraw } from "./wall-intake";

const store = vi.hoisted(() => ({ walls: new Map<string, Blob>() }));
vi.mock("../persistence/walls-repo", () => ({
  keepWall: () => Promise.resolve(),
  listWalls: () => Promise.resolve([]),
  openWall: (sha16: string) => Promise.resolve(store.walls.get(sha16) ?? null),
  removeWall: () => Promise.resolve(),
}));

const PNG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
const JPEG = [0xff, 0xd8, 0xff, 0xe0];
const text = (words: string): number[] => [...new TextEncoder().encode(words)];
const file = (bytes: number[], more = 0): Blob => new Blob([Uint8Array.from(bytes), new Uint8Array(more)]);

function intake(size: { w: number; h: number } = { w: 1200, h: 2000 }, more: { opens?: boolean; keep?: () => Promise<void> } = {}) {
  const [kept, sizes, closed]: [string[], object[], number[]] = [[], [], []];
  const picture: OpenedWall = { ...size, jpeg: (at) => (sizes.push(at), Promise.resolve(new Blob([JSON.stringify(at)]))), close: () => closed.push(1) }; // prettier-ignore
  const take = createTakeWall({
    open: () => (more.opens === false ? Promise.reject(new DOMException("x", "InvalidStateError")) : Promise.resolve(picture)),
    keep: (sha16) => (kept.push(sha16), more.keep?.() ?? Promise.resolve()),
  });
  return { take, kept, sizes, closed };
}

describe("what is taken", () => {
  it.each([
    ["JPEG", JPEG],
    ["PNG", PNG],
    ["WebP", text("RIFF\0\0\0\0WEBPVP8 ")],
  ])("a %s, whatever its name says; it is known by the hash of what is kept", async (_, head) => {
    const { take, kept, closed } = intake();
    const taken = await take(file(head));
    expect(taken).toEqual({ sha16: kept[0], small: false });
    expect([kept[0]?.length, closed.length]).toEqual([16, 1]);
  });

  it.each<[string, Blob, string]>([
    ["an iPhone's photo", file([0, 0, 0, 24, ...text("ftypheic")]), "heic"],
    ["an iPhone's photo, the other mark", file([0, 0, 0, 24, ...text("ftypmif1")]), "heic"],
    ["a film", file([0, 0, 0, 24, ...text("ftypisom")]), "kind"],
    ["a drawing that can carry scripts", file(text("<svg xmlns=''>")), "kind"],
    ["nothing", file([]), "unreadable"],
    ["over 20 MB", file(JPEG, WALL_MAX_BYTES - 3), "too_big"],
  ])("refused: %s", async (_, blob, refused) => {
    const { take, kept } = intake();
    expect(await take(blob)).toEqual({ refused });
    expect(kept).toEqual([]);
  });

  it("20 MB to the byte is taken; begins like a picture and is none: unreadable; a full disk is said as what it is", async () => {
    expect(await intake().take(file(JPEG, WALL_MAX_BYTES - 4))).toMatchObject({ small: false });
    expect(await intake({ w: 1, h: 1 }, { opens: false }).take(file(JPEG))).toEqual({ refused: "unreadable" });
    const full = intake({ w: 900, h: 900 }, { keep: () => Promise.reject(Object.assign(new Error("full"), { kind: "quota" })) });
    expect(await full.take(file(JPEG))).toEqual({ refused: "no_room" });
    expect(full.closed).toHaveLength(1);
  });

  it("small: under 720 on its short side", async () => {
    expect(await intake({ w: 719, h: 1280 }).take(file(JPEG))).toMatchObject({ small: true });
    expect(await intake({ w: 1280, h: 720 }).take(file(JPEG))).toMatchObject({ small: false });
  });
});

it.each([
  ["a tall one as it is", { w: 941, h: 1672 }, { w: 941, h: 1672 }],
  ["a phone's photo, smaller", { w: 3024, h: 4032 }, { w: 2160, h: 2880 }],
  ["exactly enough", { w: 1632, h: 2880 }, { w: 1632, h: 2880 }],
  ["a wide one stays wide and still fills the height", { w: 6000, h: 4000 }, { w: 4320, h: 2880 }],
  ["a very wide one ends at the longest side", { w: 20000, h: 3000 }, { w: 5760, h: 864 }],
])("the size it is kept at: %s", (_, from, to) => {
  expect(wallSize(from)).toEqual(to);
});

describe("a wall to draw", () => {
  afterEach(() => vi.unstubAllGlobals());
  const answers = (status: number, type: string) => {
    const get = vi.fn<typeof fetch>(() => Promise.resolve(new Response(new Blob(["x"], { type }), { status })));
    vi.stubGlobal("fetch", get);
    return get;
  };

  it("the person's own, or nothing when it was removed; nothing is fetched", async () => {
    const get = answers(200, "image/jpeg");
    const picture = new Blob(["own"]);
    store.walls.set("a".repeat(16), picture);
    const wall = await wallToDraw({ kind: "own", sha16: "a".repeat(16) });
    expect(wall?.picture).toBe(picture);
    expect(wall?.area).toHaveLength(2);
    expect(await wallToDraw({ kind: "own", sha16: "b".repeat(16) })).toBeNull();
    expect(get).not.toHaveBeenCalled();
  });

  it("a ready one, from our own address; the page in its place, a refusal or no network is no wall", async () => {
    const get = answers(200, "image/jpeg");
    expect(await wallToDraw({ kind: "ready", name: "bright" })).toMatchObject({ area: [{ x: 0.5, w: 0.3 }] });
    expect(get.mock.calls).toEqual([["/walls/bright.jpg", { credentials: "omit" }]]);
    answers(200, "text/html");
    expect(await wallToDraw({ kind: "ready", name: "shelf" })).toBeNull();
    answers(404, "image/jpeg");
    expect(await wallToDraw({ kind: "ready", name: "shelf" })).toBeNull();
    vi.stubGlobal("fetch", () => Promise.reject(new TypeError("offline")));
    expect(await wallToDraw({ kind: "ready", name: "shelf" })).toBeNull();
  });
});
