import { afterEach, describe, expect, it, vi } from "vitest";

import captionsExample from "../../../fixtures/helper-contract-v1/examples/captions-auto.json";
import errorExample from "../../../fixtures/helper-contract-v1/examples/error.json";
import helloExample from "../../../fixtures/helper-contract-v1/examples/hello.json";
import downloadingExample from "../../../fixtures/helper-contract-v1/examples/job-downloading.json";
import failedExample from "../../../fixtures/helper-contract-v1/examples/job-failed.json";
import readyExample from "../../../fixtures/helper-contract-v1/examples/job-ready.json";
import probeExample from "../../../fixtures/helper-contract-v1/examples/probe.json";
import { HELPER_ORIGINS } from "../config/helper-hosts";
import { atLeast, createHelperClient, type FindHelper, type Helper, type LoopbackPermission, STREAM_REOPENS, STREAM_SILENCE_MS } from "./helper-client";
import { helperInit } from "./helper-init";
import type { HelperResult, JobAsk, JobState } from "./helper-types";

const HELLO = { ...helloExample.value, version: "0.1.2" };
const [FIRST, SECOND, THIRD] = HELPER_ORIGINS;
const PROBE_ID = probeExample.value.probe_id;
const JOB_ID = readyExample.value.job_id;

type Call = { url: string; init: RequestInit & { targetAddressSpace?: string } };
type Answer = (call: Call) => Response | Promise<Response>;

const json = (value: unknown, status = 200): Response => new Response(JSON.stringify(value), { status, headers: { "Content-Type": "application/json" } });
const refuse = (): Promise<Response> => Promise.reject(new TypeError("Failed to fetch"));
/** Never answers, until the call is aborted. */
const hang = ({ init }: Call): Promise<Response> =>
  new Promise((_, reject) => init.signal?.addEventListener("abort", () => reject(init.signal?.reason as Error)));

function client(answer: Answer, permission: LoopbackPermission | (() => LoopbackPermission) = "granted"): { findHelper: FindHelper; calls: Call[]; sleeps: number[] } {
  const calls: Call[] = [];
  const sleeps: number[] = [];
  const { findHelper } = createHelperClient({
    fetch: (input, init) => {
      const call = { url: input as string, init: init ?? {} };
      calls.push(call);
      return Promise.resolve(answer(call));
    },
    permission: () => Promise.resolve(typeof permission === "function" ? permission() : permission),
    sleep: (ms) => {
      sleeps.push(ms);
      return Promise.resolve();
    },
  });
  return { findHelper, calls, sleeps };
}

const signal = (): AbortSignal => new AbortController().signal;

function ok<T>(result: HelperResult<T>): T {
  if ("failed" in result) {
    throw new Error(`failed: ${result.failed.code}`);
  }
  return result.ok;
}

/** A helper on the first port, whose other calls `answer` answers. */
async function found(answer: Answer, permission?: LoopbackPermission): Promise<{ helper: Helper; calls: Call[]; sleeps: number[] }> {
  const made = client((call) => (call.url.endsWith("/v1/hello") ? (call.url.startsWith(FIRST) ? json(HELLO) : refuse()) : answer(call)), permission);
  const helper = ok(await made.findHelper(signal()));
  made.calls.length = 0;
  return { helper, calls: made.calls, sleeps: made.sleeps };
}

afterEach(() => {
  vi.useRealTimers();
});

