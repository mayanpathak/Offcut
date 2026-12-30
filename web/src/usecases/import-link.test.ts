// The link's flow over fakes (docs/link P373): to `handed` and every way out of it, the trim's numbers, a cancel in
// each state, and that nothing of the video's identity goes anywhere but to the helper and the store (D-800).

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { Helper } from "../net/helper-client";
import { type CaptionTrack, type HelperCode, helperFailure, type HelperPageCode, type HelperResult, type JobAsk, type JobState, type Probe } from "../net/helper-types";
import { OpfsError } from "../persistence/opfs";
import { createLinkStore, type LinkStatus } from "../state/link-store";
import type { AllowanceLine } from "../state/source-store";
import type { StoreResult } from "../workers/link-protocol";
import type { LinkImportDeps } from "./import-link";
import type { DropOutcome } from "./import-source";

const tracked = vi.hoisted(() => [] as unknown[]);
vi.mock("../analytics/client", () => ({ track: (event: unknown) => tracked.push(event) }));
const health = vi.hoisted(() => ({ answer: {} }));
vi.mock("../net/api-client", () => ({ checkHealth: () => Promise.resolve(health.answer) }));
vi.mock("../workers/link-protocol", () => ({ storeLinkFile: () => Promise.reject(new Error("a fake is used")) }));
vi.mock("./import-source", () => ({
  SOURCE_WAKE_WAIT_MS: 45_000,
  neededBytes: (ms: number) => ms * 64 + 2 * 1024 ** 3,
  dropSource: () => Promise.reject(new Error("a fake is used")),
  startSource: () => Promise.reject(new Error("a fake is used")),
  takeHandOff: () => undefined,
}));
const { createLinkImport, LINK_PART_MARGIN_MS, linkLimitMs, roomFor, usedPart } = await import("./import-link");
const { captionsSettled, linkDurationBucket } = await import("./link-event");

const PASTED = "https://www.youtube.com/watch?v=PASTEDTEXT1";
const TITLE = "A title that stays here";
const CHANNEL = "A channel that stays here";
const MINUTE = 60_000;
const LIMIT = 90 * MINUTE;
const failed = (code: HelperCode | HelperPageCode): { failed: ReturnType<typeof helperFailure> } => ({ failed: helperFailure(code) });

const TRACK: CaptionTrack = { language: "en", kind: "auto", word_timed: true, words_count: 0, sentence_ends_per_100_words: 5, covers_ms: [0, 1], longest_gap_ms: 0, words: [], lines: [] };

function job(state: JobState["state"], change: Partial<JobState> = {}): JobState {
  return { job_id: "a".repeat(32), state, phase: null, bytes_done: 0, bytes_total: 900, speed_bps: 10, eta_ms: null, files: [], error: null, ...change };
}
const READY = job("ready", { bytes_done: 900, files: [{ index: 0, bytes: 1_000, duration_ms: 1, start_ms: 0, end_ms: 1 }] });

const tick = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 0));

