// A stand-in for the Offcut Helper (docs/link plan section 12): the part of its frozen contract v1 that the page
// uses, answered from the contract's own examples on the first of its three addresses. A Playwright route sees the
// page's requests and its download worker's (P376), so no server is started. The video is a fixture.

import { readFileSync, statSync } from "node:fs";
import path from "node:path";

import type { Page, Route } from "@playwright/test";

import { HELPER_ORIGINS } from "../../src/config/helper-hosts";
import { assetBaseUrl } from "./fixtures";

/** `HELPER_LIST_PATH` of `net/helper-setup.ts`, which reads the build's settings and so cannot be loaded here. */
const HELPER_LIST_PATH = "helper/v1/manifest.json";

type Json = Record<string, unknown>;

/** `value` of one of the contract's examples. */
function example(name: string): Json {
  const file = path.join(import.meta.dirname, "../../../fixtures/helper-contract-v1/examples", `${name}.json`);
  return (JSON.parse(readFileSync(file, "utf8")) as { value: Json }).value;
}

/** What the page may show and must not keep or send (D-800). No real video's. */
export const PASTED = "https://www.youtube.com/watch?v=abcdefghijk&t=30";
export const VIDEO = { title: "An episode of the stand-in", channel: "A channel of the stand-in" };

/** A 1 x 1 picture. */
const PICTURE = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64");

/**
 * `spoken` as the helper's answer for an automatic track timed by word, with its own measures (the contract's
 * section 6): a word ends where the next starts. `punctuated: false` is a track as YouTube makes them for some videos.
 */
export function captionsOf(spoken: readonly { text: string; start_ms: number; end_ms: number }[], punctuated = true): Json {
  const words = spoken.map((word, n) => ({
    text: punctuated ? word.text : word.text.replace(/[.,?!]/g, "").toLowerCase(),
    start_ms: word.start_ms,
    end_ms: spoken[n + 1]?.start_ms ?? word.end_ms,
  }));
  const ends = words.filter((word) => /[.?!]$/.test(word.text)).length;
  return {
    language: "en",
    kind: "auto",
    word_timed: true,
    words_count: words.length,
    sentence_ends_per_100_words: Math.round((ends * 1000) / words.length) / 10,
    speaker_marks: 0,
    tags_dropped: 0,
    covers_ms: [words.at(0)?.start_ms ?? 0, words.at(-1)?.end_ms ?? 0],
    longest_gap_ms: Math.max(...words.map((word) => word.end_ms - word.start_ms)),
    words,
    lines: [],
  };
}

export type FakeHelper = {
  /** Every request that reached any of the three addresses: "GET /v1/hello". */
  requests: string[];
  /** What each `POST /v1/jobs` asked for. */
  asks: Json[];
  running: boolean;
  version: string;
  /** The video's length, as the helper says it. */
  durationMs: number;
  /** A code that `POST /v1/probe` answers in place of the video. */
  probeFails: string | undefined;
  /** The download never ends: the stream says so and breaks, again and again. */
  slow: boolean;
  /** What `GET /v1/probes/{id}/captions` answers; `undefined`: 404. */
  captions: Json | undefined;
  /** The first request fails, as the one that made the browser ask for its permission does (H1b). */
  failsFirst: boolean;
  /** What `navigator.permissions.query` says, from the next page load or `setPermission` on. */
  setPermission(state: PermissionState): Promise<void>;
};