describe("finding the helper (D-785)", () => {
  it.each(HELPER_ORIGINS)("is the one port of three that answers: %s", async (origin) => {
    const { findHelper, calls } = client(({ url }) => (url === `${origin}/v1/hello` ? json(HELLO) : refuse()));
    const helper = ok(await findHelper(signal()));
    expect(helper.origin).toBe(origin);
    expect(helper.hello.version).toBe("0.1.2");
    expect(new Set(calls.map((call) => call.url))).toEqual(new Set(HELPER_ORIGINS.map((each) => `${each}/v1/hello`)));
  });

  it("another program on a port, a refused origin and a port that hangs are not a helper", async () => {
    const answers: Record<string, Answer> = { [FIRST]: () => json({ ...HELLO, app: "another" }), [SECOND]: () => new Response(null, { status: 403 }), [THIRD]: () => json(HELLO) };
    const { findHelper } = client((call) => answers[new URL(call.url).origin]?.(call) ?? refuse());
    expect(ok(await findHelper(signal())).origin).toBe(THIRD);
    const slow = client((call) => (call.url.startsWith(SECOND) ? json(HELLO) : hang(call)));
    expect(ok(await slow.findHelper(signal())).origin).toBe(SECOND);
    // The two calls still waiting were ended.
    expect(slow.calls.filter((call) => !call.url.startsWith(SECOND)).every((call) => call.init.signal?.aborted)).toBe(true);
  });

  it("nobody answering is `absent`, after each port was tried twice", async () => {
    const { findHelper, calls } = client(refuse);
    expect(await findHelper(signal())).toEqual({ failed: { code: "absent", action: "none" } });
    expect(calls).toHaveLength(6);
  });

  it("too old, or without a needed feature, is `helper_outdated`; `anyVersion` returns it, to be updated", async () => {
    const old = client(({ url }) => (url.startsWith(FIRST) ? json({ ...HELLO, version: "0.1.1" }) : refuse()));
    expect(await old.findHelper(signal())).toEqual({ failed: { code: "helper_outdated", action: "update_helper" } });
    expect(ok(await old.findHelper(signal(), { anyVersion: true })).hello.version).toBe("0.1.1");
    const bare = client(({ url }) => (url.startsWith(FIRST) ? json({ ...HELLO, features: ["captions"] }) : refuse()));
    expect(await bare.findHelper(signal())).toMatchObject({ failed: { code: "helper_outdated" } });
  });

  it("compares versions by number", () => {
    expect(atLeast("0.1.2", "0.1.2")).toBe(true);
    expect(atLeast("0.1.10", "0.1.2")).toBe(true);
    expect(atLeast("1.0.0", "0.9.9")).toBe(true);
    expect(atLeast("0.1.1", "0.1.2")).toBe(false);
    expect(atLeast("0.0.9", "0.1.0")).toBe(false);
  });

  it("an abort ends it as `cancelled`", async () => {
    const controller = new AbortController();
    const { findHelper } = client(hang);
    const result = findHelper(controller.signal);
    controller.abort();
    expect(await result).toEqual({ failed: { code: "cancelled", action: "none" } });
  });
});

describe("the browser's question (D-784, D-788)", () => {
  it("a first TypeError is tried once more, as after the person clicks Allow", async () => {
    let asked = 0;
    const { findHelper } = client(({ url }) => (url.startsWith(FIRST) && (asked += 1) > 1 ? json(HELLO) : refuse()), "prompt");
    expect(ok(await findHelper(signal())).origin).toBe(FIRST);
    expect(asked).toBe(2);
  });

  it("a known refusal is `permission`, and no call is made", async () => {
    const { findHelper, calls } = client(refuse, "denied");
    expect(await findHelper(signal())).toEqual({ failed: { code: "permission", action: "none" } });
    expect(calls).toHaveLength(0);
  });

  it("waits for the click while the question is open, and 2 s otherwise", async () => {
    vi.useFakeTimers();
    const timeouts = vi.spyOn(AbortSignal, "timeout");
    await client(refuse, "prompt").findHelper(signal());
    await client(refuse, "granted").findHelper(signal());
    expect(new Set(timeouts.mock.calls.slice(0, 6).map(([ms]) => ms))).toEqual(new Set([60_000]));
    expect(new Set(timeouts.mock.calls.slice(6).map(([ms]) => ms))).toEqual(new Set([2_000]));
    timeouts.mockRestore();
  });

  it("where the browser cannot say, silence is `absent` before any answer and `permission` after one", async () => {
    let running = false;
    const { findHelper } = client(({ url }) => (running && url.startsWith(FIRST) ? json(HELLO) : refuse()), "unknown");
    expect(await findHelper(signal())).toMatchObject({ failed: { code: "absent" } });
    running = true;
    ok(await findHelper(signal()));
    running = false;
    expect(await findHelper(signal())).toMatchObject({ failed: { code: "permission" } });
  });

  it("where it says `granted`, a helper that stopped is `absent`, not a refusal", async () => {
    const { helper } = await found(refuse, "granted");
    expect(await helper.jobs(signal())).toEqual({ failed: { code: "absent", action: "none" } });
  });
});