/** What each test changes; `calls` is the order of everything that was called. */
function setup() {
  const calls: string[] = [];
  const args: unknown[] = [];
  const statuses: LinkStatus[] = [];
  const world = {
    find: [] as HelperResult<"helper">[],
    version: "0.1.2",
    updateState: "none" as "none" | "downloading" | "failed",
    free: 100e9,
    durationMs: 30 * MINUTE,
    heights: [1080, 720],
    probe: undefined as HelperResult<Probe> | undefined,
    captions: { ok: TRACK } as HelperResult<CaptionTrack>,
    starts: [] as HelperResult<JobState>[],
    end: { ok: READY } as HelperResult<JobState>,
    stored: { ok: { bytes: 1_000 } } as StoreResult,
    emptyFails: false,
    metaFails: false,
    captionsOn: true,
    limitMs: 90 * 60_000,
    folderTaken: false,
    signedIn: true,
    available: "available" as "available" | "unavailable",
    shorts: null as { source: { createdAt: number }; clips: unknown[] } | null,
    blocked: [] as boolean[],
    drop: "gated" as DropOutcome,
    gateReady: true,
    line: null as AllowanceLine | null,
    /** Called on entering a call by its name: a test cancels there. */
    at: {} as Record<string, (() => void) | undefined>,
  };
  let clock = 1_000;
  let other: (() => void) | undefined;
  const asks: JobAsk[] = [];
  const called = (name: string, ...given: unknown[]): void => {
    calls.push(name);
    args.push(...given);
    world.at[name]?.();
  };

  const helper = (): Helper => ({
    origin: "http://127.0.0.1:38917",
    hello: {
      app: "offcut-helper",
      version: world.version,
      api: 1,
      api_minor: 0,
      features: ["captions", "part"],
      caps: { max_duration_ms: 1, max_bytes: 1 },
      free_bytes: world.free,
      busy: false,
      update: { state: world.updateState },
    },
    probe: () => {
      called("probe");
      const heights = world.heights.map((height) => ({ height, fps: 30, codec: "avc1", bytes: height === 1080 ? 1_000_000_000 : 400_000_000 }));
      const ok: Probe = {
        probe_id: "b".repeat(32),
        title: TITLE,
        channel: CHANNEL,
        duration_ms: world.durationMs,
        heights,
        audio: { language: "en" },
        captions: [{ language: "en", kind: "auto" }],
        expires_at_ms: 9e15,
      };
      return Promise.resolve(world.probe ?? { ok });
    },
    thumbnail: () => Promise.resolve({ ok: new Blob(["picture"]) }),
    captions: () => {
      called("captions");
      return Promise.resolve(world.captions);
    },
    startJob: (ask) => {
      asks.push(ask);
      called("startJob", ask);
      return Promise.resolve(world.starts.shift() ?? { ok: job("queued") });
    },
    jobs: () => Promise.resolve({ ok: [job("ready", { job_id: "c".repeat(32) })] }),
    events: (id, onState) => {
      called("events", id);
      onState(job("downloading", { bytes_done: 450 }));
      return Promise.resolve(world.end);
    },
    fileUrl: (id) => `http://127.0.0.1:38917/v1/jobs/${id}/files/0`,
    received: (id) => {
      called("received", id);
      return Promise.resolve({ ok: undefined });
    },
    cancel: (id) => {
      called(`cancel ${id.slice(0, 1)}`, id);
      return Promise.resolve({ ok: undefined });
    },
    update: () => {
      called("update");
      return Promise.resolve({ ok: { state: "downloading" } });
    },
  });

  const store = createLinkStore();
  store.subscribe((now, before) => now.status !== before.status && statuses.push(now.status));

  const deps: LinkImportDeps = {
    findHelper: () => {
      called("find");
      const answer = world.find.shift() ?? { ok: "helper" as const };
      return Promise.resolve("ok" in answer ? { ok: helper() } : answer);
    },
    store,
    storeFile: (ask, onProgress, signal) => {
      called("storeFile", ask);
      onProgress(500);
      return Promise.resolve(signal.aborted ? { cancelled: true } : world.stored);
    },
    folder: {
      empty: () => {
        called("empty");
        return world.emptyFails ? Promise.reject(new OpfsError("io", "no")) : Promise.resolve();
      },
      writeCaptions: (track) => Promise.resolve(called("writeCaptions", track)),
      writeMeta: (meta) => {
        called("writeMeta", meta);
        return world.metaFails ? Promise.reject(new OpfsError("quota", "no")) : Promise.resolve();
      },
      writtenFile: () => Promise.resolve(new File(["video"], "video.mp4")),
      withFolder: (work) => (world.folderTaken ? Promise.resolve("taken") : work()),
    },
    hashPrefix: () => Promise.resolve("hash"),
    dropSource: (file, origin) => {
      called("dropSource", file.name, { origin });
      return Promise.resolve(world.drop);
    },
    startSource: () => Promise.resolve(called("startSource")),
    putDown: () => called("putDown"),
    gateReady: () => world.gateReady,
    watchAllowance: () => ({ line: Promise.resolve(world.line), stop: () => undefined }),
    onOtherSource: (then) => {
      other = then;
      return () => (other = undefined);
    },
    signedIn: () => world.signedIn,
    availability: () => {
      called("availability");
      return Promise.resolve(world.available);
    },
    currentShorts: () => Promise.resolve(world.shorts),
    blocked: () => world.blocked.shift() ?? false,
    holdAwake: () => {
      calls.push("awake");
      return { release: () => calls.push("asleep") };
    },
    captionsOn: () => world.captionsOn,
    limitMs: () => {
      called("limitMs");
      return world.limitMs === 0 ? Promise.reject(new Error("no answer")) : Promise.resolve(world.limitMs);
    },
    now: () => clock,
    sleep: (ms) => {
      clock += ms;
      return tick();
    },
  };
  return { world, deps, calls, args, asks, statuses, store, link: createLinkImport(deps), dropOther: () => other?.(), state: () => store.getState() };
}

