// V6.7 (P333; v6.7implementation §15.2 (2), §15.3, DC-35; Milestone M1): with
// `music` on and nothing of it used, nothing changes. Project `media-sound`, a
// development machine and CI alike: the flag-off build of this code
// (dist-look/) and the flag-on build (dist-sound/), both from one commit, real
// workers, the fake API.
//
// A clip's records live in the origin's IndexedDB and OPFS, so a clip is
// "moved" from one build to the other by serving the two builds in turn on
// one origin (`serveBuild`, port 4179): the browser context and its storage
// stay, only the code changes. The one clip the page opens from its records
// alone is an opened short (a dropped clip is always made anew), so the clip
// is the first short of `long_12min.mp4` (the fake Director).
//
// Case 1. Made, opened and exported on dist-look; then opened on dist-sound
// with `Sound::none()` (its edit holds no `sound`) and exported again, its
// render cache emptied first so the file is rendered, not read back. The same
// audio packets, the same frame count and size, video PSNR of at least 40 dB
// (`look-identity.spec.ts`' measure: the H.264 encoder is not byte-stable
// even within one build), the same display list at every time read, the same
// cache key; and the short's records on dist-sound are byte for byte what
// dist-look wrote: no `sound`, no `PlanRecord.music`, no `soundBed`, no
// `speechSignals`.
//
// Case 2. V6.6b's stored records (`fixtures/stored/v66b/`, P331b) open on
// dist-sound: the short's record and edit put in place under this run's ids
// open after a reload, draw, and are left as they were.

import { type ChildProcess, spawn } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

import { expect, type Page, test } from "@playwright/test";

import { messages } from "../src/copy/messages";
import { DB_NAME } from "../src/persistence/schema";
import { genFixture, patient } from "./helpers/fixtures";
import { readySnapshots } from "./helpers/shorts";
import { allFramed, longStarted, minPsnr, postersSettled, shortRows, streams } from "./helpers/vision";

const LONG = genFixture("long_12min.mp4");
const SWAP_PORT = 4179;
const SWAP = `http://localhost:${String(SWAP_PORT)}`;
const WEB = path.join(import.meta.dirname, "..");
const LIST_TIMEOUT_MS = patient(900_000);
/** The times the short's display list is read at: its 18.8 s, every 2 s (`look-identity.spec.ts`). */
const SHORT_TIMES = Array.from({ length: 10 }, (_, i) => i * 2_000);

// --- The two builds on one origin ----------------------------------------------

let server: ChildProcess | undefined;

async function stopBuild(): Promise<void> {
  const running = server;
  server = undefined;
  if (running === undefined || running.exitCode !== null) {
    return;
  }
  const exited = new Promise<void>((resolve) => running.once("exit", () => resolve()));
  running.kill();
  await exited;
}

/** `outDir` served on port 4179 by `vite preview`, as the config's own servers are; the one before is stopped first. */
async function serveBuild(outDir: "dist-look" | "dist-sound"): Promise<void> {
  await stopBuild();
  const vite = path.join(WEB, "node_modules", "vite", "bin", "vite.js");
  server = spawn(process.execPath, [vite, "preview", "--mode", "test", "--port", String(SWAP_PORT), "--strictPort", "--outDir", outDir], {
    cwd: WEB,
    stdio: "ignore",
  });
  await expect
    .poll(
      async () => {
        try {
          return (await fetch(SWAP)).status;
        } catch {
          return 0;
        }
      },
      { timeout: 60_000 },
    )
    .toBe(200);
}

test.afterAll(async () => {
  await stopBuild();
});

// --- Reading the page -----------------------------------------------------------

/** The dev hooks this spec reads (`web/src/ui/dev-hooks.ts`). */
type Hooks = { flags(): { finished_look: boolean; music?: boolean }; frameList(at: number): Promise<unknown> };

const flagsOf = (page: Page): Promise<{ finished_look: boolean; music?: boolean }> =>
  page.evaluate(() => (window as unknown as { __offcutDev: Hooks }).__offcutDev.flags());

/** The display list at `at`, asked again while the render worker answers `Busy` (`look-identity.spec.ts`). */
const frameList = async (page: Page, at: number): Promise<unknown> => {
  for (let tries = 0; ; tries += 1) {
    const got = await page.evaluate(async (t) => {
      try {
        return { list: await (window as unknown as { __offcutDev: Hooks }).__offcutDev.frameList(t) };
      } catch (e) {
        if ((e as { failure?: { detail?: string } }).failure?.detail === "Busy") {
          return { busy: true };
        }
        throw e;
      }
    }, at);
    if (!("busy" in got)) {
      return got.list;
    }
    if (tries >= 20) {
      throw new Error(`the render worker stayed busy: no display list at ${String(at)} ms`);
    }
    await page.waitForTimeout(250);
  }
};

type Key = string | (string | number)[];