/** Puts the stand-in before the page's first load. `file` is the video it downloads, `durationMs` its length. */
export async function installFakeHelper(page: Page, file: string, durationMs: number): Promise<FakeHelper> {
  const size = statSync(file).size;
  let permission: PermissionState = "prompt";
  let opened = 0;
  const helper: FakeHelper = {
    requests: [],
    asks: [],
    running: true,
    version: "0.1.2",
    durationMs,
    probeFails: undefined,
    slow: false,
    captions: undefined,
    failsFirst: false,
    setPermission: async (state) => {
      permission = state;
      await page.evaluate((value) => Object.assign(window, { linkPermission: value }), state);
    },
  };

  await page.addInitScript((state) => {
    const real = navigator.permissions.query.bind(navigator.permissions);
    Object.assign(window, { linkPermission: state });
    navigator.permissions.query = (asked) =>
      ["loopback-network", "local-network-access"].includes(asked.name)
        ? Promise.resolve({ state: (window as unknown as { linkPermission: PermissionState }).linkPermission } as PermissionStatus)
        : real(asked);
  }, permission);

  const job = (name: string, change: Json): Json => ({ ...example(name), bytes_total: size, ...change });
  const answer = (route: Route, status: number, body: Json | Buffer | string | undefined, type = "application/json", headers: Record<string, string> = {}): Promise<void> =>
    route.fulfill({
      status,
      headers: { "access-control-allow-origin": "*", "access-control-expose-headers": "*", ...(body === undefined ? {} : { "content-type": type }), ...headers },
      ...(body === undefined ? {} : { body: typeof body === "string" || Buffer.isBuffer(body) ? body : JSON.stringify(body) }),
    });
  const fails = (route: Route, status: number, code: string): Promise<void> => {
    const { error } = example("error") as { error: Json };
    return answer(route, status, { error: { ...error, code } });
  };

  const serve = async (route: Route): Promise<void> => {
    const request = route.request();
    const url = new URL(request.url());
    const call = `${request.method()} ${url.pathname}`;
    helper.requests.push(call);
    if (!helper.running || url.origin !== HELPER_ORIGINS[0]) {
      return route.abort("connectionrefused");
    }
    if (helper.failsFirst) {
      helper.failsFirst = false;
      return route.abort("failed");
    }
    const id = String(example("job-ready").job_id);
    switch (call.replace(/[0-9a-f]{32}/, "*")) {
      case "GET /v1/hello":
        return answer(route, 200, { ...example("hello"), version: helper.version, free_bytes: 60_000_000_000 });
      case "POST /v1/update":
        // It starts itself anew, as the version asked for.
        helper.version = "0.1.2";
        return answer(route, 202, { state: "downloading", version: "0.1.2" });
      case "POST /v1/probe": {
        if (helper.probeFails !== undefined) {
          return fails(route, 403, helper.probeFails);
        }
        const heights = [1080, 720].map((height) => ({ height, fps: 30, codec: "avc1", bytes: height === 1080 ? size * 3 : size }));
        return answer(route, 200, { ...example("probe"), ...VIDEO, duration_ms: helper.durationMs, heights });
      }
      case "GET /v1/probes/*/thumbnail":
        return answer(route, 200, PICTURE, "image/png");
      case "GET /v1/probes/*/captions":
        return helper.captions === undefined ? fails(route, 404, "captions_unavailable") : answer(route, 200, helper.captions);
      case "POST /v1/jobs":
        helper.asks.push(request.postDataJSON() as Json);
        opened = 0;
        return answer(route, 201, job("job-downloading", { state: "queued", phase: null, bytes_done: 0 }));
      case "GET /v1/jobs/*/events": {
        opened += 1;
        // The first answer is a stream that breaks after a line: the page opens it again (HC section 7).
        const half = job("job-downloading", { bytes_done: Math.round(size / 2) });
        const ready = job("job-ready", { bytes_done: size, files: [{ index: 0, path: `/v1/jobs/${id}/files/0`, bytes: size, duration_ms: durationMs, start_ms: 0, end_ms: durationMs, sha256: "0" }] });
        return answer(route, 200, `${JSON.stringify(helper.slow || opened === 1 ? half : ready)}\n`, "application/x-ndjson");
      }
      case "GET /v1/jobs/*/files/0": {
        const from = Number(/^bytes=(\d+)-$/.exec(request.headers().range ?? "")?.[1] ?? 0);
        const part = { "content-range": `bytes ${String(from)}-${String(size - 1)}/${String(size)}`, "accept-ranges": "bytes" };
        return answer(route, from === 0 ? 200 : 206, readFileSync(file).subarray(from), "video/mp4", from === 0 ? {} : part);
      }
      case "POST /v1/jobs/*/received":
      case "DELETE /v1/jobs/*":
        return answer(route, 204, undefined);
      default:
        return fails(route, 404, "not_found");
    }
  };
  for (const origin of HELPER_ORIGINS) {
    await page.route(`${origin}/**`, serve);
  }
  return helper;
}

/** The helper's own list on the asset host, for the address of its setup file (D-787). After `routeAssets`, whose route takes every asset. */
export async function routeHelperList(page: Page): Promise<void> {
  await page.route(`${assetBaseUrl()}/${HELPER_LIST_PATH}`, (route) =>
    route.fulfill({
      headers: { "access-control-allow-origin": "*" },
      json: { format: 1, serial: 1, setup: { version: "0.1.2", file: { url: `${assetBaseUrl()}/helper/v1/OffcutHelperSetup-0.1.2.exe`, size: 56_000_000, sha256: "0" } } },
    }),
  );
}