beforeEach(() => {
  tracked.length = 0;
  vi.stubGlobal("localStorage", { getItem: () => null, setItem: () => undefined });
});
afterEach(() => vi.unstubAllGlobals());

describe("the way through", () => {
  it("goes from the pasted text to a started long video", async () => {
    const t = setup();
    t.world.shorts = { source: { createdAt: 77 }, clips: [1, 2, 3] };
    await t.link.pasteLink(`  ${PASTED}\n`);
    await tick();
    expect(t.state()).toMatchObject({
      status: "details",
      details: { title: TITLE, channel: CHANNEL, durationMs: 30 * MINUTE, limitMs: LIMIT, trimmed: false, heights: [{ height: 1080 }, { height: 720 }] },
      freeBytes: 100e9,
      replaces: { count: 3, since: 77 },
    });
    expect(t.state().thumbnail).toMatch(/^blob:/);

    expect(await t.link.startLink(720)).toBe("handed");
    expect(t.statuses).toEqual(["finding", "probing", "details", "downloading", "storing", "handing", "handed"]);
    expect(t.calls).toEqual([
      ...["find", "probe", "captions"],
      ...["availability", "find", "awake", "empty", "startJob", "events", "storeFile", "received", "writeCaptions", "writeMeta", "asleep", "dropSource", "startSource"],
    ]);
    expect(t.asks).toEqual([{ probe_id: "b".repeat(32), height: 720, accept: ["avc1"], max_duration_ms: LIMIT }]);
    expect(t.args).toContainEqual({ hashPrefix: "hash", bytes: 1_000, madeAt: expect.any(Number) as number, captions: "kept", language: "en" });
    expect(t.args).toContainEqual({ origin: "link" });
  });

  it("passes the pasted text, the title and the channel to nothing but the helper and the store", async () => {
    const t = setup();
    await t.link.pasteLink(PASTED);
    await t.link.startLink(1080);
    const said = JSON.stringify([t.args, tracked]);
    for (const secret of [PASTED, "PASTEDTEXT1", TITLE, CHANNEL]) {
      expect(said).not.toContain(secret);
    }
    // After the hand-over the store has let them go too.
    expect(t.state().details).toBeNull();
  });

  it("does nothing with no text or too much of it", async () => {
    const t = setup();
    await t.link.pasteLink("   ");
    await t.link.pasteLink("x".repeat(2_001));
    expect(t.calls).toEqual([]);
    expect(t.state().status).toBe("idle");
  });

  it("does not ask YouTube for captions that would not be used", async () => {
    const t = setup();
    t.world.captionsOn = false;
    await t.link.pasteLink(PASTED);
    await tick();
    expect(await t.link.startLink(1080)).toBe("handed");
    expect(t.calls).not.toContain("captions");
    expect(t.args).toContainEqual(expect.objectContaining({ captions: "none" }));
  });

  it("goes on without captions when there are none", async () => {
    const t = setup();
    t.world.captions = failed("captions_unavailable");
    await t.link.pasteLink(PASTED);
    expect(await t.link.startLink(1080)).toBe("handed");
    expect(t.calls).not.toContain("writeCaptions");
    expect(t.args).toContainEqual(expect.objectContaining({ captions: "none" }));
  });

  it("offers the sizes there are, and refuses a video with neither", async () => {
    const one = setup();
    one.world.heights = [720];
    await one.link.pasteLink(PASTED);
    await one.link.startLink(1080);
    expect(one.asks[0]?.height).toBe(720);

    const none = setup();
    none.world.heights = [];
    await none.link.pasteLink(PASTED);
    expect(none.state()).toMatchObject({ status: "failed", failure: { code: "no_supported_format" } });
  });
});

