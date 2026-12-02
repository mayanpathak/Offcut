// V6.4 (D-585, F-5 A, P262): opening a prepared short, with fake workers and
// the real steps 11 to 14: the calls made, in order (the queue paused, the
// session let go of, the stored voice adopted with its levelled voice, then
// the run); `lvl48` given back by `takeLevel`; no plan request and no chain
// call; nothing written; no clip event. "Back to all shorts" lets go of the
// short and resumes the queue. The real equality (plan, TimeMap, prog48 hash)
// is P268's spec with real workers (A-8, A-15).

import { beforeEach, describe, expect, it, vi } from "vitest";

import type { SourceId } from "../persistence/schema";
import * as clipStore from "../state/clip-store";
import { setPlanSwitch } from "../state/plan-store";
import { type ListedShort, useShortsStore } from "../state/shorts-store";

const m = vi.hoisted(() => ({
  calls: [] as string[],
  events: [] as { name: string }[],
  writes: [] as string[],
  adopted: undefined as { out48: Float32Array; lvl48?: Float32Array } | undefined,
  levelGiven: undefined as Float32Array | null | undefined,
  stored: undefined as Record<string, unknown> | undefined,
  hasLevel: true,
}));

vi.mock("../config/features", async (actual) => {
  const real = await actual<typeof import("../config/features")>();
  // The AI plan and the levelled voice on, as in production (A-8); V6.2's plan path.
  return { ...real, FEATURES: { ...real.FEATURES, ai_plan: true, motion: true, cuts: false } };
});
vi.mock("../analytics/client", () => ({ track: (event: { name: string }) => m.events.push(event) }));
vi.mock("./request-plan", () => ({
  reasonNotToAsk: () => undefined,
  planFor: () => {
    m.calls.push("plan.request");
    return Promise.resolve({ source: "rules", why: "unavailable" });
  },
}));
vi.mock("../persistence/plans-repo", () => ({
  get: () => {
    m.calls.push("plansRepo.get");
    return Promise.resolve(m.stored);
  },
  put: () => {
    m.writes.push("plansRepo.put");
    return Promise.resolve();
  },
}));
vi.mock("../persistence/clips-repo", () => ({
  get: () =>
    Promise.resolve({
      clipId: "short-0",
      clipInfo: { duration: 1_000 },
      short: { sourceKey: "s1", assembly: { parts: [] }, partFiles: [{ path: "clips/short-0/parts/0.mp4" }] },
    }),
}));
vi.mock("../persistence/transcript-repo", () => ({
  get: () => Promise.resolve({ transcript: { words: [], sentences: [], numbers: [], model_version: "m" }, prosody: {} }),
  put: () => {
    m.writes.push("transcriptRepo.put");
    return Promise.resolve();
  },
}));
vi.mock("../persistence/edits-repo", () => ({
  get: () => Promise.resolve({ editState: { word_edits: {}, event_overrides: {}, style: "bold", crop_offset: 0, caption_position: 1, highlight_numbers: true } }),
  put: () => {
    m.writes.push("editsRepo.put");
    return Promise.resolve();
  },
}));
vi.mock("../persistence/opfs", () => ({
  readAudio: () => {
    m.calls.push("opfs.readAudio");
    return Promise.resolve(new Float32Array(48));
  },
  readLevel: () => {
    m.calls.push("opfs.readLevel");
    return m.hasLevel ? Promise.resolve(Float32Array.from({ length: 48 }, () => 0.5)) : Promise.reject(new Error("NotFound"));
  },
  writeAudio: () => {
    m.writes.push("opfs.writeAudio");
    return Promise.resolve();
  },
  writeLevel: () => {
    m.writes.push("opfs.writeLevel");
    return Promise.resolve();
  },
  writeProgram: () => {
    m.writes.push("opfs.writeProgram");
    return Promise.resolve();
  },
  OpfsError: class OpfsError extends Error {},
}));
vi.mock("./prepare-shorts", () => ({
  pauseShorts: () => {
    m.calls.push("queue.pause");
    return Promise.resolve();
  },
}));
vi.mock("./run-source-pipeline", () => ({
  resumeShorts: () => {
    m.calls.push("queue.resume");
    return Promise.resolve();
  },
}));
vi.mock("../workers/pool", async () => {
  const rpc = await vi.importActual<typeof import("../workers/rpc")>("../workers/rpc");
  const call =
    (name: string, answer: (p: unknown) => unknown) =>
    (p?: unknown): Promise<unknown> => {
      m.calls.push(name);
      return Promise.resolve(answer(p));
    };
  return {
    pool: {
      audio: {
        adoptVoice: call("audio.adoptVoice", (p) => {
          m.adopted = p as { out48: Float32Array; lvl48?: Float32Array };
          return undefined;
        }),
        runChain: call("audio.runChain", () => ({})),
        measureProsody: call("audio.measureProsody", () => ({ prosody: {}, out48: new Float32Array(48) })),
        takeLevel: call("audio.takeLevel", () => {
          m.levelGiven = m.adopted?.lvl48 ?? null;
          return { lvl48: m.levelGiven };
        }),
        assemble: call("audio.assemble", () => ({ prog48: new Float32Array(48) })),
        notify: (name: string) => m.calls.push(`audio.notify:${name}`),
      },
      render: {
        previewPause: call("render.previewPause", () => undefined),
        closeSession: call("render.closeSession", () => undefined),
        openSession: call("render.openSession", () => ({})),
        detect: call("render.detect", () => []),
        rulesPlan: call("render.rulesPlan", () => ({ items: [] })),
        validatePlan: call("render.validatePlan", () => ({ kept: 1, extras: undefined })),
        setScene: call("render.setScene", () => ({ chunks: [], kept: [] })),
      },
      cancel: () => Promise.resolve("idle"),
    },
    WorkerCallError: rpc.WorkerCallError,
  };
});

