// What the Offcut Helper answers (docs/link/linkimplementation.md section 6.1), written by hand from its frozen
// contract v1 and proven against the contract's own examples (fixtures/helper-contract-v1/). The names are the
// wire's. Each `read…` returns the typed answer, or a `protocol` failure when a required field is missing or
// wrong; a field the page does not know is ignored. A video's ID is in no type: the page never needs it (D-800).

/** What the page should offer after a failure (the contract's section 3). */
export type HelperAction = "pick_another" | "retry" | "update_helper" | "free_disk" | "pick_part" | "drop_file" | "none";

/** The contract's 30 codes, each with its action (section 3's table). */
export const HELPER_CODES = {
  bad_request: "none",
  link_not_supported: "pick_another",
  playlist: "pick_another",
  not_found: "none",
  probe_expired: "retry",
  private: "pick_another",
  age_restricted: "pick_another",
  members_only: "pick_another",
  unavailable: "pick_another",
  geo_blocked: "pick_another",
  drm: "pick_another",
  live: "pick_another",
  upcoming: "pick_another",
  too_long_pick_part: "pick_part",
  no_supported_format: "pick_another",
  captions_unavailable: "none",
  stills_unavailable: "none",
  not_supported: "none",
  helper_busy: "retry",
  no_network: "retry",
  bot_check: "retry",
  rate_limited: "retry",
  extract_failed: "update_helper",
  needs_update: "update_helper",
  helper_outdated: "update_helper",
  tool_blocked: "drop_file",
  merge_failed: "retry",
  disk_full: "free_disk",
  cancelled: "none",
  internal: "retry",
} as const satisfies Record<string, HelperAction>;

export type HelperCode = keyof typeof HELPER_CODES;

/** The page's own: the browser refused the address, no helper answered, or an answer that is not the contract's. */
export type HelperPageCode = "permission" | "absent" | "protocol";

export type HelperFailure = {
  code: HelperCode | HelperPageCode;
  action: HelperAction;
  /** The numbers the contract's `detail` may carry (`needed_bytes`, `free_bytes`, `limit_ms`). */
  detail?: Record<string, number>;
};

export type HelperResult<T> = { ok: T } | { failed: HelperFailure };

export type UpdateState = { state: "none" | "available" | "downloading" | "ready" | "failed"; version?: string };

export type Hello = {
  app: "offcut-helper";
  version: string;
  api: 1;
  api_minor: number;
  features: string[];
  caps: { max_duration_ms: number; max_bytes: number };
  free_bytes: number;
  busy: boolean;
  update: UpdateState;
};

export type ProbeHeight = { height: number; fps: number; codec: string; bytes: number };

export type Probe = {
  probe_id: string;
  title: string;
  channel: string;
  duration_ms: number;
  heights: ProbeHeight[];
  audio: { language: string | null };
  captions: { language: string; kind: "auto" | "creator" }[];
  expires_at_ms: number;
};

export type CaptionWord = { text: string; start_ms: number; end_ms: number };

export type CaptionTrack = {
  language: string;
  kind: "auto" | "creator";
  word_timed: boolean;
  words_count: number;
  sentence_ends_per_100_words: number;
  covers_ms: [number, number];
  longest_gap_ms: number;
  words: CaptionWord[];
  lines: CaptionWord[];
};

export type JobAsk = {
  probe_id: string;
  height: 1080 | 720;
  accept: ["avc1"];
  max_duration_ms: number;
  part?: { start_ms: number; end_ms: number };
};

export type JobFile = { index: number; bytes: number; duration_ms: number; start_ms: number; end_ms: number };

export type JobState = {
  job_id: string;
  state: "queued" | "downloading" | "joining" | "ready" | "failed" | "cancelled";
  phase: "video" | "audio" | "ranges" | null;
  bytes_done: number;
  bytes_total: number;
  speed_bps: number;
  eta_ms: number | null;
  files: JobFile[];
  error: HelperFailure | null;
};

// --- Reading -----------------------------------------------------------------------

/** What a reader returns for a value that is not the contract's. */
const WRONG = Symbol("wrong");
type Reader<T> = (value: unknown) => T | typeof WRONG;

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const text: Reader<string> = (value) => (typeof value === "string" ? value : WRONG);
const flag: Reader<boolean> = (value) => (typeof value === "boolean" ? value : WRONG);
const amount: Reader<number> = (value) => (typeof value === "number" && Number.isFinite(value) && value >= 0 ? value : WRONG);
const whole: Reader<number> = (value) => (typeof value === "number" && Number.isSafeInteger(value) && value >= 0 ? value : WRONG);
/** 32 lowercase hex characters (section 2). It goes into an address, so nothing else is let through. */
const id: Reader<string> = (value) => (typeof value === "string" && /^[0-9a-f]{32}$/.test(value) ? value : WRONG);

const oneOf =
  <const T extends string | number | null>(...values: readonly T[]): Reader<T> =>
  (value) =>
    (values as readonly unknown[]).includes(value) ? (value as T) : WRONG;

const orNull =
  <T>(read: Reader<T>): Reader<T | null> =>
  (value) =>
    value === null ? null : read(value);