describe("the trim (D-794)", () => {
  it("takes 90 minutes only from a server that says so (D-809)", async () => {
    const said = (data: object) => ({ ok: true, data: { ok: true, version: "v", ...data } });
    for (const [answer, limit] of [
      [said({ link_source: true }), 90 * MINUTE],
      [said({ link_source: false }), LIMIT],
      [said({}), LIMIT],
      [{ ok: false, failure: { code: "E_NET_OFFLINE" } }, LIMIT],
    ] as const) {
      health.answer = answer;
      expect(await linkLimitMs()).toBe(limit);
    }
  });

  it.each([LIMIT, 120 * MINUTE - 60_000])("cuts only a video over the limit, to the limit less the margin (%d ms)", (limit) => {
    expect(usedPart(limit, limit)).toEqual({ usedMs: limit });
    const cut = { usedMs: limit - LINK_PART_MARGIN_MS, part: { start_ms: 0, end_ms: limit - 15_000 } };
    expect(usedPart(limit + 1_000, limit)).toEqual(cut);
    expect(usedPart(120 * MINUTE, limit)).toEqual(cut);
  });

  it("asks the server only about a video over a dropped file's limit, and takes it whole when it may", async () => {
    const short = setup();
    short.world.durationMs = LIMIT;
    await short.link.pasteLink(PASTED);
    expect(short.calls).not.toContain("limitMs");

    const hour = setup();
    Object.assign(hour.world, { durationMs: 100 * MINUTE, limitMs: 110 * MINUTE });
    await hour.link.pasteLink(PASTED);
    expect(hour.state().details).toMatchObject({ trimmed: false, limitMs: 110 * MINUTE });
    // What the card told is what is asked for, whatever the server says since, also when the details are read again.
    hour.world.limitMs = LIMIT;
    hour.world.starts = [failed("probe_expired")];
    await hour.link.startLink(1080);
    expect(hour.asks.at(-1)).toEqual({ probe_id: "b".repeat(32), height: 1080, accept: ["avc1"], max_duration_ms: 110 * MINUTE });

    const silent = setup();
    Object.assign(silent.world, { durationMs: 100 * MINUTE, limitMs: 0 });
    await silent.link.pasteLink(PASTED);
    expect(silent.state().details).toMatchObject({ trimmed: true, limitMs: LIMIT });
  });

  it("asks for the part, says so, and counts its share of the size", async () => {
    const t = setup();
    t.world.durationMs = 120 * MINUTE;
    await t.link.pasteLink(PASTED);
    const share = (LIMIT - 15_000) / (120 * MINUTE);
    expect(t.state().details).toMatchObject({ trimmed: true, durationMs: 120 * MINUTE });
    expect(t.state().details?.heights[0]?.bytes).toBe(Math.ceil(1_000_000_000 * share));
    await t.link.startLink(1080);
    expect(t.asks[0]).toMatchObject({ max_duration_ms: LIMIT, part: { start_ms: 0, end_ms: LIMIT - 15_000 } });
  });
});

describe("the checks before the download (D-795)", () => {
  it("stays on the card, with the reason, and downloads nothing", async () => {
    const t = setup();
    await t.link.pasteLink(PASTED);

    t.world.signedIn = false;
    expect(await t.link.startLink(1080)).toBe("stopped");
    expect(t.state()).toMatchObject({ status: "details", check: { reason: "signed_out" } });

    t.world.signedIn = true;
    t.world.available = "unavailable";
    await t.link.startLink(1080);
    expect(t.state()).toMatchObject({ status: "details", check: { reason: "unavailable" } });

    t.world.available = "available";
    const room = roomFor(1_000_000_000, 30 * MINUTE);
    t.world.free = room - 1;
    await t.link.startLink(1080);
    expect(t.state()).toMatchObject({ status: "details", freeBytes: room - 1, check: { reason: "storage_low", neededBytes: room } });
    expect(t.calls).not.toContain("startJob");
    expect(t.calls).not.toContain("empty");

    // The smaller size fits.
    expect(await t.link.startLink(720)).toBe("handed");
  });

  it("does not start while another job has the workers, and not twice", async () => {
    const t = setup();
    await t.link.pasteLink(PASTED);
    t.world.blocked = [true];
    expect(await t.link.startLink(1080)).toBe("stopped");
    const both = await Promise.all([t.link.startLink(1080), t.link.startLink(1080)]);
    expect(both).toEqual(["handed", "stopped"]);
    expect(t.asks).toHaveLength(1);
  });
});

