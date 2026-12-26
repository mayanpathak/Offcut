// @vitest-environment jsdom
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const did = vi.hoisted(() => ({ said: [] as string[], stopped: [] as (() => void)[] }));
vi.mock("../../usecases/control-preview", async () => {
  const { usePreviewStore } = await import("../../state/preview-store");
  return {
    // As the real one: "playing" until the worker's loop has returned.
    pause: () => {
      did.said.push("pause");
      return new Promise<void>((done) => {
        did.stopped.push(() => {
          if (usePreviewStore.getState().status === "playing") usePreviewStore.setState({ status: "paused" });
          done();
        });
      });
    },
    play: () => {
      did.said.push("play");
      usePreviewStore.setState({ status: "playing" });
      return Promise.resolve();
    },
  };
});

import { usePreviewStore } from "../../state/preview-store";
import { togglePlaying, usePlayStore } from "./use-play";
import { useRest } from "./use-rest";

let root: Root;
let move: (moving: boolean) => void;
const settle = () => act(() => new Promise<void>((r) => { setTimeout(r, 0); }));
const stop = async () => { did.stopped.shift()?.(); await settle(); };

beforeEach(async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  did.said = [];
  did.stopped = [];
  usePreviewStore.setState({ status: "playing" });
  root = createRoot(document.createElement("div"));
  const Probe = () => { move = useRest(); return null; };
  await act(() => { root.render(createElement(Probe)); return Promise.resolve(); });
});
afterEach(async () => {
  await act(() => { root.unmount(); return Promise.resolve(); });
  vi.unstubAllGlobals();
});

describe("the video while the sheet moves", () => {
  it("rests once, however often the sheet says so, and plays on when it stands", async () => {
    move(true);
    move(true);
    await stop();
    expect(did.said).toEqual(["pause"]);
    move(false);
    await settle();
    expect(did.said).toEqual(["pause", "play"]);
  });

  it("waits for its own stop when the sheet stands first", async () => {
    move(true);
    move(false);
    await settle();
    expect(did.said).toEqual(["pause"]);
    await stop();
    expect(did.said).toEqual(["pause", "play"]);
  });

  it("stays at rest when the sheet is taken again on its way, and plays on once", async () => {
    move(true);
    move(false);
    move(true);
    await stop();
    expect(did.said).toEqual(["pause"]);
    move(false);
    await settle();
    expect(did.said).toEqual(["pause", "play"]);
  });

  it("never starts a video that was paused, stopped or not there", async () => {
    for (const status of ["paused", "stopped", "detached"] as const) {
      usePreviewStore.setState({ status });
      move(true);
      move(false);
      await settle();
    }
    expect(did.said).toEqual([]);
  });

  it("leaves the video to an export that took it meanwhile", async () => {
    move(true);
    usePreviewStore.setState({ status: "locked" });
    move(false);
    await stop();
    expect(did.said).toEqual(["pause"]);
  });
});

describe("what the button shows while the video rests by itself", () => {
  it("a tap meanwhile means pause: it does not play on", async () => {
    move(true);
    await stop();
    expect(usePlayStore.getState().resting).toBe(true);
    togglePlaying();
    move(false);
    await settle();
    expect(did.said).toEqual(["pause"]);
    expect(usePlayStore.getState()).toEqual({ wish: null, resting: false });
  });

  it("a video that a tap is stopping already does not play on after the sheet", async () => {
    togglePlaying();
    move(true);
    await stop();
    move(false);
    await settle();
    expect(did.said).toEqual(["pause"]);
  });
});
