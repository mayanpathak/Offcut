// V6.4 (P255, D-574, D-579, D-580, D-595, D-599): a long source's shorts
// request, with a fake API client, a fake render worker and the real auth
// store. With the AI switch off nothing is built or sent (P-15); each answer
// to its outcome; the allowance first; the 110 s timer; a body over 256 kB
// never sent; every outcome ends with a plan; never a throw.

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { ShortsPlan, ShortsRequest, SourceInfo, Transcript } from "../gen/domain";
import { useAuthStore } from "../state/auth-store";
import { bodyBytes, GATE_ALLOWANCE_WAIT_MS, gateAllowance, prefixHashOf, type ShortsAsk, shortsFor, type ShortsRender } from "./request-shorts";

const m = vi.hoisted(() => ({
  flags: { cloud_transcribe: true, long_video: true, high_res: false, ai_plan: true, motion: false },
  send: vi.fn(),
  allowance: vi.fn(),
}));

vi.mock("../config/features", () => ({ FEATURES: m.flags }));
vi.mock("../net/api-client", () => ({
  PLAN_CLIENT_TIMEOUT_MS: 20_000,
  requestPlan: vi.fn(),
  SHORTS_CLIENT_TIMEOUT_MS: 110_000,
  requestShorts: m.send,
  shortsAllowance: m.allowance,
}));

const MASTER = { words: [], sentences: [], numbers: [], model_version: "groq:test" } as unknown as Transcript;
// The source's length arrives typed, as it does from `SourceInfo` in the pipeline.
const DURATION = ({ duration: 1_500_000 } as unknown as SourceInfo).duration;
const SILENCE = new Float32Array(150_000);
const BODY: ShortsRequest = {
  duration: DURATION,
  sentences: [{ text: "We grew fast.", start: 0, end: 900, energy_z: 0.5, pause_before: 0 }],
  want: 8,
} as unknown as ShortsRequest;
const RULES = { format: 1, source: { kind: "rules" }, shorts: [] } as unknown as ShortsPlan;
const MODEL = { format: 1, source: { kind: "model", provider: "deepseek", model: "deepseek-flash" }, shorts: [] } as unknown as ShortsPlan;
/** The lower-case hex SHA-256 of "abc" (FIPS 180-2's example). */
const SHA256_ABC = "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad";

const render = {
  shortsRequestOf: vi.fn<ShortsRender["shortsRequestOf"]>(),
  shortsFromRules: vi.fn<ShortsRender["shortsFromRules"]>(),
};

function ask(change: Partial<ShortsAsk> = {}): ShortsAsk {
  return {
    master: MASTER,
    events: [],
    duration: DURATION,
    silence: SILENCE,
    sourceHashPrefix: "abc",
    switchOn: true,
    signal: new AbortController().signal,
    ...change,
  };
}

const ok = (data: unknown) => ({ ok: true, status: 200, data });
const failed = (code: string, apiCode?: string) => ({
  ok: false,
  failure: { code, stage: "api", retryable: true },
  ...(apiCode === undefined ? {} : { apiError: { code: apiCode, retry_after_secs: null } }),
});

