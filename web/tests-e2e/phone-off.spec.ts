// App (docs/app §15.1 proof 3, D-1059, D-1083; P514): a computer sends what it sent, and its engine answers what it answered. The
// same clips go through a build of the base and through this build, on a computer: the `/plan` and `/transcribe` bodies, the plan
// the engine accepts, the time map, the program's sound, the sound cues and what the scene draws.
// The engine's 8 changed lines are in every build and no flag takes them out, so this is asked of the build a computer gets (`dist-brand`, the live flags).
//
// The clips (D-1083): 89 s with an end card, more emphases than their cap and five punch words; a short joined from
// three parts; and an ordinary clip with an "um" in it, for the one difference that is wanted: since D-1257 "Remove
// filler words" starts on. So every clip is read as a new person gets it, where nothing may differ but what a filler cut
// brings, and the "um" also with the switch off, where everything is equal.
//
// Not here: how many B-rolls a clip holds (engine lines 7 and 8). The equal answers of `layers/config.rs` hold that, on the old
// lines and on the new.
//
// Two servers, by the environment: PHONE_OFF_BASE (a build of the base) and PHONE_OFF_THIS. PHONE_OFF_OUT: a folder for the readings.

import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

import { type Browser, expect, type Page, test } from "@playwright/test";

import type { PlanResponse } from "../src/gen/api";
import type { EventKind, ItemParams, PlanItem, TimeMap } from "../src/gen/domain";
import { messages } from "../src/copy/messages";
import { DB_NAME, DB_VERSION, META_KEYS } from "../src/persistence/schema";
import type { AppliedCut } from "../src/wasm/load-render";
import { makeShortOf, outDurationMs, type Spanned } from "./helpers/cuts";
import { installFakeApi } from "./helpers/fake-api";
import { dropClip, ensureModelCached, expectTestBuild, genFixture, patient, routeAssets } from "./helpers/fixtures";
import { LOOK_PLAN_ANSWER, markedAnswer } from "./helpers/plan-fixtures";
import { readySnapshots } from "./helpers/shorts";

const BASE = process.env.PHONE_OFF_BASE ?? "";
const THIS = process.env.PHONE_OFF_THIS ?? "";
const OUT = process.env.PHONE_OFF_OUT;
/** The base against itself as well: only needed to judge a difference, since two equal answers have no noise in them. */
const TWICE = process.env.PHONE_OFF_TWICE === "1";

const PORTRAIT = genFixture("speech/speech_60s_portrait.mp4");
const scratch = mkdtempSync(path.join(tmpdir(), "offcut-phone-off-"));
test.afterAll(() => {
  rmSync(scratch, { recursive: true, force: true });
});

type Said = { text: string; start_ms: number; end_ms: number };
type Clip = { name: string; file: () => string; words: Said[]; durationMs: number; plan: PlanItem[]; parts?: Spanned[] };

const cloud = markedAnswer();
const spoken: Said[] = cloud.words.map(({ text, start_ms, end_ms }) => ({ text, start_ms, end_ms }));

const LONG_MS = 89_000;
/** The clip's own words, then again from its second minute, to 88.6 s: a clip near the limit, with no filler. */
const longWords: Said[] = [...spoken, ...spoken.map((w) => ({ ...w, start_ms: w.start_ms + 60_000, end_ms: w.end_ms + 60_000 }))].filter((w) => w.end_ms <= 88_600);

/** 89 s of the portrait clip: its first minute, and 29 s of it once more. Made once a run. */
function longFile(): string {
  const file = path.join(scratch, "long.mp4");
  execFileSync("ffmpeg", ["-y", "-v", "error", "-nostdin", "-stream_loop", "1", "-i", PORTRAIT, "-t", String(LONG_MS / 1000), "-c:v", "libx264", "-preset", "veryfast", "-pix_fmt", "yuv420p", "-c:a", "aac", file]);
  return file;
}

/** The place of the first word said at or after `ms`. */
function wordFrom(words: Said[], ms: number): number {
  const at = words.findIndex((w) => w.start_ms >= ms);
  if (at < 0) throw new Error(`no word from ${String(ms)} ms on`);
  return at;
}

const item = (id: number, kind: EventKind, anchors: [number, number], params: object): PlanItem =>
  ({ id: String(id), kind, anchors: { start: anchors[0], end: anchors[1] }, params: { kind, params } as unknown as ItemParams, confidence: null }) as unknown as PlanItem;

