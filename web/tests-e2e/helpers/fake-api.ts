// A fake API for the E2E tests. It answers every request under /api/v1 in the
// browser, before it reaches the network, so no test touches a real server.

import { createPrivateKey, createPublicKey, type KeyObject, sign } from "node:crypto";

import type { Page } from "@playwright/test";

import { CATALOG_LOOK } from "../../src/gen/domain";
import { DB_NAME, DB_VERSION, STORES } from "../../src/persistence/schema";

export type RecordedRequest = { method: string; path: string; body: unknown };

export type FakeApi = {
  /** Every request to /api/v1, in the order it arrived. `path` is relative to /api/v1. */
  requests: RecordedRequest[];
  account: FakeAccount;
  /** Changes the account, as a webhook or another device would. */
  setSession(session: FakeSession | null): void;
  /** Every analytics event of that name, from all recorded `POST /events` bodies. */
  eventsOf(name: string): unknown[];
  /** Forgets everything recorded so far: `eventsOf` counts from here (v5implementation §6.3). */
  forget(): void;
  /** The raw bytes of every `POST /transcribe`, in order (cloud transcription). */
  transcribeBodies: Buffer[];
  /** V6.2 (P210): how `POST /plan` answers from now on; `undefined`: 404, as without the option. */
  setPlan(plan: FakePlan | undefined): void;
  /**
   * V6.4 (P255, D-595): the `X-Offcut-Source` of every `POST /shorts` that
   * arrived, in order: empty when no request for shorts reached the fake.
   */
  shortsSources: string[];
  /**
   * V6.9 (P442, D-912): what every `POST /shorts` that arrived asked, in
   * order: its `X-Offcut-Ask` (`""` when it carried none), and the `want` and
   * the `wish` of its body (a request of today's shape has no `wish`).
   */
  shortsAsks: FakeAsk[];
  /** V6.9 (P442, D-935): the month's numbers as `GET /ai/usage` answers them now; `undefined` without the option `meter`. */
  usage(): FakeUsage | undefined;
  /**
   * V6.9 (P449): the month's numbers changed on the server, as a request from
   * another device or the money stop would change them. The page is not told:
   * it learns it from its next `GET /ai/usage`, or from a refused request.
   * Nothing happens without the option `meter`.
   */
  setUsage(next: { requests?: { used: number; limit: number }; stopped?: boolean }): void;
  /** V6.4 (P255): how `POST /shorts` and its allowance answer from now on; `undefined`: 404. */
  setShorts(shorts: FakeShorts | undefined): void;
};

/**
 * V6.4 (P255): how `POST /shorts` answers a request that carries the fake's
 * bearer: `response` after `delayMs`, or `failure`, as `FakePlan`; and what
 * `POST /shorts/allowance` answers (absent: a Creator's, nothing counted).
 * A request without the bearer is 401, as the server answers.
 */
export type FakeShorts = ({ response: unknown; delayMs?: number } | { failure: FakeFailure }) & {
  allowance?: { long_videos_remaining: number | null; this_source_granted: boolean };
};

/**
 * V6.2 (P210): how `POST /plan` answers a request that carries the fake's
 * bearer: `response` after `delayMs`, or `failure`. A request without the
 * bearer is 401 whatever this says, as the server answers (D-494).
 */
export type FakePlan = { response: unknown; delayMs?: number; cutsResponse?: unknown; lookResponse?: unknown; failFirst?: { count: number; failure: FakeFailure } } | { failure: FakeFailure };
// V6.3 (P238, F-8 A): `cutsResponse` answers a request that asks for cuts
// (`cuts: true`, prompt v3), a plan whose `cuts` the model filled; without
// it, such a request gets `response` as any other.
// V6.6b (P295, D-693): `lookResponse` answers a request of catalog 4 (a build
// with `finished_look`), with or without cuts; without it, such a request is
// answered as any other. A request of catalog 2 never gets it.
// V6.6b (Entry 303): `failFirst` answers the first `count` requests (with the
// bearer) with `failure`, then answers as above: a busy minute that passes.
// V6.7 (P349, D-748): a request that carries `music` (a build with `music`)
// gets the answer above with `music` set: the option `musicAnswer` when
// given, `FAKE_MUSIC_ANSWER` otherwise; `musicAnswer: null` answers
// `music: null`, as the server does when the model gave none. A request
// without `music` is answered as before, byte for byte.