describe("the helper's cards", () => {
  it.each([
    ["absent", "absent"],
    ["permission", "denied"],
    ["helper_outdated", "outdated"],
  ] as const)("%s shows %s", async (code, status) => {
    const t = setup();
    t.world.find = [failed(code)];
    await t.link.pasteLink(PASTED);
    expect(t.state().status).toBe(status);
  });

  it("waits for a helper that is being opened, then looks the same link up", async () => {
    const t = setup();
    t.world.find = [failed("absent"), failed("absent"), failed("absent")];
    await t.link.pasteLink(PASTED);
    expect(await t.link.waitForHelper()).toBe("found");
    expect(t.calls.filter((call) => call === "find")).toHaveLength(4);
    expect(t.state().status).toBe("details");
  });

  it("says when none answered for a minute, and leaves the card", async () => {
    const t = setup();
    t.world.find = Array.from({ length: 100 }, () => failed("absent"));
    await t.link.pasteLink(PASTED);
    expect(await t.link.waitForHelper()).toBe("missing");
    expect(t.calls).toHaveLength(61);
    expect(t.state().status).toBe("absent");
  });

  it("a refusal or an old version ends the wait with its own card", async () => {
    const t = setup();
    t.world.find = [failed("absent"), failed("permission")];
    await t.link.pasteLink(PASTED);
    expect(await t.link.waitForHelper()).toBe("stopped");
    expect(t.state().status).toBe("denied");
  });

  it("asks an old helper to update and goes on with the new one", async () => {
    const t = setup();
    t.world.version = "0.1.1";
    t.world.updateState = "downloading";
    t.world.find = [failed("helper_outdated"), { ok: "helper" }, failed("absent"), failed("helper_outdated")];
    t.world.at.update = () => {
      t.world.version = "0.1.2";
    };
    await t.link.pasteLink(PASTED);
    expect(await t.link.updateHelper()).toBe("updated");
    expect(t.state().status).toBe("details");
  });

  it("does not update again and again when the update did not help", async () => {
    const t = setup();
    t.world.probe = failed("extract_failed");
    await t.link.pasteLink(PASTED);
    expect(await t.link.updateHelper()).toBe("stopped");
    expect(t.state()).toMatchObject({ status: "outdated", failure: { code: "extract_failed" } });
    expect(await t.link.updateHelper()).toBe("failed");
    expect(t.calls.filter((call) => call === "update")).toHaveLength(1);
  });

  it("says when the update did not finish in two minutes", async () => {
    const t = setup();
    t.world.updateState = "downloading";
    t.world.find = [failed("helper_outdated")];
    await t.link.pasteLink(PASTED);
    expect(await t.link.updateHelper()).toBe("failed");
    expect(t.state().status).toBe("outdated");
  });
});

