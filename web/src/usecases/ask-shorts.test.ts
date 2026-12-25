// V6.9 P440 (plan §6.4 "The first request", "The ask id"; D-912, D-930, D-939; §14.1's row): the first request
// of a source with `shorts_control` on, through `directSource` itself, with a fake API client, fake workers and
// the real wish store, auth store and `request-shorts.ts`. An untouched wish is today's request; a wish takes the
// asked path and is never topped up by the rules; "I will pick them myself" and a wish the AI does not answer
// end on an empty ready list with the reason, never on a failure; with the AI switch off, nobody signed in or
// offline no request leaves; the ask id stays with its body. Every sentence here is made up.

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { SourceInfo, Transcript } from "../gen/domain";
import type { ShortRow, SourceId, SourceRecord } from "../persistence/schema";

type Sent = { body: unknown; source: string; ask: string | undefined };
type World = {
  meter: boolean;
  calls: string[];
  sent: Sent[];
  answer: unknown;
  allowance: unknown;
  asked: unknown[];
  check: unknown;
  rows: ShortRow[];
  stages: string[];
  tracked: { name: string; props?: Record<string, unknown> }[];
  bodyFill: string;
  /** P442: what each read of the month's count answers in turn; `null` is a read that failed. */
  counts: (number | null)[];
};
const w = vi.hoisted(
  (): World => ({ meter: false, calls: [], sent: [], answer: undefined, allowance: undefined, asked: [], check: undefined, rows: [], stages: [], tracked: [], bodyFill: "", counts: [] }),
);

vi.mock("../config/features", async (actual) => {
  const real = await actual<typeof import("../config/features")>();
  return { ...real, FEATURES: { ...real.FEATURES, ai_plan: true, long_video: true, director: true, shorts_control: true } };
});
vi.mock("./read-meter", () => ({
  meterOn: () => Promise.resolve(w.meter),
  readMeter: () => {
    w.calls.push("GET /ai/usage");
    const used = w.counts.shift() ?? null;
    return Promise.resolve(used === null ? null : { requests: { used, limit: 100 }, styling: { used: 0, limit: 300 }, stopped: false });
  },
}));
vi.mock("../net/api-client", () => ({
  SHORTS_CLIENT_TIMEOUT_MS: 110_000,
  shortsAllowance: () => {
    w.calls.push("allowance");
    return Promise.resolve(w.allowance);
  },
  requestShorts: (body: unknown, source: string, _signal: AbortSignal, ask?: string) => {
    w.calls.push("POST /shorts");
    w.sent.push({ body, source, ask });
    return Promise.resolve(w.answer);
  },
}));
vi.mock("../workers/pool", () => ({
  pool: {
    media: { sourceSilence: () => Promise.resolve({ silence: new Float32Array(8) }) },
    render: {
      sourceEvents: () => Promise.resolve([]),
      shortsRequestOf: () => {
        w.calls.push("shortsRequestOf");
        return Promise.resolve({ duration: 720_000, sentences: [], want: 8 });
      },
      shortsFromRules: () => {
        w.calls.push("shortsFromRules");
        return Promise.resolve({ format: 1, source: { kind: "rules" }, shorts: [] });
      },
      validateShorts: (p: { plan: { source: { kind: string } } }) => {
        w.calls.push(`validateShorts ${p.plan.source.kind}`);
        return Promise.resolve({ shorts: kept(p.plan.source.kind, 3), dropped: [] });
      },
      shortsRequestAsked: (p: { asked: { want: number; wish: unknown } }) => {
        w.calls.push("shortsRequestAsked");
        w.asked.push(p.asked);
        return Promise.resolve({ request: { duration: 720_000, sentences: [], want: p.asked.want, wish: p.asked.wish, fill: w.bodyFill }, map: [4, 5, 6] });
      },
      validateShortsAsked: (p: { map: number[] }) => {
        w.calls.push(`validateShortsAsked ${p.map.join(",")}`);
        return Promise.resolve(w.check);
      },
    },
  },
  WorkerCallError: class extends Error {},
}));
vi.mock("./import-clip", () => ({ newClipId: () => "clip" }));
vi.mock("../persistence/shorts-repo", () => ({
  removeBySource: () => Promise.resolve(),
  put: (row: ShortRow) => {
    w.rows.push(row);
    return Promise.resolve();
  },
}));
vi.mock("../persistence/sources-repo", () => ({
  update: (_id: string, change: { stage: string }) => {
    w.stages.push(change.stage);
    return Promise.resolve(undefined);
  },
}));
vi.mock("../analytics/client", () => ({
  track: (event: { name: string; props?: Record<string, unknown> }) => {
    w.tracked.push(event);
  },
}));

