import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";

import { defineConfig } from "@playwright/test";
import { devices } from "@playwright/test";

// Locally and on a pull request the suite runs against `vite preview`, which
// serves the build with the production headers (D-15). After a deploy the
// same suite is pointed at the deployment: E2E_BASE_URL=<url> ... --grep @smoke
const deployedUrl = process.env.E2E_BASE_URL;
const PREVIEW_URL = "http://localhost:4173";
// V6.1 (v6.1implementation D-394): the same suites' build with `long_video`
// and `high_res` on, `pnpm build:e2e:flags` into dist-flags/, served on a
// second port. Its server starts only where that build exists.
const FLAGS_URL = "http://localhost:4174";
const FLAGS_BUILT = existsSync(fileURLToPath(new URL("dist-flags/index.html", import.meta.url)));
// V6.5 (v6.5implementation D-624): the build with `vision` on, `pnpm build:e2e:vision` into dist-vision/.
// Its server starts only where that build exists, as the flags server does.
const VISION_URL = "http://localhost:4175";
const VISION_BUILT = existsSync(fileURLToPath(new URL("dist-vision/index.html", import.meta.url)));
// V6.6b (v6.6bimplementation D-659): the build with production's flags and `finished_look`,
// `pnpm build:e2e:look` into dist-look/. Its server starts only where that build exists. Port 4176 is
// left to the speed measurements' base build, so a server left running is never taken for this one.
const LOOK_URL = "http://localhost:4177";
const LOOK_BUILT = existsSync(fileURLToPath(new URL("dist-look/index.html", import.meta.url)));
// V6.7 (v6.7implementation D-727): the look build's flags and `music`, `pnpm build:e2e:sound` into
// dist-sound/, port 4178. Its server starts only where that build exists, as the look build's does.
const SOUND_URL = "http://localhost:4178";
const SOUND_BUILT = existsSync(fileURLToPath(new URL("dist-sound/index.html", import.meta.url)));
// The Link release (docs/link D-782): the sound build's flags and `link_source`, `pnpm build:e2e:link` into
// dist-link/, port 4179. Its server starts only where that build exists, as the sound build's does.
const LINK_URL = "http://localhost:4179";
const LINK_BUILT = existsSync(fileURLToPath(new URL("dist-link/index.html", import.meta.url)));
// V6.8 (v6.8implementation D-844): the link build's flags, `layers` and `stock_broll`, `pnpm build:e2e:layers`
// into dist-layers/, port 4181. Its server starts only where that build exists, as the link build's does.
const LAYERS_URL = "http://localhost:4181";
const LAYERS_BUILT = existsSync(fileURLToPath(new URL("dist-layers/index.html", import.meta.url)));
// V6.9 (v6.9implementation D-922): the layers build's flags and `shorts_control`, `pnpm build:e2e:control`
// into dist-control/, port 4182. Its server starts only where that build exists, as the layers build's does.
const CONTROL_URL = "http://localhost:4182";
const CONTROL_BUILT = existsSync(fileURLToPath(new URL("dist-control/index.html", import.meta.url)));
// V6.10 (v6.10implementation D-1100): the control build's flags and `brand_kit`, `pnpm build:e2e:brand` into
// dist-brand/, port 4185 (4183 and 4184 are the app's). Its server starts only where that build exists.
const BRAND_URL = "http://localhost:4185";
const BRAND_BUILT = existsSync(fileURLToPath(new URL("dist-brand/index.html", import.meta.url)));
// V6.11 (v6.11implementation D-1160): the brand build's flags with `new_background` and `words_behind`,
// `pnpm build:e2e:room` into dist-room/, port 4186. Its server starts only where that build exists, and is never one
// that was already there: V6.10 once measured another product's page for 14 minutes.
const ROOM_URL = "http://localhost:4186";
const ROOM_BUILT = existsSync(fileURLToPath(new URL("dist-room/index.html", import.meta.url)));
// `media-room-off` shares port 4185 with the brand's project, whose server may be reused. So before a run that names
// it, whatever answers there must serve dist-brand/index.html, byte for byte. Nobody there: the run starts its own.
if (process.argv.some((argument) => argument.includes("media-room-off"))) {
  const check = `fetch(process.argv[1]).then((r) => r.text(), () => null).then((served) => {
    const built = require("node:fs").readFileSync(process.argv[2], "utf8");
    process.exit(served === null || served === built ? 0 : 1);
  });`;
  execFileSync(process.execPath, ["-e", check, `${BRAND_URL}/`, fileURLToPath(new URL("dist-brand/index.html", import.meta.url))]);
}
// App (docs/app D-986, D-1007): the control build's flags and `phone`, `pnpm build:e2e:phone` into dist-phone/,
// port 4183. Its server starts only where that build exists, as the control build's does.
const PHONE_URL = "http://localhost:4183";
const PHONE_BUILT = existsSync(fileURLToPath(new URL("dist-phone/index.html", import.meta.url)));

