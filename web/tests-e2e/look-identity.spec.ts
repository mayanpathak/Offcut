// V6.6b (P296; v6.6bimplementation §15.1 (3), §15.3; Milestone M1): with
// `finished_look` on and nothing of the release used, the product is V6.5.1's.
// Project `media-look`, a development machine only: the flag-off build of this
// code (dist-vision/, port 4175) against the flag-on build (dist-look/, port
// 4177), real workers, the fake API.
//
// Case 1, the clip page. The reference clip with the fake's catalog-2 plan (on
// dist-look the development hook `startAsCatalog2` asks for it, D-691; the fake
// would answer a catalog-4 request with another plan) leaves the same stored
// records and render-cache key, sends the same `POST /plan` body byte for byte,
// draws the same display list at every time read, and exports the same file.
// "The same file" is `flags-identity.spec.ts`' (frozen; its method is copied:
// as read on D1 in P180 the H.264 encoder is not byte-stable even within one
// build): identical audio packets, the same frame count and size, and video
// PSNR of at least 40 dB. The display lists are compared exactly. On both
// builds the records are also the ones V6.5.1's own build stored
// (`fixtures/stored/v651/`), but for the run's id and times.
//
// Case 2, stored data. One short of the long path (`long_12min.mp4`, the fake
// Director): what each build stores for it is what V6.5.1 stored (on dist-look,
// since P324a, but for the two members a new short starts with there: its
// Enhance settings and its look); then
// V6.5.1's own records are put in their place and the short is opened from
// them after a reload. It opens, its records are left as they were, and its
// display lists, plan, map and program sound on dist-look are dist-vision's.
// Here dist-look asks for catalog 4, as it does for a person: its `POST /plan`
// bodies are dist-vision's but for that one number (D-692).

import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

import { type Browser, expect, type Page, test } from "@playwright/test";

import { messages } from "../src/copy/messages";
import { DB_NAME } from "../src/persistence/schema";
import { genFixture, opfsList, patient } from "./helpers/fixtures";
import { openClipSignedIn } from "./helpers/long-windows";
import { LOOK_PLAN_ANSWER, PLAN_ANSWER } from "./helpers/plan-fixtures";
import { readySnapshots } from "./helpers/shorts";
import { allFramed, longStarted, minPsnr, postersSettled, shortRows, storedPath, streams } from "./helpers/vision";

const CLIP = genFixture("speech/speech_60s_portrait.mp4");
const LONG = genFixture("long_12min.mp4");
const VISION = "http://localhost:4175";
const LOOK = "http://localhost:4177";
const LIST_TIMEOUT_MS = patient(900_000);

/** The times the clip's display list is read at: its 60 s, every 2 s. */
const CLIP_TIMES = Array.from({ length: 30 }, (_, i) => i * 2_000);
/** The times the short's display list is read at: its 18.8 s, every 2 s. */
const SHORT_TIMES = Array.from({ length: 10 }, (_, i) => i * 2_000);

/** The dev hooks this spec reads (`web/src/ui/dev-hooks.ts`). */
type Hooks = {
  flags(): { finished_look: boolean; vision: boolean };
  startAsCatalog2(): Promise<void>;
  frameList(at: number): Promise<unknown>;
};

const flagsOf = (page: Page): Promise<{ finished_look: boolean; vision: boolean }> =>
  page.evaluate(() => (window as unknown as { __offcutDev: Hooks }).__offcutDev.flags());

async function startAsCatalog2(page: Page): Promise<void> {
  await page.evaluate(() => (window as unknown as { __offcutDev: Hooks }).__offcutDev.startAsCatalog2());
}

/**
 * The display list at `at`. Just after a clip or a short opens, the render
 * worker can still be drawing its first frame and answers `Busy` (P304: seen
 * on both builds alike): the read is asked again. Any other failure is thrown
 * as it is, and what is read is compared as before.
 */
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

