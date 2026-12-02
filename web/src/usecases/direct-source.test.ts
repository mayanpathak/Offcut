// V6.4: the directing stage on its own (v6.4implementation §11.1, D-582,
// D-595): each `request-shorts` outcome ends with at least one row "queued"
// or with the empty list (`shorts.empty`); a refused model plan falls back to
// the rules'; it needs no file (a reload in `directing` runs it from the
// stored master); a cancel writes nothing; and it never sends anything itself.

import { beforeEach, describe, expect, it, vi } from "vitest";

import type { SourceInfo, Transcript } from "../gen/domain";
import type { ShortRow, SourceId, SourceRecord } from "../persistence/schema";

type Fake = {
  calls: string[];
  choice: unknown;
  check: (plan: { source: { kind: string } }) => unknown;
  silence: unknown;
  asked: unknown[];
  ids: number;
  rows: ShortRow[];
};
const fake: Fake = vi.hoisted((): Fake => ({
  calls: [],
  choice: undefined,
  check: () => undefined,
  silence: undefined,
  asked: [],
  ids: 0,
  rows: [],
}));

vi.mock("../workers/pool", () => ({
  pool: {
    media: {
      sourceSilence: (p: unknown) => {
        fake.asked.push(p);
        fake.calls.push("sourceSilence");
        return fake.silence instanceof Error ? Promise.reject(fake.silence) : Promise.resolve({ silence: new Float32Array(8) });
      },
    },
    render: {
      sourceEvents: () => {
        fake.calls.push("sourceEvents");
        return Promise.resolve([]);
      },
      shortsRequestOf: () => Promise.resolve({}),
      shortsFromRules: () => {
        fake.calls.push("shortsFromRules");
        return Promise.resolve({ format: 1, source: { kind: "rules" }, shorts: [] });
      },
      validateShorts: (p: { plan: { source: { kind: string } } }) => {
        fake.calls.push(`validateShorts ${p.plan.source.kind}`);
        return Promise.resolve(fake.check(p.plan));
      },
    },
  },
  WorkerCallError: class extends Error {
    readonly failure: unknown;
    constructor(failure: unknown) {
      super("WorkerCallError");
      this.failure = failure;
    }
  },
}));
vi.mock("./request-shorts", () => ({
  shortsFor: () => {
    fake.calls.push("shortsFor");
    return Promise.resolve(fake.choice);
  },
}));
vi.mock("./import-clip", () => ({
  newClipId: () => {
    fake.ids += 1;
    return `clip-${String(fake.ids)}`;
  },
}));
vi.mock("../persistence/shorts-repo", () => ({
  removeBySource: (id: string) => {
    fake.calls.push(`removeBySource ${id}`);
    return Promise.resolve();
  },
  put: (row: ShortRow) => {
    fake.calls.push(`put ${String(row.shortId)}`);
    fake.rows.push(row);
    return Promise.resolve();
  },
}));
vi.mock("../persistence/sources-repo", () => ({
  update: (_id: string, change: object) => {
    fake.calls.push(`stage ${JSON.stringify(change)}`);
    return Promise.resolve(undefined);
  },
}));

// V6.4 (P266, D-592): what the directing stage sends.
const sent = vi.hoisted(() => ({ events: [] as { name: string; props?: Record<string, unknown> }[] }));
vi.mock("../analytics/client", () => ({ track: (event: { name: string; props?: Record<string, unknown> }) => sent.events.push(event) }));
const { directSource } = await import("./direct-source");
const { WorkerCallError } = await import("../workers/pool");
const { useShortsStore } = await import("../state/shorts-store");

const MASTER = { words: [], sentences: [], numbers: [], model_version: "m" } as unknown as Transcript;
const RECORD = {
  sourceId: "s1" as SourceId,
  sourceInfo: { duration: 1_500_000 } as SourceInfo,
  sourceHashPrefix: "ab",
  stage: "transcribed",
  direct: true,
} as unknown as SourceRecord;
const RULES = { format: 1, source: { kind: "rules" }, shorts: [] };
const MODEL = { format: 1, source: { kind: "model", provider: "deepseek", model: "m" }, shorts: [] };