/** A stored value as stored; with `key` "keys", every key of the store. A store the database lacks reads as `undefined`. */
function stored(page: Page, store: string, key: Key): Promise<unknown> {
  return page.evaluate(
    ({ name, store, key }) =>
      new Promise<unknown>((resolve) => {
        const open = indexedDB.open(name);
        open.onsuccess = () => {
          const db = open.result;
          if (!db.objectStoreNames.contains(store)) {
            db.close();
            resolve(undefined);
            return;
          }
          const objects = db.transaction(store).objectStore(store);
          const read = key === "keys" ? objects.getAllKeys() : objects.get(key);
          read.onsuccess = () => {
            db.close();
            resolve(read.result);
          };
          read.onerror = () => {
            db.close();
            resolve(undefined);
          };
        };
        open.onerror = () => resolve(undefined);
      }),
    { name: DB_NAME, store, key },
  );
}

/** `value` stored under `key`, over what is there; with `value` undefined, the whole store emptied. */
function put(page: Page, store: string, key: Key, value: unknown): Promise<boolean> {
  return page.evaluate(
    ({ name, store, key, value }) =>
      new Promise<boolean>((resolve) => {
        const open = indexedDB.open(name);
        open.onsuccess = () => {
          const db = open.result;
          const change = db.transaction(store, "readwrite");
          if (value === undefined) {
            change.objectStore(store).clear();
          } else {
            change.objectStore(store).put(value, key);
          }
          change.oncomplete = () => {
            db.close();
            resolve(true);
          };
          change.onerror = () => {
            db.close();
            resolve(false);
          };
        };
        open.onerror = () => resolve(false);
      }),
    { name: DB_NAME, store, key, value },
  );
}

type Records = { record: unknown; transcript: unknown; edit: unknown; plan: unknown; row: unknown };

/**
 * The members V6.7 may add to these records, and must not while nothing of it
 * is used (DC-35, DC-37): the edit's `sound`, the plan record's `music` (the
 * plan's own older `music`, a `MusicCue`, is not one), the clip record's
 * `soundBed` and `speechSignals`. The ones present.
 */
function newMembers(records: Records): string[] {
  const value = (r: unknown): Record<string, unknown> => ((r as Versioned | undefined)?.value ?? {});
  const editState = (value(records.edit).editState ?? {}) as Record<string, unknown>;
  const found = [
    ["edit.sound", "sound" in editState],
    ["plan record's music", "music" in value(records.plan)],
    ["record.soundBed", "soundBed" in value(records.record)],
    ["record.speechSignals", "speechSignals" in value(records.record)],
  ] as const;
  return found.filter(([, present]) => present).map(([name]) => name);
}

async function recordsOf(page: Page, clipId: string, rowKey: Key): Promise<Records> {
  return {
    record: await stored(page, "clips", clipId),
    transcript: await stored(page, "transcripts", clipId),
    edit: await stored(page, "edits", clipId),
    plan: await stored(page, "plans", clipId),
    row: await stored(page, "shorts", rowKey),
  };
}

/** The short `shortId` opened from the list, ready, its preview on screen. */
async function openShort(page: Page, shortId: number, clipId: string): Promise<void> {
  await page.locator(`[data-testid="short-card"][data-short="${String(shortId)}"]`).getByTestId("short-open").click();
  await expect.poll(async () => (await readySnapshots(page)).filter((s) => s.clipId === clipId).length, { timeout: patient(120_000) }).toBeGreaterThan(0);
  await expect(page.getByTestId("preview-canvas")).toBeVisible({ timeout: 60_000 });
}

async function listsOf(page: Page): Promise<unknown[]> {
  const lists: unknown[] = [];
  for (const at of SHORT_TIMES) {
    lists.push(await frameList(page, at));
  }
  return lists;
}

async function exportTo(page: Page, file: string): Promise<void> {
  const arriving = page.waitForEvent("download", { timeout: patient(240_000) });
  await page.getByRole("button", { name: messages.export.button, exact: true }).click();
  await (await arriving).saveAs(file);
}

/**
 * Back to the list from what is stored: a fresh load of the shorts page with no
 * file in hand (an opened short is on the clip page, which a reload would show empty).
 */
async function reloadToList(page: Page): Promise<void> {
  await page.goto("/app/long");
  await expect(page.getByTestId("shorts-page")).toHaveAttribute("data-status", "shorts_ready", { timeout: 60_000 });
}

// --- V6.6b's records (fixtures/stored/v66b/, held by `stored_compat.rs`) ---------

type Versioned = { schemaVersion: number; value: Record<string, unknown> };

function v66b(name: string): Versioned {
  return JSON.parse(readFileSync(path.join(import.meta.dirname, "../../fixtures/stored/v66b", name), "utf8")) as Versioned;
}

/** `record` with each id of `ids` (old id to this run's) replaced. */
function withIds(record: Versioned, ids: Record<string, string>): Versioned {
  let text = JSON.stringify(record);
  for (const [from, to] of Object.entries(ids)) {
    text = text.replaceAll(from, to);
  }
  return JSON.parse(text) as Versioned;
}