const { directSource } = await import("./direct-source");
const { askShorts, partSentences } = await import("./ask-shorts");
const { useAuthStore } = await import("../state/auth-store");
const { usePlanStore } = await import("../state/plan-store");
const wish = await import("../state/wish-store");
const { useMeterStore } = await import("../state/meter-store");

function kept(kind: string, n: number): unknown[] {
  return Array.from({ length: n }, (_, id) => ({ id, title: "T", style: "hook", why: "W", assembly: {}, ranges: [], source: { kind } }));
}

/** Twelve sentences of 50 s, one every minute. */
const MASTER = {
  words: [],
  sentences: Array.from({ length: 12 }, (_, index) => ({ words: { start: index, end: index + 1 }, start_ms: index * 60_000, end_ms: index * 60_000 + 50_000 })),
  numbers: [],
  model_version: "m",
} as unknown as Transcript;
const RECORD = {
  sourceId: "s1" as SourceId,
  sourceInfo: { duration: 720_000 } as SourceInfo,
  sourceHashPrefix: "ab",
  stage: "transcribed",
  direct: true,
} as unknown as SourceRecord;
const MODEL = { format: 1, source: { kind: "model", provider: "p", model: "m" }, shorts: [] };
const OK = { ok: true, status: 200, data: { plan: MODEL, long_videos_remaining: null } };
const HEX64 = /^[0-9a-f]{64}$/u;

const failed = (code: string, apiCode?: string) => ({
  ok: false,
  failure: { code, where: "api", retryable: false },
  ...(apiCode === undefined ? {} : { apiError: { code: apiCode, message: "" } }),
});
const signal = (): AbortSignal => new AbortController().signal;
const note = () => wish.savedWish("s1")?.note;

/** The entry as "Make shorts" leaves it: way 2 with `patch`, asked. */
function asked(patch: Parameters<typeof wish.editWish>[1] = {}): void {
  wish.editWish("s1", { way: "tell", ...patch });
  wish.askWish("s1");
}