const list =
  <T>(read: Reader<T>): Reader<T[]> =>
  (value) => {
    if (!Array.isArray(value)) {
      return WRONG;
    }
    const items: T[] = [];
    for (const raw of value) {
      const item = read(raw);
      if (item === WRONG) {
        return WRONG;
      }
      items.push(item);
    }
    return items;
  };

/** An object with every field of `shape`. A reader that returns `undefined` leaves its field out. */
const object =
  <T extends object>(shape: { readonly [K in keyof T]-?: Reader<T[K]> }): Reader<T> =>
  (value) => {
    if (!isRecord(value)) {
      return WRONG;
    }
    const out: Partial<T> = {};
    for (const key of Object.keys(shape) as (keyof T & string)[]) {
      const field = shape[key](value[key]);
      if (field === WRONG) {
        return WRONG;
      }
      if (field !== undefined) {
        out[key] = field;
      }
    }
    return out as T;
  };

const update = object<UpdateState>({
  state: oneOf("none", "available", "downloading", "ready", "failed"),
  // Named "when there is one" (section 4).
  version: (value) => (value === undefined || value === null ? undefined : text(value)),
});

const hello = object<Hello>({
  app: oneOf("offcut-helper"),
  version: (value) => (typeof value === "string" && /^\d+\.\d+\.\d+$/.test(value) ? value : WRONG),
  api: oneOf(1),
  api_minor: whole,
  features: list(text),
  caps: object<Hello["caps"]>({ max_duration_ms: whole, max_bytes: whole }),
  free_bytes: whole,
  busy: flag,
  update,
});

const probe = object<Probe>({
  probe_id: id,
  title: text,
  channel: text,
  duration_ms: whole,
  heights: list(object<ProbeHeight>({ height: whole, fps: amount, codec: text, bytes: whole })),
  audio: object<Probe["audio"]>({ language: orNull(text) }),
  captions: list(object<Probe["captions"][number]>({ language: text, kind: oneOf("auto", "creator") })),
  expires_at_ms: whole,
});

const timed = list(object<CaptionWord>({ text, start_ms: whole, end_ms: whole }));

const captions = object<CaptionTrack>({
  language: text,
  kind: oneOf("auto", "creator"),
  word_timed: flag,
  words_count: whole,
  sentence_ends_per_100_words: amount,
  covers_ms: (value) => {
    const both = list(whole)(value);
    if (both === WRONG) {
      return WRONG;
    }
    const [from, until, ...more] = both;
    return from === undefined || until === undefined || more.length > 0 ? WRONG : [from, until];
  },
  longest_gap_ms: whole,
  words: timed,
  lines: timed,
});

/** The contract's `error` object. A code this page does not know is `internal` (section 12); the helper's own sentence is dropped. */
const failure: Reader<HelperFailure> = (value) => {
  if (!isRecord(value) || typeof value.code !== "string") {
    return WRONG;
  }
  const code: HelperCode = isHelperCode(value.code) ? value.code : "internal";
  const numbers = isRecord(value.detail)
    ? Object.entries(value.detail).filter((entry): entry is [string, number] => typeof entry[1] === "number" && Number.isFinite(entry[1]))
    : [];
  return { code, action: HELPER_CODES[code], ...(numbers.length > 0 && { detail: Object.fromEntries(numbers) }) };
};

const job = object<JobState>({
  job_id: id,
  state: oneOf("queued", "downloading", "joining", "ready", "failed", "cancelled"),
  phase: oneOf("video", "audio", "ranges", null),
  bytes_done: whole,
  bytes_total: whole,
  speed_bps: amount,
  eta_ms: orNull(amount),
  files: list(object<JobFile>({ index: whole, bytes: whole, duration_ms: whole, start_ms: whole, end_ms: whole })),
  error: orNull(failure),
});

export function isHelperCode(code: string): code is HelperCode {
  return Object.hasOwn(HELPER_CODES, code);
}

/** What the page offers after its own failures: the first two have a card each, the third is worth one more try. */
const PAGE_ACTIONS: Record<HelperPageCode, HelperAction> = { permission: "none", absent: "none", protocol: "retry" };

/** A failure of the page's own, or one of the contract's codes with its action. */
export function helperFailure(code: HelperCode | HelperPageCode): HelperFailure {
  return { code, action: { ...HELPER_CODES, ...PAGE_ACTIONS }[code] };
}

const answer =
  <T>(read: Reader<T>) =>
  (value: unknown): HelperResult<T> => {
    const result = read(value);
    return result === WRONG ? { failed: helperFailure("protocol") } : { ok: result };
  };

export const readHello = answer(hello);
export const readUpdate = answer(update);
export const readProbe = answer(probe);
export const readCaptions = answer(captions);
export const readJob = answer(job);
export const readJobs = (value: unknown): HelperResult<JobState[]> => answer(list(job))(isRecord(value) ? value.jobs : undefined);

/** A line of the event stream: a job's full state, or `"keepalive"`. */
export function readEvent(value: unknown): HelperResult<JobState | "keepalive"> {
  return isRecord(value) && value.keepalive === true ? { ok: "keepalive" } : readJob(value);
}

/** The body of an answer that is not 2xx. A body that is not the contract's is `protocol`. */
export function readFailure(body: unknown): HelperFailure {
  const result = failure(isRecord(body) ? body.error : undefined);
  return result === WRONG ? helperFailure("protocol") : result;
}