/** V6.7 (P349): the fake's music answer by default: a steady pair from library-v1. */
export const FAKE_MUSIC_ANSWER = { energy: "steady", tracks: ["steady-groove", "steady-podcast"] };

/** The account the fake holds. `null`: nobody is signed in, and `/auth/refresh` answers 401. */
export type FakeSession = {
  /** V6.10 (P553): who it is, as the entitlement's `sub` says; absent: the one test account. */
  sub?: string;
  email?: string;
  plan?: "free" | "creator";
  freeExportsRemaining?: number;
  subscription?: unknown;
};

/** What the routes of the account read and change. Two pages given one `account` are two tabs of one browser. */
export type FakeAccount = { session: FakeSession | null; receipts: Set<string> };

/** V6.9 (P442): one `POST /shorts` as the fake read it. */
export type FakeAsk = { ask: string; want: unknown; wish: unknown };
/** V6.9 (P442): the body of `GET /ai/usage` (`AiUsageResponse`). */
export type FakeUsage = { requests: { used: number; limit: number }; styling: { used: number; limit: number }; stopped: boolean };

/** What a route answers instead of its success. */
export type FakeFailure = { status: number; code: string; retryAfterSecs?: number };

export type FakeApiOptions = {
  /** How `POST /notify-me` answers. The default is 204 at once. */
  notifyMe?: { status: number; delayMs?: number };
  /**
   * `cloudTranscribe`: `/healthz` says cloud transcription will try. Absent by
   * default, as an older server's body: every existing spec runs on the device
   * (cloudimplementation D-366).
   */
  healthz?: { delayMs?: number; cloudTranscribe?: boolean };
  /**
   * How `POST /transcribe` answers when it is not in `failures`: `response`
   * after `delayMs`. Without this option it answers 404, which no existing spec meets.
   */
  transcribe?: {
    response: unknown;
    delayMs?: number;
    /**
     * V6.1 (v6.1implementation D-431): a request that carries
     * `X-Offcut-Window: <index>/<total>` is answered with `windows(index, total)`
     * in place of `response`. Absent: every request gets `response`, as before.
     */
    windows?: (index: number, total: number) => unknown;
  };
  /**
   * V6.2 (P210): how `POST /plan` answers. Absent by default: it answers 404,
   * so every existing suite on `dist-flags/` meets a failed request and the
   * rules plan, as before (v6.2implementation D-444).
   */
  plan?: FakePlan;
  /** V6.7 (P349, D-748): the `music` of a plan answer to a request that carries `music`; absent: `FAKE_MUSIC_ANSWER`. */
  musicAnswer?: unknown;
  /** V6.4 (P255): how `POST /shorts` and its allowance answer. Absent by default: 404, as before. */
  shorts?: FakeShorts;
  /**
   * V6.9 (P442, D-935): a server with the meter on. `/healthz` says
   * `ai_meter`, `GET /ai/usage` answers these numbers, and every answered
   * `POST /shorts` uses one request: once for each ask id, and every time for a
   * request without one, as the server's own id does. Absent by default: an
   * older server, `/ai/usage` is 404, and nothing is counted.
   */
  meter?: { requests: { used: number; limit: number }; styling?: { used: number; limit: number }; stopped?: boolean };
  /** Signed in from the start. The default is nobody: `/auth/refresh` answers 401 (v6implementation §15.4). */
  session?: FakeSession;
  /** Another page's `api.account`, in place of a new one. */
  account?: FakeAccount;
  /** A route's failure, by its path: `{ "/auth/magic-link": { status: 503, code: "email_unavailable" } }`. */
  failures?: Record<string, FakeFailure>;
};

/** `POST /auth/verify` refuses these two tokens; any other signs in. */
export const FAKE_EXPIRED_LINK = "fake-expired-link";
export const FAKE_INVALID_LINK = "fake-invalid-link";
/** Where the fake's checkout and portal send a person. The host resolves nowhere. */
export const FAKE_CHECKOUT_URL = "https://checkout.example.invalid/session";
export const FAKE_PORTAL_URL = "https://portal.example.invalid/session";

const FAKE_ACCESS_TOKEN = "fake-access-token";
const DEFAULT_EMAIL = "someone@example.com";
const DEFAULT_FREE_EXPORTS = 3;

const API_PREFIX = "/api/v1";
const JSON_TYPE = "application/json";

