// V6.5 (P277, v6.5implementation D-640, §10): the export cache's key and a clip's path. A scene
// with no path gives the key no member, so the key is the one of before V6.5 (pinned byte for
// byte in usecases/start-export.test.ts); a path, and each other path, is another key.

import { describe, expect, it } from "vitest";

import type { FrameKey } from "../gen/domain";
import { cacheKey, type CacheInputs, canonicalJson } from "./render-cache-repo";

const BASE = {
  sourceHashPrefix: "abc",
  transcript: { words: [], sentences: [], numbers: [], model_version: "test" },
  events: [],
  edit: { word_edits: {}, event_overrides: {}, style: "clean", crop_offset: 0 },
  plan: { format: 1, items: [], cuts: [] },
  timeMap: { segments: [] },
  theme: "default",
  musicId: null,
  profileKind: "creator",
  rendererVersion: "test",
} as unknown as CacheInputs;

const key = (at: number, cx: number, cut: boolean): FrameKey => ({ at, cx, cut, layout: { kind: "single" }, zone: null }) as FrameKey;

describe("the export cache's key and the path (P277)", () => {
  it("with no path the key has no member for it: the key of before V6.5", async () => {
    expect(canonicalJson(BASE)).not.toContain("frame");
    expect(canonicalJson({ ...BASE, frame: undefined })).toBe(canonicalJson(BASE));
    // A member that is there but undefined is left out, as JSON leaves it out.
    expect(await cacheKey({ ...BASE, frame: undefined } as unknown as CacheInputs)).toBe(await cacheKey(BASE));
  });

  it("a path is another key, and so is each other path", async () => {
    const still = { ...BASE, frame: [key(0, 0.3, true)] };
    const moved = { ...BASE, frame: [key(0, 0.31, true)] };
    const longer = { ...BASE, frame: [key(0, 0.3, true), key(2_000, 0.6, false)] };
    const keys = await Promise.all([BASE, still, moved, longer].map(cacheKey));
    expect(new Set(keys).size).toBe(4);
    // The same path made again is the same key.
    expect(await cacheKey({ ...BASE, frame: [key(0, 0.3, true)] })).toBe(keys[1]);
  });
});

// V6.10 (P539, D-1122): the person's brand, in the edit the key holds.
describe("the export cache's key and the brand", () => {
  const branded = (kind: string, brand?: object): CacheInputs =>
    ({ ...BASE, profileKind: kind, edit: { ...BASE.edit, ...(brand === undefined ? {} : { brand }) } }) as unknown as CacheInputs;

  it("on Creator each kit is another key; on Free every kit is the key of none", async () => {
    const kits = [undefined, { main: "#6989d0" }, { main: "#6989d1" }, { main: "#6989d0", font: "heavy" }];
    const creator = await Promise.all(kits.map((kit) => cacheKey(branded("creator", kit))));
    const free = await Promise.all(kits.map((kit) => cacheKey(branded("free", kit))));
    expect(new Set(creator).size).toBe(4);
    expect(new Set(free).size).toBe(1);
    expect(creator).not.toContain(free[0]);
  });

  it("with no kit the key of a fixed clip is the one of before, byte for byte", async () => {
    // Read from the tree before P539 (V6.10's base): the inputs of `BASE`.
    expect(await cacheKey(BASE)).toBe("e200b094281c21a2e92aeea42ee25eb1b43067a20988d607eb3bce1878689c2d");
    expect(await cacheKey({ ...BASE, profileKind: "free" })).toBe("58189c698cc7f9aac48c7ac49ab09842da857e27a4030d167df1dedd947cb07f");
  });
});

// V6.11 (P578b, D-1176, D-1177): the new background, by its id, in the edit the key holds.
describe("the export cache's key and the background", () => {
  const over = (kind: string, more: object = {}): CacheInputs => ({ ...BASE, profileKind: kind, edit: { ...BASE.edit, ...more } }) as unknown as CacheInputs;
  const one = { background: { id: "00112233445566ff" } };
  const two = { background: { id: "ffeeddccbbaa0099" } };

  it("on Creator each background is another key; on Free every one is the key of none, with a brand or without", async () => {
    const edits = [{}, one, two, { ...one, brand: { main: "#6989d0" } }];
    const creator = await Promise.all(edits.map((more) => cacheKey(over("creator", more))));
    const free = await Promise.all(edits.map((more) => cacheKey(over("free", more))));
    expect(new Set(creator).size).toBe(4);
    expect(new Set(free)).toEqual(new Set([await cacheKey({ ...BASE, profileKind: "free" })]));
  });

  it("the edit that was handed in keeps what it had", async () => {
    const inputs = over("free", one);
    await cacheKey(inputs);
    expect(inputs.edit).toMatchObject(one);
  });
});