beforeEach(() => {
  w.meter = false;
  w.calls.length = 0;
  w.sent.length = 0;
  w.asked.length = 0;
  w.rows.length = 0;
  w.stages.length = 0;
  w.tracked.length = 0;
  w.bodyFill = "";
  w.counts = [];
  useMeterStore.setState({ on: null, usage: null, unused: null });
  w.answer = OK;
  w.allowance = { ok: true, status: 200, data: { long_videos_remaining: 2, this_source_granted: false } };
  w.check = { shorts: kept("model", 2), dropped: [], left_out: ["length", "have", "length"] };
  useAuthStore.setState({ status: "signed_in", email: "a@example.invalid", accessToken: "token" });
  usePlanStore.setState({ switchOn: true });
  vi.stubGlobal("navigator", { onLine: true });
  wish.useWishStore.setState({ sourceId: null, saved: null, waiting: null });
  wish.makeWish("s1", false);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("the first request with the control on (P440)", () => {
  it("an untouched wish is today's request: `shortsFor`, the rules' check, no ask id while the meter is off", async () => {
    const outcome = await directSource(RECORD, MASTER, signal());
    expect(w.calls).toEqual(["shortsRequestOf", "allowance", "POST /shorts", "validateShorts model"]);
    expect(w.sent).toHaveLength(1);
    expect(w.sent[0]?.body).toEqual({ duration: 720_000, sentences: [], want: 8 });
    expect(w.sent[0]?.ask).toBeUndefined();
    expect(outcome.kind).toBe("directed");
    expect(w.rows).toHaveLength(3);
    expect(w.stages).toEqual(["directed"]);
    expect(wish.savedWish("s1")).toMatchObject({ asked: false, askId: null, note: null });
  });

  it("no entry at all runs as today too", async () => {
    wish.useWishStore.setState({ sourceId: null, saved: null, waiting: null });
    w.meter = true;
    const outcome = await directSource(RECORD, MASTER, signal());
    expect(w.calls).toEqual(["shortsRequestOf", "allowance", "POST /shorts", "validateShorts model"]);
    expect(w.sent[0]?.ask).toBeUndefined();
    expect(outcome.kind).toBe("directed");
  });

  it("with the meter on a request without a wish carries its id, the same one after a reload", async () => {
    w.meter = true;
    wish.editWish("s1", { way: "best" });
    wish.askWish("s1");
    const pressed = wish.savedWish("s1")?.askId;
    // The answer is lost on the way: nothing is stored, and the list is the rules' as today.
    w.answer = failed("E_API_5XX");
    await directSource(RECORD, MASTER, signal());
    expect(w.sent[0]?.ask).toBe(pressed);
    expect(pressed).toMatch(HEX64);
    expect(w.calls).toContain("shortsFromRules");
  });

  it("an untouched card that goes on by itself gets an id when the meter is on", async () => {
    w.meter = true;
    await directSource(RECORD, MASTER, signal());
    expect(w.sent[0]?.ask).toMatch(HEX64);
    expect(w.sent[0]?.body).toEqual({ duration: 720_000, sentences: [], want: 8 });
  });

  it("a wish takes the asked path: the part as sentences, the wish, the asked check, and never the rules", async () => {
    asked({ part: { fromMs: 120_000, toMs: 480_000 }, count: 5, length: { kind: "under_30" }, topic: "  pricing ", text: "the part on pricing please" });
    const outcome = await directSource(RECORD, MASTER, signal());
    expect(w.calls).toEqual(["shortsRequestAsked", "allowance", "POST /shorts", "validateShortsAsked 4,5,6"]);
    expect(w.asked[0]).toEqual({
      part: { start: 2, end: 8 },
      want: 5,
      wish: { kind: "moments", topic: "pricing", text: "the part on pricing please", length: { kind: "under_30" } },
      have: [],
      first_id: 0,
    });
    expect(w.sent[0]?.body).toMatchObject({ want: 5, wish: { kind: "moments", topic: "pricing" } });
    expect(w.sent[0]?.source).toMatch(HEX64);
    expect(outcome.kind).toBe("directed");
    expect(w.rows.map((row) => row.state)).toEqual(["queued", "queued"]);
    expect(w.stages).toEqual(["directed"]);
    expect(note()).toEqual({ asked: 5, got: 2, leftOutLength: 2, leftOutHave: 1, topic: "pricing", why: "answered" });
    expect(wish.savedWish("s1")).toMatchObject({ asked: false, askId: null, askedBody: null });
    expect(w.tracked[0]).toMatchObject({ name: "director_result", props: { source: "model", outcome: "ok", shorts: 2 } });
  });

  it("a wish with nothing set leaves the part, the topic, the text and the length out", async () => {
    asked();
    await directSource(RECORD, MASTER, signal());
    expect(w.asked[0]).toEqual({ want: 8, wish: { kind: "moments" }, have: [], first_id: 0 });
  });

  it("what the line was read for is not sent as text", async () => {
    asked({ text: "5 shorts about hiring" });
    await directSource(RECORD, MASTER, signal());
    expect(w.asked[0]).toMatchObject({ wish: { kind: "moments", text: "about hiring" } });
  });

  it("a summary asks for one short, and the card's count and length are not sent (P448, D-936)", async () => {
    asked({ kind: "summary", count: 5, length: { kind: "under_30" }, topic: "pricing" });
    w.check = { shorts: kept("model", 1), dropped: [], left_out: [] };
    const outcome = await directSource(RECORD, MASTER, signal());
    expect(w.calls).toEqual(["shortsRequestAsked", "allowance", "POST /shorts", "validateShortsAsked 4,5,6"]);
    expect(w.asked[0]).toEqual({ want: 1, wish: { kind: "summary", topic: "pricing" }, have: [], first_id: 0 });
    expect(w.sent[0]?.body).toMatchObject({ want: 1, wish: { kind: "summary", topic: "pricing" } });
    expect(outcome.kind).toBe("directed");
    expect(w.rows.map((row) => row.state)).toEqual(["queued"]);
    expect(note()).toEqual({ asked: 1, got: 1, leftOutLength: 0, leftOutHave: 0, topic: "pricing", why: "answered" });
  });

  it("an answer with no short the check keeps is an empty ready list, answered", async () => {
    asked({ topic: "sailing" });
    w.check = { shorts: [], dropped: [], left_out: [] };
    const outcome = await directSource(RECORD, MASTER, signal());
    expect(outcome.kind).toBe("empty");
    expect(w.stages).toEqual(["shorts_ready"]);
    expect(w.calls).not.toContain("shortsFromRules");
    expect(note()).toMatchObject({ asked: 8, got: 0, topic: "sailing", why: "answered" });
  });

  it("'I will pick them myself': no request, no row, an empty ready list", async () => {
    wish.editWish("s1", { way: "pick" });
    wish.askWish("s1");
    const outcome = await directSource(RECORD, MASTER, signal());
    expect(w.calls).toEqual([]);
    expect(w.sent).toEqual([]);
    expect(w.rows).toEqual([]);
    expect(outcome.kind).toBe("empty");
    expect(w.stages).toEqual(["shorts_ready"]);
    expect(note()).toMatchObject({ why: "picking" });
  });

  it.each([
    ["the AI does not answer", failed("E_API_5XX", "plan_unavailable"), "unreachable"],
    ["the answer is not a plan", { ok: true, status: 200, data: {} }, "unreachable"],
    ["the limit", failed("E_INTERNAL", "shorts_quota"), "limit"],
    ["the session ended", failed("E_AUTH_SESSION_EXPIRED"), "signed_out"],
    ["the network went", failed("E_NET_OFFLINE"), "offline"],
  ])("a wish and %s: an empty ready list with the reason, never a failure, never the rules' list", async (_name, answer, why) => {
    asked({ topic: "pricing" });
    w.answer = answer;
    const outcome = await directSource(RECORD, MASTER, signal());
    expect(outcome.kind).toBe("empty");
    expect(w.sent).toHaveLength(1);
    expect(w.rows).toEqual([]);
    expect(w.stages).toEqual(["shorts_ready"]);
    expect(w.calls).not.toContain("shortsFromRules");
    expect(w.calls.filter((call) => call.startsWith("validateShorts"))).toEqual([]);
    expect(note()).toEqual({ asked: 8, got: 0, leftOutLength: 0, leftOutHave: 0, topic: "pricing", why });
  });

  it("a plan the asked check refuses does not fall back to the rules", async () => {
    asked();
    w.check = { refused: "Format" };
    const outcome = await directSource(RECORD, MASTER, signal());
    expect(outcome.kind).toBe("empty");
    expect(w.calls).not.toContain("shortsFromRules");
    expect(note()).toMatchObject({ why: "unreachable" });
  });

  it("a body over 256 kB with a wish is never sent", async () => {
    asked();
    w.bodyFill = "x".repeat(257 * 1024);
    const outcome = await directSource(RECORD, MASTER, signal());
    expect(w.sent).toEqual([]);
    expect(w.calls).toEqual(["shortsRequestAsked"]);
    expect(outcome.kind).toBe("empty");
    expect(note()).toMatchObject({ why: "too_large" });
  });

  it("none left this month and this video not counted: the limit, with no request", async () => {
    asked();
    w.allowance = { ok: true, status: 200, data: { long_videos_remaining: 0, this_source_granted: false } };
    await directSource(RECORD, MASTER, signal());
    expect(w.sent).toEqual([]);
    expect(note()).toMatchObject({ why: "limit" });
  });

  it("a part in which no sentence starts sends nothing", async () => {
    asked({ part: { fromMs: 10_000, toMs: 55_000 } });
    const outcome = await directSource(RECORD, MASTER, signal());
    expect(w.calls).toEqual([]);
    expect(outcome.kind).toBe("empty");
  });

  it.each([
    ["the AI switch off", "off"],
    ["nobody signed in", "signed_out"],
    ["offline", "offline"],
  ] as const)("a wish with %s: no request leaves and nothing is built", async (_name, why) => {
    asked({ topic: "pricing" });
    if (why === "off") usePlanStore.setState({ switchOn: false });
    if (why === "signed_out") useAuthStore.setState({ status: "anonymous", email: null, accessToken: null });
    if (why === "offline") vi.stubGlobal("navigator", { onLine: false });
    w.meter = true;
    const outcome = await directSource(RECORD, MASTER, signal());
    expect(w.calls).toEqual([]);
    expect(w.sent).toEqual([]);
    expect(outcome.kind).toBe("empty");
    expect(note()).toMatchObject({ why, topic: "pricing" });
  });

  it.each([
    ["the AI switch off", "off"],
    ["nobody signed in", "signed_out"],
    ["offline", "offline"],
  ] as const)("no wish with %s: no request leaves, and the list is the rules' as today", async (_name, why) => {
    if (why === "off") usePlanStore.setState({ switchOn: false });
    if (why === "signed_out") useAuthStore.setState({ status: "anonymous", email: null, accessToken: null });
    if (why === "offline") vi.stubGlobal("navigator", { onLine: false });
    w.meter = true;
    const outcome = await directSource(RECORD, MASTER, signal());
    expect(w.sent).toEqual([]);
    expect(w.calls).toEqual(["shortsFromRules", "validateShorts rules"]);
    expect(outcome.kind).toBe("directed");
    expect(wish.savedWish("s1")?.askId).toBeNull();
  });

  it("a cancel writes nothing and leaves the wish asked", async () => {
    asked();
    const stop = new AbortController();
    w.check = { shorts: kept("model", 2), dropped: [], left_out: [] };
    const going = directSource(RECORD, MASTER, stop.signal);
    stop.abort();
    expect((await going).kind).toBe("stopped");
    expect(w.rows).toEqual([]);
    expect(wish.savedWish("s1")?.asked).toBe(true);
  });
});

describe("the ask id (P440, D-912)", () => {
  const draft = () => {
    const saved = wish.savedWish("s1");
    if (saved === null) throw new Error("no entry");
    return saved;
  };

  it("is sent only while the meter is on", async () => {
    asked();
    await askShorts(RECORD, MASTER, draft().draft, draft().askId ?? "", signal());
    w.meter = true;
    await askShorts(RECORD, MASTER, draft().draft, draft().askId ?? "", signal());
    expect(w.sent.map((sent) => sent.ask)).toEqual([undefined, draft().askId]);
    expect(draft().askId).toMatch(HEX64);
  });

  it("a retry with the same body sends the same id; a changed body a new one, kept with its hash", async () => {
    w.meter = true;
    asked({ topic: "pricing" });
    const pressed = draft().askId;
    w.answer = failed("E_API_5XX");
    await askShorts(RECORD, MASTER, draft().draft, pressed ?? "", signal());
    await askShorts(RECORD, MASTER, draft().draft, pressed ?? "", signal());
    expect(w.sent.map((sent) => sent.ask)).toEqual([pressed, pressed]);
    expect(draft().askedBody).toMatch(HEX64);
    const first = draft().askedBody;

    await askShorts(RECORD, MASTER, { ...draft().draft, topic: "hiring" }, pressed ?? "", signal());
    const next = w.sent[2]?.ask;
    expect(next).toMatch(HEX64);
    expect(next).not.toBe(pressed);
    expect(draft().askId).toBe(next);
    expect(draft().askedBody).not.toBe(first);
  });

  it("P454: a wish the AI did not answer keeps its id, and the same request asked again from the list sends it again", async () => {
    w.meter = true;
    asked({ topic: "pricing" });
    const pressed = draft().askId;
    w.answer = failed("E_API_5XX", "plan_unavailable");
    const outcome = await directSource(RECORD, MASTER, signal());
    expect(outcome.kind).toBe("empty");
    // The list is there, empty, with the reason. The entry is not asked any more, and the id stays with its body.
    expect(draft()).toMatchObject({ asked: false, askId: pressed, note: { why: "unreachable" } });
    expect(draft().askedBody).toMatch(HEX64);
    // "Ask for more shorts" with the same draft on the empty list: the same body, so the same id. A request the
    // server had counted before the answer was lost is the free repeat, not a second request of the month.
    w.answer = undefined;
    await askShorts(RECORD, MASTER, draft().draft, draft().askId ?? "", signal(), { have: [], firstId: 0, built: () => undefined, answered: () => Promise.resolve() });
    expect(w.sent.map((sent) => sent.ask)).toEqual([pressed, pressed]);
  });

  it("P454: 'I will pick them myself' and an answer with no short leave no id behind", async () => {
    wish.editWish("s1", { way: "pick" });
    wish.askWish("s1");
    await directSource(RECORD, MASTER, signal());
    expect(draft()).toMatchObject({ asked: false, askId: null, askedBody: null });
    asked({ topic: "sailing" });
    w.check = { shorts: [], dropped: [], left_out: [] };
    await directSource(RECORD, MASTER, signal());
    expect(draft()).toMatchObject({ asked: false, askId: null, askedBody: null, note: { why: "answered" } });
  });

  it("P454: a control character in the typed words is sent as a space, since the server refuses a request for one", async () => {
    asked({ topic: "pri\tcing\u0007", text: "about\thiring" });
    await directSource(RECORD, MASTER, signal());
    expect(w.asked[0]).toMatchObject({ wish: { topic: "pri cing", text: "about hiring" } });
    expect(JSON.stringify(w.sent[0]?.body)).not.toMatch(/\\t|\\u0007/u);
  });

  it("writes no row and keeps the entry asked", async () => {
    asked();
    const outcome = await askShorts(RECORD, MASTER, draft().draft, draft().askId ?? "", signal());
    expect(outcome.answered).toBe(true);
    expect(w.rows).toEqual([]);
    expect(w.stages).toEqual([]);
    expect(draft().asked).toBe(true);
  });
});

describe("what a request used (P442, D-930)", () => {
  const draft = () => {
    const saved = wish.savedWish("s1");
    if (saved === null) throw new Error("no entry");
    return saved;
  };
  const ask = () => askShorts(RECORD, MASTER, draft().draft, draft().askId ?? "", signal());
  const unused = () => useMeterStore.getState().unused;
  const reads = () => w.calls.filter((call) => call === "GET /ai/usage").length;

  it("with the meter off the count is never read and nothing is said of it", async () => {
    asked();
    w.answer = failed("E_API_5XX");
    await ask();
    expect(reads()).toBe(0);
    expect(unused()).toBeNull();
  });

  it("the count is read before the request leaves and again after its answer", async () => {
    w.meter = true;
    w.counts = [4, 5];
    asked();
    const outcome = await ask();
    expect(outcome.answered).toBe(true);
    expect(w.calls.filter((call) => call === "GET /ai/usage" || call === "POST /shorts")).toEqual(["GET /ai/usage", "POST /shorts", "GET /ai/usage"]);
    // An answered request used one: nothing is said of "nothing used".
    expect(unused()).toBeNull();
  });

  it.each([
    ["the AI does not answer", () => failed("E_API_5XX", "plan_unavailable")],
    ["the answer is not a plan", () => ({ ok: true, status: 200, data: {} })],
  ])("%s and the count did not move: nothing was used", async (_name, answer) => {
    w.meter = true;
    w.counts = [4, 4];
    asked();
    w.answer = answer();
    await ask();
    expect(unused()).toBe(true);
  });

  it("a failed request the server counted all the same is not said to have used nothing", async () => {
    w.meter = true;
    w.counts = [4, 5];
    asked();
    w.answer = failed("E_NET_TIMEOUT");
    await ask();
    expect(unused()).toBe(false);
  });

  it("a plan the check refuses was answered by the AI: the count moved, and that is what is said", async () => {
    w.meter = true;
    w.counts = [4, 5];
    asked();
    w.check = { refused: "Format" };
    await ask();
    expect(unused()).toBe(false);
  });

  it.each([
    ["before", [null, 4]],
    ["after", [4, null]],
  ])("a count that could not be read %s the request says nothing", async (_name, counts) => {
    w.meter = true;
    w.counts = [...counts];
    asked();
    w.answer = failed("E_API_5XX");
    await ask();
    expect(unused()).toBeNull();
  });

  it("a request that never left reads no count, and an older 'nothing was used' is taken back", async () => {
    w.meter = true;
    useMeterStore.setState({ unused: true });
    usePlanStore.setState({ switchOn: false });
    asked();
    await ask();
    expect(w.sent).toEqual([]);
    expect(reads()).toBe(0);
    expect(unused()).toBeNull();
  });
});

describe("a later batch's request (P444, D-938)", () => {
  it("carries what the list has and the next id, and tells the batch when the queue may run and when it must pause", async () => {
    wish.editWish("s1", { way: "tell", topic: "pricing", count: 2 });
    const draft = wish.savedWish("s1")?.draft;
    expect(draft).toBeDefined();
    if (draft === undefined) return;
    const have = [{ start: 60_000, end: 80_000 }] as never;
    const outcome = await askShorts(RECORD, MASTER, draft, "a".repeat(64), signal(), {
      have,
      firstId: 5,
      built: () => {
        w.calls.push("built");
      },
      answered: () => {
        w.calls.push("answered");
        return Promise.resolve();
      },
    });
    expect(outcome.answered).toBe(true);
    expect(w.asked).toEqual([{ want: 2, wish: { kind: "moments", topic: "pricing" }, have, first_id: 5 }]);
    // No worker is called between `built` and `answered`: only the allowance and the request leave in between.
    expect(w.calls).toEqual(["shortsRequestAsked", "built", "allowance", "POST /shorts", "answered", "validateShortsAsked 4,5,6"]);
  });

  it("a request that is never sent never tells the batch that the queue may run", async () => {
    wish.editWish("s1", { way: "tell" });
    const draft = wish.savedWish("s1")?.draft;
    if (draft === undefined) return;
    w.bodyFill = "x".repeat(300_000);
    const built = vi.fn();
    const outcome = await askShorts(RECORD, MASTER, draft, "a".repeat(64), signal(), { have: [], firstId: 0, built, answered: () => Promise.resolve() });
    expect(outcome.note.why).toBe("too_large");
    expect(built).not.toHaveBeenCalled();
  });
});

describe("partSentences (plan §8.1)", () => {
  it("takes the sentences that start inside the part", () => {
    expect(partSentences(MASTER, { fromMs: 120_000, toMs: 480_000 })).toEqual({ start: 2, end: 8 });
    expect(partSentences(MASTER, { fromMs: 100_000, toMs: 130_000 })).toEqual({ start: 2, end: 3 });
    expect(partSentences(MASTER, { fromMs: 0, toMs: 720_000 })).toEqual({ start: 0, end: 12 });
  });

  it("is empty when none starts there, also after the last one", () => {
    expect(partSentences(MASTER, { fromMs: 10_000, toMs: 55_000 })).toEqual({ start: 1, end: 1 });
    expect(partSentences(MASTER, { fromMs: 700_000, toMs: 720_000 })).toEqual({ start: 12, end: 12 });
  });
});