describe("every call", () => {
  const ASK: JobAsk = { probe_id: PROBE_ID, height: 720, accept: ["avc1"], max_duration_ms: 2_700_000, part: { start_ms: 0, end_ms: 2_690_000 } };

  it("has the contract's method, path, body and the five fields", async () => {
    const { helper, calls } = await found(({ url, init }) => {
      if (url.endsWith("/v1/probe")) return json(probeExample.value);
      if (url.endsWith("/thumbnail")) return new Response(new Blob(["image"]));
      if (url.includes("/captions")) return json(captionsExample.value);
      if (url.endsWith("/v1/jobs") && init.method === "POST") return json(downloadingExample.value, 201);
      if (url.endsWith("/v1/jobs")) return json({ jobs: [readyExample.value] });
      if (url.endsWith("/v1/update")) return json({ state: "available", version: "0.1.3" }, 202);
      return new Response(null, { status: 204 });
    });
    const probe = ok(await helper.probe("pasted text", signal()));
    expect(await ok(await helper.thumbnail(probe, signal())).text()).toBe("image");
    expect(ok(await helper.captions(probe, signal())).words).toHaveLength(3);
    expect(ok(await helper.startJob(ASK, signal())).job_id).toBe(JOB_ID);
    expect(ok(await helper.jobs(signal()))).toHaveLength(1);
    expect(await helper.received(JOB_ID)).toEqual({ ok: undefined });
    expect(await helper.cancel(JOB_ID)).toEqual({ ok: undefined });
    expect(ok(await helper.update())).toEqual({ state: "available", version: "0.1.3" });
    expect(helper.fileUrl(JOB_ID)).toBe(`${FIRST}/v1/jobs/${JOB_ID}/files/0`);

    expect(calls.map(({ url, init }) => [init.method, url.slice(FIRST.length), init.body])).toEqual([
      ["POST", "/v1/probe", JSON.stringify({ url: "pasted text" })],
      ["GET", `/v1/probes/${PROBE_ID}/thumbnail`, undefined],
      ["GET", `/v1/probes/${PROBE_ID}/captions?language=en`, undefined],
      ["POST", "/v1/jobs", JSON.stringify(ASK)],
      ["GET", "/v1/jobs", undefined],
      ["POST", `/v1/jobs/${JOB_ID}/received`, undefined],
      ["DELETE", `/v1/jobs/${JOB_ID}`, undefined],
      ["POST", "/v1/update", undefined],
    ]);
    for (const { init } of calls) {
      expect(init).toMatchObject({ cache: "no-store", credentials: "omit", referrerPolicy: "no-referrer", targetAddressSpace: "loopback" });
      expect(new Headers(init.headers).get("X-Offcut-Helper")).toBe("1");
    }
    expect(helperInit({ headers: { Range: "bytes=5-" } }).headers).toEqual({ "X-Offcut-Helper": "1", Range: "bytes=5-" });
  });

  it("a failure's body is its code and action; another body is `protocol`", async () => {
    const { helper } = await found(() => json(errorExample.value, 422));
    expect(await helper.probe("x", signal())).toEqual({ failed: { code: "age_restricted", action: "pick_another" } });
    const other = await found(() => new Response("<html>", { status: 500 }));
    expect(await other.helper.probe("x", signal())).toEqual({ failed: { code: "protocol", action: "retry" } });
    const wrong = await found(() => json({ hello: 1 }));
    expect(await wrong.helper.probe("x", signal())).toEqual({ failed: { code: "protocol", action: "retry" } });
  });

  it("an abort is `cancelled`", async () => {
    const { helper } = await found(hang);
    const controller = new AbortController();
    const result = helper.probe("x", controller.signal);
    controller.abort();
    expect(await result).toEqual({ failed: { code: "cancelled", action: "none" } });
  });
});

