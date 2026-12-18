// The only module that calls the Offcut Helper, a program on the person's own computer that downloads the video
// (docs/link/linkimplementation.md D-784, D-785; its contract v1, "HC"). Nothing here talks to a server, and
// nothing here is imported unless `link_source` is on (D-783).

import { HELPER_MIN_VERSION, HELPER_ORIGINS } from "../config/helper-hosts";
import {
  type CaptionTrack,
  type Hello,
  helperFailure,
  type HelperFailure,
  type HelperResult,
  type JobAsk,
  type JobState,
  type Probe,
  readCaptions,
  readEvent,
  readFailure,
  readHello,
  readJob,
  readJobs,
  readProbe,
  readUpdate,
  type UpdateState,
} from "./helper-types";

/** How long one port may take to answer `hello` (D-785). */
export const HELLO_WAIT_MS = 2_000;
/** The same while the browser is asking the person whether the site may reach this computer: the call waits for their click (H1b: 13.6 s). */
export const PROMPT_WAIT_MS = 60_000;
/** The probe and the captions ask YouTube (HC section 5: 6 to 10 s, and the helper retries once by itself). */
export const YOUTUBE_WAIT_MS = 120_000;
/** Every other call is answered from the helper's memory. */
export const CALL_WAIT_MS = 15_000;
/** A stream sends a line at least every 15 s (HC section 7): three missed lines mean it is broken (a computer that slept). */
export const STREAM_SILENCE_MS = 45_000;
/** How often a broken stream is opened again without a line in between, and the pause before each. */
export const STREAM_REOPENS = 5;
export const STREAM_REOPEN_MS = 1_000;

/** What the page cannot do without (D-785). */
const NEEDED_FEATURES = ["captions", "part"];

/** What the browser says about reaching this computer; `unknown` where it has no such question (D-788). */
export type LoopbackPermission = "granted" | "prompt" | "denied" | "unknown";

export type HelperClientDeps = {
  fetch: typeof fetch;
  permission: () => Promise<LoopbackPermission>;
  sleep: (ms: number) => Promise<void>;
};

/** TypeScript does not know the field yet: it names the request as one to this computer (HC section 2). */
type LoopbackInit = RequestInit & { targetAddressSpace: "loopback" };

/** The fields of every request to the helper (D-784). The download worker's one request carries them too. */
export function helperInit(init: RequestInit = {}): LoopbackInit {
  return {
    ...init,
    headers: { "X-Offcut-Helper": "1", ...(init.headers as Record<string, string> | undefined) },
    cache: "no-store",
    credentials: "omit",
    referrerPolicy: "no-referrer",
    targetAddressSpace: "loopback",
  };
}

export interface Helper {
  readonly origin: string;
  readonly hello: Hello;
  probe(pasted: string, signal: AbortSignal): Promise<HelperResult<Probe>>;
  thumbnail(probe: Probe, signal: AbortSignal): Promise<HelperResult<Blob>>;
  captions(probe: Probe, signal: AbortSignal): Promise<HelperResult<CaptionTrack>>;
  startJob(ask: JobAsk, signal: AbortSignal): Promise<HelperResult<JobState>>;
  jobs(signal: AbortSignal): Promise<HelperResult<JobState[]>>;
  /** Resolves with the first state that is `ready`, `failed` or `cancelled`. */
  events(jobId: string, onState: (state: JobState) => void, signal: AbortSignal): Promise<HelperResult<JobState>>;
  fileUrl(jobId: string): string;
  received(jobId: string): Promise<HelperResult<void>>;
  cancel(jobId: string): Promise<HelperResult<void>>;
  update(): Promise<HelperResult<UpdateState>>;
}

/** `anyVersion`: a helper too old for the page is returned too, so that it can be asked to update. */
export type FindHelper = (signal: AbortSignal, options?: { anyVersion?: boolean }) => Promise<HelperResult<Helper>>;

const ended = (state: JobState): boolean => state.state === "ready" || state.state === "failed" || state.state === "cancelled";

/** Whether `version` is `wanted` or newer, number by number. */
export function atLeast(version: string, wanted: string): boolean {
  const [have, need] = [version, wanted].map((text) => text.split(".").map(Number));
  for (const [index, part] of (need ?? []).entries()) {
    const other = have?.[index] ?? 0;
    if (other !== part) {
      return other > part;
    }
  }
  return true;
}

