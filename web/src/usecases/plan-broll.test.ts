// V6.8 (P405, plan §6.6, D-868, D-871, D-872): the B-roll ask in `planForLook`,
// against a fake server. Written before the code it tests. The four ways an
// API may answer a page that asks for B-roll and music: all accepted; only
// `broll` refused; `broll` and music refused; then the catalog refused too.
// In none of them is the plan lost. And with no labelled clip and
// `stock_broll` off, the body is today's, byte for byte.

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { BrollPick, PlanRequest } from "../gen/api";
import { CATALOG_LOOK, CATALOG_VERSION, type Broll, type ClipInfo, type EditPlan, type EditState, type Prosody, type Transcript } from "../gen/domain";
import type { AssetRow } from "../persistence/schema";
import { useAuthStore } from "../state/auth-store";
import { useCatalog2Store } from "../state/plan-store";
import { aiBrollOf, brollAsked, PLAN_CLIPS_MOST, withAiBroll } from "./plan-broll";
import type { PlanInput } from "./request-plan";
import { type LookPlanDeps, planForLook, resetQueuePlaces } from "./request-plan-tries";

const m = vi.hoisted(() => ({
  flags: { cloud_transcribe: true, ai_plan: true, finished_look: true, music: true, layers: true, stock_broll: false },
  send: vi.fn(),
  look: vi.fn(),
  assets: [] as AssetRow[],
}));

vi.mock("../config/features", () => ({ FEATURES: m.flags }));
// P408 (TE-62): the release ships with the AI's part off; these tests are of the machinery, with it on.
const ask = vi.hoisted(() => ({ ASK_BROLL: true }));
vi.mock("./broll-ask", () => ask);
vi.mock("../net/api-client", () => ({ PLAN_CLIENT_TIMEOUT_MS: 20_000, requestPlan: m.send, requestPlanLook: m.look }));
vi.mock("../persistence/assets-repo", () => ({ list: () => Promise.resolve(m.assets) }));

const TRANSCRIPT = {
  words: [
    { text: "Coffee", start_ms: 0, end_ms: 400, confidence: 0.9 },
    { text: "first,", start_ms: 400, end_ms: 800, confidence: 0.9 },
    { text: "always.", start_ms: 800, end_ms: 1_400, confidence: 0.9 },
  ],
  sentences: [{ words: { start: 0, end: 3 }, start_ms: 0, end_ms: 1_400 }],
  numbers: [],
  model_version: "groq:whisper-large-v3-turbo",
} as unknown as Transcript;
const PROSODY: Prosody = { per_word: [0, 1, 2].map(() => ({ energy_z: 0, pitch_z: 0 })) };
const DURATION = ({ duration: 30_000 } as unknown as ClipInfo).duration;
const PLAN = { format: 1, catalog: CATALOG_LOOK, items: [] } as unknown as EditPlan;
const MUSIC = { library: 1, loudness_range_lu: 6 };

function asset(id: string, label: string, addedAt: number, more: Partial<AssetRow> = {}): AssetRow {
  return { id, picture: false, width: 1920, height: 1080, rotation: 0, duration: 12_000, bytes: 1, label, thumb: new Blob(), addedAt, ...more } as AssetRow;
}

function answer(broll?: unknown) {
  return { ok: true, status: 200, data: { plan: PLAN, plans_remaining: 7, ...(broll !== undefined && { broll }) } };
}
function failure(apiCode: string) {
  return { ok: false, failure: { code: "E_API", stage: "api", retryable: false }, apiError: { code: apiCode, retry_after_secs: null } };
}

const deps: LookPlanDeps = { now: () => 1_000_000, sleep: () => Promise.resolve(), random: () => 0.5 };
const input = (): PlanInput => ({ transcript: TRANSCRIPT, prosody: PROSODY, duration: DURATION, switchOn: true, signal: new AbortController().signal, music: MUSIC });
const bodies = (fn: typeof m.look): PlanRequest[] => fn.mock.calls.map((call) => call[0] as PlanRequest);

