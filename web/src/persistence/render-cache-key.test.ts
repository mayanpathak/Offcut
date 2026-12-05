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
