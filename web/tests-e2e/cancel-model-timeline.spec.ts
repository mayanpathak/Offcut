// V6.5 P289a (Entry 212): a DIAGNOSTIC copy of cancel.spec.ts's "model cancel"
// case, for CI's runner only, where that case fails about one try in two since
// S1 and never on a development machine. It does what the case does, three
// times, and writes a timeline to the job's log: every request of the page to
// the asset host and to `/events` (with the names of the events in each batch),
// which signal each model request carries, when the analytics flush fires, the
// page's long tasks, the stage's views and the page's errors. It holds no frame
// and no pixel, and no trace is taken (§22.5). It asserts what the case asserts
// up to the resumed download; whether `model_download` came is written, not
// asserted, so the job's result stays the case's own. It is removed by the
// commit that fixes the cause.
import { expect, type Page, test, type TestInfo } from "@playwright/test";

import { messages } from "../src/copy/messages";
import { installFakeApi } from "./helpers/fake-api";
import { type AssetRequest, NO_GPU, dropClip, modelManifest, opfsSize, patient, referenceClip, routeAssets } from "./helpers/fixtures";

const FLUSH_WAIT_MS = 25_000;
const MIB = 1024 * 1024;
const PART_BYTES = 8 * MIB;
const MODEL_DIR = `models/${modelManifest.modelId}`;
const TRIES = 3;

type PageTimeline = { lines: string[] };
declare global {
  interface Window {
    /** Written by the init script below: what the page did, by milliseconds since it started. */
    e2eTimeline?: PageTimeline;
  }
}

function heldName(): { path: string; name: string } {
  const file = modelManifest.files[1];
  if (file === undefined) {
    throw new Error("the manifest has no second file");
  }
  const stored = file.path.slice(file.path.lastIndexOf("/") + 1);
  return { path: file.path, name: stored.replace(/\.[0-9a-f]{16}(\.[^.]+)$/, "$1") };
}

function rangeStart(request: AssetRequest | undefined): number {
  const range = request?.headers.find((header) => header.name === "range")?.value;
  const start = /^bytes=(\d+)-\d+$/.exec(range ?? "")?.[1];
  return start === undefined ? Number.NaN : Number(start);
}

/** The test's side: requests as Playwright sees them, the page's errors, and marks of the case's steps. */
function testTimeline(page: Page): { mark: (what: string) => void; lines: string[] } {
  const startedAt = Date.now();
  const lines: string[] = [];
  const mark = (what: string): void => {
    lines.push(`${String(Date.now() - startedAt).padStart(6)} ms  ${what}`);
  };
  const tail = (url: string): string => url.slice(url.lastIndexOf("/") + 1).slice(0, 48);
  const range = (headers: Record<string, string>): string => headers.range ?? "-";
  const watched = (url: string): boolean => url.includes("/events") || modelManifest.files.some((file) => url.endsWith(file.path));
  page.on("request", (request) => {
    if (!watched(request.url())) {
      return;
    }
    if (request.url().includes("/events")) {
      const body: unknown = request.postDataJSON();
      const events = typeof body === "object" && body !== null && "events" in body && Array.isArray(body.events) ? (body.events as { name?: string }[]) : [];
      mark(`events POST out: ${events.map((event) => event.name ?? "?").join(",")}`);
    } else {
      mark(`model request ${tail(request.url())} ${range(request.headers())}`);
    }
  });
  page.on("requestfailed", (request) => {
    if (watched(request.url())) {
      mark(`request FAILED ${tail(request.url())} ${range(request.headers())} ${request.failure()?.errorText ?? ""}`);
    }
  });
  page.on("requestfinished", (request) => {
    if (request.url().includes("/events")) {
      mark("events POST finished");
    }
  });
  page.on("pageerror", (error) => {
    mark(`pageerror: ${error.message.slice(0, 200)}`);
  });
  page.on("console", (message) => {
    if (message.type() === "error" || message.type() === "warning") {
      mark(`console.${message.type()}: ${message.text().slice(0, 200)}`);
    }
  });
  return { mark, lines };
}

