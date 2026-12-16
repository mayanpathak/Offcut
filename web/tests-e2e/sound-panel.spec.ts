// V6.7 (P354; v6.7implementation §12, D-753, D-758, D-761, D-762, D-764;
// Milestone M9): the Music and Sound effects rows and your own file, in the
// browser. Project `media-sound`, on dist-sound (the flags of the look build,
// and `music`), real workers, the fake API. D1 only (CI runs no media-sound).
//
// 1. The two switches and a track change, each one undo step (the stored
//    sound back as it was), the track's line and its row's state.
// 2. Your own file, imported through "Your own music file…" (the file input),
//    listed "Your track 1 (m:ss)", exported: stereo, the verifier's checks
//    (check 8 read against the same clip with no sound, as
//    `sound-export.spec.ts` does), and the summary "Your music added". Every
//    request made from the import to the export's end is recorded, with its
//    headers and body: none carries the file's name or any of its bytes
//    (D-762, PS §17).
// 3. The switches remembered across a page load (`soundDefault`), and a clip
//    read as `Music` (the fixture with a steady chord 20 dB under its voice,
//    made here by ffmpeg: derived, not recorded) starts with its music off
//    and its row says so.
//
// The own file is `SOUND_OWN_FILE` when set (D1: the kit's mp3, B5-Q3), or a
// stereo tone made here by ffmpeg.

