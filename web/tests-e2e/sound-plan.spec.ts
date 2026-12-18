// V6.7 (P350; v6.7implementation D-748, D-751, D-753, D-763, D-764; Milestone
// M7): the choice of track, end to end in the browser. Project `media-sound`,
// on dist-sound (the flags of the look build, and `music`), real workers, the
// fake API (signed in, the look's plan, and its music answer).
//
// 1. A clip's plan request carries the music ask (`library`, and the voice's
//    loudness range); the fake answers two tracks. The clip starts with both
//    switches on and no track; its suggestion is the AI's; the track it plays
//    and exports is the suggestion's first, named in the export's summary.
//    The plan record keeps the answer, and the clip record its signals and
//    its bed (`quiet`).
// 2. A clip whose source already has music (the same clip with a steady chord
//    20 dB under its voice, made here by ffmpeg from the fixture: derived,
//    not recorded) is read as `music`, and starts with its music off; its
//    sound effects are on (F-2).

import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

import { type BrowserContext, expect, type Page, test } from "@playwright/test";

import { messages } from "../src/copy/messages";
import { DB_NAME } from "../src/persistence/schema";
import { exportTo } from "./helpers/cuts";
import { installFakeApi, mintEntitlementToken, seedEntitlement } from "./helpers/fake-api";
import { dropClip, ensureModelCached, expectTestBuild, genFixture, patient, routeAssets, watchExport } from "./helpers/fixtures";
import { LOOK_PLAN_ANSWER, PLAN_ANSWER } from "./helpers/plan-fixtures";

const CLIP = genFixture("speech/speech_60s_portrait.mp4");
/** The model's music answer the fake gives: tracks a rules choice would not be told. */
const MUSIC = { energy: "upbeat", tracks: ["upbeat-funk", "upbeat-hype"] };
/** The chord's amplitude per note: about 20 dB under the fixture's speech (−23 dBFS). */
const CHORD_AMP = 0.0058;

/** The development hook this spec calls (`ui/dev-hooks.ts`). */
type SoundNow = {
  stored: { effects: boolean; music: boolean; track?: unknown } | undefined;
  suggestion: { tracks: string[]; from: string } | undefined;
  played: { effects: boolean; music: boolean; track?: { kind: string; id: string } } | undefined;
  bed: string;
};

function soundNow(page: Page): Promise<SoundNow> {
  return page.evaluate(async () => {
    const hooks = (window as unknown as { __offcutDev?: { soundNow(): Promise<unknown> } }).__offcutDev;
    if (hooks === undefined) {
      throw new Error("no development hooks");
    }
    return (await hooks.soundNow()) as SoundNow;
  });
}

/** Every row of `store`, as stored (the `value` of each versioned row). */
function rowsOf(page: Page, store: string): Promise<unknown[]> {
  return page.evaluate(
    ({ name, store }) =>
      new Promise<unknown[]>((resolve, reject) => {
        const open = indexedDB.open(name);
        open.onsuccess = () => {
          const db = open.result;
          const read = db.transaction(store).objectStore(store).getAll();
          read.onsuccess = () => {
            db.close();
            resolve((read.result as { value: unknown }[]).map((row) => row.value));
          };
          read.onerror = () => {
            db.close();
            reject(new Error(`cannot read ${store}`));
          };
        };
        open.onerror = () => reject(new Error("cannot open the database"));
      }),
    { name: DB_NAME, store },
  );
}

/** The clip open on `page`, dropped from `file`, processed and ready to play. */
async function openClip(page: Page, file: string): Promise<void> {
  await page.goto("/app");
  await expect(page.getByTestId("drop-zone")).toBeVisible({ timeout: 30_000 });
  await expectTestBuild(page);
  await dropClip(page, file);
  await expect(page.getByTestId("preview-canvas")).toBeVisible({ timeout: patient(240_000) });
  await expect(page.getByRole("button", { name: messages.preview.play, exact: true })).toBeEnabled({ timeout: 30_000 });
}