const { backToShorts, openShort } = await import("./open-short");

const SOURCE = "s1" as SourceId;
const row = (shortId: number, state: ListedShort["state"]): ListedShort =>
  ({ sourceId: SOURCE, shortId, clipId: `short-${String(shortId)}`, state, kept: false, deleted: false, spec: {} }) as unknown as ListedShort;

beforeEach(() => {
  m.calls.length = 0;
  m.events.length = 0;
  m.writes.length = 0;
  m.adopted = undefined;
  m.levelGiven = undefined;
  m.stored = undefined;
  m.hasLevel = true;
  setPlanSwitch(true);
  clipStore.useClipStore.setState(clipStore.useClipStore.getInitialState(), true);
  useShortsStore.getState().setRows(SOURCE, [row(0, "ready"), row(1, "copied")]);
});

describe("openShort (D-585)", () => {
  it("pauses the queue, lets go of any session, adopts the stored voice, then runs steps 11 to 14 opened", async () => {
    expect(await openShort(0)).toBe("opened");
    const order = m.calls.filter((c) => !c.startsWith("render.detect") && !c.startsWith("render.rulesPlan") && !c.startsWith("render.validatePlan"));
    expect(order.slice(0, 7)).toEqual([
      "queue.pause",
      "render.previewPause",
      "render.closeSession",
      "audio.notify:release",
      "opfs.readAudio",
      "opfs.readLevel",
      "audio.adoptVoice",
    ]);
    expect(order.indexOf("audio.measureProsody")).toBeGreaterThan(order.indexOf("audio.adoptVoice"));
    expect(order.indexOf("render.openSession")).toBeGreaterThan(order.indexOf("audio.measureProsody"));
    expect(clipStore.useClipStore.getState().status).toBe("ready");
    expect(clipStore.useClipStore.getState().short).toBe(true);
    expect(useShortsStore.getState().open).toBe(0);
    // The stored edit is the clip's.
    expect(clipStore.useClipStore.getState().edit.style).toBe("bold");
  });

  // V6.4 (QT3, D-607): "Export kept shorts" opens one short after another in one page. Each open
  // closes the session before it opens the next, so one render session, and with it one GPU device
  // (destroyed when the session is freed, `offcut-render/src/gpu.rs`), is alive at a time.
  it("shorts opened one after another never hold two sessions at once (the batch export)", async () => {
    useShortsStore.getState().setRows(SOURCE, [row(0, "ready"), row(1, "ready")]);
    expect(await openShort(0)).toBe("opened");
    expect(await openShort(1)).toBe("opened");
    let live = 0;
    let most = 0;
    for (const call of m.calls) {
      if (call === "render.openSession") {
        live += 1;
        most = Math.max(most, live);
      } else if (call === "render.closeSession") {
        live = Math.max(0, live - 1);
      }
    }
    expect(m.calls.filter((c) => c === "render.openSession")).toHaveLength(2);
    expect(most).toBe(1);
    expect(m.calls.lastIndexOf("render.closeSession")).toBeLessThan(m.calls.lastIndexOf("render.openSession"));
  });

  it("lvl48 is given back by takeLevel, as after a chain; without a stored one, none", async () => {
    await openShort(0);
    expect(m.adopted?.lvl48?.[0]).toBe(0.5);
    expect(m.levelGiven).toBe(m.adopted?.lvl48);
    m.hasLevel = false;
    clipStore.useClipStore.setState(clipStore.useClipStore.getInitialState(), true);
    await openShort(0);
    expect(m.adopted && "lvl48" in m.adopted).toBe(false);
    expect(m.levelGiven).toBeNull();
  });

  it("no chain call, no plan request (the stored plan with the switch on), nothing written, no clip event", async () => {
    m.stored = { plan: { items: [] }, source: "model", requestedAt: 1, catalog: 1 };
    await openShort(0);
    expect(m.calls).not.toContain("audio.runChain");
    expect(m.calls).not.toContain("plan.request");
    expect(m.calls).toContain("plansRepo.get");
    expect(m.writes).toEqual([]);
    expect(m.events).toEqual([]);
  });

  it("with the AI switch off: the rules plan, the stored one not even read, and still no request", async () => {
    m.stored = { plan: { items: [] }, source: "model", requestedAt: 1, catalog: 1 };
    setPlanSwitch(false);
    await openShort(0);
    expect(m.calls).not.toContain("plansRepo.get");
    expect(m.calls).not.toContain("plan.request");
    expect(m.writes).toEqual([]);
  });

  it("a short not ready is not opened, and the queue is left alone", async () => {
    expect(await openShort(1)).toBe("ignored");
    expect(m.calls).toEqual([]);
  });
});