const wait = (ms: number) =>
  new Promise<void>((resolve) => {
    setTimeout(resolve, ms);
  });

function parse(text: string | null): unknown {
  if (text === null || text === "") {
    return undefined;
  }
  try {
    return JSON.parse(text) as unknown;
  } catch {
    return text;
  }
}

/** The events of one recorded body, if it has the shape of a batch. */
function eventsIn(body: unknown): unknown[] {
  if (typeof body === "object" && body !== null && "events" in body && Array.isArray(body.events)) {
    return body.events as unknown[];
  }
  return [];
}

type Answer = { status: number; json?: unknown };

/** Whether a subscription of the fake's session is `active` or `past_due`, as the server's `live_id` asks. */
function isLive(subscription: unknown): boolean {
  return typeof subscription === "object" && subscription !== null && "status" in subscription && subscription.status !== "canceled";
}

const errorAnswer = (status: number, code: string, retryAfterSecs: number | null = null): Answer => ({
  status,
  json: { code, retry_after_secs: retryAfterSecs },
});

/** The answer of an account route, or `undefined` if `path` is not one. Each `session` argument is read and set here. */
function accountAnswer(
  method: string,
  path: string,
  headers: Record<string, string>,
  body: unknown,
  account: FakeAccount,
): Answer | undefined {
  const token = () =>
    mintEntitlementToken({
      ...(account.session?.sub !== undefined && { sub: account.session.sub }),
      plan: account.session?.plan ?? "free",
      freeExportsRemaining: account.session?.freeExportsRemaining ?? DEFAULT_FREE_EXPORTS,
    });
  const sessionResponse = (): Answer => ({
    status: 200,
    json: { access_token: FAKE_ACCESS_TOKEN, access_expires_at: Math.floor(Date.now() / 1000) + 900, entitlement_token: token() },
  });
  const key = `${method} ${path}`;

  // The routes with no session.
  switch (key) {
    case "POST /auth/magic-link":
      return { status: 202 };
    case "POST /auth/verify": {
      const link = typeof body === "object" && body !== null && "token" in body ? body.token : undefined;
      if (link === FAKE_EXPIRED_LINK) {
        return errorAnswer(400, "link_expired");
      }
      if (link === FAKE_INVALID_LINK) {
        return errorAnswer(400, "link_invalid");
      }
      account.session ??= {};
      return sessionResponse();
    }
    case "POST /auth/refresh":
      if (headers["x-offcut-csrf"] !== "1") {
        return errorAnswer(403, "forbidden");
      }
      return account.session === null ? errorAnswer(401, "session_expired") : sessionResponse();
    case "POST /auth/logout":
      if (headers["x-offcut-csrf"] !== "1") {
        return errorAnswer(403, "forbidden");
      }
      account.session = null;
      return { status: 204 };
    default:
  }

  const routes = ["GET /me", "GET /entitlement", "POST /usage/receipts", "POST /billing/checkout", "GET /billing/portal", "POST /account/delete", "GET /account/export"];
  if (!routes.includes(key)) {
    return undefined;
  }
  if (account.session === null || headers.authorization !== `Bearer ${FAKE_ACCESS_TOKEN}`) {
    return errorAnswer(401, "unauthorized");
  }
  const session = account.session;
  const email = session.email ?? DEFAULT_EMAIL;
  const subscription = session.subscription ?? null;
  switch (key) {
    case "GET /me":
      return { status: 200, json: { email, plan: session.plan ?? "free", subscription, entitlement_token: token() } };
    case "GET /entitlement":
      return { status: 200, json: { entitlement_token: token() } };
    case "POST /usage/receipts": {
      const id = typeof body === "object" && body !== null && "export_id" in body ? String(body.export_id) : "";
      if (!account.receipts.has(id) && (session.plan ?? "free") === "free") {
        session.freeExportsRemaining = Math.max(0, (session.freeExportsRemaining ?? DEFAULT_FREE_EXPORTS) - 1);
      }
      account.receipts.add(id);
      return { status: 200, json: { entitlement_token: token() } };
    }
    case "POST /billing/checkout":
      // A subscription the merchant still bills is refused a second (v6implementation D-300).
      return isLive(subscription) ? errorAnswer(403, "forbidden") : { status: 200, json: { url: FAKE_CHECKOUT_URL } };
    case "GET /billing/portal":
      // A person who has never subscribed has no customer at the merchant.
      return subscription === null ? errorAnswer(404, "not_found") : { status: 200, json: { url: FAKE_PORTAL_URL } };
    case "POST /account/delete":
      account.session = null;
      return { status: 204 };
    default:
      // GET /account/export
      return {
        status: 200,
        json: {
          user: { email, created_at: Math.floor(Date.now() / 1000) },
          sessions: [],
          subscription,
          usage_receipts: [],
        },
      };
  }
}

