// V6.7 (P345; v6.7implementation D-754, D-758, D-759, D-760, D-772; Milestone
// M5): a short with music and sounds, in the browser. Project `media-sound`,
// on dist-sound (the flags of the look build, and `music`), real workers, the
// fake API. One clip (the reference clip), its sound set through the
// development hook `setSound` with an explicit `TrackRef::Library`:
//
// 1. The preview opens on the voice (one channel) and, once the mix is made,
//    plays it (two channels).
// 2. The export is stereo and passes the verifier: every check but 8, check 7
//    on the stereo stream's loudness. Check 8 (sync and flashes against the
//    source) is read against the same clip's export with no sound: this
//    build cuts and draws the finished look, so the source is not the
//    reference, and the sound must change none of its numbers (P344b).
//    The stored summary names the track and the sounds.
// 3. With both switches off, the export's audio packets are those of the
//    clip with no sound stored: the mono path.
// 4. Every request is recorded: the only new ones are query-free GETs of
//    `sound/lib-v1/<file>`, after processing.

import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

import { type BrowserContext, expect, type Page, test } from "@playwright/test";

import { messages } from "../src/copy/messages";
import { soundCopy } from "../src/copy/sound";
import { DB_NAME } from "../src/persistence/schema";
import { exportTo, keptSpans, outDurationMs, referenceOf, timeMapOf } from "./helpers/cuts";
import { installFakeApi, mintEntitlementToken, seedEntitlement } from "./helpers/fake-api";
import { assetBaseUrl, dropClip, ensureModelCached, patient, referenceClip, routeAssets, soundLibraryFiles, verifyMp4, watchExport } from "./helpers/fixtures";
import { streams } from "./helpers/vision";

const TRACK = "calm-lofi";
const CHECKS = 11;
const SYNC_CHECK = 8;

/** The development hook this spec calls (`ui/dev-hooks.ts`). */
type SoundHooks = { setSound(sound: unknown): Promise<void> };

type Recorded = { at: number; method: string; url: string };

/** The channels of each buffer the preview started, in order (the page's own Web Audio, read where it starts). */
async function startedChannels(page: Page): Promise<number[]> {
  return page.evaluate(() => window.e2eStartedChannels ?? []);
}

/** The render cache's one row's summary: the cache keeps one export (D-40). */
function cachedSummary(page: Page): Promise<unknown> {
  return page.evaluate(
    (name) =>
      new Promise<unknown>((resolve) => {
        const open = indexedDB.open(name);
        open.onsuccess = () => {
          const db = open.result;
          const read = db.transaction("renderCache").objectStore("renderCache").getAll();
          read.onsuccess = () => {
            db.close();
            const rows = read.result as { value: { summary: unknown } }[];
            resolve(rows.map((row) => row.value.summary));
          };
          read.onerror = () => {
            db.close();
            resolve(undefined);
          };
        };
        open.onerror = () => resolve(undefined);
      }),
    DB_NAME,
  );
}

/** Check 8's readings: each window's audio offset in ms, and the flashes' largest offset in frames. */
function syncOf(output: string): { offsets: number[]; flashes: string | undefined } {
  const offsets = [...output.matchAll(/^INFO 8: window at [0-9.]+ s: audio offset (-?[0-9.]+) ms/gm)].map((m) => Number(m[1]));
  return { offsets, flashes: /^INFO 8: (\d+ flashes compared, largest offset -?\d+ frames)/m.exec(output)?.[1] };
}