describe("backToShorts (F-5 A)", () => {
  it("closes the short's session, lets go of its audio, empties the editor, then resumes the queue", async () => {
    await openShort(0);
    m.calls.length = 0;
    await backToShorts();
    expect(m.calls).toEqual(["render.previewPause", "render.closeSession", "audio.notify:release", "queue.resume"]);
    expect(clipStore.useClipStore.getState().status).toBe("idle");
    expect(useShortsStore.getState().open).toBeNull();
  });
});

describe("openShortFromList (P266, D-592)", () => {
  it("Open on a card: the short opens as openShort opens it, then short_action opened with its style and parts", async () => {
    const { openShortFromList } = await import("./open-short");
    useShortsStore.getState().setRows(SOURCE, [{ ...row(0, "ready"), spec: { style: "reaction", ranges: [{}] } } as unknown as ListedShort]);
    expect(await openShortFromList(0)).toBe("opened");
    expect(m.events).toEqual([{ name: "short_action", props: { action: "opened", style: "reaction", parts_bucket: "one" } }]);
  });

  it("a short not ready is not opened, and nothing is sent", async () => {
    const { openShortFromList } = await import("./open-short");
    useShortsStore.getState().setRows(SOURCE, [row(0, "preparing")]);
    expect(await openShortFromList(0)).toBe("ignored");
    expect(m.events).toEqual([]);
  });
});