/**
 * Installs the fake. `GET /healthz` answers 200, `POST /events` 204, and
 * `POST /notify-me` the configured status; an error status carries the body
 * the real server sends. The account's routes hold one account, with nobody
 * signed in unless `options.session` says so, so `/auth/refresh` answers 401.
 * Anything else is 404 `not_found`, as on the server.
 */
export async function installFakeApi(page: Page, options: FakeApiOptions = {}): Promise<FakeApi> {
  const requests: RecordedRequest[] = [];
  const transcribeBodies: Buffer[] = [];
  const notifyMe = options.notifyMe ?? { status: 204 };
  const account: FakeAccount = options.account ?? { session: options.session === undefined ? null : { ...options.session }, receipts: new Set<string>() };
  let plan = options.plan;
  /** V6.6b (Entry 303): the requests `failFirst` has failed so far. */
  let planFailed = 0;
  let shorts = options.shorts;
  const shortsSources: string[] = [];
  // V6.9 (P442): the meter's numbers, and the ask ids that were counted.
  const usage: FakeUsage | undefined =
    options.meter === undefined
      ? undefined
      : { requests: { ...options.meter.requests }, styling: { ...(options.meter.styling ?? { used: 0, limit: 300 }) }, stopped: options.meter.stopped ?? false };
  const shortsAsks: FakeAsk[] = [];
  const countedAsks = new Set<string>();

  await page.route(`**${API_PREFIX}/**`, async (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname.slice(API_PREFIX.length);
    const audio = path === "/transcribe";
    if (audio) {
      transcribeBodies.push(request.postDataBuffer() ?? Buffer.alloc(0));
    }
    const body = audio ? undefined : parse(request.postData());
    requests.push({ method: request.method(), path, body });

    const failing = options.failures?.[path];
    const answer = failing === undefined ? accountAnswer(request.method(), path, request.headers(), body, account) : errorAnswer(failing.status, failing.code, failing.retryAfterSecs);

    if (answer !== undefined) {
      await route.fulfill(
        answer.json === undefined ? { status: answer.status } : { status: answer.status, contentType: JSON_TYPE, body: JSON.stringify(answer.json) },
      );
    } else if (usage !== undefined && path === "/healthz") {
      // V6.9 (P442): a server with `AI_METER_ENABLED` on says so; the branch below is the body without it.
      await wait(options.healthz?.delayMs ?? 0);
      const cloud = options.healthz?.cloudTranscribe === true ? ',"cloud_transcribe":true' : "";
      await route.fulfill({ status: 200, contentType: JSON_TYPE, body: `{"ok":true,"version":"fake"${cloud},"ai_meter":true}` });
    } else if (usage !== undefined && path === "/ai/usage") {
      if (request.headers().authorization !== `Bearer ${FAKE_ACCESS_TOKEN}`) {
        await route.fulfill({ status: 401, contentType: JSON_TYPE, body: JSON.stringify({ code: "unauthorized", retry_after_secs: null }) });
      } else {
        await route.fulfill({ status: 200, contentType: JSON_TYPE, body: JSON.stringify(usage) });
      }
    } else if (path === "/healthz") {
      await wait(options.healthz?.delayMs ?? 0);
      const cloud = options.healthz?.cloudTranscribe === true ? ',"cloud_transcribe":true' : "";
      await route.fulfill({ status: 200, contentType: JSON_TYPE, body: `{"ok":true,"version":"fake"${cloud}}` });
    } else if (audio && options.transcribe !== undefined) {
      if (request.headers().authorization === undefined) {
        await route.fulfill({ status: 401, contentType: JSON_TYPE, body: JSON.stringify({ code: "unauthorized", retry_after_secs: null }) });
      } else {
        await wait(options.transcribe.delayMs ?? 0);
        const window = /^(\d+)\/(\d+)$/.exec(request.headers()["x-offcut-window"] ?? "");
        const heard =
          window !== null && options.transcribe.windows !== undefined
            ? options.transcribe.windows(Number(window[1]), Number(window[2]))
            : options.transcribe.response;
        await route.fulfill({ status: 200, contentType: JSON_TYPE, body: JSON.stringify(heard) }).catch(() => undefined);
      }
    } else if (path === "/plan" && plan !== undefined) {
      // V6.2 (P210): the bearer before anything else, as `plan/route.rs` reads it.
      const answering = plan;
      if (request.headers().authorization !== `Bearer ${FAKE_ACCESS_TOKEN}`) {
        await route.fulfill({ status: 401, contentType: JSON_TYPE, body: JSON.stringify({ code: "unauthorized", retry_after_secs: null }) });
      } else if ("failure" in answering) {
        const failure = errorAnswer(answering.failure.status, answering.failure.code, answering.failure.retryAfterSecs);
        await route.fulfill({ status: failure.status, contentType: JSON_TYPE, body: JSON.stringify(failure.json) });
      } else if (answering.failFirst !== undefined && planFailed < answering.failFirst.count) {
        planFailed += 1;
        const { failure: first } = answering.failFirst;
        const failure = errorAnswer(first.status, first.code, first.retryAfterSecs);
        await route.fulfill({ status: failure.status, contentType: JSON_TYPE, body: JSON.stringify(failure.json) });
      } else if (asksForMusic(request.postData())) {
        // V6.7 (P349, D-748): the answer below, with its `music`.
        await wait(answering.delayMs ?? 0);
        const v3 = answering.cutsResponse !== undefined && asksForCuts(request.postData());
        const look = answering.lookResponse !== undefined && catalogOf(request.postData()) === CATALOG_LOOK;
        const plain = look ? answering.lookResponse : v3 ? answering.cutsResponse : answering.response;
        const answer = withMusic(plain, "musicAnswer" in options ? options.musicAnswer : FAKE_MUSIC_ANSWER);
        await route.fulfill({ status: 200, contentType: JSON_TYPE, body: JSON.stringify(answer) }).catch(() => undefined);
      } else {
        await wait(answering.delayMs ?? 0);
        const v3 = answering.cutsResponse !== undefined && asksForCuts(request.postData());
        const look = answering.lookResponse !== undefined && catalogOf(request.postData()) === CATALOG_LOOK;
        const answer = look ? answering.lookResponse : v3 ? answering.cutsResponse : answering.response;
        // The page may have stopped waiting (its own timer, a cancel).
        await route.fulfill({ status: 200, contentType: JSON_TYPE, body: JSON.stringify(answer) }).catch(() => undefined);
      }
    } else if ((path === "/shorts" || path === "/shorts/allowance") && shorts !== undefined) {
      // V6.4 (P255): the bearer before anything else, as `shorts_route.rs` reads it.
      const answering = shorts;
      if (path === "/shorts") {
        shortsSources.push(request.headers()["x-offcut-source"] ?? "");
        const asked = typeof body === "object" && body !== null ? (body as { want?: unknown; wish?: unknown }) : {};
        shortsAsks.push({ ask: request.headers()["x-offcut-ask"] ?? "", want: asked.want, wish: asked.wish });
      }
      if (request.headers().authorization !== `Bearer ${FAKE_ACCESS_TOKEN}`) {
        await route.fulfill({ status: 401, contentType: JSON_TYPE, body: JSON.stringify({ code: "unauthorized", retry_after_secs: null }) });
      } else if (path === "/shorts/allowance") {
        const allowance = answering.allowance ?? { long_videos_remaining: null, this_source_granted: false };
        await route.fulfill({ status: 200, contentType: JSON_TYPE, body: JSON.stringify(allowance) });
      } else if (usage !== undefined && (usage.stopped || usage.requests.used >= usage.requests.limit)) {
        // V6.9 (P449, D-912, D-951): the month's requests are used, or the money stop holds: refused as
        // `meter.rs` refuses (429 `shorts_quota`), before any answer, and nothing is counted.
        const refusal = errorAnswer(429, "shorts_quota");
        await route.fulfill({ status: refusal.status, contentType: JSON_TYPE, body: JSON.stringify(refusal.json) });
      } else if ("failure" in answering) {
        const failure = errorAnswer(answering.failure.status, answering.failure.code, answering.failure.retryAfterSecs);
        await route.fulfill({ status: failure.status, contentType: JSON_TYPE, body: JSON.stringify(failure.json) });
      } else {
        await wait(answering.delayMs ?? 0);
        // V6.9 (P442, D-912): an answered request uses one; the same ask id a second time does not.
        const ask = request.headers()["x-offcut-ask"] ?? "";
        if (usage !== undefined && !countedAsks.has(ask)) {
          usage.requests.used += 1;
          if (ask !== "") {
            countedAsks.add(ask);
          }
        }
        // The page may have stopped waiting (its own timer, a cancel).
        await route.fulfill({ status: 200, contentType: JSON_TYPE, body: JSON.stringify(answering.response) }).catch(() => undefined);
      }
    } else if (path === "/events") {
      await route.fulfill({ status: 204 });
    } else if (path === "/notify-me") {
      await wait(notifyMe.delayMs ?? 0);
      if (notifyMe.status === 429) {
        const limited = JSON.stringify({ code: "rate_limited", retry_after_secs: 705 });
        await route.fulfill({ status: 429, contentType: JSON_TYPE, headers: { "retry-after": "705" }, body: limited });
      } else if (notifyMe.status >= 400) {
        const code = notifyMe.status >= 500 ? "internal" : "bad_request";
        await route.fulfill({ status: notifyMe.status, contentType: JSON_TYPE, body: JSON.stringify({ code, retry_after_secs: null }) });
      } else {
        await route.fulfill({ status: notifyMe.status });
      }
    } else {
      await route.fulfill({ status: 404, contentType: JSON_TYPE, body: JSON.stringify({ code: "not_found", retry_after_secs: null }) });
    }
  });

  return {
    requests,
    account,
    setSession: (session) => {
      account.session = session;
    },
    eventsOf: (name) =>
      requests
        .filter((request) => request.path === "/events")
        .flatMap((request) => eventsIn(request.body))
        .filter((event) => typeof event === "object" && event !== null && "name" in event && event.name === name),
    forget: () => {
      requests.length = 0;
      transcribeBodies.length = 0;
      shortsSources.length = 0;
      shortsAsks.length = 0;
    },
    transcribeBodies,
    setPlan: (next) => {
      plan = next;
    },
    shortsSources,
    shortsAsks,
    usage: () => (usage === undefined ? undefined : structuredClone(usage)),
    setUsage: (next) => {
      if (usage !== undefined) {
        usage.requests = { ...(next.requests ?? usage.requests) };
        usage.stopped = next.stopped ?? usage.stopped;
      }
    },
    setShorts: (next) => {
      shorts = next;
    },
  };
}