export function createHelperClient(deps: HelperClientDeps): { findHelper: FindHelper } {
  /** Whether a `hello` was answered since the page was opened. */
  let answered = false;

  /**
   * The one `fetch`. A first `TypeError` is tried once more: after the person clicks "Allow", Chrome fails the call
   * that asked (H1b). A second one means no answer: `unreachable`.
   */
  async function send(url: string, init: RequestInit, waitMs: number, signal: AbortSignal): Promise<Response | "unreachable" | "late"> {
    for (const last of [false, true]) {
      const late = AbortSignal.timeout(waitMs);
      try {
        return await deps.fetch(url, helperInit({ ...init, signal: AbortSignal.any([signal, late]) }));
      } catch (error) {
        signal.throwIfAborted();
        if (late.aborted) {
          return "late";
        }
        if (!(error instanceof TypeError)) {
          throw error;
        }
        if (last) {
          return "unreachable";
        }
      }
    }
    return "unreachable";
  }

  /**
   * Why no call gets through. A refusal and a program that is not running fail alike, so the browser's own answer
   * decides; where it gives none, a helper that answered earlier in this session is taken to be refused (D-788).
   */
  async function silence(): Promise<HelperFailure> {
    const state = await deps.permission();
    return helperFailure(state === "denied" || (state === "unknown" && answered) ? "permission" : "absent");
  }

  async function body(response: Response): Promise<unknown> {
    try {
      return await response.json();
    } catch (error) {
      if (error instanceof SyntaxError) {
        return undefined;
      }
      throw error;
    }
  }

  /** Runs `work`; an abort by the caller is `cancelled`, and a connection lost in the middle of a body is the helper's silence. */
  async function guarded<T>(signal: AbortSignal, work: () => Promise<HelperResult<T>>): Promise<HelperResult<T>> {
    try {
      return await work();
    } catch (error) {
      if (signal.aborted) {
        return { failed: helperFailure("cancelled") };
      }
      if (error instanceof TypeError) {
        return { failed: await silence() };
      }
      if (error instanceof DOMException) {
        // The wait ended while the body was arriving.
        return { failed: helperFailure("internal") };
      }
      throw error;
    }
  }

  function call<T>(
    origin: string,
    path: string,
    read: (response: Response) => Promise<HelperResult<T>>,
    signal: AbortSignal,
    { method = "GET", json, waitMs = CALL_WAIT_MS }: { method?: string; json?: unknown; waitMs?: number } = {},
  ): Promise<HelperResult<T>> {
    return guarded(signal, async () => {
      const init: RequestInit = { method, ...(json !== undefined && { body: JSON.stringify(json), headers: { "Content-Type": "application/json" } }) };
      const response = await send(`${origin}${path}`, init, waitMs, signal);
      if (response === "late") {
        return { failed: helperFailure("internal") };
      }
      if (response === "unreachable") {
        return { failed: await silence() };
      }
      return response.ok ? read(response) : { failed: readFailure(await body(response)) };
    });
  }

  /** One opening of the event stream, up to its end: the last state when it is an end state, a failure, or `broken`. */
  async function stream(url: string, onLine: () => void, onState: (state: JobState) => void, signal: AbortSignal): Promise<HelperResult<JobState> | "broken"> {
    const quiet = new AbortController();
    let timer: ReturnType<typeof setTimeout> | undefined;
    const heard = (): void => {
      clearTimeout(timer);
      timer = setTimeout(() => quiet.abort(), STREAM_SILENCE_MS);
    };
    try {
      heard();
      const response = await deps.fetch(url, helperInit({ signal: AbortSignal.any([signal, quiet.signal]) }));
      if (!response.ok || response.body === null) {
        return { failed: readFailure(await body(response)) };
      }
      const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
      let rest = "";
      for (;;) {
        const { done, value } = await reader.read();
        if (done) {
          return "broken";
        }
        heard();
        const lines = (rest + value).split("\n");
        rest = lines.pop() ?? "";
        for (const line of lines.filter((text) => text.trim() !== "")) {
          const event = readEvent(parsed(line));
          if ("failed" in event) {
            return event;
          }
          onLine();
          if (event.ok !== "keepalive") {
            onState(event.ok);
            if (ended(event.ok)) {
              return { ok: event.ok };
            }
          }
        }
      }
    } catch (error) {
      signal.throwIfAborted();
      // A lost connection (TypeError) or 45 s without a line (the abort above): the stream is opened again.
      if (error instanceof TypeError || quiet.signal.aborted) {
        return "broken";
      }
      throw error;
    } finally {
      clearTimeout(timer);
      // Lets go of the connection when the flow ended before the helper ended the stream.
      quiet.abort();
    }
  }

  function helperAt(origin: string, hello: Hello): Helper {
    const job = (jobId: string): string => `/v1/jobs/${jobId}`;
    const none = (): Promise<HelperResult<void>> => Promise.resolve({ ok: undefined });
    // `received`, `cancel` and `update` outlive the flow that asked for them.
    const always = new AbortController().signal;
    return {
      origin,
      hello,
      probe: (pasted, signal) =>
        call(origin, "/v1/probe", async (response) => readProbe(await body(response)), signal, { method: "POST", json: { url: pasted }, waitMs: YOUTUBE_WAIT_MS }),
      thumbnail: (probe, signal) => call(origin, `/v1/probes/${probe.probe_id}/thumbnail`, async (response) => ({ ok: await response.blob() }), signal, { waitMs: YOUTUBE_WAIT_MS }),
      captions: (probe, signal) =>
        call(origin, `/v1/probes/${probe.probe_id}/captions?language=en`, async (response) => readCaptions(await body(response)), signal, { waitMs: YOUTUBE_WAIT_MS }),
      startJob: (ask, signal) => call(origin, "/v1/jobs", async (response) => readJob(await body(response)), signal, { method: "POST", json: ask }),
      jobs: (signal) => call(origin, "/v1/jobs", async (response) => readJobs(await body(response)), signal),
      events: (jobId, onState, signal) =>
        guarded(signal, async () => {
          let reopens = 0;
          for (;;) {
            const end = await stream(`${origin}${job(jobId)}/events`, () => (reopens = 0), onState, signal);
            if (end !== "broken") {
              return end;
            }
            if (reopens === STREAM_REOPENS) {
              return { failed: await silence() };
            }
            reopens += 1;
            await deps.sleep(STREAM_REOPEN_MS);
            signal.throwIfAborted();
          }
        }),
      fileUrl: (jobId) => `${origin}${job(jobId)}/files/0`,
      received: (jobId) => call(origin, `${job(jobId)}/received`, none, always, { method: "POST" }),
      cancel: (jobId) => call(origin, job(jobId), none, always, { method: "DELETE" }),
      update: () => call(origin, "/v1/update", async (response) => readUpdate(await body(response)), always, { method: "POST" }),
    };
  }

  const findHelper: FindHelper = (signal, options = {}) =>
    guarded(signal, async () => {
      const state = await deps.permission();
      signal.throwIfAborted();
      if (state === "denied") {
        return { failed: helperFailure("permission") };
      }
      const waitMs = state === "prompt" ? PROMPT_WAIT_MS : HELLO_WAIT_MS;
      // All three at once; the first real answer ends the other two.
      const found = new AbortController();
      const ask = async (origin: string): Promise<Helper> => {
        const response = await send(`${origin}/v1/hello`, {}, waitMs, AbortSignal.any([signal, found.signal]));
        const hello = typeof response === "string" || !response.ok ? undefined : readHello(await body(response));
        if (hello === undefined || "failed" in hello) {
          // Not running there, or another program's port.
          throw new TypeError("no helper at this address");
        }
        return helperAt(origin, hello.ok);
      };
      let helper: Helper;
      try {
        helper = await Promise.any(HELPER_ORIGINS.map(ask));
      } catch (error) {
        signal.throwIfAborted();
        if (error instanceof AggregateError) {
          return { failed: await silence() };
        }
        throw error;
      } finally {
        found.abort();
      }
      answered = true;
      const { version, features } = helper.hello;
      const good = atLeast(version, HELPER_MIN_VERSION) && NEEDED_FEATURES.every((name) => features.includes(name));
      return good || options.anyVersion === true ? { ok: helper } : { failed: helperFailure("helper_outdated") };
    });

  return { findHelper };
}

/** A line of the stream as JSON; `undefined` when it is not. */
function parsed(line: string): unknown {
  try {
    return JSON.parse(line);
  } catch (error) {
    if (error instanceof SyntaxError) {
      return undefined;
    }
    throw error;
  }
}

/** The names the question has had in Chrome and Edge (H1b); a browser without it refuses the name. */
const PERMISSION_NAMES = ["loopback-network", "local-network-access"];

async function loopbackPermission(): Promise<LoopbackPermission> {
  for (const name of PERMISSION_NAMES) {
    try {
      const status = await navigator.permissions.query({ name: name as PermissionName });
      return status.state;
    } catch (error) {
      if (!(error instanceof TypeError)) {
        return "unknown";
      }
    }
  }
  return "unknown";
}

/** Looks for a running helper on its three ports (D-785). */
export const { findHelper } = createHelperClient({
  fetch: (input, init) => fetch(input, init),
  permission: loopbackPermission,
  sleep: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
});
