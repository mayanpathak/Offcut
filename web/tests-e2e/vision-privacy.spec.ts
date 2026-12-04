// V6.5 (P287; v6.5implementation D-631, INV-28): the privacy promise with vision on, proven in
// the browser. One long job and one clip on the vision build (dist-vision/) and the same two on
// the flags build (dist-flags/, V6.4's product), the fake API, every request of the page and its
// workers recorded:
//   - the hosts asked are the flags build's;
//   - no request carries a picture: no body of an image type, none that starts with an image's
//     magic bytes, no multipart part of an image type, no PNG anywhere in a body;
//   - no body is larger than the same request's on the flags build; an analytics request is a
//     batch whose size is how many events were waiting, so `/events` is compared event by event:
//     every event's name, fields and words (its enum values) are ones the flags build sends,
//     both runs ending as a hidden tab does (what waits is sent);
//   - the `/shorts` and `/plan` bodies are byte for byte the flags build's for the same input;
//   - the only requests the flags build does not make are same-origin GETs of the face model
//     (`/models/face-v1/`), of the runtime's files (`/ort/`) and of the build's own script files
//     (`/assets/`: the vision worker and what it imports). A clip's own transcription already
//     loads the runtime on the flags build (`whisper-runtime.ts`), so there only the model is new.
// The harness's own request (the dropped file's address, `/e2e-fixture/<a new id each run>`) is
// compared without its id.
// The `media-vision` project, a development machine only.

import { createHash } from "node:crypto";

import { type Browser, expect, type Page, test } from "@playwright/test";

import { genFixture, patient } from "./helpers/fixtures";
import { openClipSignedIn } from "./helpers/long-windows";
import { allFramed, longStarted, postersSettled, storedPath } from "./helpers/vision";

const FLAGS_URL = "http://localhost:4174";
const VISION_URL = "http://localhost:4175";
const LIST_TIMEOUT_MS = patient(900_000);

type Seen = { method: string; origin: string; path: string; type: string; body: Buffer | null };

/** Everything the pages of one context asked for while `run` ran, in order. The build's own origin is written "self". */
async function recorded(browser: Browser, baseURL: string, run: (page: Page) => Promise<void>): Promise<Seen[]> {
  const context = await browser.newContext({ baseURL, acceptDownloads: true });
  const seen: Seen[] = [];
  const own = new URL(baseURL).origin;
  context.on("request", (request) => {
    if (!/^https?:/.test(request.url())) {
      return;
    }
    const url = new URL(request.url());
    seen.push({
      method: request.method(),
      origin: url.origin === own ? "self" : url.origin,
      path: url.pathname,
      type: request.headers()["content-type"] ?? "",
      body: request.postDataBuffer(),
    });
  });
  try {
    const page = await context.newPage();
    await run(page);
    // A tab that is hidden sends the analytics events that wait (`analytics/client.ts`): both
    // builds' runs end so, and what they sent is compared whole.
    await page.evaluate(() => {
      Object.defineProperty(document, "visibilityState", { configurable: true, get: () => "hidden" });
      document.dispatchEvent(new Event("visibilitychange"));
    });
    await page.waitForTimeout(1_500);
  } finally {
    await context.close();
  }
  return seen;
}

/** The long job to its ready list; on the vision build, until every short is framed and its poster drawn with its path. */
const longJob =
  (vision: boolean) =>
  async (page: Page): Promise<void> => {
    await longStarted(page, genFixture("long_12min.mp4"));
    await expect(page.getByTestId("shorts-page")).toHaveAttribute("data-status", "shorts_ready", { timeout: LIST_TIMEOUT_MS });
    if (vision) {
      await allFramed(page);
      await postersSettled(page);
    }
  };

/** One clip with a face, as a Creator's (so the plan is asked for); on the vision build, until its path is stored. */
const oneClip =
  (vision: boolean) =>
  async (page: Page): Promise<void> => {
    await openClipSignedIn(page, genFixture("vision/face_static.mp4"), { plan: "creator" });
    if (vision) {
      await expect.poll(async () => (await storedPath(page)).stored !== null, { timeout: 60_000 }).toBe(true);
    }
    // What a ready clip sends after it is ready (its events) has the time to leave.
    await page.waitForTimeout(3_000);
  };

const MAGIC: [string, number[]][] = [
  ["PNG", [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]],
  ["JPEG", [0xff, 0xd8, 0xff]],
  ["GIF", [0x47, 0x49, 0x46, 0x38]],
  ["BMP", [0x42, 0x4d]],
];