test.describe("a short with music and sounds (V6.7 P345)", () => {
  test.describe.configure({ mode: "serial" });

  let context: BrowserContext;
  let page: Page;
  let scratch: string;
  const requests: Recorded[] = [];
  let processedAt = 0;

  const setSound = (sound: unknown): Promise<void> =>
    page.evaluate(async (s) => {
      await (window as unknown as { __offcutDev?: SoundHooks }).__offcutDev?.setSound(s);
    }, sound);

  test.beforeAll(async ({ browser }, testInfo) => {
    scratch = mkdtempSync(path.join(tmpdir(), "offcut-sound-"));
    const { baseURL } = testInfo.project.use;
    context = await browser.newContext({ acceptDownloads: true, ...(baseURL === undefined ? {} : { baseURL }) });
    await ensureModelCached(context);
    const started = Date.now();
    context.on("request", (request) => requests.push({ at: Date.now() - started, method: request.method(), url: request.url() }));
    await context.addInitScript(() => {
      window.e2eStartedChannels = [];
      const proto = AudioBufferSourceNode.prototype;
      const start = Reflect.get(proto, "start") as (this: AudioBufferSourceNode, ...args: unknown[]) => void;
      Reflect.set(proto, "start", function (this: AudioBufferSourceNode, ...args: unknown[]) {
        window.e2eStartedChannels?.push(this.buffer?.numberOfChannels ?? 0);
        start.apply(this, args);
      });
    });
    page = await context.newPage();
    await installFakeApi(page);
    await routeAssets(page);
    await watchExport(page);
    await page.goto("/app");
    await expect(page.getByTestId("drop-zone")).toBeVisible({ timeout: 30_000 });
    await dropClip(page, referenceClip());
    await expect(page.getByTestId("preview-canvas")).toBeVisible({ timeout: patient(240_000) });
    processedAt = requests.length;
    await seedEntitlement(page, mintEntitlementToken());
  });

  test.afterAll(async () => {
    await context.close();
    rmSync(scratch, { recursive: true, force: true });
  });

  test("the preview opens on the voice, then plays the mix", async () => {
    const play = page.getByRole("button", { name: messages.preview.play, exact: true });
    const pause = page.getByRole("button", { name: messages.preview.pause, exact: true });
    // V6.7 (P349b, F-2): a new clip now starts with both switches on and its suggestion;
    // the mono path below is the clip with both off (the identity path, D-757).
    await setSound({ effects: false, music: false });
    await play.click();
    await pause.click();
    expect(await startedChannels(page)).toEqual([1]);
    // The mono path: the clip with no sound stored, exported before any is set.
    await exportTo(page, path.join(scratch, "mono.mp4"));
    await setSound({ effects: true, music: true, track: { kind: "library", id: TRACK } });
    // The mix is swapped in when ready; a play after it starts the two channels.
    await expect
      .poll(
        async () => {
          await play.click();
          await pause.click();
          return (await startedChannels(page)).at(-1);
        },
        { timeout: 60_000, intervals: [1_000] },
      )
      .toBe(2);
  });

  test("the export is stereo, passes the verifier, and its summary names the music; with both switches off it is the mono path", async () => {
    const withSound = path.join(scratch, "sound.mp4");
    const exportFrom = requests.length;
    const stages: string[] = [];
    const stage = page.getByTestId("export-stage");
    const watching = setInterval(() => {
      void stage
        .textContent({ timeout: 200 })
        .then((text) => {
          if (text !== null && stages.at(-1) !== text) {
            stages.push(text);
          }
        })
        .catch(() => undefined);
    }, 50);
    await exportTo(page, withSound);
    clearInterval(watching);
    expect(stages).toContain(soundCopy.export.gettingMusic);
    const summaries = await cachedSummary(page);
    expect(summaries).toEqual([expect.objectContaining({ music_label: TRACK, effects_count: expect.any(Number) })]);
    // The export asked the asset host nothing: the track and the pack were fetched for the preview, and kept.
    expect(requests.slice(exportFrom).filter((r) => r.url.startsWith(assetBaseUrl()))).toEqual([]);

    // The same clip with no sound stored, then with both switches off.
    await setSound({ effects: false, music: false });
    const off = path.join(scratch, "off.mp4");
    await exportTo(page, off);
    const summariesOff = await cachedSummary(page);
    expect(summariesOff).toEqual([expect.not.objectContaining({ music_label: expect.anything() })]);

    // This build cuts: checks 3, 5 and 8 against the map and its kept spans, as cuts_applied.spec.ts does.
    const map = await timeMapOf(page);
    const reference = path.join(scratch, "reference.mp4");
    referenceOf(referenceClip(), keptSpans(map), reference);
    const verdict = verifyMp4(withSound, "creator", outDurationMs(map), reference);
    const verdictOff = verifyMp4(off, "creator", outDurationMs(map), reference);
    for (let check = 1; check <= CHECKS; check += 1) {
      if (check !== SYNC_CHECK) {
        expect(verdict.output, verdict.output).toContain(`PASS ${String(check)}`);
      }
    }
    // Check 8 reads the same with the sound as without it: the sound moves no word and no frame.
    const sync = syncOf(verdict.output);
    const syncOff = syncOf(verdictOff.output);
    expect(sync.flashes).toBe(syncOff.flashes);
    expect(sync.offsets).toHaveLength(syncOff.offsets.length);
    sync.offsets.forEach((offset, i) => {
      expect(Math.abs(offset - (syncOff.offsets[i] ?? Number.NaN)), verdict.output).toBeLessThanOrEqual(2);
    });
    const on = streams(withSound);
    const plain = streams(off);
    const mono = streams(path.join(scratch, "mono.mp4"));
    expect(on.video, "the same frames, the same size").toBe(plain.video);
    expect(on.audio).not.toBe(plain.audio);
    expect(plain.audio, "both switches off: the mono path's audio packets").toBe(mono.audio);
  });

  test("the requests: the only new ones are query-free GETs of sound/lib-v1/, after processing", () => {
    const sound = requests.filter((r) => r.url.includes("/sound/"));
    const files = new Set(soundLibraryFiles.map((file) => `${assetBaseUrl()}/${file.path}`));
    expect(sound.length).toBeGreaterThan(0);
    for (const request of sound) {
      expect(request.method).toBe("GET");
      expect(request.url).not.toContain("?");
      expect(files.has(request.url), request.url).toBe(true);
      expect(requests.indexOf(request)).toBeGreaterThanOrEqual(processedAt);
    }
    // Nothing else left the computer: the asset host's other files are the model's, and the rest is this origin.
    const elsewhere = requests.filter((r) => !r.url.startsWith(assetBaseUrl()) && !new URL(r.url).hostname.startsWith("localhost") && !r.url.startsWith("data:") && !r.url.startsWith("blob:"));
    expect(elsewhere).toEqual([]);
    test.info().annotations.push({ type: "sound requests", description: sound.map((r) => `${String(r.at)} ms ${r.url}`).join("\n") });
  });
});

declare global {
  interface Window {
    e2eStartedChannels?: number[];
  }
}
