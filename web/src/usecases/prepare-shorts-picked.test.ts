// V6.9 P451 (D-956; the founder at CP 1): a short picked by hand sends nothing at all (plan §12, "What leaves
// the device": "Never"), so the queue does not time its preparation. Every other short is timed as today, and
// with `shorts_control` off a row that carries the mark is timed as today too. `prepareCopied` is faked, as in
// `prepare-shorts.test.ts`.

import { beforeEach, describe, expect, it, vi } from "vitest";

import type { SourceId } from "../persistence/schema";
import * as clipStore from "../state/clip-store";
import { type ListedShort, useShortsStore } from "../state/shorts-store";

const world = vi.hoisted(() => ({
  control: true,
  /** The clips whose preparation fails. */
  fails: new Set<string>(),
  events: [] as { name: string; props?: Record<string, unknown> }[],
}));

vi.mock("../config/features", async (actual) => {
  const real = await actual<typeof import("../config/features")>();
  return { ...real, FEATURES: Object.defineProperty({ ...real.FEATURES }, "shorts_control", { get: () => world.control, enumerable: true }) };
});
vi.mock("./prepare-short", () => ({
  prepareCopied: async (clipId: string) => {
    await Promise.resolve();
    if (world.fails.has(clipId)) {
      clipStore.failed({ code: "E_DSP", stage: "audio_chain", retryable: true });
      return { kind: "failed", code: "E_DSP" };
    }
    // As the clip pipeline leaves the clip store.
    clipStore.accepted({ duration: 1 } as never);
    clipStore.processing("probe_audio", false);
    clipStore.ready({ transcript: {}, prosody: {}, events: [], timeMap: {}, prog48: new Float32Array(1) } as never);
    return { kind: "ready" };
  },
}));
vi.mock("../workers/pool", () => ({
  pool: { render: { closeSession: () => Promise.resolve() }, audio: { notify: () => undefined } },
}));
vi.mock("../persistence/shorts-repo", () => ({ updateState: () => Promise.resolve(undefined) }));
vi.mock("../analytics/client", () => ({ track: (event: { name: string; props?: Record<string, unknown> }) => world.events.push(event) }));

const { allowShorts, prepareShorts } = await import("./prepare-shorts");

const SOURCE = "s1" as SourceId;
const row = (shortId: number, picked?: boolean): ListedShort =>
  ({
    sourceId: SOURCE,
    shortId,
    clipId: `clip-${String(shortId)}`,
    state: "copied",
    kept: false,
    deleted: false,
    spec: {},
    ...(picked === undefined ? {} : { picked }),
  }) as unknown as ListedShort;
const states = () => useShortsStore.getState().rows.map((r) => r.state);
const timings = () => world.events.filter((event) => event.name === "source_stage_timing");
const run = () => prepareShorts(SOURCE, new AbortController().signal);

beforeEach(() => {
  world.control = true;
  world.fails.clear();
  world.events.length = 0;
  allowShorts();
  clipStore.useClipStore.setState(clipStore.useClipStore.getInitialState(), true);
  useShortsStore.getState().clear();
});

describe("the queue's timing event and a short picked by hand (P451)", () => {
  it("a short picked by hand is prepared, and no event of any name is sent", async () => {
    useShortsStore.getState().setRows(SOURCE, [row(0, true)]);
    expect(await run()).toBe("done");
    expect(states()).toEqual(["ready"]);
    expect(world.events).toEqual([]);
  });

  it("a short picked by hand that fails keeps its failure on its card, and still sends nothing", async () => {
    world.fails.add("clip-0");
    useShortsStore.getState().setRows(SOURCE, [row(0, true)]);
    expect(await run()).toBe("done");
    expect(states()).toEqual(["failed"]);
    expect(useShortsStore.getState().rows[0]?.failure).toBe("E_DSP");
    expect(world.events).toEqual([]);
  });

  it("in one pass with other shorts, each of the others is timed as today and the picked one is not", async () => {
    useShortsStore.getState().setRows(SOURCE, [row(0), row(1, true), row(2, false), row(3, true)]);
    expect(await run()).toBe("done");
    expect(states()).toEqual(["ready", "ready", "ready", "ready"]);
    expect(timings().map((event) => [event.props?.stage, event.props?.resumed])).toEqual([
      ["preparing_shorts", false],
      ["preparing_shorts", false],
    ]);
    expect(world.events).toHaveLength(2);
  });

  it("with the control off the mark changes nothing: the short is timed as today", async () => {
    world.control = false;
    useShortsStore.getState().setRows(SOURCE, [row(0, true), row(1)]);
    expect(await run()).toBe("done");
    expect(states()).toEqual(["ready", "ready"]);
    expect(timings()).toHaveLength(2);
    expect(Object.keys(timings()[0]?.props ?? {}).sort()).toEqual(["ms_bucket", "resumed", "stage"]);
  });
});
