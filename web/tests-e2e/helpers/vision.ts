// V6.5 (v6.5implementation §14, P279): what `vision-framing.spec.ts` shares: the development hooks
// of the vision build, a clip brought in and framed by the product's own pass, the crop of the
// preview's main video at a time of the recording, and where the face of each derived fixture
// truly is (fixtures/manifest-v65.json: the recipes fix it).

import { execFileSync, spawnSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

import { type Browser, expect, type Page } from "@playwright/test";

import { messages } from "../../src/copy/messages";
import type { FaceBox, FrameKey, TimeMap } from "../../src/gen/domain";
import { DB_NAME } from "../../src/persistence/schema";
import { programAt, timeMapOf } from "./cuts";
import { dropFile, genFixture, opfsList, patient, readIndexedDb, seekTo, trackSaves } from "./fixtures";
import { openClipSignedIn, openLong, signedInCloud, sourceStoreAll } from "./long-windows";
import { readySnapshots, SHORTS_12MIN, type StoredShort, storedShorts } from "./shorts";
import type { Rgba } from "./ssim";

/** What a pass gives (`workers/protocol.ts` `FramedClip`, read through the development hook). */
export type Framed = { keys: FrameKey[]; outcome: "ok" | "partial" | "none"; ms: number; samples: number };
/** A clip's `frame.json` (`persistence/frame-store.ts`). */
export type Stored = { keys: FrameKey[]; outcome: "ok" | "partial" | "none"; found: number[]; late?: boolean; finished?: boolean };
export type Rect = { x: number; y: number; w: number; h: number };

/** The development hooks the vision specs call (`web/src/ui/dev-hooks.ts`). */
export type VisionHooks = {
  visionWarm(sha256?: string): Promise<{ ready: boolean; fetched: boolean }>;
  visionDetect(picture: ImageBitmap): Promise<FaceBox[]>;
  visionFrame(budgetMs: number): Promise<Framed | { refused: string }>;
  visionOff(): Promise<void>;
  visionStored(clipId?: string): Promise<{ stored: Stored | null; scene: FrameKey[] }>;
  videoMirror(at: number): Promise<{ src: Rect; crop: Rect } | null>;
};
export type WithHooks = { __offcutDev: VisionHooks };

/** The vision fixtures' frame, in display pixels, and the 9:16 strip cut from it. */
export const WIDTH = 1280;
export const HEIGHT = 720;
export const CROP_W = (HEIGHT * 9) / 16;

/** What the device holds of the clip on screen's path (or of `clipId`'s), and the keys of the scene on screen. */
export const storedPath = (page: Page, clipId?: string) => page.evaluate((id) => (window as unknown as WithHooks).__offcutDev.visionStored(id), clipId);

/** Clips of this tab get no vision pass and read no stored path: V6.4's product on the vision build. */
export const visionOff = (page: Page) => page.evaluate(() => (window as unknown as WithHooks).__offcutDev.visionOff());

/** Every clip directory on the device, with the text of its `frame.json` (`null` when it has none), read from OPFS itself. */
export function frameFiles(page: Page): Promise<{ clip: string; text: string | null }[]> {
  return page.evaluate(async () => {
    const root = await navigator.storage.getDirectory();
    const out: { clip: string; text: string | null }[] = [];
    let clips: FileSystemDirectoryHandle;
    try {
      clips = await root.getDirectoryHandle("clips");
    } catch {
      return out;
    }
    for await (const [name, entry] of (clips as unknown as { entries(): AsyncIterable<[string, FileSystemHandle]> }).entries()) {
      if (entry.kind !== "directory") {
        continue;
      }
      try {
        const file = await (await (entry as FileSystemDirectoryHandle).getFileHandle("frame.json")).getFile();
        out.push({ clip: name, text: await file.text() });
      } catch {
        out.push({ clip: name, text: null });
      }
    }
    return out;
  });
}

/** The main video's `src` and the clip's own crop at program time `at`. */
export async function mirrorAt(page: Page, at: number): Promise<{ src: Rect; crop: Rect }> {
  const mirror = await page.evaluate((t) => (window as unknown as WithHooks).__offcutDev.videoMirror(t), at);
  if (mirror === null) {
    throw new Error("no scene");
  }
  return mirror;
}

/** The centre of a strip, as a share of the frame's width. */
export const centreOf = (rect: Rect): number => (rect.x + rect.w / 2) / WIDTH;

/**
 * The centre of the preview's strip while the recording's time `at` plays, as a share of the
 * frame's width. The vision build cuts pauses: a time a cut removed is read at the next 50 ms
 * that plays. The camera's drift and the zooms shrink the strip about its centre, so the centre
 * is the path's (but at the frame's very edge).
 */
export async function centreAt(page: Page, map: TimeMap, at: number): Promise<number> {
  for (let t = at; t < at + 1_000; t += 50) {
    const program = programAt(map, t);
    if (program !== null) {
      return centreOf((await mirrorAt(page, Math.round(program))).src);
    }
  }
  throw new Error(`no time near ${String(at)} ms plays`);
}

/**
 * Brings `fixture` in as a clip and waits until the product's own pass has stored its path and
 * the scene on screen is built with it. With `whole`, waits for the finishing pass too (a source
 * with few keyframes): the stored outcome is then no longer `partial`.
 */
export async function framedClip(
  page: Page,
  fixture: string,
  o: { whole?: boolean; plan?: "free" | "creator" } = {},
): Promise<{ stored: Stored; scene: FrameKey[]; map: TimeMap }> {
  // A case that changes the clip afterwards (a style, a drag) waits for its save.
  await trackSaves(page);
  await openClipSignedIn(page, genFixture(fixture), o.plan === undefined ? {} : { plan: o.plan });
  await expect
    .poll(
      async () => {
        const now = await storedPath(page);
        const there = now.stored !== null && now.scene.length > 0 && JSON.stringify(now.scene) === JSON.stringify(now.stored.keys);
        return there && (o.whole !== true || now.stored?.outcome !== "partial");
      },
      { timeout: 60_000 },
    )
    .toBe(true);
  const { stored, scene } = await storedPath(page);
  if (stored === null) {
    throw new Error("no stored path");
  }
  return { stored, scene, map: await timeMapOf(page) };
}

/** Brings `fixture` in and waits until the product's pass is over and has stored what it found, keys or none. */
export async function passedClip(page: Page, fixture: string): Promise<{ stored: Stored; scene: FrameKey[]; map: TimeMap }> {
  await openClipSignedIn(page, genFixture(fixture));
  await expect.poll(async () => (await storedPath(page)).stored !== null, { timeout: 60_000 }).toBe(true);
  const { stored, scene } = await storedPath(page);
  if (stored === null) {
    throw new Error("no stored path");
  }
  return { stored, scene, map: await timeMapOf(page) };
}

/**
 * `face_moving.mp4`'s recipe: the reference at 60% with its left edge at 64 px a second to the
 * right for 8 s, back for 8 s, then still. The face's centre at recording time `at` (ms), as a
 * share of the width, given `inReference`, its centre in the reference's own frame (0 to 1).
 */
export function movingFaceCentre(at: number, inReference: number): number {
  const t = at / 1000;
  const left = t < 8 ? 64 * t : t < 16 ? 64 * (16 - t) : 0;
  return (left + 768 * inReference) / WIDTH;
}

/** `face_cut.mp4`'s recipe: the reference at 60% with its left edge at 43 px for 10 s, then at 469 px. */
export function cutFaceCentre(at: number, inReference: number): number {
  return ((at < 10_000 ? 43 : 469) + 768 * inReference) / WIDTH;
}

/**
 * The centre of the one face the vision worker finds in `fixture` at each of `seconds`, as a share
 * of the frame's width (`null` where it finds none, or more than one). The page has the vision
 * build's hooks and a warm detector. The detector alone: no pass, no path. The file is given to
 * the page whole, as a blob, so that it can be sought.
 */
export async function faceCentres(page: Page, fixture: string, seconds: readonly number[]): Promise<(number | null)[]> {
  const encoded = readFileSync(genFixture(fixture)).toString("base64");
  return page.evaluate(
    async ([base64, times]) => {
      const bytes = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
      const video = document.createElement("video");
      video.muted = true;
      const address = URL.createObjectURL(new Blob([bytes], { type: "video/mp4" }));
      try {
        await new Promise<void>((resolve, reject) => {
          video.addEventListener("loadeddata", () => {
            resolve();
          });
          video.addEventListener("error", () => {
            reject(new Error("the fixture did not load"));
          });
          video.src = address;
        });
        const out: (number | null)[] = [];
        for (const at of times) {
          await new Promise<void>((resolve) => {
            video.addEventListener(
              "seeked",
              () => {
                resolve();
              },
              { once: true },
            );
            video.currentTime = at;
          });
          // A sought video has its frame a moment after `seeked`: the picture is asked for until it is there.
          let picture: ImageBitmap | undefined;
          for (let attempt = 0; picture === undefined; attempt += 1) {
            try {
              picture = await createImageBitmap(video);
            } catch (error) {
              if (attempt >= 20) {
                throw error;
              }
              await new Promise((resolve) => setTimeout(resolve, 100));
            }
          }
          const faces = await (window as unknown as WithHooks).__offcutDev.visionDetect(picture);
          const sure = faces.filter((face) => face.score >= 0.6);
          const face = sure[0];
          out.push(face === undefined || sure.length > 1 ? null : face.rect.x + face.rect.w / 2);
        }
        return out;
      } finally {
        URL.revokeObjectURL(address);
      }
    },
    [encoded, seconds] as const,
  );
}

// --- The identity of vision off (plan §14), by `flags-identity.spec.ts`' measure ----------------

/** A stored value of a store of structure version 1, as stored; with `key` "keys", every key of the store. */
function storedValue(page: Page, store: string, key: string): Promise<unknown> {
  return page.evaluate(
    ({ name, store, key }) =>
      new Promise<unknown>((resolve) => {
        const open = indexedDB.open(name);
        open.onsuccess = () => {
          const db = open.result;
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
        open.onerror = () => {
          resolve(undefined);
        };
      }),
    { name: DB_NAME, store, key },
  );
}

/** The SHA-256 of the file's encoded audio packets, its video frame count and size. */
export function streams(file: string): { audio: string; video: string } {
  const audio = execFileSync("ffmpeg", ["-v", "error", "-i", file, "-map", "0:a", "-c", "copy", "-f", "hash", "-hash", "sha256", "-"], { encoding: "utf8" }).trim();
  const video = execFileSync(
    "ffprobe",
    ["-v", "error", "-count_frames", "-select_streams", "v:0", "-show_entries", "stream=nb_read_frames,width,height", "-of", "csv=p=0", file],
    { encoding: "utf8" },
  ).trim();
  return { audio, video };
}

/** The least per-frame PSNR of `b`'s video against `a`'s, in dB: `Infinity` when every frame is the same. */
export function minPsnr(a: string, b: string): number {
  const run = spawnSync("ffmpeg", ["-i", a, "-i", b, "-lavfi", "[0:v][1:v]psnr", "-f", "null", "-"], { encoding: "utf8" });
  const least = /PSNR .* min:(inf|[0-9.]+)/.exec(run.stderr)?.[1];
  if (least === undefined) {
    throw new Error(`ffmpeg gave no PSNR: ${run.stderr.slice(-300)}`);
  }
  return least === "inf" ? Number.POSITIVE_INFINITY : Number(least);
}

export type IdentityRun = { records: unknown; file: string; frames: { files: { clip: string; text: string | null }[]; scene: FrameKey[] } };

/**
 * `fixture` processed and exported on the build at `baseURL`, with the build's own defaults: what
 * it stored (but for the clip's id and its times), where its export is, and what there is of a
 * path. With `off`, the development hook `visionOff` is called before the clip is dropped.
 */
export async function identityRun(browser: Browser, baseURL: string, fixture: string, scratch: string, o: { off?: boolean } = {}): Promise<IdentityRun> {
  const context = await browser.newContext({ baseURL, acceptDownloads: true });
  try {
    const page = await context.newPage();
    await openClipSignedIn(page, genFixture(fixture), o.off === true ? { before: visionOff } : {});
    const [clipId] = await opfsList(page, "clips");
    const id = clipId ?? "";
    const clip = (await storedValue(page, "clips", id)) as { schemaVersion: number; value: Record<string, unknown> } | undefined;
    const arriving = page.waitForEvent("download", { timeout: patient(240_000) });
    await page.getByRole("button", { name: messages.export.button, exact: true }).click();
    const file = path.join(scratch, `${new URL(baseURL).port}.mp4`);
    await (await arriving).saveAs(file);
    const records = {
      clip: { schemaVersion: clip?.schemaVersion, clipInfo: clip?.value.clipInfo, sourceBytes: clip?.value.sourceBytes, sourceHashPrefix: clip?.value.sourceHashPrefix },
      transcript: await storedValue(page, "transcripts", id),
      edits: await storedValue(page, "edits", id),
      renderCacheKeys: await storedValue(page, "renderCache", "keys"),
    };
    const scene = await page.evaluate(async () => {
      const hooks = (window as unknown as { __offcutDev: Partial<VisionHooks> }).__offcutDev;
      return hooks.visionStored === undefined ? [] : (await hooks.visionStored()).scene;
    });
    return { records, file, frames: { files: await frameFiles(page), scene } };
  } finally {
    await context.close();
  }
}

// --- A frame as pixels, for the structural similarity -------------------------------------------

/**
 * A picture of `file` (a PNG, or frame `frame` of a video) as RGBA of `width` x `height`: the band
 * of its rows from 10% to 60% (the speaker; no caption, no watermark), scaled by area. `inset`
 * (P286): that share of the width left out at each side, for a screenshot of the preview's canvas,
 * whose rounded edge is not the picture.
 */
export function bandOf(file: string, width: number, height: number, frame?: number, inset = 0): Rgba {
  const pick = frame === undefined ? "" : `select=eq(n\\,${String(frame)}),`;
  const filter = `${pick}crop=iw*${String(1 - 2 * inset)}:ih*0.5:iw*${String(inset)}:ih*0.1,scale=${String(width)}:${String(height)}:flags=area`;
  const raw = execFileSync("ffmpeg", ["-v", "error", "-i", file, "-vf", filter, "-frames:v", "1", "-f", "rawvideo", "-pix_fmt", "rgba", "-"], {
    maxBuffer: 64 * 1024 * 1024,
  });
  if (raw.length !== width * height * 4) {
    throw new Error(`ffmpeg gave ${String(raw.length)} bytes for ${String(width)} x ${String(height)}`);
  }
  return { width, height, data: new Uint8Array(raw) };
}

// --- The long path ------------------------------------------------------------------------------

export type LongRun = {
  /** The list as stored, in its order, but for each short's clip id. */
  rows: Omit<StoredShort, "clipId">[];
  /** The cards' titles, in the list's order. */
  titles: string[];
  /** The shorts in the order the queue made them ready. */
  order: number[];
  /** What each short has of a path on this build, in the list's order (`null`: no file). */
  paths: (Stored | null)[];
};

/**
 * `file`, a long source, through the long path on the build at `baseURL` with the fake API (the
 * fake transcription and the fake Director's six shorts): the list once every short is ready.
 * With `framed`, waits until every short's pass has ended and its path is stored.
 */
export async function longRun(browser: Browser, baseURL: string, file: string, o: { framed?: boolean } = {}): Promise<LongRun> {
  const context = await browser.newContext({ baseURL });
  try {
    const page = await context.newPage();
    await openLong(page, {
      ...signedInCloud(),
      session: { plan: "free", freeExportsRemaining: 10 },
      shorts: { response: SHORTS_12MIN, allowance: { long_videos_remaining: 1, this_source_granted: false } },
    });
    await dropFile(page, file);
    await expect(page.getByTestId("source-gate")).toHaveAttribute("data-reason", "ready", { timeout: 60_000 });
    await page.getByTestId("source-start").click();
    await expect(page.getByTestId("shorts-page")).toHaveAttribute("data-status", "shorts_ready", { timeout: patient(900_000) });
    const stored = await storedShorts(page);
    const titles = await page.getByTestId("short-card").locator("h3").allInnerTexts();
    const idOf = new Map(stored.map((row) => [row.clipId, row.shortId]));
    const order: number[] = [];
    for (const snapshot of await readySnapshots(page)) {
      const shortId = idOf.get(snapshot.clipId);
      if (shortId !== undefined && !order.includes(shortId)) {
        order.push(shortId);
      }
    }
    const read = (): Promise<(Stored | null)[]> =>
      page.evaluate(async (ids) => {
        const hooks = (window as unknown as { __offcutDev: Partial<VisionHooks> }).__offcutDev;
        const out: (Stored | null)[] = [];
        for (const id of ids) {
          out.push(hooks.visionStored === undefined ? null : (await hooks.visionStored(id)).stored);
        }
        return out;
      }, stored.map((row) => row.clipId));
    if (o.framed === true) {
      await expect.poll(async () => (await read()).every((one) => one !== null), { timeout: 120_000 }).toBe(true);
    }
    const rows = stored.map((row) => ({ shortId: row.shortId, state: row.state, kept: row.kept, spec: row.spec }));
    return { rows, titles, order, paths: await read() };
  } finally {
    await context.close();
  }
}

// --- Posters after framing (P286); the long path's helpers (P287) --------------------------------

/** A short's row as the shorts store keeps it, with what V6.5 reads of it. */
export type ShortRowSeen = StoredShort & { sourceId: string; posterPath?: string; posterStale?: boolean };

/** The source's rows in list order, from the `shorts` store itself. */
export async function shortRows(page: Page): Promise<ShortRowSeen[]> {
  return ((await sourceStoreAll(page, "shorts", "values")) as { value: ShortRowSeen }[]).map((r) => r.value).sort((a, b) => a.shortId - b.shortId);
}

/** The stored path of the clip `clipId`, or `null` when it has no `frame.json`. */
export const shortPath = (page: Page, clipId: string): Promise<Stored | null> =>
  page.evaluate(async (id) => (await (window as unknown as WithHooks).__offcutDev.visionStored(id)).stored, clipId);

/** A file of OPFS: when it was last written and its bytes, or `null` when there is no such file. */
export async function opfsFile(page: Page, file: string): Promise<{ writtenAt: number; bytes: Buffer } | null> {
  const read = await page.evaluate(async (p) => {
    try {
      const parts = p.split("/");
      let dir = await navigator.storage.getDirectory();
      for (const part of parts.slice(0, -1)) {
        dir = await dir.getDirectoryHandle(part);
      }
      const got = await (await dir.getFileHandle(parts[parts.length - 1] ?? "")).getFile();
      return { writtenAt: got.lastModified, bytes: Array.from(new Uint8Array(await got.arrayBuffer())) };
    } catch {
      return null;
    }
  }, file);
  return read === null ? null : { writtenAt: read.writtenAt, bytes: Buffer.from(read.bytes) };
}

/** The long page with the fake API (the fake transcription and the fake Director's six shorts), `file` dropped and Start pressed. */
export async function longStarted(page: Page, file: string, before?: (page: Page) => Promise<void>): Promise<void> {
  await openLong(page, {
    ...signedInCloud(),
    session: { plan: "free", freeExportsRemaining: 10 },
    shorts: { response: SHORTS_12MIN, allowance: { long_videos_remaining: 1, this_source_granted: false } },
  });
  if (before !== undefined) {
    await before(page);
  }
  await dropFile(page, file);
  await expect(page.getByTestId("source-gate")).toHaveAttribute("data-reason", "ready", { timeout: 60_000 });
  await page.getByTestId("source-start").click();
}

/** Every short of the list has its stored path. */
export async function allFramed(page: Page, timeout = 120_000): Promise<void> {
  const rows = await shortRows(page);
  await expect.poll(async () => (await Promise.all(rows.map((row) => shortPath(page, row.clipId)))).every((one) => one !== null), { timeout }).toBe(true);
}

/** Every poster drawn before its path came has been drawn again while the list rests: no row says stale, twice in a row. */
export async function postersSettled(page: Page): Promise<void> {
  let quiet = 0;
  await expect
    .poll(
      async () => {
        quiet = (await shortRows(page)).some((row) => row.posterStale === true) ? 0 : quiet + 1;
        return quiet;
      },
      { timeout: patient(300_000), intervals: [1_500] },
    )
    .toBeGreaterThanOrEqual(2);
}

/** Per short in list order: its path's keys, whether it came late, and whether the poster's file was written at or after the path's. */
export type FramedShort = { keys: FrameKey[]; late: boolean; posterAfterPath: boolean };

export async function framedShorts(page: Page): Promise<FramedShort[]> {
  const out: FramedShort[] = [];
  for (const row of await shortRows(page)) {
    const stored = await shortPath(page, row.clipId);
    const [poster, frame] = [await opfsFile(page, row.posterPath ?? ""), await opfsFile(page, `clips/${row.clipId}/frame.json`)];
    out.push({ keys: stored?.keys ?? [], late: stored?.late === true, posterAfterPath: poster !== null && frame !== null && poster.writtenAt >= frame.writtenAt });
  }
  return out;
}

/** What `posterRun` read: the shorts; then one short's poster and its preview at the poster's time. */
export type PosterRun = {
  shorts: FramedShort[];
  /** The opened short's poster (a JPEG) and its preview at the poster's time (a PNG), as files; the time on the program's clock. */
  poster: string;
  preview: string;
  atMs: number;
  /** The opened short's scene is framed by its stored path. */
  framed: boolean;
};

/**
 * P286 (D-644): `file` through the long path on the vision build at `baseURL` until every short
 * is ready, has its path, and no row says its poster is stale; then short `open` opened from the
 * list, and its poster and its preview at the poster's time written under `scratch`.
 */
export async function posterRun(browser: Browser, baseURL: string, file: string, scratch: string, open: number): Promise<PosterRun> {
  const context = await browser.newContext({ baseURL });
  try {
    const page = await context.newPage();
    await longStarted(page, file);
    await expect(page.getByTestId("shorts-page")).toHaveAttribute("data-status", "shorts_ready", { timeout: patient(900_000) });
    await allFramed(page);
    await postersSettled(page);
    const shorts = await framedShorts(page);
    const row = (await shortRows(page))[open];
    if (row === undefined) {
      throw new Error(`no short ${String(open)}`);
    }
    // The poster's bytes, from its own file.
    const poster = path.join(scratch, `poster-${String(open)}.jpg`);
    writeFileSync(poster, (await opfsFile(page, row.posterPath ?? ""))?.bytes ?? Buffer.alloc(0));
    // The poster's time, as `short-poster.ts` `posterAtMs` takes it.
    const stored = await shortPath(page, row.clipId);
    const transcript = (await readIndexedDb(page, "transcripts", row.clipId)) as { value: { transcript: { words: { start_ms: number }[] } } } | undefined;
    const lead = (transcript?.value.transcript.words[0]?.start_ms ?? 0) + 500;
    const face = (stored?.found ?? []).find((at) => at >= lead && at <= lead + 3_000);
    const before = (await readySnapshots(page)).filter((s) => s.clipId === row.clipId).length;
    await page.locator(`[data-testid="short-card"][data-short="${String(open)}"]`).getByTestId("short-open").click();
    await expect.poll(async () => (await readySnapshots(page)).filter((s) => s.clipId === row.clipId).length, { timeout: patient(120_000) }).toBeGreaterThan(before);
    await expect(page.getByTestId("preview-canvas")).toBeVisible({ timeout: 60_000 });
    const map = await timeMapOf(page);
    const atMs = Math.max(0, Math.round(programAt(map, face ?? lead) ?? 0));
    // The paused preview draws the frame at the scrub bar's time: a picture that is no longer the
    // one from before the seek (the short's first frame, without its first caption), twice in a row.
    const canvas = page.getByTestId("preview-canvas");
    const first = await canvas.screenshot();
    await seekTo(page, atMs);
    let last = first;
    await expect
      .poll(
        async () => {
          const now = await canvas.screenshot();
          const same = now.equals(last) && !now.equals(first);
          last = now;
          return same;
        },
        { timeout: 30_000, intervals: [400] },
      )
      .toBe(true);
    const preview = path.join(scratch, `poster-preview-${String(open)}.png`);
    writeFileSync(preview, last);
    const { scene } = await page.evaluate(() => (window as unknown as WithHooks).__offcutDev.visionStored());
    return { shorts, poster, preview, atMs, framed: scene.length > 0 };
  } finally {
    await context.close();
  }
}