const scratch = mkdtempSync(path.join(tmpdir(), "offcut-sound-identity-"));
test.afterAll(() => {
  rmSync(scratch, { recursive: true, force: true });
});

// --- The cases -------------------------------------------------------------------

test("a short dist-look made, opened on dist-sound with no sound, exports the same and leaves its records as dist-look wrote them; V6.6b's records open there", async ({ browser }) => {
  test.setTimeout(patient(2_400_000));
  await serveBuild("dist-look");
  const context = await browser.newContext({ baseURL: SWAP, acceptDownloads: true });
  try {
    const page = await context.newPage();

    // --- On dist-look: the long video to its shorts; the first opened and exported.
    await longStarted(page, LONG);
    await expect(page.getByTestId("shorts-page")).toHaveAttribute("data-status", "shorts_ready", { timeout: LIST_TIMEOUT_MS });
    await allFramed(page);
    await postersSettled(page);
    const look = await flagsOf(page);
    expect(look.finished_look).toBe(true);
    expect(look.music).toBe(false);
    const row = (await shortRows(page))[0];
    if (row === undefined) {
      throw new Error("no short");
    }
    const rowKey: Key = [row.sourceId, row.shortId];
    await openShort(page, row.shortId, row.clipId);
    const lookLists = await listsOf(page);
    const lookFile = path.join(scratch, "dist-look.mp4");
    await exportTo(page, lookFile);
    const lookKeys = await stored(page, "renderCache", "keys");
    expect(lookKeys).toEqual([expect.any(String)]);
    const lookRecords = await recordsOf(page, row.clipId, rowKey);
    expect(lookRecords).toMatchObject({ record: expect.anything(), transcript: expect.anything(), edit: expect.anything(), plan: expect.anything(), row: expect.anything() });
    expect(newMembers(lookRecords), "dist-look stores none of V6.7's members").toEqual([]);

    // --- The same origin, now dist-sound: the short opened from what dist-look stored.
    await serveBuild("dist-sound");
    await reloadToList(page);
    const sound = await flagsOf(page);
    expect(sound.finished_look).toBe(true);
    expect(sound.music).toBe(true);
    // The cached export goes, so the file below is rendered by dist-sound, not read back.
    expect(await put(page, "renderCache", "", undefined)).toBe(true);
    await openShort(page, row.shortId, row.clipId);
    const soundLists = await listsOf(page);
    const soundFile = path.join(scratch, "dist-sound.mp4");
    await exportTo(page, soundFile);

    // The same cache key, the same records byte for byte: dist-sound added nothing.
    expect(await stored(page, "renderCache", "keys")).toEqual(lookKeys);
    const soundRecords = await recordsOf(page, row.clipId, rowKey);
    expect(JSON.stringify(soundRecords)).toBe(JSON.stringify(lookRecords));
    expect(newMembers(soundRecords), "dist-sound stores none of V6.7's members").toEqual([]);
    // The same display list at every time read: exactly.
    expect(lookLists).toHaveLength(SHORT_TIMES.length);
    for (const [i, list] of lookLists.entries()) {
      expect((list as { cmds: unknown[] } | null)?.cmds.length ?? 0, `dist-look at ${String(SHORT_TIMES[i])} ms draws`).toBeGreaterThan(0);
      expect(soundLists[i], `the display list at ${String(SHORT_TIMES[i])} ms`).toEqual(list);
    }
    // The same export: identical audio packets, frame count and size; PSNR of at least 40 dB.
    expect(streams(soundFile)).toEqual(streams(lookFile));
    expect(minPsnr(lookFile, soundFile)).toBeGreaterThanOrEqual(40);

    // --- Case 2: V6.6b's own records of this short, under this run's ids, open on dist-sound.
    const recordV66b = v66b("short-record.json");
    const short = recordV66b.value.short as { sourceKey: string };
    const ids = { [String(recordV66b.value.clipId)]: row.clipId, [short.sourceKey]: row.sourceId };
    // V6.6b stored the short's edit as it stored the clip's (the same bytes, P331b's capture).
    const placed = { record: withIds(recordV66b, ids), edit: withIds(v66b("clip-edit.json"), ids) };
    expect(await put(page, "clips", row.clipId, placed.record)).toBe(true);
    expect(await put(page, "edits", row.clipId, placed.edit)).toBe(true);
    await reloadToList(page);
    await openShort(page, row.shortId, row.clipId);
    for (const [i, list] of (await listsOf(page)).entries()) {
      expect((list as { cmds: unknown[] } | null)?.cmds.length ?? 0, `V6.6b's records at ${String(SHORT_TIMES[i])} ms draw`).toBeGreaterThan(0);
    }
    expect(await stored(page, "clips", row.clipId)).toEqual(placed.record);
    expect(await stored(page, "edits", row.clipId)).toEqual(placed.edit);
  } finally {
    await context.close();
    await stopBuild();
  }
});