function specs(kind: string, n: number): unknown {
  return {
    shorts: Array.from({ length: n }, (_, id) => ({ id, title: "T", style: "clean", why: "W", assembly: {}, ranges: [], source: { kind } })),
    dropped: [],
  };
}

beforeEach(() => {
  fake.calls.length = 0;
  fake.asked.length = 0;
  fake.rows.length = 0;
  fake.ids = 0;
  fake.silence = undefined;
  fake.choice = { outcome: "model", plan: MODEL, longVideosRemaining: 0 };
  fake.check = (plan) => specs(plan.source.kind, 3);
  useShortsStore.getState().clear();
});

describe("directSource (P258)", () => {
  it("the Director's list: the profile, the events, the choice, the check, then the rows 'queued' and the stage", async () => {
    const outcome = await directSource(RECORD, MASTER, new AbortController().signal);
    expect(outcome).toMatchObject({ kind: "directed", directedBy: { by: "model" } });
    expect(fake.calls).toEqual([
      "sourceSilence",
      "sourceEvents",
      "shortsFor",
      "validateShorts model",
      "removeBySource s1",
      "put 0",
      "put 1",
      "put 2",
      'stage {"stage":"directed"}',
    ]);
    expect(fake.rows.map((r) => [r.shortId, r.clipId, r.state, r.kept, r.deleted])).toEqual([
      [0, "clip-1", "queued", false, false],
      [1, "clip-2", "queued", false, false],
      [2, "clip-3", "queued", false, false],
    ]);
    expect(useShortsStore.getState().rows).toHaveLength(3);
  });

  it.each(["off", "unavailable", "quota", "invalid", "timeout", "offline", "signed_out", "too_large"])(
    "the rules' list when request-shorts falls back (%s): at least one row",
    async (why) => {
      fake.choice = { outcome: "rules", why, plan: RULES };
      const outcome = await directSource(RECORD, MASTER, new AbortController().signal);
      expect(outcome).toMatchObject({ kind: "directed", directedBy: { by: "rules", why } });
      expect(fake.rows.length).toBeGreaterThanOrEqual(1);
    },
  );

  it("a model plan the check refuses: the rules' list, checked, as 'invalid'", async () => {
    fake.check = (plan) => (plan.source.kind === "model" ? { refused: "Format" } : specs("rules", 2));
    const outcome = await directSource(RECORD, MASTER, new AbortController().signal);
    expect(outcome).toMatchObject({ kind: "directed", directedBy: { by: "rules", why: "invalid" } });
    expect(fake.calls).toContain("shortsFromRules");
    expect(fake.calls).toContain("validateShorts rules");
    expect(fake.rows).toHaveLength(2);
  });

  it("no short kept: the empty list (shorts.empty), its stage shorts_ready, and no row", async () => {
    fake.check = () => specs("model", 0);
    const outcome = await directSource(RECORD, MASTER, new AbortController().signal);
    expect(outcome).toEqual({ kind: "empty", directedBy: { by: "model" } });
    expect(fake.rows).toEqual([]);
    expect(fake.calls.at(-1)).toBe('stage {"stage":"shorts_ready"}');
  });

  it("needs no file: only the source's id reaches the media worker, so a reload in directing runs it again", async () => {
    await directSource(RECORD, MASTER, new AbortController().signal);
    expect(fake.asked).toEqual([{ sourceId: "s1" }]);
    // Run again (a reload): the earlier rows go first, so the list is never doubled.
    fake.calls.length = 0;
    await directSource(RECORD, MASTER, new AbortController().signal);
    expect(fake.calls.indexOf("removeBySource s1")).toBeLessThan(fake.calls.indexOf("put 0"));
  });

  it("the profile unreadable: failed with the worker's code, nothing written", async () => {
    fake.silence = new WorkerCallError({ code: "E_STORAGE_IO", stage: "storage", retryable: true });
    expect(await directSource(RECORD, MASTER, new AbortController().signal)).toEqual({ kind: "failed", code: "E_STORAGE_IO" });
    expect(fake.calls).toEqual(["sourceSilence"]);
  });

  it("a cancel meanwhile: stopped, and nothing is written", async () => {
    const controller = new AbortController();
    fake.check = (plan) => {
      controller.abort();
      return specs(plan.source.kind, 3);
    };
    expect(await directSource(RECORD, MASTER, controller.signal)).toEqual({ kind: "stopped" });
    expect(fake.calls.filter((c) => c.startsWith("put") || c.startsWith("stage") || c.startsWith("removeBySource"))).toEqual([]);
  });
});