/** `value` stored under `key`, over what is there. */
function put(page: Page, store: string, key: Key, value: unknown): Promise<boolean> {
  return page.evaluate(
    ({ name, store, key, value }) =>
      new Promise<boolean>((resolve) => {
        const open = indexedDB.open(name);
        open.onsuccess = () => {
          const db = open.result;
          const change = db.transaction(store, "readwrite");
          change.objectStore(store).put(value, key);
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

// --- V6.5.1's records (fixtures/stored/v651/, held by `stored_compat.rs`) ------

type Versioned = { schemaVersion: number; value: Record<string, unknown> };

function v651(name: string): Versioned {
  return JSON.parse(readFileSync(path.join(import.meta.dirname, "../../fixtures/stored/v651", name), "utf8")) as Versioned;
}

const V651 = {
  clipRecord: v651("clip-record.json"),
  clipEdit: v651("clip-edit.json"),
  clipPlan: v651("clip-plan.json"),
  shortRecord: v651("short-record.json"),
  shortEdit: v651("short-edit.json"),
  shortPlan: v651("short-plan.json"),
  shortRow: v651("short-row.json"),
};
const V651_CLIP = { [String(V651.clipRecord.value.clipId)]: "CLIP" };
const V651_SHORT = { [String(V651.shortRecord.value.clipId)]: "CLIP", [String(V651.shortRow.value.sourceId)]: "SOURCE" };

/** The members of a record that are one run's own: when it was made, opened, asked for. */
const TIMES = ["createdAt", "lastOpenedAt", "requestedAt"];

/** `record` with its run's ids named (`ids`: id to name) and its times left out: everything else must match. */
function neutral(record: unknown, ids: Record<string, string>): unknown {
  if (record === undefined) {
    return undefined;
  }
  let text = JSON.stringify(record);
  for (const [id, name] of Object.entries(ids)) {
    text = text.replaceAll(id, name);
  }
  const named = JSON.parse(text) as Versioned;
  return { ...named, value: Object.fromEntries(Object.entries(named.value).filter(([member]) => !TIMES.includes(member))) };
}

/** `record` with the ids of `from` (id to name) replaced by the ids of `to` (id to the same names): V6.5.1's record as this run's. */
function asThisRun(record: Versioned, from: Record<string, string>, to: Record<string, string>): Versioned {
  let text = JSON.stringify(record);
  for (const [id, name] of Object.entries(from)) {
    const mine = Object.entries(to).find(([, n]) => n === name)?.[0];
    if (mine === undefined) {
      throw new Error(`no ${name} of this run`);
    }
    text = text.replaceAll(id, mine);
  }
  return JSON.parse(text) as Versioned;
}

/** The bodies of the page's `POST /plan` requests, in order, as they are sent. */
function planBodiesOf(page: Page): string[] {
  const bodies: string[] = [];
  page.on("request", (request) => {
    if (request.method() === "POST" && new URL(request.url()).pathname.endsWith("/plan")) {
      bodies.push(request.postData() ?? "");
    }
  });
  return bodies;
}

const scratch = mkdtempSync(path.join(tmpdir(), "offcut-look-identity-"));
test.afterAll(() => {
  rmSync(scratch, { recursive: true, force: true });
});

// --- Case 1: the clip page ----------------------------------------------------

type ClipRun = {
  finishedLook: boolean;
  planBodies: string[];
  /** What the clip left stored, the run's id named and its times left out; the transcript and the cache key as they are. */
  records: { record: unknown; transcript: unknown; edit: unknown; plan: unknown; renderCacheKeys: unknown };
  lists: unknown[];
  file: string;
};

/** The reference clip processed and exported on one build, with the fake's catalog-2 plan. */
async function clipRun(browser: Browser, baseURL: string): Promise<ClipRun> {
  const context = await browser.newContext({ baseURL, acceptDownloads: true });
  try {
    const page = await context.newPage();
    const planBodies = planBodiesOf(page);
    await openClipSignedIn(page, CLIP, {
      // A catalog-4 request would get the other plan (stamped 4): the hook is what keeps it from being asked.
      fakePlan: { response: PLAN_ANSWER, lookResponse: LOOK_PLAN_ANSWER },
      ...(baseURL === LOOK ? { before: startAsCatalog2 } : {}),
    });
    // The vision pass has stored what it found and the scene on screen is built with it (`laidClip`'s wait).
    await expect
      .poll(
        async () => {
          const now = await storedPath(page);
          return now.stored !== null && now.stored.outcome !== "partial" && JSON.stringify(now.scene) === JSON.stringify(now.stored.keys);
        },
        { timeout: 120_000 },
      )
      .toBe(true);
    const finishedLook = (await flagsOf(page)).finished_look;
    const lists: unknown[] = [];
    for (const at of CLIP_TIMES) {
      lists.push(await frameList(page, at));
    }
    const [clipId] = await opfsList(page, "clips");
    const id = clipId ?? "";
    const ids = { [id]: "CLIP" };
    const arriving = page.waitForEvent("download", { timeout: patient(240_000) });
    await page.getByRole("button", { name: messages.export.button, exact: true }).click();
    const file = path.join(scratch, `clip-${new URL(baseURL).port}.mp4`);
    await (await arriving).saveAs(file);
    const records = {
      record: neutral(await stored(page, "clips", id), ids),
      transcript: await stored(page, "transcripts", id),
      edit: neutral(await stored(page, "edits", id), ids),
      plan: neutral(await stored(page, "plans", id), ids),
      // The export's cache key hashes the transcript, the detected events, the edit, the plan, the
      // time map, the profile and the renderer (D-223): the same key is the same of each.
      renderCacheKeys: await stored(page, "renderCache", "keys"),
    };
    return { finishedLook, planBodies, records, lists, file };
  } finally {
    await context.close();
  }
}

test("the reference clip with a catalog-2 plan: dist-look stores, asks, draws and exports what dist-vision does, and both store V6.5.1's records", async ({ browser }) => {
  test.setTimeout(patient(1_200_000));
  const off = await clipRun(browser, VISION);
  const on = await clipRun(browser, LOOK);
  // The builds are what their names say.
  expect(off.finishedLook).toBe(false);
  expect(on.finishedLook).toBe(true);

  // The same request: one body each, byte for byte, of catalog 2.
  expect(off.planBodies.length).toBeGreaterThan(0);
  expect(on.planBodies).toEqual(off.planBodies);
  for (const body of on.planBodies) {
    expect((JSON.parse(body) as { catalog: number }).catalog).toBe(2);
  }

  // The same stored records and the same cache key.
  expect(off.records).toMatchObject({ record: expect.anything(), transcript: expect.anything(), edit: expect.anything(), plan: expect.anything(), renderCacheKeys: [expect.any(String)] });
  expect(on.records).toEqual(off.records);
  // The model's plan was used, and it is stamped 2 on both.
  expect(on.records.plan).toMatchObject({ value: { source: "model", catalog: 2, plan: { catalog: 2, source: { kind: "model" } } } });
  // And they are V6.5.1's own (§15.3), on both builds.
  for (const run of [off, on]) {
    expect(run.records.record).toEqual(neutral(V651.clipRecord, V651_CLIP));
    expect(run.records.edit).toEqual(neutral(V651.clipEdit, V651_CLIP));
    expect(run.records.plan).toEqual(neutral(V651.clipPlan, V651_CLIP));
  }

  // The same display list at every time read: exactly.
  expect(off.lists).toHaveLength(CLIP_TIMES.length);
  for (const [i, list] of off.lists.entries()) {
    expect((list as { cmds: unknown[] } | null)?.cmds.length ?? 0, `dist-vision at ${String(CLIP_TIMES[i])} ms draws`).toBeGreaterThan(0);
    expect(on.lists[i], `the display list at ${String(CLIP_TIMES[i])} ms`).toEqual(list);
  }

  // The same export, as one build's two exports are the same (`flags-identity.spec.ts`).
  expect(streams(on.file)).toEqual(streams(off.file));
  expect(minPsnr(off.file, on.file)).toBeGreaterThanOrEqual(40);
});

// --- Case 2: V6.5.1's stored records open ---------------------------------------

type ShortRun = {
  finishedLook: boolean;
  planBodies: string[];
  /** What this build stored for the short, ids named and times left out. */
  own: { record: unknown; edit: unknown; plan: unknown; row: unknown };
  /** V6.5.1's records as they were put in their place, and the same records read after the short was opened. */
  placed: { record: unknown; edit: unknown; plan: unknown; row: unknown };
  after: { record: unknown; edit: unknown; plan: unknown; row: unknown };
  lists: unknown[];
  /** The opened short as it was ready: its plan, map and the SHA-256 of its program sound (`readySnapshots`). */
  ready: { plan: unknown; timeMap: unknown; prog48: string } | undefined;
};

/** The long video to its shorts on one build; the first short's records replaced by V6.5.1's and opened from them. */
async function shortRun(browser: Browser, baseURL: string): Promise<ShortRun> {
  const context = await browser.newContext({ baseURL });
  try {
    const page = await context.newPage();
    const planBodies = planBodiesOf(page);
    await longStarted(page, LONG);
    const list = page.getByTestId("shorts-page");
    await expect(list).toHaveAttribute("data-status", "shorts_ready", { timeout: LIST_TIMEOUT_MS });
    await allFramed(page);
    await postersSettled(page);
    const finishedLook = (await flagsOf(page)).finished_look;
    const row = (await shortRows(page))[0];
    if (row === undefined) {
      throw new Error("no short");
    }
    const mine = { [row.clipId]: "CLIP", [row.sourceId]: "SOURCE" };
    const rowKey: Key = [row.sourceId, row.shortId];
    const read = async () => ({
      record: await stored(page, "clips", row.clipId),
      edit: await stored(page, "edits", row.clipId),
      plan: await stored(page, "plans", row.clipId),
      row: await stored(page, "shorts", rowKey),
    });
    const wrote = await read();
    const own = { record: neutral(wrote.record, mine), edit: neutral(wrote.edit, mine), plan: neutral(wrote.plan, mine), row: neutral(wrote.row, mine) };

    // V6.5.1's records in their place, under this run's ids (its part files and poster are this run's).
    const placed = {
      record: asThisRun(V651.shortRecord, V651_SHORT, mine),
      edit: asThisRun(V651.shortEdit, V651_SHORT, mine),
      plan: asThisRun(V651.shortPlan, V651_SHORT, mine),
      row: asThisRun(V651.shortRow, V651_SHORT, mine),
    };
    expect(await put(page, "clips", row.clipId, placed.record)).toBe(true);
    expect(await put(page, "edits", row.clipId, placed.edit)).toBe(true);
    expect(await put(page, "plans", row.clipId, placed.plan)).toBe(true);
    expect(await put(page, "shorts", rowKey, placed.row)).toBe(true);

    // A reload with no file in hand: the list comes back from what is stored, and the short opens from it.
    const sent = planBodies.length;
    await page.reload();
    await expect(list).toHaveAttribute("data-status", "shorts_ready", { timeout: 60_000 });
    await page.locator(`[data-testid="short-card"][data-short="${String(row.shortId)}"]`).getByTestId("short-open").click();
    await expect.poll(async () => (await readySnapshots(page)).filter((s) => s.clipId === row.clipId).length, { timeout: patient(120_000) }).toBeGreaterThan(0);
    await expect(page.getByTestId("preview-canvas")).toBeVisible({ timeout: 60_000 });
    const lists: unknown[] = [];
    for (const at of SHORT_TIMES) {
      lists.push(await frameList(page, at));
    }
    const snapshot = (await readySnapshots(page)).find((s) => s.clipId === row.clipId);
    const ready = snapshot === undefined ? undefined : { plan: snapshot.plan, timeMap: snapshot.timeMap, prog48: snapshot.prog48 };
    // The stored plan was read: opening asked for none.
    expect(planBodies.length, "opening a stored short asks for no plan").toBe(sent);
    return { finishedLook, planBodies, own, placed, after: await read(), lists, ready };
  } finally {
    await context.close();
  }
}

test("V6.5.1's stored records: both builds store them for a short, and opened from V6.5.1's own records the short on dist-look is dist-vision's", async ({ browser }) => {
  test.setTimeout(patient(2_400_000));
  const off = await shortRun(browser, VISION);
  const on = await shortRun(browser, LOOK);
  expect(off.finishedLook).toBe(false);
  expect(on.finishedLook).toBe(true);

  // What each build stores for the short is what V6.5.1 stored (§15.3), but for the run's ids and times.
  const v651Short = {
    record: neutral(V651.shortRecord, V651_SHORT),
    edit: neutral(V651.shortEdit, V651_SHORT),
    plan: neutral(V651.shortPlan, V651_SHORT),
    row: neutral(V651.shortRow, V651_SHORT),
  };
  expect(off.own).toEqual(v651Short);
  // P324a (the founder's addition, 2026-12-09): with `finished_look` a new short starts as a new clip
  // does, with the Enhance settings (here nothing is remembered: the recommended ones) and the look's
  // defaults. On dist-look its edit is V6.5.1's with exactly those two members; its record, plan and
  // row are V6.5.1's.
  const v651Edit = v651Short.edit as Versioned;
  const started = { enhance: { voice: "clean", motion: true }, look: { progress_bar: false, reveal: true, glass: false } };
  const startedEdit = { ...v651Edit, value: { ...v651Edit.value, editState: { ...(v651Edit.value.editState as Record<string, unknown>), ...started } } };
  expect(on.own).toEqual({ ...v651Short, edit: startedEdit });

  // Opened from V6.5.1's own records: they are left as they were, with no member added.
  expect(off.after).toEqual(off.placed);
  expect(on.after).toEqual(on.placed);

  // The opened short draws the same: its display lists exactly, its plan, its map and its program sound.
  expect(off.lists).toHaveLength(SHORT_TIMES.length);
  for (const [i, list] of off.lists.entries()) {
    expect((list as { cmds: unknown[] } | null)?.cmds.length ?? 0, `dist-vision at ${String(SHORT_TIMES[i])} ms draws`).toBeGreaterThan(0);
    expect(on.lists[i], `the display list at ${String(SHORT_TIMES[i])} ms`).toEqual(list);
  }
  expect(off.ready).toBeDefined();
  expect(on.ready).toEqual(off.ready);
  // The plan it opened with is the stored one, catalog 2.
  expect(on.ready?.plan).toEqual((V651.shortPlan.value as { plan: unknown }).plan);

  // dist-look asked for catalog 4 here, as it does for a person; nothing else of its bodies differs (D-692).
  expect(off.planBodies.length).toBeGreaterThan(0);
  expect(on.planBodies).toHaveLength(off.planBodies.length);
  for (const [i, body] of off.planBodies.entries()) {
    expect((JSON.parse(body) as { catalog: number }).catalog).toBe(2);
    expect((JSON.parse(on.planBodies[i] ?? "{}") as { catalog: number }).catalog).toBe(4);
    expect(on.planBodies[i]).toBe(body.replace('"catalog":2', '"catalog":4'));
  }
});
