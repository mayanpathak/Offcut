// V6.5 (v6.5implementation §14, D-624 to D-628): the vision pass in the browser the product
// runs in, on the vision build (dist-vision/, `pnpm build:e2e:vision`; the `media-vision`
// project, on a development machine only: no case here is tagged @no-gpu). The fixtures are
// derived (fixtures/manifest-v65.json).
//
// P275: the worker holds a checked face model and answers a detection.
// P276: `frameClip`, the sampler: a clip's own file to its path's keys, while the render session
// holds that file.
// P278: the pass in the product: a dropped clip's `frame.json`, its scene built with the path, a
// reload, Start over.
// P279: the framing itself, measured against the fixtures' recipes: a still face, a walking one,
// a cut, the kinds that keep the centre crop; the export against the preview; vision off against
// the flags build (V6.4's product); the person's drag; a cancel and a refused model; the long
// path. The vision build has every flag on, the cuts path among them: a time of the recording is
// read at its program time (`helpers/vision.ts` `centreAt`).
// P286: the posters of a long video's shorts are drawn with their paths.

import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

import { expect, type Page, test } from "@playwright/test";

import { messages } from "../src/copy/messages";
import type { FaceBox } from "../src/gen/domain";
import { exportTo, programAt } from "./helpers/cuts";
import { installFakeApi } from "./helpers/fake-api";
import { dragVideo, dropClip, ensureModelCached, expectTestBuild, genFixture, opfsList, patient, readIndexedDb, routeAssets, seekTo, setStyle } from "./helpers/fixtures";
import { openClipSignedIn } from "./helpers/long-windows";
import { PLAN_ANSWER } from "./helpers/plan-fixtures";
import { SHORTS_12MIN_DRAFTS } from "./helpers/shorts";
import { ssim } from "./helpers/ssim";
import {
  bandOf,
  centreAt,
  centreOf,
  CROP_W,
  faceCentres,
  type Framed,
  framedClip,
  frameFiles,
  identityRun,
  longRun,
  minPsnr,
  mirrorAt,
  movingFaceCentre,
  passedClip,
  posterRun,
  storedPath,
  streams,
  WIDTH,
  type WithHooks,
} from "./helpers/vision";

/** The pass's budget, as the product gives it (v6.5implementation D-630, "As measured (P272)"). */
const BUDGET_MS = 3000;
/** The flags build (V6.4's product with every flag on) and the vision build. */
const FLAGS_URL = "http://localhost:4174";
const VISION_URL = "http://localhost:4175";
/** TE-39's line, and the still face's: shares of the crop's width, as shares of the frame's. */
const LINE = (0.15 * CROP_W) / WIDTH;
const STILL_LINE = (0.1 * CROP_W) / WIDTH;

const scratch = mkdtempSync(path.join(tmpdir(), "offcut-vision-"));
test.afterAll(() => {
  rmSync(scratch, { recursive: true, force: true });
});

/** The clip page of the vision build, with the development hooks in place. */
async function openApp(page: Page): Promise<void> {
  await installFakeApi(page);
  await routeAssets(page);
  await page.goto("/app");
  await page.waitForFunction(() => "__offcutDev" in window, undefined, { timeout: 30_000 });
}

const warm = (page: Page, sha256?: string) => page.evaluate((digest) => (window as unknown as WithHooks).__offcutDev.visionWarm(digest), sha256);

