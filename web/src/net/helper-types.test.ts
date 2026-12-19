import { describe, expect, it } from "vitest";

import {
  HELPER_CODES,
  helperFailure,
  type HelperResult,
  type JobAsk,
  readCaptions,
  readEvent,
  readFailure,
  readHello,
  readJob,
  readJobs,
  readProbe,
  readUpdate,
} from "./helper-types";

// The contract's own 18 examples, copied from the helper's repository (fixtures/helper-contract-v1/README.md).
type Example = { def: string; value: Record<string, unknown> };
const files: Record<string, Example> = import.meta.glob("../../../fixtures/helper-contract-v1/examples/*.json", { eager: true, import: "default" });
const EXAMPLES = new Map(Object.entries(files).map(([path, example]) => [path.slice(path.lastIndexOf("/") + 1, -".json".length), example]));

function example(name: string): Record<string, unknown> {
  const found = EXAMPLES.get(name);
  if (found === undefined) {
    throw new Error(`no example ${name}`);
  }
  return found.value;
}

function ok<T>(result: HelperResult<T>): T {
  if ("failed" in result) {
    throw new Error(`refused: ${result.failed.code}`);
  }
  return result.ok;
}

const PROTOCOL = { failed: { code: "protocol", action: "retry" } };
const JOB = "9a1e7c3b5d2f4e6a8b0c1d3e5f7a9b2c";
const PROBE = "5f0c2a9e4b7d4c1e8a3f6b9d0e2c4a61";

describe("the contract's examples", () => {
  it("are the 18 of the helper's repository", () => {
    expect([...EXAMPLES.keys()].sort()).toEqual([
      "captions-auto", "captions-creator", "error", "error-code.invalid", "event-keepalive", "hello", "job-downloading", "job-failed", "job-ready",
      "job-request-both.invalid", "job-request-height.invalid", "job-request-part", "job-request-ranges", "job-request-whole", "jobs", "probe", "probe-request", "stills",
    ]);
  });

  it("hello and its update read", () => {
    const hello = ok(readHello(example("hello")));
    expect(hello).toMatchObject({ app: "offcut-helper", version: "0.1.0", api: 1, features: ["captions", "stills", "part", "ranges"], free_bytes: 15032385536, busy: false });
    expect(hello.update).toEqual({ state: "none" });
    expect(ok(readUpdate({ state: "downloading", version: "0.1.3" }))).toEqual({ state: "downloading", version: "0.1.3" });
  });

  it("the probe reads, and the video's ID is not kept", () => {
    const probe = ok(readProbe(example("probe")));
    expect(probe).toMatchObject({ probe_id: PROBE, title: "An episode", channel: "A channel", duration_ms: 6028000, audio: { language: "en" }, captions: [{ language: "en", kind: "auto" }] });
    expect(probe.heights.map((height) => [height.height, height.bytes])).toEqual([[1080, 1183500286], [720, 341924547]]);
    expect(JSON.stringify(probe)).not.toContain("abcdefghijk");
  });

  it("both kinds of captions read", () => {
    const auto = ok(readCaptions(example("captions-auto")));
    expect(auto).toMatchObject({ kind: "auto", word_timed: true, words_count: 3, covers_ms: [1200, 2100], lines: [] });
    expect(auto.words).toEqual([{ text: "So,", start_ms: 1200, end_ms: 1480 }, { text: "I", start_ms: 1480, end_ms: 1600 }, { text: "moved.", start_ms: 1600, end_ms: 2100 }]);
    const creator = ok(readCaptions(example("captions-creator")));
    expect(creator).toMatchObject({ kind: "creator", word_timed: false, words: [] });
    expect(creator.lines).toHaveLength(1);
  });

  it("every job state, the list of jobs and the stream's lines read", () => {
    expect(ok(readJob(example("job-downloading")))).toMatchObject({ job_id: JOB, state: "downloading", phase: "video", bytes_done: 104857600, eta_ms: 229000, files: [], error: null });
    expect(ok(readJob(example("job-ready"))).files).toEqual([{ index: 0, bytes: 125829189, duration_ms: 2640037, start_ms: 5398393, end_ms: 8038430 }]);
    expect(ok(readJob(example("job-failed"))).error).toEqual({ code: "disk_full", action: "free_disk", detail: { needed_bytes: 2603700629, free_bytes: 1073741824 } });
    expect(ok(readJobs(example("jobs")))).toEqual([]);
    expect(ok(readJobs({ jobs: [example("job-ready")] }))).toHaveLength(1);
    expect(ok(readEvent(example("event-keepalive")))).toBe("keepalive");
    expect(ok(readEvent(example("job-ready")))).toMatchObject({ state: "ready" });
  });

  it("the error reads to its code and action, without the helper's sentence; a code of a newer helper is internal", () => {
    expect(readFailure(example("error"))).toEqual({ code: "age_restricted", action: "pick_another" });
    expect(readFailure(example("error-code.invalid"))).toEqual({ code: "internal", action: "retry" });
  });

  it("the requests the page makes are the contract's", () => {
    const whole: JobAsk = { probe_id: PROBE, height: 1080, accept: ["avc1"], max_duration_ms: 9000000 };
    expect(example("job-request-whole")).toEqual(whole);
    const part: JobAsk = { probe_id: PROBE, height: 720, accept: ["avc1"], max_duration_ms: 2700000, part: { start_ms: 5400000, end_ms: 8040000 } };
    expect(example("job-request-part")).toEqual(part);
    expect(Object.keys(example("probe-request"))).toEqual(["url"]);
    // Not used by this release, or refused by the contract: `JobAsk` has no such member or height.
    expect(example("job-request-ranges")).toHaveProperty("ranges");
    expect(example("job-request-both.invalid")).toHaveProperty("ranges");
    expect(example("job-request-height.invalid")).toHaveProperty("height", 2160);
    expect(example("stills")).toHaveProperty("sheets");
  });
});

