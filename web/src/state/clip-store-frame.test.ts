// V6.5 (v6.5implementation D-641, DC-9; P278): the keys of the clip's path in
// the clip store, and the member every `setScene` of the clip carries.

import { beforeEach, describe, expect, it } from "vitest";

import type { ClipId, ClipInfo, FrameKey } from "../gen/domain";
import { accepted, begin, reset, sceneFrame, setFrame, useClipStore } from "./clip-store";

const NO_CLIP = useClipStore.getState();
const clipOf = (name: string): ClipId => ({ id: name } as unknown as { id: ClipId }).id;
const KEYS = [{ at: 0, cx: 0.3, cut: true, layout: { kind: "single" }, zone: null }] as unknown as FrameKey[];

beforeEach(() => {
  useClipStore.setState(NO_CLIP, true);
  begin(clipOf("clip-1"), "user");
  accepted({ duration: 1_000 } as unknown as ClipInfo);
});

describe("the clip's path in the store", () => {
  it("a clip has none until it is set, and a scene then carries no member for it", () => {
    expect(useClipStore.getState()).not.toHaveProperty("frame");
    expect(sceneFrame()).toEqual({});
    expect(Object.keys(sceneFrame())).toEqual([]);
  });

  it("set, every scene carries a copy of the keys; unset or empty, none again", () => {
    setFrame(KEYS);
    expect(sceneFrame()).toEqual({ frame: KEYS });
    expect(sceneFrame().frame).not.toBe(KEYS);
    setFrame([]);
    expect(useClipStore.getState()).not.toHaveProperty("frame");
    setFrame(KEYS);
    setFrame(undefined);
    expect(sceneFrame()).toEqual({});
  });

  it("Start over and the next clip keep nothing of it", () => {
    setFrame(KEYS);
    reset();
    expect(useClipStore.getState()).not.toHaveProperty("frame");
    begin(clipOf("clip-2"), "user");
    expect(sceneFrame()).toEqual({});
    expect(useClipStore.getState().clipId).toBe("clip-2");
  });
});
