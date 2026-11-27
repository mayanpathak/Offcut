// V6.4 (P268; v6.4implementation §14.3, D-585, D-597; the founder's B7 Q16):
// the fake Director's answer for `long_12min.mp4`, and what the long-to-shorts
// spec reads of the shorts it gives.
//
// The fixture is nine loops of the same talk: 16 sentences, 127 words and
// about 58 s each (`helpers/long-windows.ts`), and a short needs 15 s and 25
// words, so six shorts cannot all use different sentences. These six take
// passages of loops 0 to 7 that `validate_shorts` keeps, all six, on the
// 12-minute talk (S-6b: at most 47.8 % of their words shared, against 60 %),
// with no two overlapping in time; E and F are stitched across loops
// (loop 4 + loop 6, loop 5 + loop 7). Sentence `s` of loop `n` is `16n + s`.

import { expect, type Page } from "@playwright/test";

import type { Assembly, EditPlan, TimeMap } from "../../src/gen/domain";
import type { Spanned } from "./cuts";
import { sourceStoreAll } from "./long-windows";

/** The sentences of one loop of `long_12min.mp4`. */
export const LOOP_SENTENCES = 16;

const at = (loop: number, sentence: number) => loop * LOOP_SENTENCES + sentence;

type Draft = { title: string; style: string; parts: { from: [number, number]; to: [number, number]; role: string }[]; why: string };

function short(d: Draft) {
  return {
    title: d.title,
    style: d.style,
    parts: d.parts.map((p) => ({ sentences: { start: at(...p.from), end: at(...p.to) }, role: p.role })),
    why: d.why,
  };
}

/** The six shorts, in list order. */
export const SHORTS_12MIN_DRAFTS = [
  short({
    title: "The first thing I learned",
    style: "story",
    parts: [
      { from: [0, 0], to: [0, 3], role: "hook" },
      { from: [0, 3], to: [0, 6], role: "body" },
    ],
    why: "The opening and what it led to.",
  }),
  short({
    title: "Why it took so long",
    style: "listicle",
    parts: [
      { from: [1, 6], to: [1, 8], role: "hook" },
      { from: [1, 8], to: [1, 10], role: "payoff" },
    ],
    why: "A question answered in two steps.",
  }),
  short({
    title: "What changed at the end",
    style: "explainer",
    parts: [
      { from: [2, 10], to: [2, 13], role: "hook" },
      { from: [2, 13], to: [2, 16], role: "payoff" },
    ],
    why: "The turn of the talk and its result.",
  }),
  short({
    title: "The middle of the story",
    style: "quote",
    parts: [
      { from: [3, 3], to: [3, 5], role: "hook" },
      { from: [3, 5], to: [3, 8], role: "body" },
    ],
    why: "A line worth quoting, with its reason.",
  }),
  short({
    title: "Two moments, one lesson",
    style: "trivia",
    parts: [
      { from: [4, 8], to: [4, 11], role: "hook" },
      { from: [6, 14], to: [6, 16], role: "payoff" },
    ],
    why: "A point from one minute paid off at another.",
  }),
  short({
    title: "From the end back to the start",
    style: "hook",
    parts: [
      { from: [5, 11], to: [5, 14], role: "hook" },
      { from: [7, 0], to: [7, 3], role: "payoff" },
    ],
    why: "The ending, then where it began.",
  }),
] as const;

/** The indexes of the two shorts stitched across loops. */
export const STITCHED = [4, 5] as const;

/** `POST /shorts`' answer: the six as the Director's plan. */
export const SHORTS_12MIN = {
  plan: { format: 1, source: { kind: "model", provider: "deepseek", model: "deepseek-chat" }, shorts: SHORTS_12MIN_DRAFTS },
  long_videos_remaining: 0,
};

/** A short's row as the shorts store keeps it (`ShortRow`), the members the spec reads. */
export type StoredShort = { shortId: number; clipId: string; state: string; kept: boolean; spec: { title: string; assembly: Assembly; ranges: unknown[] } };

/** The source's shorts in list order (by `shortId`), from the `shorts` store. */
export async function storedShorts(page: Page): Promise<StoredShort[]> {
  const rows = (await sourceStoreAll(page, "shorts", "values")) as { value: StoredShort }[];
  return rows.map((r) => r.value).sort((a, b) => a.shortId - b.shortId);
}

/** The source spans that `spans` of a short's own clock come from: its parts end to end, in play order. */
export function sourceSpansOf(assembly: Assembly, spans: Spanned[]): Spanned[] {
  const out: Spanned[] = [];
  for (const span of spans) {
    let played = 0;
    for (const part of assembly.parts) {
      const length = part.src.end - part.src.start;
      const [a, b] = [Math.max(span.start, played), Math.min(span.end, played + length)];
      if (a < b) {
        out.push({ start: part.src.start + (a - played), end: part.src.start + (b - played) });
      }
      played += length;
    }
  }
  return out;
}

/** One moment a clip was ready (`dev-hooks.ts` `readySnapshots`, P268). */
export type ReadySnapshot = { clipId: string; plan: EditPlan | null; timeMap: TimeMap; prog48: string };

/** Every moment a clip was ready since the page loaded, in order. */
export function readySnapshots(page: Page): Promise<ReadySnapshot[]> {
  return page.evaluate(() => (window as unknown as { __offcutDev: { readySnapshots(): ReadySnapshot[] } }).__offcutDev.readySnapshots());
}

/** The browser's folder picker, as a stub that cancels at once: the batch then asks for one click per short (AQ-6). */
export async function pickerCancels(page: Page): Promise<void> {
  await page.addInitScript(() => {
    Object.defineProperty(window, "showDirectoryPicker", {
      configurable: true,
      value: () => Promise.reject(new DOMException("The user aborted a request.", "AbortError")),
    });
  });
}

/** Each short's poster is drawn and loaded (A-15): an image of the short's own frame, not an empty box. */
export async function expectPosters(page: Page, count: number): Promise<void> {
  const posters = page.getByTestId("short-card").locator("img");
  await expect(posters).toHaveCount(count);
  for (const poster of await posters.all()) {
    await expect.poll(() => poster.evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth > 0)).toBe(true);
  }
}