/** V6.3 (P238): whether a `POST /plan` body asks for cuts (`PlanRequest.cuts`, F-8 A). */
function asksForCuts(body: string | null): boolean {
  try {
    const parsed: unknown = JSON.parse(body ?? "null");
    return typeof parsed === "object" && parsed !== null && "cuts" in parsed && parsed.cuts === true;
  } catch {
    return false;
  }
}

/** V6.7 (P349, D-748): whether a `POST /plan` body carries the music ask (`PlanRequest.music`). */
export function asksForMusic(body: string | null): boolean {
  try {
    const parsed: unknown = JSON.parse(body ?? "null");
    return typeof parsed === "object" && parsed !== null && "music" in parsed && typeof parsed.music === "object" && parsed.music !== null;
  } catch {
    return false;
  }
}

/** V6.7 (P349): a plan answer with its `music` set; an answer that is not an object is left as it is. */
function withMusic(answer: unknown, music: unknown): unknown {
  return typeof answer === "object" && answer !== null ? { ...answer, music } : answer;
}

/** V6.6b (P295, D-693): the catalog a `POST /plan` body names (`PlanRequest.catalog`); `undefined` when it names none. */
function catalogOf(body: string | null): number | undefined {
  try {
    const parsed: unknown = JSON.parse(body ?? "null");
    return typeof parsed === "object" && parsed !== null && "catalog" in parsed && typeof parsed.catalog === "number" ? parsed.catalog : undefined;
  } catch {
    return undefined;
  }
}