describe("direct-source.ts sends nothing itself (P-15, D-595)", () => {
  const SOURCE = import.meta.glob<string>("./direct-source.ts", { query: "?raw", import: "default", eager: true });

  it("asks only through shortsFor: no request, no API client, no fetch", () => {
    const text = Object.values(SOURCE)[0] ?? "";
    expect(text).toContain("shortsFor(");
    for (const word of ["requestShorts", "api-client", "fetch(", "shortsAllowance"]) {
      expect(text, word).not.toContain(word);
    }
  });
});

describe("director_result (P266, D-592, D-595, D-597)", () => {
  beforeEach(() => {
    sent.events.length = 0;
  });

  it("the Director's list: ok, its shorts, the joined ones, and the check's drops by reason", async () => {
    fake.check = (plan) => ({
      shorts: [
        { id: 0, style: "hook", ranges: [{}], source: { kind: plan.source.kind } },
        { id: 1, style: "story", ranges: [{}, {}], source: { kind: plan.source.kind } },
        { id: 2, style: "quote", ranges: [{}, {}, {}], source: { kind: plan.source.kind } },
      ],
      dropped: [
        { index: 3, reason: "duplicate" },
        { index: 4, reason: "too_short" },
        { index: 5, reason: "duplicate" },
      ],
    });
    await directSource(RECORD, MASTER, new AbortController().signal);
    expect(sent.events).toEqual([
      {
        name: "director_result",
        props: { source: "model", outcome: "ok", shorts: 3, dropped_by_reason: { duplicate: 2, too_short: 1 }, joined_shorts: 2 },
      },
    ]);
  });

  it.each(["off", "unavailable", "quota", "invalid", "timeout", "offline", "signed_out", "too_large"])(
    "the rules' list (%s): the rules as source and the reason as outcome",
    async (why) => {
      fake.choice = { outcome: "rules", why, plan: RULES };
      await directSource(RECORD, MASTER, new AbortController().signal);
      expect(sent.events.map((e) => [e.name, e.props?.source, e.props?.outcome, e.props?.shorts])).toEqual([["director_result", "rules", why, 3]]);
    },
  );

  it("a refused model plan: the rules, invalid; an empty list still says so (0 shorts)", async () => {
    fake.check = (plan) => (plan.source.kind === "model" ? { refused: "Format" } : specs("rules", 0));
    await directSource(RECORD, MASTER, new AbortController().signal);
    expect(sent.events).toEqual([
      { name: "director_result", props: { source: "rules", outcome: "invalid", shorts: 0, dropped_by_reason: {}, joined_shorts: 0 } },
    ]);
  });

  it("a cancel or a failure sends nothing", async () => {
    fake.silence = new WorkerCallError({ code: "E_STORAGE_IO", stage: "storage", retryable: true });
    await directSource(RECORD, MASTER, new AbortController().signal);
    const controller = new AbortController();
    fake.silence = undefined;
    fake.check = (plan) => {
      controller.abort();
      return specs(plan.source.kind, 3);
    };
    await directSource(RECORD, MASTER, controller.signal);
    expect(sent.events).toEqual([]);
  });

  it("each count of drops is at most 99, as the server caps it", async () => {
    fake.check = () => ({ shorts: [], dropped: Array.from({ length: 120 }, (_, index) => ({ index, reason: "overlap" })) });
    await directSource(RECORD, MASTER, new AbortController().signal);
    expect(sent.events[0]?.props?.dropped_by_reason).toEqual({ overlap: 99 });
  });
});
