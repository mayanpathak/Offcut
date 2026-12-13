// V6.6b (QT32, known issue 4; the founder's decision C, Q1 and N2-Q1): AV1 and
// VP9 videos in MP4, as YouTube downloads come, converted to H.264 in the
// browser. Project `media-look`, a development machine only: the flag-on build
// (dist-look/, port 4177), real workers and codecs, the fake API.
//
// The videos are made from the committed fixtures by ffmpeg when the spec
// starts (no new recording, no new fixture recipe): the 60 s speech clip as
// AV1 + Opus and as VP9 + Opus, and the 12-minute long video as AV1 + Opus.
//   - Clip page, AV1: the converting line is shown with its percent, the clip
//     is ready, its stored source and its ClipInfo are H.264, and its export
//     passes the verifier's checks. The conversion's time is written out (D1).
//   - Clip page, VP9 in MP4: ready, its source H.264.
//   - Clip page, VP9 in WebM: still refused with today's code (Q1).
//   - Long page, AV1: the shorts are made, every one ready, its ClipInfo and
//     its part files H.264; the time from Start to the list is written out.
//   - With OFFCUT_AV1_LONG naming a long AV1 file (the founder's), the same on
//     that file; skipped without it.

import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

import { expect, type Page, test } from "@playwright/test";

import { convertCopy } from "../src/copy/look";
import { exportTo, keptSpans, outDurationMs, referenceOf, timeMapOf } from "./helpers/cuts";
import { installFakeApi } from "./helpers/fake-api";
import { dropFile, expectAllChecks, genFixture, patient, readIndexedDb, rejectCodeOf, routeAssets, verifyMp4 } from "./helpers/fixtures";
import { openClipSignedIn, openLong, pickFile, signedInCloud } from "./helpers/long-windows";
import { readySnapshots, SHORTS_12MIN } from "./helpers/shorts";
import { postersSettled, shortRows } from "./helpers/vision";

const SPEECH = genFixture("speech/speech_60s_portrait.mp4");
const LONG = genFixture("long_12min.mp4");
const WEBM = genFixture("rej_vp9.webm");
const MANIFEST = path.resolve(import.meta.dirname, "../../fixtures/manifest.json");
const LIST_TIMEOUT_MS = patient(1_200_000);

const scratch = mkdtempSync(path.join(tmpdir(), "offcut-look-convert-"));
const OPUS = ["-c:a", "libopus", "-b:a", "128k", "-ac", "2"];

/** `input` made into `out` by ffmpeg with `args`; quiet, never waiting on stdin. */
function derive(input: string, out: string, args: string[]): string {
  execFileSync("ffmpeg", ["-y", "-nostdin", "-v", "error", "-i", input, ...args, out], { stdio: ["ignore", "ignore", "inherit"] });
  return out;
}

/** The video codec ffprobe reads in `file`. */
function videoCodec(file: string): string {
  return execFileSync("ffprobe", ["-v", "error", "-select_streams", "v:0", "-show_entries", "stream=codec_name", "-of", "csv=p=0", file], {
    encoding: "utf8",
  }).trim();
}

/**
 * A file of OPFS, read in the page: its size and which of `names` (four-letter box or sample-entry
 * names) its bytes hold. Only the answer crosses: a whole source as a number array would not.
 */
async function boxesOf(page: Page, file: string, names: string[]): Promise<{ bytes: number; holds: Record<string, boolean> } | null> {
  return page.evaluate(
    async ({ file, names }) => {
      try {
        const parts = file.split("/");
        let dir = await navigator.storage.getDirectory();
        for (const part of parts.slice(0, -1)) {
          dir = await dir.getDirectoryHandle(part);
        }
        const got = await (await dir.getFileHandle(parts[parts.length - 1] ?? "")).getFile();
        const bytes = new Uint8Array(await got.arrayBuffer());
        const holds: Record<string, boolean> = {};
        for (const name of names) {
          const c = [...name].map((ch) => ch.charCodeAt(0));
          let found = false;
          for (let i = 0; i + 3 < bytes.length && !found; i++) {
            found = bytes[i] === c[0] && bytes[i + 1] === c[1] && bytes[i + 2] === c[2] && bytes[i + 3] === c[3];
          }
          holds[name] = found;
        }
        return { bytes: bytes.length, holds };
      } catch {
        return null;
      }
    },
    { file, names },
  );
}