// --- Entitlement tokens ---------------------------------------------------------
//
// A token is `base64url(JSON claims) "." base64url(signature)`, both without
// padding, and the Ed25519 signature covers the ASCII bytes of the first
// segment (D-25). `crates/offcut-entitlement` reads the same form: one token
// minted here is a constant of its tests.

/**
 * The seed of the test signing key: 32 fixed bytes, made for the tests. It is
 * never a real key, and it is in no other file. A build accepts its tokens
 * only when it was made with VITE_ENTITLEMENT_TEST_PUBLIC_KEY, which no
 * deployment is (D-24).
 */
export const TEST_ENTITLEMENT_SEED: Uint8Array = new Uint8Array(
  Buffer.from("7f347b4b1b2701814d8288251a08d71f0ffde04599bdf4b6ed1e5b0a0eed148d", "hex"),
);

/** Every minted token is for this user, so that its claims are known in full. */
const TEST_USER_ID = "0190f3a2-7b1c-7def-8a55-0123456789ab";
const DAY_SECS = 24 * 3600;
const ED25519_KEY_BYTES = 32;
/** The PKCS #8 form of an Ed25519 private key is these 16 bytes, then the seed (RFC 8410). */
const PKCS8_ED25519_PREFIX = Buffer.from("302e020100300506032b657004220420", "hex");