beforeEach(() => {
  m.flags.ai_plan = true;
  m.send.mockReset();
  m.allowance.mockReset();
  m.send.mockResolvedValue(ok({ plan: MODEL, long_videos_remaining: null }));
  m.allowance.mockResolvedValue(ok({ long_videos_remaining: null, this_source_granted: false }));
  render.shortsRequestOf.mockReset();
  render.shortsFromRules.mockReset();
  render.shortsRequestOf.mockResolvedValue(BODY);
  render.shortsFromRules.mockResolvedValue(RULES);
  useAuthStore.setState({ status: "signed_in", email: "a@example.invalid", accessToken: "token" });
  vi.stubGlobal("navigator", { onLine: true });
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

/** Nothing was built and nothing was sent. */
function nothingLeft(): void {
  expect(render.shortsRequestOf).not.toHaveBeenCalled();
  expect(m.allowance).not.toHaveBeenCalled();
  expect(m.send).not.toHaveBeenCalled();
}

describe("the AI switch first (D-595, P-15)", () => {
  it("with the switch off, no request is made and no body is built: the rules list", async () => {
    const choice = await shortsFor(ask({ switchOn: false }), render);
    expect(choice).toEqual({ outcome: "rules", why: "off", plan: RULES });
    nothingLeft();
    expect(render.shortsFromRules).toHaveBeenCalledWith({ transcript: MASTER, events: [], duration: DURATION, silence: SILENCE });
  });

  it("with ai_plan off, signed out or offline, the same: nothing leaves", async () => {
    m.flags.ai_plan = false;
    expect(await shortsFor(ask(), render)).toEqual({ outcome: "rules", why: "off", plan: RULES });
    m.flags.ai_plan = true;
    useAuthStore.setState({ status: "anonymous", email: null, accessToken: null });
    expect(await shortsFor(ask(), render)).toEqual({ outcome: "rules", why: "signed_out", plan: RULES });
    useAuthStore.setState({ status: "signed_in", email: "a@example.invalid", accessToken: "token" });
    vi.stubGlobal("navigator", { onLine: false });
    expect(await shortsFor(ask(), render)).toEqual({ outcome: "rules", why: "offline", plan: RULES });
    nothingLeft();
  });
});

describe("the request (D-579, D-599, D-602)", () => {
  it("sends the render worker's body with the source's hash, never the prefix itself", async () => {
    m.send.mockResolvedValue(ok({ plan: MODEL, long_videos_remaining: 0 }));
    const choice = await shortsFor(ask(), render);
    expect(choice).toEqual({ outcome: "model", plan: MODEL, longVideosRemaining: 0 });
    expect(render.shortsRequestOf).toHaveBeenCalledWith({ master: MASTER, silence: SILENCE });
    expect(m.send).toHaveBeenCalledTimes(1);
    const [body, source] = m.send.mock.calls[0] as [ShortsRequest, string];
    expect(body).toBe(BODY);
    expect(source).toBe(SHA256_ABC);
    expect(m.allowance).toHaveBeenCalledWith({ prefix_hash: SHA256_ABC, duration: DURATION }, expect.any(AbortSignal));
    expect(render.shortsFromRules).not.toHaveBeenCalled();
  });

  it("prefixHashOf is the lower-case hex SHA-256 of the prefix", async () => {
    expect(await prefixHashOf("abc")).toBe(SHA256_ABC);
  });

  it("a body over 256 kB is too_large and never sent (D-574)", async () => {
    const big = { ...BODY, sentences: [{ ...BODY.sentences[0], text: "x".repeat(262_144) }] } as ShortsRequest;
    expect(bodyBytes(big)).toBeGreaterThan(262_144);
    render.shortsRequestOf.mockResolvedValue(big);
    expect(await shortsFor(ask(), render)).toEqual({ outcome: "rules", why: "too_large", plan: RULES });
    expect(m.allowance).not.toHaveBeenCalled();
    expect(m.send).not.toHaveBeenCalled();
  });
});

describe("the allowance (D-580)", () => {
  it("none left and this source not counted: quota, with no /shorts request", async () => {
    m.allowance.mockResolvedValue(ok({ long_videos_remaining: 0, this_source_granted: false }));
    expect(await shortsFor(ask(), render)).toEqual({ outcome: "rules", why: "quota", plan: RULES });
    expect(m.send).not.toHaveBeenCalled();
  });

  it("this source already counted, a Creator's, or an allowance that cannot be read: the request is sent", async () => {
    for (const answer of [
      ok({ long_videos_remaining: 0, this_source_granted: true }),
      ok({ long_videos_remaining: null, this_source_granted: false }),
      failed("E_API_UNAVAILABLE"),
    ]) {
      m.send.mockClear();
      m.allowance.mockResolvedValue(answer);
      expect((await shortsFor(ask(), render)).outcome).toBe("model");
      expect(m.send).toHaveBeenCalledTimes(1);
    }
  });
});

describe("every failure is the rules list with its reason", () => {
  it.each([
    ["E_API_ERROR", "shorts_quota", "quota"],
    ["E_API_ERROR", "plan_invalid", "invalid"],
    ["E_API_ERROR", "plan_unavailable", "unavailable"],
    ["E_AUTH_SESSION_EXPIRED", undefined, "signed_out"],
    ["E_NET_OFFLINE", undefined, "offline"],
    ["E_API_UNAVAILABLE", undefined, "unavailable"],
  ])("%s %s → %s", async (code, apiCode, why) => {
    m.send.mockResolvedValue(failed(code, apiCode));
    expect(await shortsFor(ask(), render)).toEqual({ outcome: "rules", why, plan: RULES });
  });

  it("an answer without a plan is invalid; a throw is unavailable; never a rejection", async () => {
    m.send.mockResolvedValue(ok({ long_videos_remaining: null }));
    expect(await shortsFor(ask(), render)).toEqual({ outcome: "rules", why: "invalid", plan: RULES });
    m.send.mockRejectedValue(new Error("boom"));
    expect(await shortsFor(ask(), render)).toEqual({ outcome: "rules", why: "unavailable", plan: RULES });
    render.shortsRequestOf.mockRejectedValue(new Error("worker"));
    expect(await shortsFor(ask(), render)).toEqual({ outcome: "rules", why: "unavailable", plan: RULES });
  });

  it("waits 110 s in all (D-579 as answered in B4), then the rules list; the request is aborted", async () => {
    vi.useFakeTimers();
    // Node's digest answers from its thread pool, which fake timers do not run.
    vi.stubGlobal("crypto", { subtle: { digest: () => Promise.resolve(new ArrayBuffer(32)) } });
    let seen: AbortSignal | undefined;
    m.send.mockImplementation((_body: unknown, _source: string, signal: AbortSignal) => {
      seen = signal;
      return new Promise(() => undefined);
    });
    const pending = shortsFor(ask(), render);
    await vi.advanceTimersByTimeAsync(109_999);
    expect(seen?.aborted).toBe(false);
    await vi.advanceTimersByTimeAsync(1);
    expect(await pending).toEqual({ outcome: "rules", why: "timeout", plan: RULES });
    expect(seen?.aborted).toBe(true);
  });
});

describe("the gate's line on the month's long video (P266, D-591, D-595)", () => {
  it.each([
    ["Free, one left", { long_videos_remaining: 1, this_source_granted: false }, { kind: "free", left: 1 }],
    ["this video already counted", { long_videos_remaining: 0, this_source_granted: true }, { kind: "counted" }],
    ["none left", { long_videos_remaining: 0, this_source_granted: false }, { kind: "none" }],
    ["Creator: no count", { long_videos_remaining: null, this_source_granted: false }, null],
    ["Creator, counted or not: still no count", { long_videos_remaining: null, this_source_granted: true }, null],
  ])("%s", async (_name, data, line) => {
    m.allowance.mockResolvedValue(ok(data));
    expect(await gateAllowance("abc", DURATION, true)).toEqual(line);
    // Only the source's hash and length are sent, never its words.
    expect(m.allowance).toHaveBeenCalledTimes(1);
    expect(m.allowance.mock.calls[0]?.[0]).toEqual({ prefix_hash: SHA256_ABC, duration: DURATION });
    expect(m.send).not.toHaveBeenCalled();
  });

  it("the AI switch off, or ai_plan off: the switch's line and no request at all (D-595)", async () => {
    expect(await gateAllowance("abc", DURATION, false)).toEqual({ kind: "switch_off" });
    m.flags.ai_plan = false;
    expect(await gateAllowance("abc", DURATION, true)).toEqual({ kind: "switch_off" });
    nothingLeft();
  });

  it("signed out or offline: no line and no request", async () => {
    useAuthStore.setState({ status: "anonymous", email: null, accessToken: null });
    expect(await gateAllowance("abc", DURATION, true)).toBeNull();
    useAuthStore.setState({ status: "signed_in", email: "a@example.invalid", accessToken: "token" });
    vi.stubGlobal("navigator", { onLine: false });
    expect(await gateAllowance("abc", DURATION, true)).toBeNull();
    nothingLeft();
  });

  it("an error or a throw: no line, never a throw (Start still works; /shorts decides)", async () => {
    m.allowance.mockResolvedValue(failed("E_API_5XX"));
    expect(await gateAllowance("abc", DURATION, true)).toBeNull();
    m.allowance.mockRejectedValue(new Error("network"));
    expect(await gateAllowance("abc", DURATION, true)).toBeNull();
  });

  it("waits at most GATE_ALLOWANCE_WAIT_MS: the read is aborted, and no line", async () => {
    let seen: AbortSignal | undefined;
    m.allowance.mockImplementation((_body: unknown, signal: AbortSignal) => {
      seen = signal;
      return new Promise((_resolve, reject) => {
        signal.addEventListener("abort", () => {
          reject(new Error("aborted"));
        });
      });
    });
    vi.useFakeTimers();
    vi.stubGlobal("crypto", { subtle: { digest: () => Promise.resolve(new ArrayBuffer(32)) } });
    const pending = gateAllowance("abc", DURATION, true);
    await vi.advanceTimersByTimeAsync(GATE_ALLOWANCE_WAIT_MS);
    expect(await pending).toBeNull();
    expect(seen?.aborted).toBe(true);
  });
});