// The media suites take a clip through the pipeline in a real Chrome. They
// need a build made with the test key (v2implementation D-24), and the model
// in `fixtures/.cache/`, which `media-setup` puts there. On D1 the build is
// `pnpm build:e2e` (the key in the environment): a production bundle made in
// the `test` mode, which keeps the player's caption mirrors and the
// development hooks that `preview-sync` and `review-edit` read
// (v4implementation D-155, §20.4). CI's Windows job runs the `@no-gpu` cases
// on the production build of the ci job: of V4's suites, the import and the
// model-download cancels of `cancel.spec.ts` (§19.4).
const MEDIA_SUITES = [
  "model-download.spec.ts",
  "pipeline-preview.spec.ts",
  "export-creator.spec.ts",
  "export-free.spec.ts",
  "timeline-preserved.spec.ts",
  "rejections.spec.ts",
  "preview-sync.spec.ts",
  "review-edit.spec.ts",
  "cancel.spec.ts",
  "cloud-transcribe.spec.ts",
  // V6.2 (TE-30, D-474): the images drawn in the browser against their golden. D1 only (no @no-gpu case).
  "image-parity.spec.ts",
];
// V6.1 (§11.4): the suites of the flags-on build. `rejections.spec.ts` runs
// there unchanged, less the three cases whose file the flags-on clip page
// takes: 4K (DC-2, now `high-res.spec.ts`), "start over" (its refused file is
// that 4K one) and the 500 MB size limit (DC-3: 16 GB with `high_res`).
// V6.2 (P209): `enhance-panel.spec.ts`, the Enhance panel on the flags-on build.
// V6.2 (P210): `ai-plan.spec.ts`, the AI plan through the fake API's `/plan`.
// Neither has a @no-gpu case: both run on a development machine, not in CI.
const FLAG_SUITES = [
  "route-long.spec.ts",
  "high-res.spec.ts",
  "long-resume.spec.ts",
  "flags-identity.spec.ts",
  "rejections.spec.ts",
  "enhance-panel.spec.ts",
  "ai-plan.spec.ts",
  // V6.3 (P237): the Cuts tab; on a development machine (no @no-gpu case).
  "cuts-list.spec.ts",
  // V6.3 (P238): a cut clip's export against its map, and a stitched short; on a development machine.
  "cuts_applied.spec.ts",
  "stitched.spec.ts",
  // V6.4 (P245, P246): Opus in parts, regions and pcm16 on the real worker; on a development machine.
  "opus-audio.spec.ts",
  // V6.4 (P267): the Director's stages across a reload; on a development machine (P268b: no @no-gpu case,
  // CI's flags-on build has neither `director` nor the development hooks).
  "long-shorts-resume.spec.ts",
  // V6.4 (P268): the Director's whole path, the fake API up and down; on a development machine.
  "long-to-shorts.spec.ts",
  // V6.5 (P273, D-645): the landing page's "Long → Shorts"; every case @no-gpu, so CI's flags build runs it.
  "landing-long.spec.ts",
  // The Link release (docs/link P383): the flag off is V6.7's page; on a development machine (no @no-gpu case).
  "link-off.spec.ts",
  // V6.8 (P416, plan 15.1 line 6): the flags off are today's page; on a development machine (no @no-gpu case).
  "layers-off.spec.ts",
  // V6.9 (P449, plan 15.1 point 7): `shorts_control` off is today's page; on a development machine (no @no-gpu case).
  "control-off.spec.ts",
  // V6.10 (P534, D-1100): the brand kit off is V6.9's page (written in P553); on a development machine.
  "brand-off.spec.ts",
];
const FLAGS_TAKE = /REJECT_RESOLUTION: rej_4k\.mp4 |REJECT_FILE_SIZE: a file over the size limit|start over: from a refusal/;
// On a machine without a graphics processor a case may take this many times
// longer (`patient` of tests-e2e/helpers/fixtures.ts stretches its waits the same way).
const TIMEOUT_SCALE = Number(process.env.E2E_TIMEOUT_SCALE ?? "1");
const MEDIA_TIMEOUT_MS = 300_000 * TIMEOUT_SCALE;
// Arguments Chrome is started with for the media suites and the bench, where a
// machine needs some to give a page WebGPU: the hosted runner of CI, which has
// no graphics card (TE-10). Separated by spaces. None on a development machine.
const MEDIA_CHROME_ARGS = (process.env.E2E_CHROME_ARGS ?? "").split(" ").filter((argument) => argument !== "");
// A trace holds what the page showed: the lines of the feed, and frames of the
// clip with its captions. No report of these suites may carry that (§22.5).
const MEDIA_USE = { channel: "chrome", trace: "off", launchOptions: { args: MEDIA_CHROME_ARGS } } as const;

