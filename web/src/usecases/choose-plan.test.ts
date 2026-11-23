// V6.3 (v6.3implementation D-521, known issue 8): `startPlan` says when a plan
// request is out, so the processing card can show "Planning the edit": set
// while the request is out, `answered` when it comes back however it ends,
// and never set when no request is made (the switch off, signed out, a
// stored plan) or when the clip is no longer processing.

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { ClipInfo, Prosody, Transcript } from "../gen/domain";
import { type ClipState, useClipStore } from "../state/clip-store";
import { setPlanSwitch } from "../state/plan-store";
import { startPlan } from "./choose-plan";

type Fakes = { reason: "off" | "signed_out" | "offline" | undefined; stored: unknown; during: unknown[] };
const m = vi.hoisted((): Fakes => ({ reason: undefined, stored: undefined, during: [] }));

vi.mock("../analytics/client", () => ({ track: () => undefined }));
vi.mock("./request-plan", () => ({
  reasonNotToAsk: () => m.reason,
  planFor: async () => {
    // What the card can read while the request is out.
    m.during.push(useClipStore.getState().planning);
    await Promise.resolve();
    return m.reason === undefined ? { source: "rules", why: "failed" } : { source: "rules", why: m.reason };
  },
}));
vi.mock("../persistence/plans-repo", () => ({ get: () => Promise.resolve(m.stored), put: () => Promise.resolve() }));

const transcript = { words: [], sentences: [], numbers: [], model_version: "test" } as unknown as Transcript;
const prosody = {} as unknown as Prosody;
const { duration } = { duration: 20_000 } as unknown as ClipInfo;

/** The clip store with `status`, and without `planning` (optional fields are left out, never `undefined`). */
function clipAt(status: ClipState["status"]): void {
  const next: ClipState = { ...useClipStore.getState(), status, stage: "detect_scene" };
  delete next.planning;
  useClipStore.setState(next, true);
}

beforeEach(() => {
  m.reason = undefined;
  m.stored = undefined;
  m.during = [];
  setPlanSwitch(true);
  clipAt("processing");
});

afterEach(() => {
  clipAt("idle");
});

describe("startPlan and the card's plan step", () => {
  it("a request that goes out is `asking` while out and `answered` once back", async () => {
    const planned = await startPlan("c1" as never, transcript, prosody, duration, new AbortController().signal);
    expect("choice" in planned && planned.asked).toBe(true);
    expect(m.during).toEqual(["asking"]);
    expect(useClipStore.getState().planning).toBe("answered");
  });

  it.each(["off", "signed_out", "offline"] as const)("no request (%s): the card keeps its four steps", async (reason) => {
    m.reason = reason;
    await startPlan("c1" as never, transcript, prosody, duration, new AbortController().signal);
    expect(m.during).toEqual([undefined]);
    expect(useClipStore.getState().planning).toBeUndefined();
  });

  it("a plan kept from an earlier run asks for nothing and shows no step", async () => {
    m.stored = { plan: {}, source: "model", requestedAt: 1, catalog: 2 };
    const planned = await startPlan("c1" as never, transcript, prosody, duration, new AbortController().signal);
    expect("stored" in planned).toBe(true);
    expect(m.during).toEqual([]);
    expect(useClipStore.getState().planning).toBeUndefined();
  });

  it("a clip that is no longer processing is not given the step", async () => {
    clipAt("ready");
    await startPlan("c1" as never, transcript, prosody, duration, new AbortController().signal);
    expect(useClipStore.getState().planning).toBeUndefined();
  });
});