/** The id of the clip that was last ready on screen. */
async function clipIdOf(page: Page): Promise<string> {
  const id = (await readySnapshots(page)).at(-1)?.clipId;
  if (id === undefined) {
    throw new Error("no clip was ready");
  }
  return id;
}

/** The stored `ClipInfo`'s video codec string of `clipId` (a record is `{ value }`). */
async function storedCodec(page: Page, clipId: string): Promise<string | undefined> {
  const record = (await readIndexedDb(page, "clips", clipId)) as { value?: { clipInfo?: { video_codec_string?: string } } } | undefined;
  return record?.value?.clipInfo?.video_codec_string;
}

test.afterAll(() => {
  rmSync(scratch, { recursive: true, force: true });
});

test.describe.serial("an AV1 clip on dist-look", () => {
  test.setTimeout(patient(900_000));
  let page: Page;
  let av1 = "";

  test.beforeAll(async ({ browser }) => {
    av1 = derive(SPEECH, path.join(scratch, "speech_av1.mp4"), ["-vf", "scale=576:1024", "-c:v", "libsvtav1", "-preset", "10", "-g", "60", "-pix_fmt", "yuv420p", ...OPUS]);
    expect(videoCodec(av1)).toBe("av1");
    page = await (await browser.newContext({ acceptDownloads: true })).newPage();
  });

  test.afterAll(async () => {
    await page.context().close();
  });

  test("converts with its line shown, is ready, and is H.264 from then on", async () => {
    let seen: Promise<string | null> = Promise.resolve(null);
    const started = Date.now();
    await openClipSignedIn(page, av1, {
      plan: "creator",
      before: (p) => {
        const line = p.getByTestId("converting");
        seen = line.waitFor({ timeout: patient(120_000) }).then(
          () => line.textContent(),
          () => null,
        );
        return Promise.resolve();
      },
    });
    const readyMs = Date.now() - started;
    const line = await seen;
    expect(line, "the converting line was shown").not.toBeNull();
    expect(line ?? "").toMatch(new RegExp(`^${convertCopy.converting(0).replace(/0%$/, "")}\\d+%`));

    const clipId = await clipIdOf(page);
    expect(await storedCodec(page, clipId), "the clip's ClipInfo").toMatch(/^avc1\./);
    const source = await boxesOf(page, `clips/${clipId}/source`, ["avc1", "av01", "Opus"]);
    expect(source, "the clip's source").not.toBeNull();
    expect(source?.holds.avc1, "an avc1 sample entry").toBe(true);
    expect(source?.holds.av01, "no AV1 left").toBe(false);
    expect(source?.holds.Opus, "the Opus sound copied").toBe(true);
    process.stdout.write(`      look-convert: AV1 576x1024 60 s, drop to ready ${String(readyMs)} ms, source ${String(source?.bytes ?? 0)} bytes\n`);
  });

  test("its export passes the verifier's checks", async () => {
    const map = await timeMapOf(page);
    const file = path.join(scratch, "av1-export.mp4");
    await exportTo(page, file);
    // The reference is the AV1 file's kept spans (ffmpeg decodes it): sync and tags are measured against the dropped file.
    const reference = path.join(scratch, "av1-reference.mp4");
    referenceOf(av1, keptSpans(map), reference);
    expectAllChecks(verifyMp4(file, "creator", outDurationMs(map), reference));
  });
});

test("a VP9 clip in MP4 on dist-look is converted and ready", async ({ page }) => {
  test.setTimeout(patient(600_000));
  const vp9 = derive(SPEECH, path.join(scratch, "speech_vp9.mp4"), [
    "-vf", "scale=360:640", "-c:v", "libvpx-vp9", "-deadline", "realtime", "-cpu-used", "8", "-row-mt", "1", "-b:v", "1M", "-g", "60", "-pix_fmt", "yuv420p",
    ...OPUS, "-f", "mp4",
  ]);
  expect(videoCodec(vp9)).toBe("vp9");
  await openClipSignedIn(page, vp9);
  const clipId = await clipIdOf(page);
  expect(await storedCodec(page, clipId)).toMatch(/^avc1\./);
  const source = await boxesOf(page, `clips/${clipId}/source`, ["avc1", "vp09"]);
  expect(source?.holds.avc1, "an avc1 sample entry").toBe(true);
  expect(source?.holds.vp09, "no VP9 left").toBe(false);
});