/** The faces the vision worker finds in the frame of `fixture` shown at `seconds`. */
async function facesAt(page: Page, fixture: string, seconds: number): Promise<FaceBox[]> {
  const encoded = readFileSync(genFixture(fixture)).toString("base64");
  return page.evaluate(
    async ([base64, at]) => {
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
        await new Promise<void>((resolve) => {
          video.addEventListener("seeked", () => {
            resolve();
          });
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
        return await (window as unknown as WithHooks).__offcutDev.visionDetect(picture);
      } finally {
        URL.revokeObjectURL(address);
      }
    },
    [encoded, seconds] as const,
  );
}

test("the vision worker: warm succeeds, and a frame of the still face finds one face with its eyes and its mouth", async ({ page }) => {
  await openApp(page);
  expect((await warm(page)).ready).toBe(true);
  // A second warm finds the session there and fetches nothing.
  expect(await warm(page)).toEqual({ ready: true, fetched: false });

  const faces = await facesAt(page, "vision/face_static.mp4", 5);
  expect(faces).toHaveLength(1);
  const face = faces[0];
  if (face === undefined) {
    throw new Error("no face");
  }
  expect(face.score).toBeGreaterThanOrEqual(0.6);
  // The speaker fills the middle of the reference frame.
  expect(face.rect.h).toBeGreaterThan(0.3);
  expect(face.rect.x + face.rect.w / 2).toBeGreaterThan(0.3);
  expect(face.rect.x + face.rect.w / 2).toBeLessThan(0.7);
  // The eyes are above the mouth, and both are inside the face.
  expect(face.eyes_y).toBeGreaterThan(face.rect.y);
  expect(face.eyes_y).toBeLessThan(face.mouth_y);
  expect(face.mouth_y).toBeLessThan(face.rect.y + face.rect.h);
});

test("the vision worker finds no face on a screen with no face", async ({ page }) => {
  await openApp(page);
  expect((await warm(page)).ready).toBe(true);
  expect(await facesAt(page, "vision/screen_only.mp4", 5)).toEqual([]);
  expect(await facesAt(page, "vision/footage.mp4", 5)).toEqual([]);
});

test("a model whose bytes are changed is refused: warm reports failure and nothing is detected", async ({ page, context }) => {
  // One byte of the model changed on its way to the worker.
  let served = 0;
  await context.route("**/models/face-v1/*.onnx", async (route) => {
    const answer = await route.fetch();
    const body = await answer.body();
    body[1000] = ((body[1000] ?? 0) + 1) % 256;
    served += 1;
    await route.fulfill({ response: answer, body });
  });
  await openApp(page);
  expect(await warm(page)).toEqual({ ready: false, fetched: false });
  expect(served).toBe(1);
  expect(await facesAt(page, "vision/face_static.mp4", 5)).toEqual([]);

  // And the other way round: the right bytes against a manifest that names another digest.
  await context.unroute("**/models/face-v1/*.onnx");
  expect(await warm(page, "0".repeat(64))).toEqual({ ready: false, fetched: false });
  expect(await facesAt(page, "vision/face_static.mp4", 5)).toEqual([]);
  // The model as it is in the build is taken.
  expect((await warm(page)).ready).toBe(true);
  expect(await facesAt(page, "vision/face_static.mp4", 5)).toHaveLength(1);
});

// --- P276: the sampler -------------------------------------------------------------------

const frameClip = (page: Page, budgetMs = BUDGET_MS) => page.evaluate((budget) => (window as unknown as WithHooks).__offcutDev.visionFrame(budget), budgetMs);

/** What the page gets when it asks to write the open clip's source file: the name of the refusal while a worker holds it. */
function writerOnSource(page: Page): Promise<string> {
  return page.evaluate(async () => {
    const root = await navigator.storage.getDirectory();
    const clips = await root.getDirectoryHandle("clips");
    for await (const [, entry] of (clips as unknown as { entries(): AsyncIterable<[string, FileSystemHandle]> }).entries()) {
      if (entry.kind !== "directory") {
        continue;
      }
      try {
        const source = await (entry as FileSystemDirectoryHandle).getFileHandle("source");
        const writer = await source.createWritable({ keepExistingData: true });
        await writer.abort();
        return "a writer was given";
      } catch (error) {
        return error instanceof DOMException ? error.name : String(error);
      }
    }
    return "no clip";
  });
}

function framed(answer: Framed | { refused: string }): Framed {
  if ("refused" in answer) {
    throw new Error(`refused: ${answer.refused}`);
  }
  return answer;
}

test("frameClip on the still face gives one key and the outcome ok, while the render session holds the clip's file", async ({ page }) => {
  // P278: the product's own pass uses the same worker; it is over once its path is stored.
  await passedClip(page, "vision/face_static.mp4");
  expect((await warm(page)).ready).toBe(true);
  // The open clip's render session holds its source file with an exclusive handle.
  expect(await writerOnSource(page)).toBe("NoModificationAllowedError");

  const answer = framed(await frameClip(page));
  expect(answer.outcome).toBe("ok");
  // A keyframe every second for 20 s, and a still face: one key, on the face.
  expect(answer.samples).toBe(20);
  expect(answer.keys).toHaveLength(1);
  const key = answer.keys[0];
  expect(key?.cut).toBe(true);
  expect(key?.layout).toEqual({ kind: "single" });
  expect(key?.cx ?? 0).toBeGreaterThan(0.3);
  expect(key?.cx ?? 0).toBeLessThan(0.7);
  expect(key?.zone?.eyes_y ?? 1).toBeLessThan(key?.zone?.mouth_y ?? 0);
  // Inside its budget, with room.
  expect(answer.ms).toBeLessThan(BUDGET_MS);
  // The file is still the render session's, and the preview still stands.
  expect(await writerOnSource(page)).toBe("NoModificationAllowedError");
  await expect(page.getByTestId("preview-canvas")).toBeVisible();
});

test("frameClip on the cut gives two keys, the second with cut at the cut, and a second frameClip while one runs is refused cleanly", async ({ page }) => {
  await passedClip(page, "vision/face_cut.mp4");
  expect((await warm(page)).ready).toBe(true);

  const answer = framed(await frameClip(page));
  expect(answer.outcome).toBe("ok");
  expect(answer.keys).toHaveLength(2);
  const [left, right] = answer.keys;
  expect(left?.cut).toBe(true);
  expect(right?.cut).toBe(true);
  expect(right?.at).toBe(10_000);
  // The face is at the left third, then at the right third.
  expect(left?.cx ?? 1).toBeLessThan(0.45);
  expect(right?.cx ?? 0).toBeGreaterThan(0.55);

  // Two at once: the worker takes one job at a time; the other is refused, and nothing is left hanging.
  const both = await Promise.all([frameClip(page), frameClip(page)]);
  const done = both.filter((one): one is Framed => !("refused" in one));
  expect(done).toHaveLength(1);
  expect(both.filter((one) => "refused" in one)).toEqual([{ refused: "Busy" }]);
  expect(done[0]?.keys).toEqual(answer.keys);
  // And the next one is taken.
  expect(framed(await frameClip(page)).keys).toEqual(answer.keys);
});

// --- P278: the pass in the product ---------------------------------------------------------

test("a clip dropped on /app gets its path: frame.json is written, its scene is built with it, and the preview's crop is on the face", async ({ page }) => {
  const { stored, scene, map } = await framedClip(page, "vision/face_cut.mp4");
  // The pass of P276, run by the product itself: two shots, the second from the cut.
  expect(stored.outcome).toBe("ok");
  expect(stored.keys).toHaveLength(2);
  const [left, right] = stored.keys;
  expect(right?.at).toBe(10_000);
  expect(right?.cut).toBe(true);
  expect(scene).toEqual(stored.keys);
  // Where a face was found: sample times of the recording, ascending.
  expect(stored.found.length).toBeGreaterThan(10);
  expect([...stored.found].sort((a, b) => a - b)).toEqual(stored.found);

  // The file itself, on the device: one clip, its path beside its source, and nothing left of the temporary name.
  const files = await frameFiles(page);
  expect(files).toHaveLength(1);
  expect(JSON.parse(files[0]?.text ?? "null")).toMatchObject({ v: 1, outcome: "ok", keys: stored.keys });
  expect(await opfsList(page, `clips/${files[0]?.clip ?? ""}`)).not.toContain("frame.json.tmp");

  // The preview's video: the strip's centre is the face's, left of the middle and then right of it
  // (the fixed crop is at the middle for both).
  expect(left?.cx ?? 1).toBeLessThan(0.45);
  expect(right?.cx ?? 0).toBeGreaterThan(0.55);
  expect(Math.abs((await centreAt(page, map, 2_000)) - (left?.cx ?? 0))).toBeLessThan(0.02);
  expect(Math.abs((await centreAt(page, map, 16_000)) - (right?.cx ?? 0))).toBeLessThan(0.02);
  expect(centreOf((await mirrorAt(page, 2_000)).crop)).toBeCloseTo(0.5, 3);

  // A change in the review builds the scene again, and it is still framed.
  await setStyle(page, "Bold");
  expect(Math.abs((await centreAt(page, map, 2_000)) - (left?.cx ?? 0))).toBeLessThan(0.02);
  expect(Math.abs((await centreAt(page, map, 16_000)) - (right?.cx ?? 0))).toBeLessThan(0.02);
  await expect(page.getByTestId("preview-canvas")).toBeVisible();
});

test("a reload keeps the clip's path on the device", async ({ page }) => {
  const { stored } = await framedClip(page, "vision/face_static.mp4");
  expect(stored.keys).toHaveLength(1);
  const before = await frameFiles(page);
  expect(before).toHaveLength(1);

  await page.reload();
  await page.waitForFunction(() => "__offcutDev" in window, undefined, { timeout: 30_000 });
  await expect(page.getByTestId("drop-zone")).toBeVisible({ timeout: 30_000 });
  // The clip's files stay until the next clip is dropped (one clip is kept), and its path with them, whole.
  const after = await frameFiles(page);
  expect(after).toEqual(before);
  const again = await storedPath(page, before[0]?.clip ?? "");
  expect(again.stored).toEqual(stored);
  expect(again.scene).toEqual([]);
});

test("Start over removes the clip's path with the clip", async ({ page }) => {
  await framedClip(page, "vision/face_static.mp4");
  expect((await frameFiles(page)).map((file) => file.text !== null)).toEqual([true]);

  await page.getByRole("button", { name: messages.editor.startOver, exact: true }).click();
  await expect(page.getByTestId("drop-zone")).toBeVisible({ timeout: 15_000 });
  // The clip's directory is gone, and nothing of the path is left anywhere under clips/.
  await expect.poll(() => frameFiles(page), { timeout: 10_000 }).toEqual([]);
  expect((await storedPath(page)).stored).toBeNull();
});

// --- P279: the framing, against the recipes ------------------------------------------------

const mean = (values: readonly number[]): number => values.reduce((sum, v) => sum + v, 0) / Math.max(1, values.length);
const known = (values: readonly (number | null)[]): number[] => values.filter((v): v is number => v !== null);

test("the still face: one key, the same crop at five times across the clip, centred on the face", async ({ page }) => {
  const { stored, map } = await framedClip(page, "vision/face_static.mp4");
  expect(stored.outcome).toBe("ok");
  expect(stored.keys).toHaveLength(1);
  const times = [2_000, 6_000, 10_000, 14_000, 18_000];
  const centres: number[] = [];
  for (const at of times) {
    centres.push(await centreAt(page, map, at));
  }
  // One crop: the strip does not move by half a pixel in 16 s.
  for (const centre of centres) {
    expect(Math.abs(centre - (centres[0] ?? 0)) * WIDTH).toBeLessThan(0.5);
  }
  // On the face: where the detector, alone, finds it in the frames shown at those times.
  const faces = known(await faceCentres(page, "vision/face_static.mp4", times.map((at) => at / 1000)));
  expect(faces).toHaveLength(times.length);
  expect(Math.abs((centres[0] ?? 0) - mean(faces))).toBeLessThan(STILL_LINE);
  // And the fixed crop, which shows the frame's middle, is not asked: the path's strip is.
  expect(centreOf((await mirrorAt(page, 2_000)).crop)).toBeCloseTo(0.5, 3);
});

test("the walking face: the crop stays within 15% of its width of the face, and never moves against it", async ({ page }) => {
  test.setTimeout(patient(300_000));
  // The speaker's own place inside the reference picture, time by time (a person sways): the
  // detector alone, on the still fixture, before any clip is brought in.
  const all: number[] = [];
  for (let at = 500; at <= 19_000; at += 500) {
    all.push(at);
  }
  await openApp(page);
  expect((await warm(page)).ready).toBe(true);
  const inReference = await faceCentres(page, "vision/face_static.mp4", all.map((at) => at / 1000));
  expect(known(inReference)).toHaveLength(all.length);

  // The fixture has a keyframe only every 5 s: the pass inside its budget is partial, and the
  // finishing pass makes the path whole and sets the scene with it (the clip is untouched).
  const { stored, scene, map } = await framedClip(page, "vision/face_moving.mp4", { whole: true });
  expect(stored.outcome).toBe("ok");
  expect(stored.late).toBe(true);
  expect(scene).toEqual(stored.keys);
  expect(stored.keys.length).toBeGreaterThan(10);

  const read: { at: number; centre: number; off: number }[] = [];
  for (const [i, at] of all.entries()) {
    const centre = await centreAt(page, map, at);
    read.push({ at, centre, off: Math.abs(centre - movingFaceCentre(at, inReference[i] ?? 0.5)) });
  }
  // Eight times across the move, each inside the line.
  for (const at of [1_000, 3_000, 5_000, 7_000, 9_000, 11_000, 13_000, 15_000]) {
    const one = read.find((r) => r.at === at);
    expect(one?.off ?? 1, `at ${String(at)} ms the crop is ${(((one?.off ?? 1) * WIDTH) / CROP_W).toFixed(3)} of its width off the face`).toBeLessThan(LINE);
  }
  // TE-39's line on every read: at least 95% inside.
  const inside = read.filter((r) => r.off < LINE).length;
  process.stdout.write(
    `      the walking face: ${String(inside)} of ${String(read.length)} reads inside the line; the worst ${((Math.max(...read.map((r) => r.off)) * WIDTH) / CROP_W).toFixed(3)} of the crop's width\n`,
  );
  expect(inside / read.length).toBeGreaterThanOrEqual(0.95);
  // Never against the face: to the right while it walks right (to 8 s), to the left while it
  // walks back (to 16 s), then still.
  const tiny = 0.5 / WIDTH;
  for (const [i, now] of read.entries()) {
    const next = read[i + 1];
    if (next === undefined) {
      continue;
    }
    if (next.at <= 8_000) {
      expect(next.centre, `from ${String(now.at)} ms`).toBeGreaterThanOrEqual(now.centre - tiny);
    } else if (now.at >= 8_000 && next.at <= 16_000) {
      expect(next.centre, `from ${String(now.at)} ms`).toBeLessThanOrEqual(now.centre + tiny);
    } else if (now.at >= 17_500) {
      expect(Math.abs(next.centre - now.centre), `from ${String(now.at)} ms`).toBeLessThan(tiny);
    }
  }
  // The crop travelled with the walk: about 512 px out.
  const out = (read.find((r) => r.at === 8_000)?.centre ?? 0) - (read.find((r) => r.at === 500)?.centre ?? 0);
  expect(out * WIDTH).toBeGreaterThan(400);
});

test("the cut: the crop jumps between two frames, and no frame holds a middle value", async ({ page }) => {
  const { stored, map } = await framedClip(page, "vision/face_cut.mp4");
  const [left, right] = stored.keys;
  const jump = (right?.cx ?? 0) - (left?.cx ?? 0);
  expect(jump).toBeGreaterThan(0.2);
  // The program's frames around the cut at 10 s of the recording: a frame shows the recording at
  // its own time (a thirtieth of a second apart), so the last frame before the cut is the last
  // whose time is before 10 s. Each frame is read twice, at its start and half way through it.
  const cutAt = programAt(map, 10_000);
  expect(cutAt).not.toBeNull();
  const first = Math.ceil((((cutAt ?? 0) - 1e-6) * 30) / 1000);
  const before: number[] = [];
  const after: number[] = [];
  for (let frame = first - 9; frame < first + 9; frame += 1) {
    for (const part of [0, 0.5]) {
      const program = Math.ceil(((frame + part) * 1000) / 30);
      (frame < first ? before : after).push(centreOf((await mirrorAt(page, program)).src));
    }
  }
  expect(before).toHaveLength(18);
  expect(after).toHaveLength(18);
  for (const centre of before) {
    expect(Math.abs(centre - (left?.cx ?? 0))).toBeLessThan(0.003);
  }
  for (const centre of after) {
    expect(Math.abs(centre - (right?.cx ?? 0))).toBeLessThan(0.003);
  }
  // One frame before against one frame after: the whole jump.
  expect(Math.abs((after[0] ?? 0) - (before.at(-1) ?? 0) - jump)).toBeLessThan(0.006);
});

test("two faces and a screen are shown whole (Fit), and footage keeps the centre crop", async ({ page }) => {
  test.setTimeout(patient(300_000));
  // P287: the layouts are built (`vision-layouts.spec.ts` measures their pictures). Here: what the
  // pass stores for each kind, and that the clip's own strip stays the middle of the frame.
  for (const [fixture, kind] of [
    ["vision/two_faces.mp4", "fit"],
    ["vision/screen_only.mp4", "fit"],
    ["vision/footage.mp4", "single"],
  ] as const) {
    const { stored, map } = await passedClip(page, fixture);
    expect(stored.outcome, fixture).not.toBe("partial");
    // Two people and a screen have a key that says Fit; footage has none but the middle's.
    expect(stored.keys.length, fixture).toBeGreaterThanOrEqual(kind === "fit" ? 1 : 0);
    for (const key of stored.keys) {
      expect(key.layout.kind, fixture).toBe(kind);
      expect(key.cx, fixture).toBe(0.5);
    }
    // The middle: on neither of the two faces, which stand at the frame's quarters.
    for (const at of [3_000, 10_000, 17_000]) {
      expect(await centreAt(page, map, at), `${fixture} at ${String(at)} ms`).toBeCloseTo(0.5, 3);
    }
    await expect(page.getByTestId("preview-canvas")).toBeVisible();
  }
});

test("the export is framed as the preview: three frames of the walking face match the preview's at the same program times", async ({ page }) => {
  test.setTimeout(patient(600_000));
  const { stored, map } = await framedClip(page, "vision/face_moving.mp4", { whole: true, plan: "creator" });
  expect(stored.outcome).toBe("ok");
  // The preview draws 360 wide and the export 1080 wide through an encoder: the two are compared
  // at a size where the picture's place is what differs, not its sharpness (read on D1: the same
  // place 0.97 to 0.99, another place of the walk under 0.5).
  const [W, H] = [45, 40];
  const shots: { frame: number; file: string; centre: number }[] = [];
  for (const at of [3_000, 8_500, 13_000]) {
    const frame = Math.round(((programAt(map, at) ?? 0) * 30) / 1000);
    // The scrub bar counts whole milliseconds: the first one inside the frame, never the one before it.
    const program = Math.ceil((frame * 1000) / 30);
    await seekTo(page, program);
    // The paused preview draws the frame at the scrub bar's time: two same pictures in a row.
    const canvas = page.getByTestId("preview-canvas");
    let last = await canvas.screenshot();
    await expect
      .poll(
        async () => {
          const now = await canvas.screenshot();
          const same = now.equals(last);
          last = now;
          return same;
        },
        { timeout: 15_000, intervals: [400] },
      )
      .toBe(true);
    const file = path.join(scratch, `preview-${String(frame)}.png`);
    writeFileSync(file, last);
    shots.push({ frame, file, centre: centreOf((await mirrorAt(page, program)).src) });
  }
  // The three times show the speaker at three places.
  expect(Math.abs((shots[1]?.centre ?? 0) - (shots[0]?.centre ?? 0))).toBeGreaterThan(0.1);

  const exported = path.join(scratch, "walking.mp4");
  await exportTo(page, exported);
  // The paused preview shows the last frame its decoder gave: the export's frame at that time, or
  // the one before it (read on D1: the one before, at all three times). The better of the two.
  const similar: number[] = [];
  for (const shot of shots) {
    const preview = bandOf(shot.file, W, H);
    similar.push(Math.max(ssim(preview, bandOf(exported, W, H, shot.frame)), ssim(preview, bandOf(exported, W, H, shot.frame - 1))));
  }
  process.stdout.write(`      the export against the preview: SSIM ${similar.map((s) => s.toFixed(4)).join(", ")}\n`);
  for (const s of similar) {
    expect(s).toBeGreaterThanOrEqual(0.95);
  }
  // And a frame from another place is not that picture: the measure sees the crop.
  const other = ssim(bandOf(shots[0]?.file ?? "", W, H), bandOf(exported, W, H, shots[1]?.frame ?? 0));
  expect(other).toBeLessThan(0.8);
});

test("with vision off the vision build is the flags build: the same stored records, the same cache key, the same export", async ({ browser }) => {
  test.setTimeout(patient(900_000));
  const fixture = "speech/speech_60s_landscape.mp4";
  const flags = await identityRun(browser, FLAGS_URL, fixture, scratch);
  const off = await identityRun(browser, VISION_URL, fixture, scratch, { off: true });
  expect(flags.records).toMatchObject({ transcript: expect.anything(), edits: expect.anything(), renderCacheKeys: [expect.any(String)] });
  // The transcript, the edit state and the export cache's key (the events, the plan, the time map, the renderer).
  expect(off.records).toEqual(flags.records);
  // The same export, by `flags-identity.spec.ts`' measure.
  expect(streams(off.file)).toEqual(streams(flags.file));
  expect(minPsnr(flags.file, off.file)).toBeGreaterThanOrEqual(40);
  // Nothing of a path on either: no file, no keys in the scene.
  expect(flags.frames.files.every((file) => file.text === null)).toBe(true);
  expect(off.frames).toEqual({ files: [{ clip: off.frames.files[0]?.clip ?? "", text: null }], scene: [] });
});

test("dragging the video shifts the path by the person's offset, and the strip stays in the frame", async ({ page }) => {
  // Two shots: the face at the left third, then at the right third.
  const { stored, map } = await framedClip(page, "vision/face_cut.mp4");
  const [left, right] = [stored.keys[0]?.cx ?? 0, stored.keys[1]?.cx ?? 0];
  const free = WIDTH - CROP_W;
  const [clipId] = await opfsList(page, "clips");
  const offsetNow = async (): Promise<number> => {
    const edits = (await readIndexedDb(page, "edits", clipId ?? "")) as { value: { editState: { crop_offset: number } } } | undefined;
    return edits?.value.editState.crop_offset ?? 0;
  };
  /** The strip's left edge for a path's centre and an offset, before it is held in the frame, and after (`framing.rs` `crop_rect_at`). */
  const asked = (cx: number, offset: number): number => cx * WIDTH - CROP_W / 2 + (offset * free) / 2;
  const expected = (cx: number, offset: number): number => (Math.min(free, Math.max(0, asked(cx, offset))) + CROP_W / 2) / WIDTH;
  const shown = async (): Promise<[number, number]> => [await centreAt(page, map, 2_000), await centreAt(page, map, 16_000)];
  const close = (a: number, b: number): void => {
    expect(Math.abs(a - b) * WIDTH).toBeLessThan(1);
  };

  const [l0, r0] = await shown();
  close(l0, expected(left, 0));
  close(r0, expected(right, 0));

  // A small drag: the offset is the person's, and both shots are shifted by it.
  await dragVideo(page, 0.1);
  const small = await offsetNow();
  expect(small).not.toBe(0);
  const [l1, r1] = await shown();
  close(l1, expected(left, small));
  close(r1, expected(right, small));
  expect(Math.abs(l1 - l0) * WIDTH).toBeGreaterThan(10);
  close(l1 - l0, r1 - r0);
  // The scene still holds the path: the offset shifts it, it does not replace it.
  expect((await storedPath(page)).scene).toEqual(stored.keys);

  // Dragged as far as it goes, the same way: the shot whose face is on that side is held at the
  // frame's edge; the other is shifted by half the free width and stays inside.
  for (let i = 0; i < 3; i += 1) {
    await dragVideo(page, 0.45);
  }
  const far = await offsetNow();
  expect(Math.abs(far)).toBeGreaterThan(0.9);
  expect(Math.sign(far)).toBe(Math.sign(small));
  const [l2, r2] = await shown();
  close(l2, expected(left, far));
  close(r2, expected(right, far));
  const [held, moved] = far < 0 ? [left, right] : [right, left];
  // Held: what the offset asks for is outside the frame, and the strip's centre is the edge's.
  if (far < 0) {
    expect(asked(held, far)).toBeLessThan(0);
  } else {
    expect(asked(held, far)).toBeGreaterThan(free);
  }
  close(expected(held, far), far < 0 ? CROP_W / 2 / WIDTH : 1 - CROP_W / 2 / WIDTH);
  // Shifted: inside the frame, by the whole of the offset.
  expect(asked(moved, far)).toBeGreaterThan(0);
  expect(asked(moved, far)).toBeLessThan(free);
  for (const at of [2_000, 16_000]) {
    const edge = (await mirrorAt(page, Math.round(programAt(map, at) ?? at))).src;
    expect(edge.x).toBeGreaterThanOrEqual(0);
    expect(edge.x + edge.w).toBeLessThanOrEqual(WIDTH + 0.01);
  }
});

test("a cancel during the pass leaves no frame.json and no job in the worker", async ({ page }) => {
  test.setTimeout(patient(300_000));
  await page.setViewportSize({ width: 1280, height: 800 });
  await ensureModelCached(page.context());
  // The plan's answer takes 20 s: the run waits for it in its last stage, while the pass, begun a
  // moment before, reads the walking face (2 s and more).
  await installFakeApi(page, { session: { plan: "free" }, plan: { response: PLAN_ANSWER, delayMs: 20_000 } });
  await routeAssets(page);
  await page.goto("/app");
  await expect(page.getByTestId("drop-zone")).toBeVisible({ timeout: 30_000 });
  await expectTestBuild(page);
  await dropClip(page, genFixture("vision/face_moving.mp4"));
  const visuals = page.getByTestId("processing").locator("ol > li").nth(3).locator("svg");
  await expect(visuals).toHaveCount(1, { timeout: patient(240_000) });
  await page.getByTestId("cancel-job").click();
  await expect(page.getByTestId("clip-cancelled")).toBeVisible({ timeout: 30_000 });

  // The clip is kept, without a path: the pass did not reach its end.
  await page.waitForTimeout(4_000);
  const files = await frameFiles(page);
  expect(files).toHaveLength(1);
  expect(files[0]?.text).toBeNull();
  expect(await opfsList(page, `clips/${files[0]?.clip ?? ""}`)).not.toContain("frame.json.tmp");
  // And the worker has no job: the next pass is taken at once, not refused as busy.
  const next = await frameClip(page, 500);
  expect(next).not.toEqual({ refused: "Busy" });
});

test("a model that fails its check gives the centre crop and a ready clip", async ({ page, context }) => {
  await context.route("**/models/face-v1/*.onnx", async (route) => {
    const answer = await route.fetch();
    const body = await answer.body();
    body[1000] = ((body[1000] ?? 0) + 1) % 256;
    await route.fulfill({ response: answer, body });
  });
  await openClipSignedIn(page, genFixture("vision/face_cut.mp4"));
  await expect(page.getByTestId("preview-canvas")).toBeVisible();
  // No pass ran: nothing is stored, the scene has no path, and the crop is today's at both shots.
  await page.waitForTimeout(5_000);
  expect(await storedPath(page)).toEqual({ stored: null, scene: [] });
  expect((await frameFiles(page)).map((file) => file.text)).toEqual([null]);
  for (const at of [2_000, 16_000]) {
    const mirror = await mirrorAt(page, at);
    expect(centreOf(mirror.src)).toBeCloseTo(0.5, 3);
    expect(centreOf(mirror.crop)).toBeCloseTo(0.5, 3);
  }
});

test("the long path: every short is ready and has its path, and the list and the queue's order are the flags build's", async ({ browser }) => {
  test.setTimeout(patient(1_800_000));
  const long = genFixture("long_12min.mp4");
  const flags = await longRun(browser, FLAGS_URL, long);
  const vision = await longRun(browser, VISION_URL, long, { framed: true });
  // Six shorts, each ready, on both builds: the same list, in the same order, made ready in the same order.
  expect(vision.titles).toEqual(SHORTS_12MIN_DRAFTS.map((draft) => draft.title));
  expect(vision.rows.map((row) => row.state)).toEqual(SHORTS_12MIN_DRAFTS.map(() => "ready"));
  expect(vision.rows).toEqual(flags.rows);
  expect(vision.titles).toEqual(flags.titles);
  expect(vision.order).toEqual(flags.order);
  expect(vision.order).toHaveLength(SHORTS_12MIN_DRAFTS.length);
  // The flags build stores no path; on the vision build every short's pass ended and stored what it found.
  expect(flags.paths).toEqual(SHORTS_12MIN_DRAFTS.map(() => null));
  for (const [i, stored] of vision.paths.entries()) {
    expect(stored, `short ${String(i)}`).not.toBeNull();
    expect(["ok", "partial", "none"]).toContain(stored?.outcome);
  }
  process.stdout.write(
    `      the long path: ${vision.paths.map((p) => `${p?.outcome ?? "no file"}/${String(p?.keys.length ?? 0)}${p?.late === true ? " late" : ""}`).join(", ")}\n`,
  );
});

test("the poster of a short is drawn with its path: every late path's poster is drawn again, and it is the framed preview's picture at its time", async ({ browser }) => {
  test.setTimeout(patient(1_800_000));
  const run = await posterRun(browser, VISION_URL, genFixture("long_12min.mp4"), scratch, 0);
  process.stdout.write(
    `      posters: ${run.shorts.map((s) => `${String(s.keys.length)} keys${s.late ? " late" : ""}${s.posterAfterPath ? ", poster after" : ", POSTER BEFORE"}`).join("; ")}\n`,
  );
  // D-644 (F-6): each short has its path, and its poster's file was written after its path's.
  expect(run.shorts).toHaveLength(SHORTS_12MIN_DRAFTS.length);
  for (const [i, short] of run.shorts.entries()) {
    expect(short.keys.length, `short ${String(i)}`).toBeGreaterThan(0);
    expect(short.posterAfterPath, `short ${String(i)}`).toBe(true);
  }
  // The opened short is framed by its stored path, and its poster is that picture at the poster's
  // time. Compared as the export against the preview is: at a size where the picture's place is
  // what differs, not its sharpness; and inside the canvas's rounded edge, which a screenshot of
  // the preview has and the poster's file has not (read on D1: 0.897 with that edge, on pictures
  // that are flat colour there).
  expect(run.framed).toBe(true);
  const similar = ssim(bandOf(run.poster, 45, 40, undefined, 0.05), bandOf(run.preview, 45, 40, undefined, 0.05));
  process.stdout.write(`      the poster against the framed preview at ${String(run.atMs)} ms: SSIM ${similar.toFixed(4)}\n`);
  expect(similar).toBeGreaterThanOrEqual(0.9);
});