/** 16 emphases (their cap is 12), five of them punch words 8 s apart (their cap is 4), 8 icons (6), a title and an end card. */
function crowdedPlan(words: Said[]): PlanItem[] {
  const n = words.length;
  const items = [item(1, "hook_title", [0, n], { accent: 3 }), item(2, "end_card", [0, n], { cta: "Fix the word and move on" })];
  for (let i = 0; i < 16; i += 1) {
    const word = wordFrom(words, 4_000 + i * 4_000);
    items.push(item(10 + i, "emphasis", [word, word + 1], { word, treatment: "colour", size: i % 2 === 0 && i < 10 ? "punch" : "normal" }));
  }
  for (let i = 0; i < 8; i += 1) {
    const word = wordFrom(words, 6_000 + i * 9_000);
    items.push(item(40 + i, "icon_pop", [word, word + 1], { word, icon: "laptop" }));
  }
  return items;
}

/** The recorded look plan's kinds that need no words of their own, on this clip's words. */
function ordinaryPlan(words: Said[]): PlanItem[] {
  const n = words.length;
  const one = (ms: number): number => wordFrom(words, ms);
  return [
    item(1, "hook_title", [0, n], { accent: 3 }),
    item(2, "emphasis", [one(8_000), one(8_000) + 1], { word: one(8_000), treatment: "underline", size: "normal" }),
    item(3, "emphasis", [one(20_000), one(20_000) + 1], { word: one(20_000), treatment: "highlight", size: "punch" }),
    item(4, "punch_in", [one(26_000), one(26_000) + 3], { scale: "strong", motion: "push" }),
    item(5, "emoji", [one(33_000), one(33_000) + 1], { word: one(33_000), emoji: "fire", place: "beside" }),
    item(6, "icon_pop", [one(41_000), one(41_000) + 1], { word: one(41_000), icon: "bar_chart" }),
    item(7, "shape_frame", [one(47_000), one(47_000) + 4], { shape: "circle" }),
    item(8, "end_card", [0, n], { cta: "Fix the word and move on" }),
  ];
}

/**
 * One spoken word becomes "um,", with two words muted on either side of it: a filler is cut only between two pauses, and one
 * without a sound of its own is no word to the engine.
 */
const UM_AT = 46;
const muted = [UM_AT - 2, UM_AT - 1, UM_AT + 1, UM_AT + 2];
const umWords = spoken.map((w, i) => (i === UM_AT ? { ...w, text: "um," } : w)).filter((_, i) => !muted.includes(i));
const umAt = UM_AT - 2;
function umFile(): string {
  const file = path.join(scratch, "um.mp4");
  const at = (i: number, edge: "start_ms" | "end_ms"): string => String((spoken[i]?.[edge] ?? 0) / 1000);
  const quiet = [[UM_AT - 2, UM_AT - 1], [UM_AT + 1, UM_AT + 2]].map(([from = 0, to = 0]) => `volume=enable='between(t,${at(from, "start_ms")},${at(to, "end_ms")})':volume=0`).join(",");
  execFileSync("ffmpeg", ["-y", "-v", "error", "-nostdin", "-i", PORTRAIT, "-c:v", "copy", "-af", quiet, "-c:a", "aac", file]);
  return file;
}
/** Nothing is shown on the filler: a word that something points at stays. */
const umPlan = ordinaryPlan(umWords).filter(({ kind, anchors }) => kind === "hook_title" || kind === "end_card" || Number(anchors.start) > umAt || Number(anchors.end) <= umAt);
const CLIPS: Clip[] = [
  { name: "joined", file: () => PORTRAIT, words: spoken, durationMs: 60_000, plan: ordinaryPlan(spoken), parts: [{ start: 31_000, end: 44_000 }, { start: 4_000, end: 17_500 }, { start: 46_000, end: 57_000 }] },
  { name: "long", file: longFile, words: longWords, durationMs: LONG_MS, plan: crowdedPlan(longWords) },
];
const UM: Clip = { name: "um", file: umFile, words: umWords, durationMs: 60_000, plan: umPlan };

type Reading = {
  sent: { plan: unknown[]; transcribe: string[] };
  plan: unknown;
  map: TimeMap;
  applied: AppliedCut[];
  sound: string;
  cues: unknown;
  frames: unknown[];
};

type Hooks = {
  timeMap(): TimeMap | null;
  appliedCuts(): AppliedCut[];
  frameList(at: number): Promise<unknown>;
  soundCues(): Promise<unknown>;
};

/** The parts of a random id differ in each run; each is written as the place it first appears at. A number's digits are never one. */
function named(value: unknown): unknown {
  const seen = new Map<string, string>();
  const text = JSON.stringify(value).replace(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}|(?<=["/_:-])(?:[0-9a-f]{32}|[0-9a-f]{16})(?=["/._:-])/gu, (id) => {
    const name = seen.get(id) ?? `id-${String(seen.size)}`;
    seen.set(id, name);
    return name;
  });
  return JSON.parse(text) as unknown;
}

