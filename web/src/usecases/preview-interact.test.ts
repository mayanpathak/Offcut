// V6.5 (v6.5implementation D-640; P284): what a press on the preview drags
// once it moves. A frame shown whole or split has no crop to move: a press
// on its picture drags nothing, and the captions drag as in any frame.

import { describe, expect, it, vi } from "vitest";

vi.mock("../workers/pool", () => ({ pool: {}, WorkerCallError: class extends Error {} }));

import { dragOf, type Hit } from "./preview-interact";

const rect = { x: 0.1, y: 0.4, w: 0.8, h: 0.15 };

describe("dragOf", () => {
  it("drags the caption block from a word and from the block", () => {
    expect(dragOf({ kind: "word", word: 3 as never, rect })).toBe("captions");
    expect(dragOf({ kind: "captions", rect })).toBe("captions");
  });

  it("drags the video from the 9:16 crop", () => {
    expect(dragOf({ kind: "video" })).toBe("video");
  });

  it("drags nothing from the picture of a frame shown whole or split", () => {
    const hit: Hit = { kind: "picture" };
    expect(dragOf(hit)).toBeNull();
  });
});