describe("an answer that is not the contract's", () => {
  const readers = [
    ["hello", readHello, ["app", "version", "api", "features", "free_bytes", "busy", "update"]],
    ["probe", readProbe, ["probe_id", "title", "channel", "duration_ms", "heights", "audio", "captions", "expires_at_ms"]],
    ["captions-auto", readCaptions, ["language", "kind", "word_timed", "words_count", "covers_ms", "words", "lines"]],
    ["job-ready", readJob, ["job_id", "state", "phase", "bytes_done", "bytes_total", "eta_ms", "files", "error"]],
  ] as const;

  it.each(readers)("%s: each required field missing is a protocol failure", (name, read, fields) => {
    for (const field of fields) {
      expect(read({ ...example(name), [field]: undefined }), field).toEqual(PROTOCOL);
    }
    expect(read({ ...example(name), something_new: 1 })).toHaveProperty("ok");
  });

  it("wrong kinds, wrong ids and no object at all are protocol failures", () => {
    for (const value of [undefined, null, "text", 4, [], {}]) {
      expect(readHello(value)).toEqual(PROTOCOL);
      expect(readJobs(value)).toEqual(PROTOCOL);
    }
    expect(readHello({ ...example("hello"), app: "another-program" })).toEqual(PROTOCOL);
    expect(readHello({ ...example("hello"), api: 2 })).toEqual(PROTOCOL);
    // An id goes into an address: only the contract's 32 characters pass.
    expect(readProbe({ ...example("probe"), probe_id: "../jobs" })).toEqual(PROTOCOL);
    expect(readCaptions({ ...example("captions-auto"), covers_ms: [1, 2, 3] })).toEqual(PROTOCOL);
    expect(readJob({ ...example("job-ready"), state: "paused" })).toEqual(PROTOCOL);
    expect(readFailure({ error: {} })).toEqual(PROTOCOL.failed);
    expect(readFailure(undefined)).toEqual(PROTOCOL.failed);
  });

  it("null passes only where the contract allows it", () => {
    expect(ok(readJob({ ...example("job-ready"), phase: null, eta_ms: null }))).toMatchObject({ phase: null, eta_ms: null });
    expect(readJob({ ...example("job-ready"), state: null })).toEqual(PROTOCOL);
    expect(ok(readProbe({ ...example("probe"), audio: { language: null } })).audio.language).toBeNull();
  });
});

describe("the 30 codes", () => {
  it("have the actions of the contract's table", () => {
    // HC section 3, by action.
    const table = {
      pick_another: ["link_not_supported", "playlist", "private", "age_restricted", "members_only", "unavailable", "geo_blocked", "drm", "live", "upcoming", "no_supported_format"],
      retry: ["probe_expired", "helper_busy", "no_network", "bot_check", "rate_limited", "merge_failed", "internal"],
      update_helper: ["extract_failed", "needs_update", "helper_outdated"],
      free_disk: ["disk_full"],
      drop_file: ["tool_blocked"],
      pick_part: ["too_long_pick_part"],
      none: ["bad_request", "not_found", "not_supported", "captions_unavailable", "stills_unavailable", "cancelled"],
    };
    const listed = Object.entries(table).flatMap(([action, codes]) => codes.map((code) => [code, action] as const));
    expect(listed).toHaveLength(30);
    expect(Object.fromEntries(listed)).toEqual(HELPER_CODES);
    for (const [code, action] of listed) {
      expect(readFailure({ error: { code, message: "x", action: "none" } })).toEqual({ code, action });
    }
    expect(helperFailure("permission")).toEqual({ code: "permission", action: "none" });
    expect(helperFailure("absent")).toEqual({ code: "absent", action: "none" });
  });
});