describe("failures", () => {
  it("of the look-up are the store's, and the same link can be tried again", async () => {
    const t = setup();
    t.world.probe = failed("private");
    await t.link.pasteLink(PASTED);
    expect(t.state()).toMatchObject({ status: "failed", failure: { code: "private" } });
    t.world.probe = undefined;
    await t.link.retryLink();
    expect(t.state().status).toBe("details");
  });

  it("of the job's start leave no job and no file", async () => {
    const t = setup();
    t.world.starts = [{ failed: { ...helperFailure("disk_full"), detail: { needed_bytes: 5 } } }];
    await t.link.pasteLink(PASTED);
    expect(await t.link.startLink(1080)).toBe("stopped");
    expect(t.state()).toMatchObject({ status: "failed", failure: { code: "disk_full", detail: { needed_bytes: 5 } } });
    expect(t.calls).not.toContain("dropSource");
  });

  it.each([
    ["an error in the events", { ok: job("failed", { error: helperFailure("merge_failed") }) }, "failed", "merge_failed"],
    ["a download the helper can do only after an update", { ok: job("failed", { error: helperFailure("extract_failed") }) }, "outdated", "extract_failed"],
    ["a job that is ready without a file", { ok: job("ready") }, "failed", "protocol"],
  ] as const)("%s", async (_name, end, status, code) => {
    const t = setup();
    t.world.end = end;
    await t.link.pasteLink(PASTED);
    await t.link.startLink(1080);
    expect(t.state()).toMatchObject({ status, failure: { code } });
    expect(t.calls.filter((call) => call === "cancel a")).toHaveLength(1);
    expect(t.calls.at(-1)).toBe("asleep");
    expect(t.calls.filter((call) => call === "empty")).toHaveLength(2);
  });

  it("a job that was cancelled elsewhere goes back to the box", async () => {
    const t = setup();
    t.world.end = { ok: job("cancelled") };
    await t.link.pasteLink(PASTED);
    await t.link.startLink(1080);
    expect(t.state()).toMatchObject({ status: "idle", failure: null });
  });

  it("a helper that goes away in the middle shows its card", async () => {
    const t = setup();
    t.world.end = failed("absent");
    await t.link.pasteLink(PASTED);
    await t.link.startLink(1080);
    expect(t.state().status).toBe("absent");
  });

  it.each([
    ["storage", { failed: "storage" }, "storage"],
    ["network", { failed: "network" }, "protocol"],
    ["short", { failed: "short" }, "protocol"],
    ["another count", { ok: { bytes: 999 } }, "protocol"],
  ] as const)("a copy that fails (%s)", async (_name, stored, code) => {
    const t = setup();
    t.world.stored = stored;
    await t.link.pasteLink(PASTED);
    await t.link.startLink(1080);
    expect(t.state()).toMatchObject({ status: "failed", failure: { code } });
    expect(t.calls).toContain("cancel a");
    expect(t.calls).not.toContain("received");
  });

  it("a browser that cannot keep the file says so", async () => {
    for (const change of [{ emptyFails: true }, { metaFails: true }]) {
      const t = setup();
      Object.assign(t.world, change);
      await t.link.pasteLink(PASTED);
      await t.link.startLink(1080);
      expect(t.state()).toMatchObject({ status: "failed", failure: { code: "storage" } });
      expect(t.calls).not.toContain("dropSource");
    }
  });

  it("details that grew too old are read once more by themselves, not twice", async () => {
    const t = setup();
    t.world.starts = [failed("probe_expired")];
    await t.link.pasteLink(PASTED);
    expect(await t.link.startLink(1080)).toBe("handed");
    expect(t.calls.filter((call) => call === "probe")).toHaveLength(2);

    const twice = setup();
    twice.world.starts = [failed("probe_expired"), failed("probe_expired")];
    await twice.link.pasteLink(PASTED);
    await twice.link.startLink(1080);
    expect(twice.state().failure?.code).toBe("probe_expired");
  });

  it("a job an ended page left behind is dropped; another tab's download is not", async () => {
    const t = setup();
    t.world.starts = [failed("helper_busy")];
    await t.link.pasteLink(PASTED);
    expect(await t.link.startLink(1080)).toBe("handed");
    expect(t.calls).toContain("cancel c");

    const other = setup();
    other.world.folderTaken = true;
    await other.link.pasteLink(PASTED);
    await other.link.startLink(1080);
    expect(other.state().failure?.code).toBe("helper_busy");
    expect(other.calls).not.toContain("empty");
    expect(other.calls).not.toContain("cancel c");
  });
});