test("a VP9 clip in WebM on dist-look is refused as today (Q1: MP4 and MOV only)", async ({ page }) => {
  test.setTimeout(patient(180_000));
  const entry = (JSON.parse(readFileSync(MANIFEST, "utf8")) as { fixtures: { name: string; expect: { reject?: string } }[] }).fixtures.find(
    (f) => f.name === "rej_vp9.webm",
  );
  await page.setViewportSize({ width: 1280, height: 800 });
  await installFakeApi(page);
  await routeAssets(page);
  await page.goto("/app");
  await expect(page.getByTestId("drop-zone")).toBeVisible({ timeout: 30_000 });
  await dropFile(page, WEBM, "clip.webm");
  await expect(page.getByTestId("clip-rejected")).toBeVisible({ timeout: patient(120_000) });
  expect(await rejectCodeOf(page)).toBe(entry?.expect.reject);
});

/** A long AV1 video made into shorts: every short ready, its ClipInfo and its parts H.264. */
async function longToShorts(page: Page, file: string, label: string): Promise<void> {
  await openLong(page, {
    ...signedInCloud(),
    session: { plan: "free", freeExportsRemaining: 10 },
    shorts: { response: SHORTS_12MIN, allowance: { long_videos_remaining: 1, this_source_granted: false } },
  });
  if (statBig(file)) {
    await pickFile(page, file);
  } else {
    await dropFile(page, file);
  }
  await expect(page.getByTestId("source-gate")).toHaveAttribute("data-reason", "ready", { timeout: patient(120_000) });
  const started = Date.now();
  await page.getByTestId("source-start").click();
  await expect(page.getByTestId("shorts-page")).toHaveAttribute("data-status", "shorts_ready", { timeout: LIST_TIMEOUT_MS });
  const listMs = Date.now() - started;
  await postersSettled(page);
  const rows = await shortRows(page);
  expect(rows.length).toBeGreaterThan(0);
  let parts = 0;
  for (const row of rows) {
    expect(row.state, `short ${String(row.shortId)}`).toBe("ready");
    const record = (
      (await readIndexedDb(page, "clips", row.clipId)) as
        | { value?: { clipInfo?: { video_codec_string?: string }; short?: { partFiles?: { path: string }[]; sourceInfo?: { video_codec?: string } } } }
        | undefined
    )?.value;
    expect(record?.clipInfo?.video_codec_string, `short ${String(row.shortId)}: its ClipInfo`).toMatch(/^avc1\./);
    expect(record?.short?.sourceInfo?.video_codec, "the source keeps its own codec").toBe("av1");
    for (const part of record?.short?.partFiles ?? []) {
      const read = await boxesOf(page, part.path, ["avc1", "av01"]);
      expect(read?.holds.avc1 === true && read.holds.av01 === false, `${part.path} is H.264`).toBe(true);
      parts += 1;
    }
  }
  process.stdout.write(`      look-convert: ${label}: ${String(rows.length)} shorts, ${String(parts)} parts converted, Start to the list ${String(listMs)} ms\n`);
}

/** A file over 60 MB is chosen through the zone's field: a drop sends it in one DevTools message. */
function statBig(file: string): boolean {
  return statSync(file).size > 60_000_000;
}

test("a 12-minute AV1 video on dist-look ends with H.264 shorts", async ({ browser }) => {
  test.setTimeout(patient(1_800_000));
  const long = derive(LONG, path.join(scratch, "long_av1.mp4"), ["-c:v", "libsvtav1", "-preset", "12", "-g", "60", "-pix_fmt", "yuv420p", ...OPUS]);
  expect(videoCodec(long)).toBe("av1");
  const context = await browser.newContext();
  try {
    await longToShorts(await context.newPage(), long, "long_12min as AV1");
  } finally {
    await context.close();
  }
});

test("the founder's AV1 download (OFFCUT_AV1_LONG) on dist-look ends with H.264 shorts", async ({ browser }) => {
  const file = process.env.OFFCUT_AV1_LONG ?? "";
  test.skip(file === "" || !existsSync(file), "OFFCUT_AV1_LONG names no file");
  test.setTimeout(patient(2_400_000));
  expect(videoCodec(file)).toBe("av1");
  const context = await browser.newContext();
  try {
    await longToShorts(await context.newPage(), file, path.basename(file).slice(0, 24));
  } finally {
    await context.close();
  }
});