/** Why `body` is, or holds, a picture; `null` when it is not one. */
function pictureIn(type: string, body: Buffer): string | null {
  if (/^image\//i.test(type.trim())) {
    return `content type ${type}`;
  }
  for (const [name, bytes] of MAGIC) {
    if (body.length >= bytes.length && bytes.every((b, i) => body[i] === b)) {
      return `starts as a ${name}`;
    }
  }
  if (body.length >= 12 && body.subarray(0, 4).toString("latin1") === "RIFF" && body.subarray(8, 12).toString("latin1") === "WEBP") {
    return "starts as a WebP";
  }
  if (body.includes(Buffer.from(MAGIC[0]?.[1] ?? []))) {
    return "holds a PNG";
  }
  if (/content-type:\s*image\//i.test(body.toString("latin1"))) {
    return "holds a part of an image type";
  }
  return null;
}

const key = (one: Seen): string => `${one.method} ${one.origin}${one.path}`;
const digest = (body: Buffer): string => createHash("sha256").update(body).digest("hex");
/** A script or style file's address without its build's hash (`/assets/name-hash.js`), so the two builds' own files compare by name. */
const unhashed = (path: string): string => path.replace(/-[A-Za-z0-9_-]{8}(\.[a-z0-9.]+)$/, "$1").replace(/^\/e2e-fixture\/[0-9a-f-]{36}$/, "/e2e-fixture/*");

/**
 * What the analytics events sent are made of: every field of every event with its value's type
 * (`name.field: type`; a field that holds a map or a list, by what is inside), and every word a
 * field holds (`name.field=value`: the events' words are fixed lists, never free text).
 */
function eventsOf(seen: Seen[]): { fields: Set<string>; words: Set<string>; names: Map<string, number> } {
  const [fields, words, names] = [new Set<string>(), new Set<string>(), new Map<string, number>()];
  const walk = (at: string, value: unknown): void => {
    if (Array.isArray(value)) {
      for (const item of value) {
        walk(`${at}[]`, item);
      }
    } else if (value !== null && typeof value === "object") {
      for (const [field, inner] of Object.entries(value)) {
        walk(`${at}.${field}`, inner);
      }
    } else {
      fields.add(`${at}: ${value === null ? "null" : typeof value}`);
      if (typeof value === "string") {
        words.add(`${at}=${value}`);
      }
    }
  };
  for (const one of seen.filter((s) => s.method === "POST" && s.path.endsWith("/events") && s.body !== null)) {
    const batch = JSON.parse((one.body ?? Buffer.alloc(0)).toString("utf8")) as { events: { name: string; props?: Record<string, unknown> }[] };
    for (const event of batch.events) {
      fields.add(event.name);
      walk(event.name, event.props ?? {});
      names.set(event.name, (names.get(event.name) ?? 0) + 1);
    }
  }
  return { fields, words, names };
}

/** The bodies sent to the API path `path`, as digests, sorted. */
const bodiesTo = (seen: Seen[], path: string): string[] =>
  seen
    .filter((one) => one.method === "POST" && one.path.endsWith(path) && one.body !== null)
    .map((one) => digest(one.body ?? Buffer.alloc(0)))
    .sort();