/**
 * What was sent for the words: its size and its hash. The sound is an Ogg stream, whose serial number is drawn anew each time
 * (`cloud-audio.ts`): that number, and the checksum it is part of, are left out of every page.
 */
function soundSent(body: Buffer): string {
  const sound = Buffer.from(body);
  let pages = 0;
  for (let at = sound.indexOf("OggS"); at >= 0; at = sound.indexOf("OggS", at + 27)) {
    sound.fill(0, at + 14, at + 18).fill(0, at + 22, at + 26);
    pages += 1;
  }
  if (pages === 0) throw new Error("the sound is not an Ogg stream");
  return `${String(sound.length)} ${createHash("sha256").update(sound).digest("hex")}`;
}

/** The switch as a person who turned it off once left it, before the first clip. A build without D-1257 has no use for the key. */
async function fillersOff(page: Page): Promise<void> {
  await page.evaluate(
    ({ name, key, version }) =>
      new Promise<void>((resolve, reject) => {
        const open = indexedDB.open(name);
        open.onerror = () => { reject(new Error("the database did not open")); };
        open.onsuccess = () => {
          const db = open.result;
          const change = db.transaction("meta", "readwrite");
          change.objectStore("meta").put({ schemaVersion: version, value: false }, key);
          change.oncomplete = () => { db.close(); resolve(); };
          change.onerror = () => { db.close(); reject(new Error("the switch was not kept")); };
        };
      }),
    { name: DB_NAME, key: META_KEYS.fillerDefault, version: DB_VERSION },
  );
}

/** The clip on the build at `url`, from the drop to its last frame. */
async function read(browser: Browser, url: string, clip: Clip, fillers: "off" | "new", as: string): Promise<Reading> {
  const context = await browser.newContext({ baseURL: url, viewport: { width: 1280, height: 800 } });
  try {
    const page = await context.newPage();
    await ensureModelCached(context);
    const answer: PlanResponse = { ...LOOK_PLAN_ANSWER, plan: { ...LOOK_PLAN_ANSWER.plan, cuts: [], items: clip.plan } };
    const api = await installFakeApi(page, {
      session: { email: "someone@example.com", plan: "creator" },
      healthz: { cloudTranscribe: true },
      transcribe: { response: { ...cloud, words: clip.words, duration_ms: clip.durationMs } },
      plan: { response: answer, lookResponse: answer },
    });
    await routeAssets(page);
    await page.goto("/app");
    await expect(page.getByTestId("drop-zone")).toBeVisible({ timeout: 30_000 });
    await expectTestBuild(page);
    // The sign-in comes back after the page opens. A clip dropped before it is heard on the computer and sends nothing.
    await expect.poll(() => api.requests.some((r) => r.path === "/auth/refresh"), { timeout: 30_000 }).toBe(true);
    await page.waitForLoadState("networkidle");
    if (fillers === "off") {
      await fillersOff(page);
    }
    await dropClip(page, clip.file());
    await expect(page.getByTestId("preview-canvas")).toBeVisible({ timeout: patient(240_000) });
    await expect(page.getByRole("button", { name: messages.preview.play, exact: true })).toBeEnabled({ timeout: patient(60_000) });
    if (clip.parts !== undefined) {
      await makeShortOf(page, clip.parts);
    }
    // The plan, the faces and the music come after the first picture: read when nothing has changed for 4 s.
    let count = -1;
    await expect
      .poll(
        async () => {
          const now = (await readySnapshots(page)).length;
          const still = now === count;
          count = now;
          return still;
        },
        { intervals: [4_000], timeout: patient(120_000) },
      )
      .toBe(true);
    const last = (await readySnapshots(page)).at(-1);
    if (last === undefined) throw new Error("the clip was never ready");
    const { map, applied, cues } = await page.evaluate(async () => {
      const hooks = (window as unknown as { __offcutDev: Hooks }).__offcutDev;
      return { map: hooks.timeMap(), applied: hooks.appliedCuts(), cues: await hooks.soundCues() };
    });
    if (map === null) throw new Error("the clip has no time map");
    const frames = await page.evaluate(async (until) => {
      const hooks = (window as unknown as { __offcutDev: Hooks }).__offcutDev;
      const lists: unknown[] = [];
      for (let at = 0; at < until; at += 400) lists.push(await hooks.frameList(at));
      return lists;
    }, outDurationMs(map));
    const reading = named({
      sent: {
        plan: api.requests.filter((r) => r.path === "/plan").map((r) => r.body),
        transcribe: api.transcribeBodies.map(soundSent),
      },
      plan: last.plan,
      map,
      applied,
      sound: last.prog48,
      cues,
      frames,
    }) as Reading;
    if (OUT !== undefined) {
      mkdirSync(OUT, { recursive: true });
      writeFileSync(path.join(OUT, `${clip.name}-${as}.json`), JSON.stringify(reading, null, 1));
    }
    return reading;
  } finally {
    await context.close();
  }
}