describe("the hand-over (D-799, D-796)", () => {
  async function handed(change: Partial<ReturnType<typeof setup>["world"]>) {
    const t = setup();
    Object.assign(t.world, change);
    await t.link.pasteLink(PASTED);
    return { ...t, outcome: await t.link.startLink(1080) };
  }

  it("a short video goes to the clip page, its file kept", async () => {
    const t = await handed({ drop: "handed_over" });
    expect(t.outcome).toBe("clip");
    expect(t.state().status).toBe("handed");
    expect(t.calls).not.toContain("startSource");
    expect(t.calls.at(-1)).toBe("dropSource");
  });

  it("a gate that is not ready is today's gate", async () => {
    const t = await handed({ gateReady: false });
    expect([t.outcome, t.state().status]).toEqual(["handed", "handed"]);
    expect(t.calls).not.toContain("startSource");
  });

  it("with the month's long video used up, the gate's own choices stand", async () => {
    expect((await handed({ line: { kind: "none" } })).calls).not.toContain("startSource");
    expect((await handed({ line: { kind: "free", left: 1 } })).calls).toContain("startSource");
    expect((await handed({ line: { kind: "switch_off" } })).calls).toContain("startSource");
  });

  it("a refusal is the page's own card, and the file goes", async () => {
    const t = await handed({ drop: "rejected" });
    expect(t.state().status).toBe("handed");
    expect(t.calls.slice(-2)).toEqual(["dropSource", "empty"]);
  });

  it("waits while a clip or an export has the workers", async () => {
    const t = setup();
    await t.link.pasteLink(PASTED);
    t.world.at.writeMeta = () => {
      t.world.blocked = [true, true];
    };
    expect(await t.link.startLink(1080)).toBe("handed");
    expect(t.world.blocked).toEqual([]);
    expect(t.calls).toContain("startSource");
  });
});

describe("cancel", () => {
  it.each(["find", "probe", "captions"])("during %s of the look-up leaves nothing", async (at) => {
    const t = setup();
    t.world.at[at] = () => void t.link.cancelLink();
    await t.link.pasteLink(PASTED);
    await tick();
    expect(t.state()).toMatchObject({ status: "idle", details: null, thumbnail: null, failure: null });
    expect(t.calls).not.toContain("empty");
  });

  it("on the details card does not touch the video that is kept", async () => {
    const t = setup();
    await t.link.pasteLink(PASTED);
    await t.link.cancelLink();
    expect(t.state().status).toBe("idle");
    expect(t.calls).not.toContain("empty");
  });

  it("during the checks starts no download", async () => {
    const t = setup();
    await t.link.pasteLink(PASTED);
    t.world.at.availability = () => void t.link.cancelLink();
    expect(await t.link.startLink(1080)).toBe("stopped");
    expect(t.calls).not.toContain("empty");
    expect(t.state()).toMatchObject({ status: "idle", check: null });
  });

  it.each(["events", "storeFile", "writeCaptions", "writeMeta"])("during %s cancels the job and empties the folder", async (at) => {
    const t = setup();
    await t.link.pasteLink(PASTED);
    t.world.at[at] = () => void t.link.cancelLink();
    expect(await t.link.startLink(1080)).toBe("stopped");
    expect(t.state()).toMatchObject({ status: "idle", progress: null, failure: null });
    expect(t.calls.includes("cancel a")).toBe(!t.calls.includes("received"));
    expect(t.calls.filter((call) => call === "empty")).toHaveLength(2);
    expect(t.calls).not.toContain("dropSource");
  });

  it("during the hand-over puts the video down again", async () => {
    const t = setup();
    await t.link.pasteLink(PASTED);
    t.world.at.dropSource = () => void t.link.cancelLink();
    expect(await t.link.startLink(1080)).toBe("stopped");
    expect(t.calls.slice(-3)).toEqual(["dropSource", "putDown", "empty"]);
    expect(t.calls).not.toContain("startSource");
    expect(t.state().status).toBe("idle");
  });

  it("is what a file dropped during the download does", async () => {
    const t = setup();
    await t.link.pasteLink(PASTED);
    t.world.at.events = () => t.dropOther();
    expect(await t.link.startLink(1080)).toBe("stopped");
    expect(t.calls).not.toContain("dropSource");
    expect(t.calls).toContain("cancel a");
  });

  it("then another link: the new start waits until the old one is put away", async () => {
    const t = setup();
    await t.link.pasteLink(PASTED);
    let next: Promise<unknown> = Promise.resolve();
    t.world.at.events = () => {
      t.world.at = {};
      next = t.link.pasteLink(`${PASTED}2`).then(() => t.link.startLink(720));
    };
    expect(await t.link.startLink(1080)).toBe("stopped");
    expect(await next).toBe("handed");
    const second = t.calls.lastIndexOf("startJob");
    expect(t.calls.indexOf("cancel a")).toBeLessThan(second);
    expect(t.calls.slice(0, second).filter((call) => call === "empty")).toHaveLength(3);
    expect(t.calls.slice(second)).not.toContain("empty");
  });
});