/** `runtimeIsNew`: the flags build does not load the runtime in this run (the long path transcribes in the cloud). */
function compare(name: string, flags: Seen[], vision: Seen[], runtimeIsNew: boolean): void {
  // The recorder sees the workers' requests too: the vision worker's own are there.
  expect(vision.some((one) => one.origin === "self" && one.path.startsWith("/models/face-v1/")), `${name}: the model's GET is recorded`).toBe(true);
  expect(vision.some((one) => one.origin === "self" && one.path.startsWith("/ort/")), `${name}: the runtime's GET is recorded`).toBe(true);
  expect(flags.some((one) => one.path.startsWith("/models/face-v1/")), `${name}: the flags build never asks for the face model`).toBe(false);
  expect(flags.some((one) => one.path.startsWith("/ort/")), `${name}: the flags build loads the runtime only where it transcribes on the device`).toBe(!runtimeIsNew);

  // 1. The hosts.
  const hosts = (seen: Seen[]): string[] => [...new Set(seen.map((one) => one.origin))].sort();
  expect(hosts(vision), `${name}: the hosts`).toEqual(hosts(flags));

  // 2. No picture leaves.
  const pictures = vision.filter((one) => one.body !== null).flatMap((one) => {
    const why = pictureIn(one.type, one.body ?? Buffer.alloc(0));
    return why === null ? [] : [`${key(one)}: ${why}`];
  });
  expect(pictures, `${name}: no request carries a picture`).toEqual([]);

  // 3. No body larger than the same request's on the flags build; the analytics batches, event by event.
  const largest = (seen: Seen[]): Map<string, number> => {
    const out = new Map<string, number>();
    for (const one of seen) {
      if (one.body !== null && !one.path.endsWith("/events")) {
        out.set(key(one), Math.max(out.get(key(one)) ?? 0, one.body.length));
      }
    }
    return out;
  };
  const [was, now] = [largest(flags), largest(vision)];
  const larger = [...now].filter(([k, size]) => size > (was.get(k) ?? -1)).map(([k, size]) => `${k}: ${String(size)} bytes, ${String(was.get(k) ?? "none")} on the flags build`);
  expect(larger, `${name}: no body larger than the flags build's`).toEqual([]);
  const [eventsWas, eventsNow] = [eventsOf(flags), eventsOf(vision)];
  expect([...eventsNow.fields].filter((field) => !eventsWas.fields.has(field)), `${name}: every event's name and fields are the flags build's`).toEqual([]);
  expect([...eventsNow.words].filter((word) => !eventsWas.words.has(word)), `${name}: every event's words are the flags build's`).toEqual([]);

  // 4. The plan's and the Director's bodies, byte for byte.
  expect(bodiesTo(vision, "/plan"), `${name}: the /plan bodies`).toEqual(bodiesTo(flags, "/plan"));
  expect(bodiesTo(vision, "/shorts"), `${name}: the /shorts bodies`).toEqual(bodiesTo(flags, "/shorts"));

  // 5. The only new requests: same-origin GETs of the model, the runtime and the build's own script files.
  const known = new Set(flags.map((one) => `${one.method} ${one.origin}${unhashed(one.path)}`));
  const added = vision.filter((one) => !known.has(`${one.method} ${one.origin}${unhashed(one.path)}`));
  const allowed = (one: Seen): boolean => one.method === "GET" && one.origin === "self" && one.body === null && /^\/(models\/face-v1|ort|assets)\//.test(one.path);
  expect(added.filter((one) => !allowed(one)).map(key), `${name}: the only new requests are the model's, the runtime's and the build's own files`).toEqual([]);

  const posts = (seen: Seen[]): string => {
    const count = new Map<string, number>();
    for (const one of seen.filter((s) => s.body !== null)) {
      count.set(one.path, (count.get(one.path) ?? 0) + 1);
    }
    return [...count].map(([path, n]) => `${path} x ${String(n)}`).join(", ");
  };
  process.stdout.write(
    `      ${name}: events ${[...eventsNow.names].map(([n, c]) => `${n} x ${String(c)} (${String(eventsWas.names.get(n) ?? 0)})`).join(", ")}\n      ${name}: ${String(vision.length)} requests (${String(flags.length)} on the flags build); bodies: ${posts(vision)}; new: ${[...new Set(added.map((one) => unhashed(one.path)))].join(", ")}\n`,
  );
}

test("a long job with vision sends what the flags build sends: no picture, the same /shorts and /plan bodies, and only the model and the runtime are new", async ({ browser }) => {
  test.setTimeout(LIST_TIMEOUT_MS * 2);
  const flags = await recorded(browser, FLAGS_URL, longJob(false));
  const vision = await recorded(browser, VISION_URL, longJob(true));
  // The Director was asked, on both.
  expect(bodiesTo(flags, "/shorts").length).toBeGreaterThan(0);
  expect(bodiesTo(flags, "/transcribe").length).toBeGreaterThan(0);
  compare("the long job", flags, vision, true);
});

test("a clip with vision sends what the flags build sends: no picture, the same /plan body, and only the model and the runtime are new", async ({ browser }) => {
  test.setTimeout(patient(900_000));
  const flags = await recorded(browser, FLAGS_URL, oneClip(false));
  const vision = await recorded(browser, VISION_URL, oneClip(true));
  // The plan was asked for, on both.
  expect(bodiesTo(flags, "/plan").length).toBeGreaterThan(0);
  compare("the clip", flags, vision, false);
});