/** Something was read at all: an empty answer is equal to an empty answer. */
function expectFull(reading: Reading, clip: Clip): void {
  // A joined short is asked about after the clip it was made of.
  expect(reading.sent.plan, "the requests for a plan").toHaveLength(clip.parts === undefined ? 1 : 2);
  expect(reading.sent.transcribe.length, "the words were asked for").toBeGreaterThan(0);
  expect(JSON.stringify(reading.plan)).toContain('"model"');
  expect(reading.map.segments.length).toBeGreaterThan(0);
  expect(reading.frames.length).toBeGreaterThan(30);
  expect(reading.frames.filter((frame) => frame === null)).toEqual([]);
  expect(new Set(reading.frames.map((frame) => JSON.stringify(frame))).size, "the frames are not one picture").toBeGreaterThan(20);
}

/** Part by part, so that a difference says where it is. */
function expectSame(now: Reading, then: Reading, what: string): void {
  for (const part of ["sent", "plan", "map", "applied", "sound", "cues"] as const) {
    expect(now[part], `${what}: ${part}`).toEqual(then[part]);
  }
  expect(now.frames.length, `${what}: the number of frames`).toBe(then.frames.length);
  const differ = now.frames.flatMap((frame, i) => (JSON.stringify(frame) === JSON.stringify(then.frames[i]) ? [] : [i * 400]));
  expect(differ, `${what}: the frames that differ, in ms`).toEqual([]);
}

test.beforeEach(() => {
  test.skip(BASE === "" || THIS === "", "needs a build of the base and this one: PHONE_OFF_BASE, PHONE_OFF_THIS");
  test.setTimeout(patient(900_000));
});

for (const clip of CLIPS) {
  test(`${clip.name}: the base, then this build as a new person gets it`, async ({ browser }) => {
    const base = await read(browser, BASE, clip, "off", "base-1");
    expectFull(base, clip);
    if (TWICE) {
      expectSame(await read(browser, BASE, clip, "off", "base-2"), base, "the base against itself");
    }
    // No filler is said in this clip, so the switch that starts on changes nothing at all. The switch off is the "um" clip's.
    expectSame(await read(browser, THIS, clip, "new", "this-new"), base, "this build, as a new person gets it");
  });
}

test("um: equal with the switch off; with it on only the filler and the pause beside it leave", async ({ browser }) => {
  const base = await read(browser, BASE, UM, "off", "base-1");
  expectFull(base, UM);
  expectSame(await read(browser, THIS, UM, "off", "this-off"), base, "this build, the switch off");
  const now = await read(browser, THIS, UM, "new", "this-new");
  expect(now.sent, "what is sent does not know the switch").toEqual(base.sent);
  expect(now.plan, "nor does the plan the engine accepts").toEqual(base.plan);
  // The cuts: the filler's, and otherwise the base's; one of a pause beside the filler may have given way to it.
  const added = now.applied.filter((cut) => !base.applied.some((other) => other.key === cut.key));
  expect(added.map((cut) => cut.kind)).toEqual(["words"]);
  const filler = added[0];
  if (filler === undefined) return;
  const gone = base.applied.filter((cut) => !now.applied.some((other) => other.key === cut.key));
  for (const cut of gone) {
    expect(cut.kind).toBe("gap");
    expect(cut.removed.start < filler.removed.end + 1 && filler.removed.start < cut.removed.end + 1, `${cut.key} lies beside the filler`).toBe(true);
  }
  // Before the first of these the program is the base's, frame by frame.
  const from = Math.min(filler.removed.start, ...gone.map((cut) => cut.removed.start));
  let program = 0;
  for (const segment of base.map.segments) {
    if (segment.kind !== "source" || segment.src.start >= from) break;
    program += Math.min(segment.src.end, from) - segment.src.start;
  }
  const before = Math.floor(program / 400);
  expect(before).toBeGreaterThan(5);
  const differs = (part: (frame: unknown) => string) => now.frames.slice(0, before).flatMap((frame, i) => (part(frame) === part(base.frames[i]) ? [] : [i * 400]));
  // A slow zoom ends at the next cut, so its last moments follow the cut: there the picture's crop differs, and nothing else.
  expect(differs(JSON.stringify).filter((at) => at < program - 2_500)).toEqual([]);
  expect(differs((frame) => JSON.stringify(frame, (key, value: unknown) => (key === "src" ? undefined : value)))).toEqual([]);
});
