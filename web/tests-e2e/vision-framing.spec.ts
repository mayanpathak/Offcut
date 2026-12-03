// V6.5 (v6.5implementation §14, D-624 to D-628): the vision pass in the browser the product
// runs in, on the vision build (dist-vision/, `pnpm build:e2e:vision`; the `media-vision`
// project, on a development machine only: no case here is tagged @no-gpu). The fixtures are
// derived (fixtures/manifest-v65.json).
//
// P275: the worker holds a checked face model and answers a detection.

import { readFileSync } from "node:fs";

import { expect, type Page, test } from "@playwright/test";

import type { FaceBox } from "../src/gen/domain";
import { installFakeApi } from "./helpers/fake-api";
import { genFixture, routeAssets } from "./helpers/fixtures";

type VisionHooks = {
  visionWarm(sha256?: string): Promise<{ ready: boolean; fetched: boolean }>;
  visionDetect(picture: ImageBitmap): Promise<FaceBox[]>;
};
type WithHooks = { __offcutDev: VisionHooks };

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
        return await (window as unknown as WithHooks).__offcutDev.visionDetect(await createImageBitmap(video));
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