describe("the event stream", () => {
  const line = (value: unknown): string => `${JSON.stringify(value)}\n`;
  const DOWNLOADING = line(downloadingExample.value);
  const READY = line(readyExample.value);

  /** A stream of these pieces, which then ends, breaks or stays open. */
  function streamOf(pieces: string[], end: "ends" | "breaks" | "stays" = "ends", init?: RequestInit): Response {
    const bytes = pieces.map((piece) => new TextEncoder().encode(piece));
    return new Response(
      new ReadableStream<Uint8Array>({
        start: (controller) => init?.signal?.addEventListener("abort", () => controller.error(init.signal?.reason)),
        pull: (controller) => {
          const next = bytes.shift();
          if (next !== undefined) {
            controller.enqueue(next);
          } else if (end === "ends") {
            controller.close();
          } else if (end === "breaks") {
            controller.error(new TypeError("network error"));
          } else {
            return new Promise(() => undefined);
          }
        },
      }),
    );
  }

  it("reads lines across split pieces, passes over keepalives and ends at `ready`", async () => {
    const all = DOWNLOADING + line({ keepalive: true }) + READY;
    const { helper, calls } = await found(() => streamOf([all.slice(0, 40), all.slice(40, 700), all.slice(700)]));
    const states: JobState["state"][] = [];
    const last = ok(await helper.events(JOB_ID, (state) => states.push(state.state), signal()));
    expect(states).toEqual(["downloading", "ready"]);
    expect(last.files[0]?.bytes).toBe(125829189);
    expect(calls.map((call) => call.url)).toEqual([`${FIRST}/v1/jobs/${JOB_ID}/events`]);
  });

  it("ends at `failed` and at `cancelled` too", async () => {
    const failed = await found(() => streamOf([line(failedExample.value)]));
    expect(ok(await failed.helper.events(JOB_ID, () => undefined, signal())).error).toMatchObject({ code: "disk_full", action: "free_disk" });
    const cancelled = await found(() => streamOf([line({ ...downloadingExample.value, state: "cancelled", phase: null })]));
    expect(ok(await cancelled.helper.events(JOB_ID, () => undefined, signal())).state).toBe("cancelled");
  });

  it("opens a broken stream again after a second, and goes on", async () => {
    const answers = [() => streamOf([DOWNLOADING], "breaks"), refuse, () => streamOf([DOWNLOADING]), () => streamOf([READY])];
    const { helper, calls, sleeps } = await found(() => answers.shift()?.() ?? refuse());
    expect(ok(await helper.events(JOB_ID, () => undefined, signal())).state).toBe("ready");
    expect(calls).toHaveLength(4);
    expect(sleeps).toEqual([1_000, 1_000, 1_000]);
  });

  it("gives up after five openings in a row without a line", async () => {
    const { helper, calls } = await found(refuse);
    expect(await helper.events(JOB_ID, () => undefined, signal())).toEqual({ failed: { code: "absent", action: "none" } });
    expect(calls).toHaveLength(1 + STREAM_REOPENS);
  });

  it("a job the helper no longer knows, and a line that is not the contract's, end it", async () => {
    const gone = await found(() => json({ error: { code: "not_found", message: "x", action: "none" } }, 404));
    expect(await gone.helper.events(JOB_ID, () => undefined, signal())).toEqual({ failed: { code: "not_found", action: "none" } });
    const odd = await found(() => streamOf(["not json\n"]));
    expect(await odd.helper.events(JOB_ID, () => undefined, signal())).toMatchObject({ failed: { code: "protocol" } });
  });

  it("a stream silent for 45 s is taken as broken (a computer that slept)", async () => {
    vi.useFakeTimers();
    const answers: Answer[] = [(call) => streamOf([DOWNLOADING], "stays", call.init), () => streamOf([READY])];
    const { helper, calls } = await found((call) => answers.shift()?.(call) ?? refuse());
    const result = helper.events(JOB_ID, () => undefined, signal());
    await vi.advanceTimersByTimeAsync(STREAM_SILENCE_MS);
    expect(ok(await result).state).toBe("ready");
    expect(calls).toHaveLength(2);
  });

  it("an abort is `cancelled`, and nothing is opened again", async () => {
    const { helper, calls } = await found((call) => streamOf([DOWNLOADING], "stays", call.init));
    const controller = new AbortController();
    const result = helper.events(JOB_ID, () => controller.abort(), controller.signal);
    expect(await result).toEqual({ failed: { code: "cancelled", action: "none" } });
    expect(calls).toHaveLength(1);
  });
});