function privateKey(seed: Uint8Array): KeyObject {
  if (seed.length !== ED25519_KEY_BYTES) {
    throw new Error(`an Ed25519 seed is ${ED25519_KEY_BYTES} bytes, not ${seed.length}`);
  }
  return createPrivateKey({ key: Buffer.concat([PKCS8_ED25519_PREFIX, seed]), format: "der", type: "pkcs8" });
}

/** The public key of the test seed, in standard base64: what VITE_ENTITLEMENT_TEST_PUBLIC_KEY must be for the build under test. */
export function testPublicKeyBase64(): string {
  // The SPKI form of an Ed25519 public key ends with the 32 bytes of the key.
  const spki = createPublicKey(privateKey(TEST_ENTITLEMENT_SEED)).export({ format: "der", type: "spki" });
  return spki.subarray(spki.length - ED25519_KEY_BYTES).toString("base64");
}

/**
 * A signed entitlement token. Without options: a Creator token issued now,
 * good for 7 days, in a period that ends in 30 days. Times are in seconds
 * since the Unix epoch. `seed` signs with another key than the test key.
 */
export function mintEntitlementToken(o?: {
  /** V6.10 (P553): another account than the test one. */
  sub?: string;
  plan?: "free" | "creator";
  iat?: number;
  exp?: number;
  periodEnd?: number;
  freeExportsRemaining?: number;
  seed?: Uint8Array;
}): string {
  const now = Math.floor(Date.now() / 1000);
  // The field names of `EntitlementClaims` in Rust (TS §10.6).
  const claims = {
    v: 1,
    sub: TEST_USER_ID,
    ...(o?.sub !== undefined && { sub: o.sub }),
    plan: o?.plan ?? "creator",
    free_exports_remaining: o?.freeExportsRemaining ?? 3,
    period_end: o?.periodEnd ?? now + 30 * DAY_SECS,
    iat: o?.iat ?? now,
    exp: o?.exp ?? now + 7 * DAY_SECS,
  };
  const payload = Buffer.from(JSON.stringify(claims), "utf8").toString("base64url");
  const signature = sign(null, Buffer.from(payload, "ascii"), privateKey(o?.seed ?? TEST_ENTITLEMENT_SEED));
  return `${payload}.${signature.toString("base64url")}`;
}

/**
 * Stores `token` as the app stores the one it has: in the `entitlement` store
 * of its database, under the key "current" (D-23). The page must have opened
 * the app first: the app makes the database, and this never does.
 */
export async function seedEntitlement(page: Page, token: string): Promise<void> {
  const record = { schemaVersion: DB_VERSION, value: { token, storedAt: Date.now() } };
  await page.evaluate(
    ({ name, store, record }) =>
      new Promise<void>((resolve, reject) => {
        const open = indexedDB.open(name);
        // No database yet: it must not be made here, without its stores.
        open.onupgradeneeded = () => {
          open.transaction?.abort();
        };
        open.onerror = (event) => {
          event.preventDefault();
          reject(new Error("seedEntitlement: the app has not made its database yet"));
        };
        open.onsuccess = () => {
          const db = open.result;
          const write = db.transaction(store, "readwrite");
          write.objectStore(store).put(record, "current");
          write.oncomplete = () => {
            db.close();
            resolve();
          };
          write.onabort = () => {
            db.close();
            reject(write.error ?? new Error("seedEntitlement: the write was aborted"));
          };
        };
      }),
    { name: DB_NAME, store: STORES.entitlement, record },
  );
}