/** The page's side: each fetch with its signal's number, the flush timer, long tasks and the stage's views. */
async function pageTimeline(page: Page): Promise<void> {
  await page.addInitScript(() => {
    const timeline: PageTimeline = { lines: [] };
    window.e2eTimeline = timeline;
    const note = (what: string): void => {
      timeline.lines.push(`${String(Math.round(performance.now())).padStart(6)} ms  ${what}`);
    };
    const realInterval = window.setInterval.bind(window);
    window.setInterval = ((handler: TimerHandler, ms?: number, ...rest: unknown[]) => {
      if (ms === 10_000 && typeof handler === "function") {
        note("flush interval set");
        return realInterval(() => {
          note("flush tick");
          (handler as () => void)();
        }, ms);
      }
      return realInterval(handler, ms, ...rest);
    }) as typeof window.setInterval;
    const signals = new WeakMap<AbortSignal, number>();
    let nextSignal = 1;
    const realFetch = window.fetch.bind(window);
    window.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
      const kind = url.includes("/events") ? "events" : url.includes(".onnx") || url.includes("/models/") || url.includes(".json") ? "asset" : "";
      if (kind === "") {
        return realFetch(input, init);
      }
      const signal = init?.signal ?? undefined;
      let id = 0;
      if (signal !== undefined && signal !== null) {
        id = signals.get(signal) ?? nextSignal++;
        signals.set(signal, id);
      }
      const headers = (init?.headers ?? {}) as Record<string, string>;
      const what = `${kind} ${url.slice(url.lastIndexOf("/") + 1).slice(0, 40)} ${headers.Range ?? ""} signal#${String(id)}${signal?.aborted === true ? " (ALREADY ABORTED)" : ""}`;
      note(`fetch start ${what}`);
      signal?.addEventListener("abort", () => note(`signal#${String(id)} aborted (${what})`), { once: true });
      try {
        const response = await realFetch(input, init);
        note(`fetch ${String(response.status)} ${what}`);
        return response;
      } catch (error) {
        note(`fetch REJECTED ${error instanceof Error ? error.name : "?"} ${what}`);
        throw error;
      }
    });
    try {
      new PerformanceObserver((list) => {
        for (const entry of list.getEntries()) {
          if (entry.duration >= 200) {
            note(`long task ${String(Math.round(entry.duration))} ms from ${String(Math.round(entry.startTime))}`);
          }
        }
      }).observe({ type: "longtask", buffered: true });
    } catch {
      note("no long-task observer");
    }
    const seen = new Map<string, boolean>();
    new MutationObserver(() => {
      for (const id of ["model-download", "clip-cancelled", "processing", "drop-zone", "clip-failed"]) {
        const now = document.querySelector(`[data-testid="${id}"]`) !== null;
        if ((seen.get(id) ?? false) !== now) {
          seen.set(id, now);
          note(`view ${id} ${now ? "shown" : "gone"}`);
        }
      }
    }).observe(document, { childList: true, subtree: true });
  });
}

async function report(page: Page, info: TestInfo, n: number, side: string[], outcome: string): Promise<void> {
  const inPage = await page.evaluate(() => window.e2eTimeline?.lines ?? []).catch(() => ["(the page's timeline could not be read)"]);
  const text = [`model-cancel timeline, try ${String(n)}: ${outcome}`, "-- the test's side", ...side, "-- the page's side", ...inPage].join("\n");
  info.annotations.push({ type: "model_download", description: outcome });
  process.stdout.write(`${text.replace(/^/gm, "      ")}\n`);
}

for (let n = 1; n <= TRIES; n++) {
  test(`diagnosis ${String(n)}: the model cancel's timeline, then "Process again"`, { tag: NO_GPU }, async ({ page }, info) => {
    const { mark, lines } = testTimeline(page);
    await pageTimeline(page);
    const held = heldName();
    const api = await installFakeApi(page);
    const assets = await routeAssets(page, { holdAfterBytes: 20 * MIB });
    await page.goto("/app");
    await expect(page.getByTestId("drop-zone")).toBeVisible({ timeout: 30_000 });
    let outcome = "not reached";
    try {
      await dropClip(page, referenceClip());
      mark("dropped");
      await expect.poll(() => assets.modelRequests().some((request) => request.answer === "held"), { timeout: patient(120_000) }).toBe(true);
      mark("held request seen");
      await page.getByTestId("model-download").getByTestId("cancel-job").click();
      mark("cancel clicked");
      await expect(page.getByTestId("clip-cancelled")).toBeVisible({ timeout: 30_000 });
      mark("cancelled card");
      expect(await opfsSize(page, `${MODEL_DIR}/${held.name}.part`)).toBe(3 * PART_BYTES);
      await expect.poll(() => api.eventsOf("job_cancelled").length, { timeout: FLUSH_WAIT_MS }).toBe(1);
      mark("job_cancelled received");

      const resumed = await routeAssets(page);
      mark("assets routed again");
      await page.getByRole("button", { name: messages.cancel.processAgain, exact: true }).click();
      mark("Process again clicked");
      await expect.poll(() => resumed.modelRequests().length, { timeout: 60_000 }).toBeGreaterThan(0);
      expect(resumed.modelRequests()[0]?.path).toBe(held.path);
      expect(rangeStart(resumed.modelRequests()[0])).toBe(3 * PART_BYTES);
      await expect(page.getByTestId("model-download")).toHaveCount(0, { timeout: patient(240_000) });
      mark("panel gone after the resumed download");
      const deadline = Date.now() + FLUSH_WAIT_MS;
      while (Date.now() < deadline && api.eventsOf("model_download").length === 0) {
        await page.waitForTimeout(500);
      }
      outcome = api.eventsOf("model_download").length === 0 ? "MISSING after 25 s" : `came: ${JSON.stringify(api.eventsOf("model_download"))}`;
      mark(`model_download ${outcome}`);
    } finally {
      await report(page, info, n, lines, outcome);
    }
  });
}