// App (docs/app D-1007): Playwright's own Android phone, at the narrow width the plan holds to (§7).
const ANDROID_PHONE = { ...devices["Pixel 7"], viewport: { width: 360, height: 740 }, screen: { width: 360, height: 740 } };

export default defineConfig({
  testDir: "tests-e2e",
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [["list"], ["html", { open: "never" }]] : "list",
  // Whether the suite runs against a real deployment. Tests read this, not the environment.
  metadata: { deployed: deployedUrl !== undefined },
  use: {
    baseURL: deployedUrl ?? PREVIEW_URL,
    channel: "chrome",
    trace: "retain-on-failure",
  },
  projects: [
    // `pnpm e2e`, and the Linux job of CI. No dependency: it never fetches the model.
    { name: "non-media", testMatch: ["landing.spec.ts", "signin.spec.ts", "checkout.spec.ts"] },
    // With the arguments of the suites it stands for: it asks whether their Chrome can run the app.
    { name: "media-setup", testMatch: "media.setup.ts", fullyParallel: false, workers: 1, use: MEDIA_USE },
    {
      name: "media",
      testMatch: MEDIA_SUITES,
      dependencies: ["media-setup"],
      timeout: MEDIA_TIMEOUT_MS,
      // One clip at a time: a case loads the speech model and the GPU.
      fullyParallel: false,
      workers: 1,
      use: MEDIA_USE,
    },
    // `pnpm e2e:media:flags` (V6.1, D-394): FLAG_SUITES against dist-flags/.
    // A spec knows the build it tests from this project's name.
    {
      name: "media-flags",
      testMatch: FLAG_SUITES,
      grepInvert: FLAGS_TAKE,
      dependencies: ["media-setup"],
      timeout: MEDIA_TIMEOUT_MS,
      fullyParallel: false,
      workers: 1,
      use: { ...MEDIA_USE, baseURL: deployedUrl ?? FLAGS_URL },
    },
    // `pnpm e2e:media:vision` (V6.5, D-624): the vision specs against dist-vision/, on a development
    // machine only. No vision spec is tagged @no-gpu: CI builds no vision build.
    {
      name: "media-vision",
      testMatch: "vision-*.spec.ts",
      dependencies: ["media-setup"],
      timeout: MEDIA_TIMEOUT_MS,
      fullyParallel: false,
      workers: 1,
      use: { ...MEDIA_USE, baseURL: VISION_URL },
    },
    // `pnpm e2e:media:look` (V6.6b, D-659): the look specs against dist-look/, on a development
    // machine only, as the vision specs are. No look spec is tagged @no-gpu: CI builds no look build.
    {
      name: "media-look",
      testMatch: "look-*.spec.ts",
      dependencies: ["media-setup"],
      timeout: MEDIA_TIMEOUT_MS,
      fullyParallel: false,
      workers: 1,
      use: { ...MEDIA_USE, baseURL: LOOK_URL },
    },
    // `pnpm e2e:media:sound` (V6.7, D-727): the sound specs against dist-sound/, on a development
    // machine only, as the look specs are: CI builds no sound build.
    {
      name: "media-sound",
      testMatch: "sound-*.spec.ts",
      dependencies: ["media-setup"],
      timeout: MEDIA_TIMEOUT_MS,
      fullyParallel: false,
      workers: 1,
      use: { ...MEDIA_USE, baseURL: SOUND_URL },
    },
    // `pnpm e2e:media:link` (the Link release, D-782): the link specs against dist-link/, on a development
    // machine only: CI builds no link build. `link-off.spec.ts` is not one of them: it proves the flag
    // off, so it runs on the flags build (P383 adds it to FLAG_SUITES).
    {
      name: "media-link",
      testMatch: "link-*.spec.ts",
      testIgnore: "link-off.spec.ts",
      dependencies: ["media-setup"],
      timeout: MEDIA_TIMEOUT_MS,
      fullyParallel: false,
      workers: 1,
      use: { ...MEDIA_USE, baseURL: LINK_URL },
    },
    // `pnpm e2e:media:layers` (V6.8, D-844): the B-roll spec against dist-layers/, on a development machine
    // only: CI has no graphics card and builds no layers build.
    {
      name: "media-layers",
      testMatch: "broll.spec.ts",
      dependencies: ["media-setup"],
      timeout: MEDIA_TIMEOUT_MS,
      fullyParallel: false,
      workers: 1,
      use: { ...MEDIA_USE, baseURL: LAYERS_URL },
    },
    // `pnpm e2e:media:control` (V6.9, D-922): the control's spec against dist-control/, on a development
    // machine only: CI has no graphics card and builds no control build. Only `control.spec.ts`:
    // `control-off.spec.ts` proves the flag off, so it is not one of this project's.
    {
      name: "media-control",
      testMatch: "control.spec.ts",
      testIgnore: "control-off.spec.ts",
      dependencies: ["media-setup"],
      timeout: MEDIA_TIMEOUT_MS,
      fullyParallel: false,
      workers: 1,
      use: { ...MEDIA_USE, baseURL: CONTROL_URL },
    },
    // `pnpm e2e:media:brand` (V6.10, D-1100): the brand kit's spec against dist-brand/, on a development
    // machine only, as the control's. `brand-off.spec.ts` proves the flag off, on the flags build.
    {
      name: "media-brand",
      testMatch: "brand.spec.ts",
      testIgnore: "brand-off.spec.ts",
      dependencies: ["media-setup"],
      timeout: MEDIA_TIMEOUT_MS,
      fullyParallel: false,
      workers: 1,
      use: { ...MEDIA_USE, baseURL: BRAND_URL },
    },
    // `pnpm e2e:media:room` (V6.11, D-1160): the background and the title behind the head against dist-room/, on a
    // development machine only: CI has no graphics card and builds no room build.
    {
      name: "media-room",
      testMatch: ["background.spec.ts", "behind.spec.ts"],
      dependencies: ["media-setup"],
      timeout: MEDIA_TIMEOUT_MS,
      fullyParallel: false,
      workers: 1,
      use: { ...MEDIA_USE, baseURL: ROOM_URL },
    },
    // Both flags of V6.11 off are today's product: against dist-brand/, the flags that are live.
    {
      name: "media-room-off",
      testMatch: "background-off.spec.ts",
      dependencies: ["media-setup"],
      timeout: MEDIA_TIMEOUT_MS,
      fullyParallel: false,
      workers: 1,
      use: { ...MEDIA_USE, baseURL: BRAND_URL },
    },
    // `pnpm e2e:media:phone` (App, D-1007): the phone's spec against dist-phone/, on Playwright's own Android
    // phone at the narrow width the plan holds to, on a development machine only. `phone-off.spec.ts` proves
    // that a computer sees nothing, so it is not one of this project's.
    {
      name: "media-phone",
      testMatch: "phone.spec.ts",
      testIgnore: "phone-off.spec.ts",
      dependencies: ["media-setup"],
      timeout: MEDIA_TIMEOUT_MS,
      fullyParallel: false,
      workers: 1,
      use: { ...MEDIA_USE, ...ANDROID_PHONE, baseURL: PHONE_URL },
    },
    // `pnpm screens`, on D1 only: the eight states at the two reference widths
    // for the design reviews (v4implementation D-191). CI names its projects
    // and never runs this one; the pictures stay in test-results/.
    {
      name: "screens",
      testMatch: "screens.spec.ts",
      dependencies: ["media-setup"],
      timeout: MEDIA_TIMEOUT_MS,
      fullyParallel: false,
      workers: 1,
      use: MEDIA_USE,
    },
    // App (docs/app §15.1, proof 2): the same states on two more builds, a computer in both. Each project is run
    // on its own and its pictures are copied away before the next one: the spec writes to one folder.
    {
      name: "screens-phone",
      testMatch: "screens.spec.ts",
      dependencies: ["media-setup"],
      timeout: MEDIA_TIMEOUT_MS,
      fullyParallel: false,
      workers: 1,
      use: { ...MEDIA_USE, baseURL: PHONE_URL },
    },
    {
      name: "screens-control",
      testMatch: "screens.spec.ts",
      dependencies: ["media-setup"],
      timeout: MEDIA_TIMEOUT_MS,
      fullyParallel: false,
      workers: 1,
      use: { ...MEDIA_USE, baseURL: CONTROL_URL },
    },
    {
      name: "bench",
      testDir: "../bench",
      testMatch: "device-bench.ts",
      dependencies: ["media-setup"],
      fullyParallel: false,
      workers: 1,
      use: { ...MEDIA_USE, headless: false },
    },
    // `pnpm corpus`: the clips of corpus/manifest.json this machine has. Some
    // are lent by people other than the founder, so nothing the page showed is
    // kept, not even of a failure (v3implementation §17.6, D-112).
    {
      name: "corpus",
      testDir: "../corpus",
      testMatch: "run_corpus.ts",
      dependencies: ["media-setup"],
      timeout: MEDIA_TIMEOUT_MS * 2,
      fullyParallel: false,
      workers: 1,
      use: { ...MEDIA_USE, screenshot: "off", video: "off", trace: "off" },
    },
  ],
  ...(deployedUrl === undefined && {
    webServer: [
      {
        command: "pnpm exec vite preview --port 4173 --strictPort",
        url: PREVIEW_URL,
        reuseExistingServer: !process.env.CI,
      },
      ...(FLAGS_BUILT
        ? [
            {
              command: "pnpm exec vite preview --port 4174 --strictPort --outDir dist-flags",
              url: FLAGS_URL,
              reuseExistingServer: !process.env.CI,
            },
          ]
        : []),
      ...(VISION_BUILT
        ? [
            {
              command: "pnpm exec vite preview --port 4175 --strictPort --outDir dist-vision",
              url: VISION_URL,
              reuseExistingServer: !process.env.CI,
            },
          ]
        : []),
      ...(LOOK_BUILT
        ? [
            {
              command: "pnpm exec vite preview --port 4177 --strictPort --outDir dist-look",
              url: LOOK_URL,
              reuseExistingServer: !process.env.CI,
            },
          ]
        : []),
      ...(SOUND_BUILT
        ? [
            {
              command: "pnpm exec vite preview --port 4178 --strictPort --outDir dist-sound",
              url: SOUND_URL,
              reuseExistingServer: !process.env.CI,
            },
          ]
        : []),
      ...(LINK_BUILT
        ? [
            {
              command: "pnpm exec vite preview --port 4179 --strictPort --outDir dist-link",
              url: LINK_URL,
              reuseExistingServer: !process.env.CI,
            },
          ]
        : []),
      ...(LAYERS_BUILT
        ? [
            {
              command: "pnpm exec vite preview --port 4181 --strictPort --outDir dist-layers",
              url: LAYERS_URL,
              reuseExistingServer: !process.env.CI,
            },
          ]
        : []),
      ...(CONTROL_BUILT
        ? [
            {
              command: "pnpm exec vite preview --port 4182 --strictPort --outDir dist-control",
              url: CONTROL_URL,
              reuseExistingServer: !process.env.CI,
            },
          ]
        : []),
      ...(BRAND_BUILT
        ? [
            {
              command: "pnpm exec vite preview --port 4185 --strictPort --outDir dist-brand",
              url: BRAND_URL,
              reuseExistingServer: !process.env.CI,
            },
          ]
        : []),
      ...(ROOM_BUILT
        ? [
            {
              command: "pnpm exec vite preview --port 4186 --strictPort --outDir dist-room",
              url: ROOM_URL,
              reuseExistingServer: false,
            },
          ]
        : []),
      ...(PHONE_BUILT
        ? [
            {
              command: "pnpm exec vite preview --port 4183 --strictPort --outDir dist-phone",
              url: PHONE_URL,
              reuseExistingServer: !process.env.CI,
            },
          ]
        : []),
    ],
  }),
});