beforeEach(() => {
  ask.ASK_BROLL = true;
  m.flags.layers = true;
  m.flags.stock_broll = false;
  m.assets = [asset("00000000000000a1", "coffee machine", 2), asset("00000000000000a2", "", 3), asset("00000000000000a3", "gym", 1, { origin: "pixabay" })];
  m.send.mockReset();
  m.look.mockReset();
  resetQueuePlaces();
  useCatalog2Store.setState({ catalog2: false });
  useAuthStore.setState({ status: "signed_in", email: "a@example.invalid", accessToken: "token" });
  vi.stubGlobal("navigator", { onLine: true });
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("planForLook with the B-roll ask: the four ways an API answers", () => {
  it("all accepted: one request with `broll` and music; the rows come back with the aliases replaced", async () => {
    m.look.mockResolvedValue(answer([{ words: [0, 2], clip: "a1" }, { words: [1, 3], clip: "a7" }, { words: [0, 3], search: "espresso" }]));
    const choice = await planForLook(input(), deps);
    expect(m.look).toHaveBeenCalledTimes(1);
    const [body] = bodies(m.look);
    expect(body?.broll).toEqual({ clips: [{ alias: "a1", kind: "video", label: "coffee machine" }], stock: false });
    expect(body?.music).toEqual(MUSIC);
    expect(choice).toMatchObject({ source: "model", plan: PLAN, plansRemaining: 7 });
    const broll = "broll" in choice ? choice.broll : undefined;
    expect(broll?.rows).toEqual([
      expect.objectContaining({
        at: { kind: "words", start: 0, end: 2 },
        asset: { id: "00000000000000a1", picture: false, width: 1920, height: 1080, rotation: 0, duration: 12_000, start: 0 },
        fit: "cover",
        by: "ai",
      }),
    ]);
    // The unknown alias is dropped; a search is a suggestion.
    expect(broll?.ideas).toEqual([{ at: { kind: "words", start: 0, end: 3 }, search: "espresso" }]);
  });

  it("only `broll` refused (400): asked again without it, the plan kept, no B-roll", async () => {
    m.look.mockResolvedValueOnce(failure("bad_request")).mockResolvedValueOnce(answer());
    const choice = await planForLook(input(), deps);
    expect(choice).toEqual({ source: "model", plan: PLAN, plansRemaining: 7 });
    const [first, second] = bodies(m.look);
    expect(first?.broll).toBeDefined();
    expect(second?.broll).toBeUndefined();
    expect(second?.music).toEqual(MUSIC);
    expect(m.look).toHaveBeenCalledTimes(2);
    expect(m.send).not.toHaveBeenCalled();
  });

  it("`broll` and music refused: first without `broll`, then without music, the plan kept", async () => {
    m.look.mockResolvedValueOnce(failure("bad_request")).mockResolvedValueOnce(failure("bad_request")).mockResolvedValueOnce(answer());
    const choice = await planForLook(input(), deps);
    expect(choice).toEqual({ source: "model", plan: PLAN, plansRemaining: 7 });
    const [first, second, third] = bodies(m.look);
    expect([first?.broll !== undefined, first?.music !== undefined]).toEqual([true, true]);
    expect([second?.broll !== undefined, second?.music !== undefined]).toEqual([false, true]);
    expect([third?.broll !== undefined, third?.music !== undefined]).toEqual([false, false]);
    expect(m.look).toHaveBeenCalledTimes(3);
  });

  it("then the catalog refused too: catalog 2, without `broll` and music, the plan kept", async () => {
    m.look.mockResolvedValueOnce(failure("bad_request")).mockResolvedValueOnce(failure("bad_request")).mockResolvedValueOnce(failure("plan_catalog"));
    m.send.mockResolvedValue(answer());
    const choice = await planForLook(input(), deps);
    expect(choice).toEqual({ source: "model", plan: PLAN, plansRemaining: 7 });
    expect(m.look).toHaveBeenCalledTimes(3);
    expect(m.send).toHaveBeenCalledTimes(1);
    const [down] = bodies(m.send);
    expect(down?.catalog).toBe(CATALOG_VERSION);
    expect(down?.broll).toBeUndefined();
    expect(down?.music).toBeUndefined();
  });

  it("a `broll` that is nonsense costs nothing: the plan, no row, one request", async () => {
    for (const nonsense of ["coffee", { words: [0, 2], clip: "a1" }, [null, { words: "0-2", clip: "a1" }, { words: [0, 2] }]]) {
      m.look.mockReset();
      m.look.mockResolvedValue(answer(nonsense));
      const choice = await planForLook(input(), deps);
      expect(choice).toMatchObject({ source: "model", plan: PLAN, plansRemaining: 7 });
      expect("broll" in choice ? choice.broll : undefined).toEqual({ rows: [], ideas: [] });
      expect(m.look).toHaveBeenCalledTimes(1);
    }
  });
});

describe("the body without a labelled clip and without stock is today's, byte for byte", () => {
  it("`layers` on, no labelled own clip, `stock_broll` off: the same bytes as with `layers` off", async () => {
    m.look.mockResolvedValue(answer());
    m.flags.layers = false;
    await planForLook(input(), deps);
    m.flags.layers = true;
    m.assets = [asset("00000000000000b1", "", 1), asset("00000000000000b2", "stock clip", 2, { origin: "pixabay" })];
    await planForLook(input(), deps);
    m.assets = [];
    await planForLook(input(), deps);
    const [today, unlabelled, none] = bodies(m.look).map((body) => JSON.stringify(body));
    expect(unlabelled).toBe(today);
    expect(none).toBe(today);
    expect(today).not.toContain("broll");
  });

  it("with the AI's part off (TE-62), labelled clips and `stock_broll` on: the same bytes as with `layers` off", async () => {
    m.look.mockResolvedValue(answer());
    m.flags.layers = false;
    await planForLook(input(), deps);
    ask.ASK_BROLL = false;
    m.flags.layers = true;
    m.flags.stock_broll = true;
    await planForLook(input(), deps);
    const [today, off] = bodies(m.look).map((body) => JSON.stringify(body));
    expect(off).toBe(today);
    expect(off).not.toContain("broll");
  });

  it("with `stock_broll` on and no clip, only stock is asked", async () => {
    m.flags.stock_broll = true;
    m.assets = [];
    m.look.mockResolvedValue(answer());
    await planForLook(input(), deps);
    expect(bodies(m.look)[0]?.broll).toEqual({ clips: [], stock: true });
  });
});

describe("the ask and the rows", () => {
  it("the person's own labelled clips only, the latest first, at most 50, under aliases: no id, no file name", async () => {
    m.assets = Array.from({ length: 60 }, (_, i) => asset(`b${String(i).padStart(15, "0")}`, `clip ${i}`, i, i % 2 === 0 ? {} : { picture: true }));
    const asked = await brollAsked();
    expect(asked?.ask.clips).toHaveLength(PLAN_CLIPS_MOST);
    expect(asked?.ask.clips[0]).toEqual({ alias: "a1", kind: "picture", label: "clip 59" });
    expect(JSON.stringify(asked?.ask)).not.toContain("b0000");
    expect(asked?.clips.get("a1")?.id).toBe(`b${String(59).padStart(15, "0")}`);
  });

  it("a box that cannot be read asks nothing", async () => {
    m.assets = undefined as unknown as AssetRow[];
    expect(await brollAsked()).toBeUndefined();
  });

  it("the AI places a clip once: a second row of the same clip is dropped (plan §8)", async () => {
    const asked = await brollAsked();
    if (asked === undefined) {
      throw new Error("asked");
    }
    const picks = [{ words: [0, 1], clip: "a1" }, { words: [2, 3], clip: "a1" }] as unknown as BrollPick[];
    const ai = aiBrollOf(picks, asked);
    expect(ai.rows).toHaveLength(1);
  });

  it("withAiBroll replaces every AI row and suggestion and keeps the person's; a row the person changed is theirs", () => {
    const ref = { id: "00000000000000c1", picture: false, width: 1920, height: 1080, rotation: 0, duration: 5_000, start: 0 } as unknown as Broll["asset"];
    const row = (id: string, more: Partial<Broll>): Broll => ({ id, at: { kind: "words", start: 0, end: 1 }, asset: ref, fit: "cover", by: "ai", ...more }) as Broll;
    const edit = {
      word_edits: {},
      broll: [row("p", { by: "person" }), row("old", {}), row("off", { off: true }), row("moved", { asset: { ...ref, start: 900 } as unknown as Broll["asset"] }), row("whole", { fit: "whole" })],
      broll_ideas: [{ at: { kind: "words", start: 2, end: 3 }, search: "old idea" }],
    } as unknown as EditState;
    const next = withAiBroll(edit, { rows: [row("new", {})], ideas: [] });
    expect(next.broll?.map((b) => b.id)).toEqual(["p", "off", "moved", "whole", "new"]);
    expect(next.broll_ideas).toBeUndefined();
    // Nothing of the AI's and none before: the fields stay out.
    const plain = { word_edits: {} } as unknown as EditState;
    expect(JSON.stringify(withAiBroll(plain, { rows: [], ideas: [] }))).toBe(JSON.stringify(plain));
  });
});