describe("the one usage event of a link (docs/link section 6.4, DC-45)", () => {
  const event = (props: object) => ({ name: "link_import", props });
  const LENGTH = { duration_bucket: "lte45m", trimmed: false };
  beforeEach(() => void tracked.splice(0));

  it("`handed` waits for the captions' verdict, and says `unknown` when the source ends without one", async () => {
    const t = setup();
    let ended: () => void = () => undefined;
    t.deps.startSource = () => new Promise((resolve) => (ended = resolve));
    await t.link.pasteLink(PASTED);
    expect(await t.link.startLink(720)).toBe("handed");
    expect(tracked).toEqual([]);
    captionsSettled("line_timed");
    ended();
    await tick();
    const handed = event({ outcome: "handed", captions: "line_timed", height: "p720", ...LENGTH });
    expect(tracked).toEqual([handed]);

    const silent = setup();
    await silent.link.pasteLink(PASTED);
    await silent.link.startLink(1080);
    await tick();
    expect(tracked).toEqual([handed, event({ outcome: "handed", captions: "unknown", height: "p1080", ...LENGTH })]);
  });

  it.each([
    ["a short video, for the clip page", { drop: "handed_over" as const, gateReady: false }],
    ["a gate that waits for the person", { gateReady: false }],
  ])("`handed` at once for %s", async (_, change) => {
    const t = setup();
    Object.assign(t.world, change);
    await t.link.pasteLink(PASTED);
    await t.link.startLink(1080);
    expect(tracked).toEqual([event({ outcome: "handed", captions: "unknown", height: "p1080", ...LENGTH })]);
  });

  it("`failed` with its code: with nothing known of the video, and in the download of one that is cut", async () => {
    const t = setup();
    t.world.probe = failed("private");
    await t.link.pasteLink(PASTED);
    expect(tracked.splice(0)).toEqual([event({ outcome: "failed", code: "private", captions: "unknown", trimmed: false })]);
    // Leaving the failure is not a second end.
    await t.link.cancelLink();
    expect(tracked).toEqual([]);

    const cut = setup();
    Object.assign(cut.world, { durationMs: 120 * MINUTE, limitMs: 90 * MINUTE, end: failed("bot_check") });
    await cut.link.pasteLink(PASTED);
    await cut.link.startLink(1080);
    expect(tracked).toEqual([event({ outcome: "failed", code: "bot_check", captions: "unknown", height: "p1080", duration_bucket: "gt90m", trimmed: true })]);
  });

  it("`cancelled` once, at the details and in the download", async () => {
    const t = setup();
    await t.link.pasteLink(PASTED);
    await t.link.cancelLink();
    expect(tracked.splice(0)).toEqual([event({ outcome: "cancelled", captions: "unknown", ...LENGTH })]);
    await t.link.pasteLink(PASTED);
    t.world.at.events = () => void t.link.cancelLink();
    await t.link.startLink(720);
    expect(tracked).toEqual([event({ outcome: "cancelled", captions: "unknown", height: "p720", ...LENGTH })]);
  });

  it("at a card of the helper nothing has ended: it is `failed` when the person leaves, and not when they go on", async () => {
    const t = setup();
    t.world.find = [failed("permission"), { ok: "helper" }];
    await t.link.pasteLink(PASTED);
    expect(t.state().status).toBe("denied");
    expect(tracked).toEqual([]);
    await t.link.retryLink();
    expect(t.state().status).toBe("details");
    expect(tracked).toEqual([]);

    const gone = setup();
    gone.world.find = [failed("absent")];
    await gone.link.pasteLink(PASTED);
    await gone.link.cancelLink();
    expect(tracked).toEqual([event({ outcome: "failed", code: "absent", captions: "unknown", trimmed: false })]);
  });

  it("names the rough length of the whole video", () => {
    expect([1, 10, 20, 45, 46, 90, 91].map((minutes) => linkDurationBucket(minutes * MINUTE))).toEqual(["lt5m", "lt15m", "lt30m", "lte45m", "lte90m", "lte90m", "gt90m"]);
  });
});