import { execFileSync } from "node:child_process";
import { copyFileSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

import { type BrowserContext, expect, type Page, test } from "@playwright/test";

import { messages } from "../src/copy/messages";
import { soundCopy, soundTrackCopy } from "../src/copy/sound";
import { DB_NAME } from "../src/persistence/schema";
import { exportTo, keptSpans, outDurationMs, referenceOf, timeMapOf } from "./helpers/cuts";
import { installFakeApi, mintEntitlementToken, seedEntitlement } from "./helpers/fake-api";
import { dropClip, ensureModelCached, expectTestBuild, genFixture, patient, referenceClip, routeAssets, verifyMp4, watchExport } from "./helpers/fixtures";
import { streams } from "./helpers/vision";

const CHECKS = 11;
const SYNC_CHECK = 8;
/** The own file's name as the page is handed it: searched for in every request. */
const OWN_NAME = "offcut-privacy-check-own-song.mp3";
/** Windows of the file's bytes searched for in every request body. */
const BYTE_WINDOWS = 8;
const WINDOW = 32;
const BED_CLIP = genFixture("speech/speech_60s_portrait.mp4");
/** The chord's amplitude per note: about 20 dB under the fixture's speech (as `sound-plan.spec.ts`). */
const CHORD_AMP = 0.0058;

type SoundNow = {
  stored: { effects: boolean; music: boolean; track?: { kind: string; id: string } } | undefined;
  played: { effects: boolean; music: boolean; track?: { kind: string; id: string } } | undefined;
  bed: string;
};

type Recorded = { method: string; url: string; headers: string; body: Buffer | null };

function soundNow(page: Page): Promise<SoundNow> {
  return page.evaluate(async () => {
    const hooks = (window as unknown as { __offcutDev?: { soundNow(): Promise<unknown> } }).__offcutDev;
    if (hooks === undefined) {
      throw new Error("no development hooks");
    }
    return (await hooks.soundNow()) as SoundNow;
  });
}

function setSound(page: Page, sound: unknown): Promise<void> {
  return page.evaluate(async (s) => {
    await (window as unknown as { __offcutDev?: { setSound(sound: unknown): Promise<void> } }).__offcutDev?.setSound(s);
  }, sound);
}

/** A `meta` row's value (the remembered switches are `soundDefault`). */
function meta(page: Page, key: string): Promise<unknown> {
  return page.evaluate(
    ({ name, key }) =>
      new Promise<unknown>((resolve) => {
        const open = indexedDB.open(name);
        open.onsuccess = () => {
          const read = open.result.transaction("meta").objectStore("meta").get(key);
          read.onsuccess = () => {
            open.result.close();
            resolve((read.result as { value?: unknown } | undefined)?.value);
          };
          read.onerror = () => {
            open.result.close();
            resolve(undefined);
          };
        };
        open.onerror = () => resolve(undefined);
      }),
    { name: DB_NAME, key },
  );
}

/** The render cache's summaries (the cache keeps one export, D-40). */
function cachedSummaries(page: Page): Promise<unknown[]> {
  return page.evaluate(
    (name) =>
      new Promise<unknown[]>((resolve) => {
        const open = indexedDB.open(name);
        open.onsuccess = () => {
          const read = open.result.transaction("renderCache").objectStore("renderCache").getAll();
          read.onsuccess = () => {
            open.result.close();
            resolve((read.result as { value: { summary: unknown } }[]).map((row) => row.value.summary));
          };
          read.onerror = () => {
            open.result.close();
            resolve([]);
          };
        };
        open.onerror = () => resolve([]);
      }),
    DB_NAME,
  );
}

/** Check 8's readings (as `sound-export.spec.ts`). */
function syncOf(output: string): { offsets: number[]; flashes: string | undefined } {
  const offsets = [...output.matchAll(/^INFO 8: window at [0-9.]+ s: audio offset (-?[0-9.]+) ms/gm)].map((m) => Number(m[1]));
  return { offsets, flashes: /^INFO 8: (\d+ flashes compared, largest offset -?\d+ frames)/m.exec(output)?.[1] };
}

const musicSwitch = (page: Page) => page.getByTestId("sound-music");
const effectsSwitch = (page: Page) => page.getByTestId("sound-effects");

/** The rows, on the Style tab. */
async function openRows(page: Page): Promise<void> {
  await page.getByRole("tab", { name: messages.panel.style }).click();
  await expect(page.getByTestId("sound-rows")).toBeVisible();
}

/** The live swap settled: no "Getting the music…" on the row. */
async function settled(page: Page): Promise<void> {
  await expect(page.getByTestId("sound-state").filter({ hasText: soundCopy.states.getting })).toHaveCount(0, { timeout: 60_000 });
}

test.describe("the Music and Sound effects rows, and your own file (V6.7 P354)", () => {
  test.describe.configure({ mode: "serial" });

  let context: BrowserContext;
  let page: Page;
  let scratch: string;
  let ownFile: string;
  const requests: Recorded[] = [];

  async function newPage(): Promise<Page> {
    const opened = await context.newPage();
    await opened.setViewportSize({ width: 1280, height: 800 });
    await installFakeApi(opened);
    await routeAssets(opened);
    await watchExport(opened);
    return opened;
  }

  async function openClip(on: Page, file: string): Promise<void> {
    await on.goto("/app");
    await expect(on.getByTestId("drop-zone")).toBeVisible({ timeout: 30_000 });
    await expectTestBuild(on);
    await dropClip(on, file);
    await expect(on.getByTestId("preview-canvas")).toBeVisible({ timeout: patient(240_000) });
    await expect(on.getByRole("button", { name: messages.preview.play, exact: true })).toBeEnabled({ timeout: 30_000 });
  }

  test.beforeAll(async ({ browser }, testInfo) => {
    scratch = mkdtempSync(path.join(tmpdir(), "offcut-sound-panel-"));
    ownFile = path.join(scratch, OWN_NAME);
    const given = process.env.SOUND_OWN_FILE;
    if (given !== undefined && given !== "") {
      copyFileSync(given, ownFile);
    } else {
      execFileSync("ffmpeg", [
        "-nostdin", "-v", "error", "-y",
        "-f", "lavfi", "-i", "sine=f=220:d=75:sample_rate=48000",
        "-f", "lavfi", "-i", "sine=f=330:d=75:sample_rate=48000",
        "-filter_complex", "[0:a][1:a]join=inputs=2:channel_layout=stereo,volume=0.3[a]",
        "-map", "[a]", "-c:a", "libmp3lame", "-b:a", "192k", ownFile,
      ]);
    }
    const { baseURL } = testInfo.project.use;
    context = await browser.newContext({ acceptDownloads: true, ...(baseURL === undefined ? {} : { baseURL }) });
    await ensureModelCached(context);
    context.on("request", (request) => {
      requests.push({
        method: request.method(),
        url: request.url(),
        headers: JSON.stringify(request.headers()),
        body: request.postDataBuffer(),
      });
    });
    page = await newPage();
    await openClip(page, referenceClip());
    await seedEntitlement(page, mintEntitlementToken());
    await openRows(page);
  });

  test.afterAll(async () => {
    await context.close();
    rmSync(scratch, { recursive: true, force: true });
  });

  test("the two switches and a track change, each one undo step", async () => {
    await settled(page);
    const start = (await soundNow(page)).stored;
    // A new clip starts with both on and no track: its suggestion's first plays (F-1, F-2).
    expect(start).toEqual({ effects: true, music: true });
    await expect(musicSwitch(page)).toHaveAttribute("aria-checked", "true");
    await expect(effectsSwitch(page)).toHaveAttribute("aria-checked", "true");
    const played = (await soundNow(page)).played?.track?.id ?? "";
    const label = soundTrackCopy(played)?.label ?? "";
    expect(label).not.toBe("");
    await expect(page.getByTestId("sound-track")).toHaveText(soundCopy.panel.suggested(label));

    // Music off: the line goes, the switch is remembered; one undo brings it back as it was.
    await musicSwitch(page).click();
    await expect(musicSwitch(page)).toHaveAttribute("aria-checked", "false");
    await expect(page.getByTestId("sound-track")).toHaveCount(0);
    await expect.poll(async () => (await soundNow(page)).stored).toEqual({ effects: true, music: false });
    await expect.poll(() => meta(page, "soundDefault")).toEqual({ effects: true, music: false });
    await page.keyboard.press("Control+z");
    await expect(musicSwitch(page)).toHaveAttribute("aria-checked", "true");
    await expect.poll(async () => (await soundNow(page)).stored).toEqual(start);
    await settled(page);

    // Sound effects off, then one undo.
    await effectsSwitch(page).click();
    await expect(effectsSwitch(page)).toHaveAttribute("aria-checked", "false");
    await expect.poll(async () => (await soundNow(page)).stored).toEqual({ effects: false, music: true });
    await page.keyboard.press("Control+z");
    await expect(effectsSwitch(page)).toHaveAttribute("aria-checked", "true");
    await expect.poll(async () => (await soundNow(page)).stored).toEqual(start);
    await settled(page);

    // A track from the list: "Getting the music…" until it plays; one undo gives the suggestion back.
    const other = played === "calm-lofi" ? "calm-acoustic" : "calm-lofi";
    await page.getByTestId("sound-change").click();
    await expect(page.getByTestId("sound-list")).toBeVisible();
    // QT11: **Change** says its list is open; Escape closes it and the focus is back on **Change**.
    await expect(page.getByTestId("sound-change")).toHaveAttribute("aria-expanded", "true");
    await page.keyboard.press("Escape");
    await expect(page.getByTestId("sound-list")).toHaveCount(0);
    await expect(page.getByTestId("sound-change")).toHaveAttribute("aria-expanded", "false");
    await expect(page.getByTestId("sound-change")).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(page.getByTestId("sound-list")).toBeVisible();
    await page.getByTestId(`sound-track-${other}`).click();
    // QT11: a track picked: the focus goes back to **Change**, not to the page.
    await expect(page.getByTestId("sound-change")).toBeFocused();
    await expect.poll(async () => (await soundNow(page)).stored).toEqual({ effects: true, music: true, track: { kind: "library", id: other } });
    await expect(page.getByTestId("sound-track")).toContainText(soundTrackCopy(other)?.label ?? "-");
    await settled(page);
    await page.keyboard.press("Control+z");
    await expect.poll(async () => (await soundNow(page)).stored).toEqual(start);
    await expect(page.getByTestId("sound-track")).toHaveText(soundCopy.panel.suggested(label));
    await settled(page);
  });

  test("your own file: imported, listed, exported with its summary; no request carries its name or its bytes", async () => {
    const off = path.join(scratch, "off.mp4");
    await setSound(page, { effects: false, music: false });
    await exportTo(page, off);
    await setSound(page, { effects: true, music: true });
    await settled(page);

    const from = requests.length;
    await page.getByTestId("sound-change").click();
    await page.getByTestId("sound-own-file").setInputFiles(ownFile);
    await expect(page.getByTestId("sound-track")).toHaveText(/^Your track 1 \(\d+:\d{2}\)$/, { timeout: 60_000 });
    await expect.poll(async () => (await soundNow(page)).stored?.track?.kind).toBe("own");
    await expect(page.getByTestId("sound-own-note")).toHaveCount(0);
    await settled(page);
    await expect(page.getByTestId("sound-state")).toHaveCount(0);
    const ownId = (await soundNow(page)).stored?.track?.id ?? "";
    expect(ownId).toMatch(/^[0-9a-f]{16}$/);
    // Listed under "Your own music file…" and its promise, chosen.
    await page.getByTestId("sound-change").click();
    await expect(page.getByText(soundCopy.own.staysHere)).toBeVisible();
    await expect(page.getByTestId(`sound-own-track-${ownId}`)).toHaveAttribute("aria-pressed", "true");
    await page.getByTestId("sound-change").click();

    const withOwn = path.join(scratch, "own.mp4");
    await exportTo(page, withOwn);
    await expect(page.getByTestId("export-outcome")).toContainText(soundCopy.summary.ownMusicAdded);
    expect(await cachedSummaries(page)).toEqual([expect.objectContaining({ music_label: `own:${ownId}` })]);

    // Privacy (D-762, PS §17): nothing of the file left the computer.
    const bytes = readFileSync(ownFile);
    const windows = Array.from({ length: BYTE_WINDOWS }, (_, i) => bytes.subarray(Math.floor(((i + 1) * bytes.length) / (BYTE_WINDOWS + 2)), Math.floor(((i + 1) * bytes.length) / (BYTE_WINDOWS + 2)) + WINDOW));
    const during = requests.slice(from);
    expect(during.length).toBeGreaterThan(0);
    let sent = 0;
    for (const request of during) {
      expect(request.url, request.url).not.toContain("privacy-check");
      expect(request.headers, request.url).not.toContain("privacy-check");
      if (request.body !== null) {
        sent += request.body.length;
        expect(request.body.includes(OWN_NAME), request.url).toBe(false);
        for (const piece of windows) {
          expect(request.body.includes(piece), request.url).toBe(false);
        }
      }
    }
    expect(sent, "every request body together is smaller than the file").toBeLessThan(bytes.length);
    test.info().annotations.push({ type: "requests during the import and the export", description: `${String(during.length)} requests, ${String(sent)} bytes of bodies (the file: ${String(bytes.length)} bytes)` });

    // The export: stereo, the verifier's checks, check 8 as with no sound.
    const map = await timeMapOf(page);
    const reference = path.join(scratch, "reference.mp4");
    referenceOf(referenceClip(), keptSpans(map), reference);
    const verdict = verifyMp4(withOwn, "creator", outDurationMs(map), reference);
    const verdictOff = verifyMp4(off, "creator", outDurationMs(map), reference);
    for (let check = 1; check <= CHECKS; check += 1) {
      if (check !== SYNC_CHECK) {
        expect(verdict.output, verdict.output).toContain(`PASS ${String(check)}`);
      }
    }
    const sync = syncOf(verdict.output);
    const syncOff = syncOf(verdictOff.output);
    expect(sync.flashes).toBe(syncOff.flashes);
    expect(sync.offsets).toHaveLength(syncOff.offsets.length);
    sync.offsets.forEach((offset, i) => {
      expect(Math.abs(offset - (syncOff.offsets[i] ?? Number.NaN)), verdict.output).toBeLessThanOrEqual(2);
    });
    expect(streams(withOwn).video, "the same frames").toBe(streams(off).video);
    expect(streams(withOwn).audio).not.toBe(streams(off).audio);
  });

  test("the switches are remembered across a page load; a source with music starts with it off and says so", async () => {
    // Music on, sound effects off, by the switches: both remembered.
    await expect(musicSwitch(page)).toHaveAttribute("aria-checked", "true");
    await musicSwitch(page).click();
    await musicSwitch(page).click();
    await effectsSwitch(page).click();
    await expect(effectsSwitch(page)).toHaveAttribute("aria-checked", "false");
    await expect.poll(() => meta(page, "soundDefault")).toEqual({ effects: false, music: true });
    await page.close();

    const bedded = path.join(scratch, "speech_60s_bed.mp4");
    const note = (hz: number): string => `sin(2*PI*${String(hz)}*t)`;
    execFileSync("ffmpeg", [
      "-nostdin", "-v", "error", "-y", "-i", BED_CLIP,
      "-f", "lavfi", "-i", `aevalsrc=${String(CHORD_AMP)}*(${note(220)}+${note(277.18)}+${note(329.63)}):s=48000:d=60`,
      "-filter_complex", "[0:a][1:a]amix=inputs=2:normalize=0[a]",
      "-map", "0:v", "-map", "[a]", "-c:v", "copy", "-c:a", "aac", "-b:a", "192k", bedded,
    ]);
    page = await newPage();
    await page.goto("/app");
    expect(await meta(page, "soundDefault")).toEqual({ effects: false, music: true });
    await openClip(page, bedded);
    const now = await soundNow(page);
    expect(now.bed).toBe("music");
    // The remembered sound effects (off); the music off, as the source has its own (D-764, F-6).
    expect(now.stored).toEqual({ effects: false, music: false });
    await openRows(page);
    await expect(musicSwitch(page)).toHaveAttribute("aria-checked", "false");
    await expect(effectsSwitch(page)).toHaveAttribute("aria-checked", "false");
    await expect(page.getByTestId("sound-state")).toHaveText(soundCopy.states.hasMusic);
  });
});