test.describe("the choice of track (V6.7 P350)", () => {
  test.describe.configure({ mode: "serial" });

  let context: BrowserContext;
  let scratch: string;
  const plans: unknown[] = [];

  test.beforeAll(async ({ browser }, testInfo) => {
    scratch = mkdtempSync(path.join(tmpdir(), "offcut-sound-plan-"));
    const { baseURL } = testInfo.project.use;
    context = await browser.newContext({ acceptDownloads: true, ...(baseURL === undefined ? {} : { baseURL }) });
    await ensureModelCached(context);
    context.on("request", (request) => {
      if (request.method() === "POST" && new URL(request.url()).pathname.endsWith("/plan")) {
        plans.push(JSON.parse(request.postData() ?? "null"));
      }
    });
  });

  test.afterAll(async () => {
    await context.close();
    rmSync(scratch, { recursive: true, force: true });
  });

  async function newPage(): Promise<Page> {
    const page = await context.newPage();
    await page.setViewportSize({ width: 1280, height: 800 });
    await installFakeApi(page, {
      session: { plan: "creator" },
      plan: { response: PLAN_ANSWER, lookResponse: LOOK_PLAN_ANSWER },
      musicAnswer: MUSIC,
    });
    await routeAssets(page);
    await watchExport(page);
    return page;
  }

  test("the request asks for music, the AI's tracks are the suggestion, and the export plays its first", async () => {
    const page = await newPage();
    await openClip(page, CLIP);

    // The plan request: catalog 4, with the music ask.
    expect(plans).toHaveLength(1);
    expect(plans[0]).toMatchObject({ catalog: 4, music: { library: 1, loudness_range_lu: expect.any(Number) } });

    // Both switches on, no track (the suggestion); the AI's suggestion; its first track played.
    const now = await soundNow(page);
    expect(now.stored).toEqual({ effects: true, music: true });
    expect(now.suggestion).toEqual({ tracks: MUSIC.tracks, from: "ai" });
    expect(now.played?.track).toEqual({ kind: "library", id: "upbeat-funk" });
    expect(now.bed).toBe("quiet");

    // The records: the plan keeps the answer, the clip its signals and its bed.
    expect(await rowsOf(page, "plans")).toEqual([expect.objectContaining({ source: "model", music: MUSIC })]);
    const clips = (await rowsOf(page, "clips")) as { speechSignals?: unknown; soundBed?: unknown }[];
    expect(clips).toHaveLength(1);
    expect(clips[0]?.speechSignals).toEqual(expect.objectContaining({ pace_wpm: expect.any(Number) }));
    expect(clips[0]?.soundBed).toBe("quiet");

    // The export's summary names the suggestion's first track.
    await seedEntitlement(page, mintEntitlementToken());
    await exportTo(page, path.join(scratch, "suggested.mp4"));
    expect(await rowsOf(page, "renderCache")).toEqual([
      expect.objectContaining({ summary: expect.objectContaining({ music_label: "upbeat-funk" }) }),
    ]);
    await page.close();
  });

  test("a source that already has music is read as music, and starts with its music off", async () => {
    const bedded = path.join(scratch, "speech_60s_bed.mp4");
    const note = (hz: number): string => `sin(2*PI*${String(hz)}*t)`;
    execFileSync("ffmpeg", [
      "-nostdin", "-v", "error", "-y", "-i", CLIP,
      "-f", "lavfi", "-i", `aevalsrc=${String(CHORD_AMP)}*(${note(220)}+${note(277.18)}+${note(329.63)}):s=48000:d=60`,
      "-filter_complex", "[0:a][1:a]amix=inputs=2:normalize=0[a]",
      "-map", "0:v", "-map", "[a]", "-c:v", "copy", "-c:a", "aac", "-b:a", "192k", bedded,
    ]);
    const page = await newPage();
    await openClip(page, bedded);

    expect(plans.at(-1)).toMatchObject({ music: { library: 1 } });
    const now = await soundNow(page);
    expect(now.bed).toBe("music");
    expect(now.stored).toEqual({ effects: true, music: false });
    await page.close();
  });
});
