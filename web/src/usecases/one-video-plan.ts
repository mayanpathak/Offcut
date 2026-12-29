// App (docs/app D-1018, D-1020, D-1264; P520): what the phone keeps about the AI's plan of one video. How many sections have
// none, beside the choice, so that the editor says it after a reload too. And, while a plan is being asked for, the sections
// that have answered: each cost the person a styling, so one that was stopped, or whose app was closed, is not asked again.
// No half plan reaches the clip: only the joined one does.

import { type EditPlan, LIMITS, type MusicAnswer } from "../gen/domain";
import * as plansRepo from "../persistence/plans-repo";
import { useClipStore } from "../state/clip-store";
import { useShortsStore } from "../state/shorts-store";
import { isPlanResponse, musicOfResponse } from "./request-plan";

/** One entry a source, `offcut.onevideo.<source id>`: the choice (`one-video.ts`). */
export const ONE_VIDEO_KEY = "offcut.onevideo.";

/** This much speech decides how many sections there are; `LIMITS.MAX_CLIP_DURATION` is what none of them passes (D-1072). */
export const SECTION_MAX_MS = 85_000;

/** How many stylings the AI's plan of this much speech takes: one a section (D-1020). Before the captions are there, the video's length stands for it. */
export function stylingsFor(spokenMs: number): number {
  return spokenMs <= LIMITS.MAX_CLIP_DURATION ? 1 : Math.ceil(spokenMs / SECTION_MAX_MS);
}

/** Both begin as the choice's key does, so they go when another video takes its place (`bindChoice`). */
const MISSING_KEY = `${ONE_VIDEO_KEY}missing`;
const ANSWERS_KEY = `${ONE_VIDEO_KEY}answers`;

/** For a phone that keeps nothing: as long as the page lives. */
const here = new Map<string, unknown>();

function write(key: string, value: unknown): void {
  here.delete(key);
  try {
    if (value === undefined) localStorage.removeItem(key);
    else localStorage.setItem(key, JSON.stringify(value));
  } catch {
    if (value !== undefined) here.set(key, value);
  }
}

function read(key: string): object | undefined {
  let kept: unknown = null;
  try {
    kept = JSON.parse(localStorage.getItem(key) ?? "null");
  } catch {
    kept = null;
  }
  kept ??= here.get(key);
  return typeof kept === "object" && kept !== null ? kept : undefined;
}

/** The open video's sections without a plan; 0 when it has the whole of it, or is no video of this kind. */
export function missingParts(): number {
  const kept = read(MISSING_KEY);
  const { sourceId } = useShortsStore.getState();
  return kept !== undefined && "sourceId" in kept && kept.sourceId === sourceId && "parts" in kept && typeof kept.parts === "number" ? kept.parts : 0;
}

/** Written before the plan is handed on, so a screen that draws the plan reads it. A whole plan clears it. */
export function noteMissing(parts: number): void {
  write(MISSING_KEY, parts === 0 ? undefined : { sourceId: useShortsStore.getState().sourceId, parts });
}

/** Whether the open clip has a plan already: then the person asked for a new one, and the old one stays unless all of it comes. */
export async function hasPlan(): Promise<boolean> {
  const { clipId } = useClipStore.getState();
  return clipId !== undefined && (await plansRepo.get(clipId).catch(() => undefined)) !== undefined;
}

/** One section's answer, as the server gave it. */
export type Answer = { plan: EditPlan; plansRemaining: number | null; music?: MusicAnswer };

/** What tells one ask from another: a short sum of what is asked, so that the talk itself is not kept for it. */
export function askedAs(what: unknown): string {
  const text = JSON.stringify(what);
  let [a, b] = [0xdeadbeef, 0x41c6ce57];
  for (let i = 0; i < text.length; i += 1) {
    const code = text.charCodeAt(i);
    a = Math.imul(a ^ code, 2_654_435_761);
    b = Math.imul(b ^ code, 1_597_334_677);
  }
  return `${text.length.toString(36)}.${(a >>> 0).toString(36)}.${(b >>> 0).toString(36)}`;
}

/** The answers this ask has already, by section. */
export function keptAnswers(asked: string): ReadonlyMap<number, Answer> {
  const kept = read(ANSWERS_KEY);
  if (kept === undefined || !("asked" in kept) || kept.asked !== asked || !("answers" in kept) || !Array.isArray(kept.answers)) return new Map();
  return new Map(
    kept.answers.flatMap((one: unknown): [number, Answer][] => {
      if (!Array.isArray(one)) return [];
      const [section, data] = one as unknown[];
      return typeof section === "number" && isPlanResponse(data) ? [[section, { plan: data.plan, plansRemaining: data.plans_remaining, ...musicOfResponse(data) }]] : [];
    }),
  );
}

export function keepAnswers(asked: string, answers: ReadonlyMap<number, Answer>): void {
  write(ANSWERS_KEY, { asked, answers: [...answers].map(([section, { plan, plansRemaining, music }]) => [section, { plan, plans_remaining: plansRemaining, music: music ?? null }]) });
}

/** The plan is whole, or as whole as it gets: the next ask is a new one. */
export function dropAnswers(): void {
  write(ANSWERS_KEY, undefined);
}
