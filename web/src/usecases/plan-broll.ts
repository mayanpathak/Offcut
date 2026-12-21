// V6.8 (v6.8implementation §6.6, D-868, D-871, D-873, D-880; P405): the
// B-roll ask that rides on the AI plan's one request, and what its answer
// gives. Reached only through a dynamic import behind `FEATURES.layers`
// (`request-plan-tries.ts`, `pipeline-steps.ts`).
//
// The model reads the person's own labelled clips under aliases made for one
// request (`a1`, `a2` …): never an id, a file name, a picture or a sound
// (plan §15.4). Stock downloads are not offered: the AI uses the person's own
// clips (X-1). With no labelled clip and `stock_broll` off nothing is asked,
// and the body is today's, byte for byte (D-868).
//
// A clip row of the answer becomes a B-roll placed by the AI, from the clip's
// beginning (D-873) in its usual fit; a search row a suggestion (D-880). An
// unknown alias, a clip named twice and anything that is not a row are
// dropped: a wrong B-roll part never costs the plan.

import { FEATURES } from "../config/features";
import type { BrollAsk, BrollClip, BrollPick, PlanRequest } from "../gen/api";
import type { AssetRef, Broll, BrollAt, BrollIdea, ClipId, EditState } from "../gen/domain";
import * as assetsRepo from "../persistence/assets-repo";
import * as editsRepo from "../persistence/edits-repo";
import type { AssetRow } from "../persistence/schema";
import * as clipStore from "../state/clip-store";
import * as history from "../state/history";
import { placeIn } from "../workers/asset-protocol";
import { ASK_BROLL } from "./broll-ask";
import { defaultFit, newId, withBrolls } from "./edit-broll";
import type { PlanChoice } from "./request-plan";

/** The most clips one request names: the server's `BROLL_CLIPS_MOST`. */
export const PLAN_CLIPS_MOST = 50;
/** The most suggestions an edit keeps (D-880): the AI's most in a short. */
export const IDEAS_MOST = 4;

/** What one request asked: the body's member, and the clip behind each alias. */
export type BrollAsked = { ask: BrollAsk; clips: ReadonlyMap<string, AssetRow> };

/** The AI's B-rolls (placed by `ai`) and suggestions of one answer, the aliases replaced. */
export type AiBroll = { rows: Broll[]; ideas: BrollIdea[] };

/**
 * The ask: the person's own labelled clips, the latest first, at most
 * `PLAN_CLIPS_MOST`, each under its alias; stock with `stock_broll`.
 * `undefined` when there is nothing to ask, and when the box cannot be read.
 * Never throws.
 */
export async function brollAsked(): Promise<BrollAsked | undefined> {
  // P408 (TE-62): the AI's part is off in this release; the body is today's.
  if (!ASK_BROLL) {
    return undefined;
  }
  try {
    const own = (await assetsRepo.list())
      .filter((row) => row.origin === undefined && row.label.trim() !== "")
      .sort((a, b) => b.addedAt - a.addedAt)
      .slice(0, PLAN_CLIPS_MOST);
    const stock = FEATURES.stock_broll;
    if (own.length === 0 && !stock) {
      return undefined;
    }
    const clips = new Map<string, AssetRow>();
    const named: BrollClip[] = own.map((row, i) => {
      const alias = `a${String(i + 1)}`;
      clips.set(alias, row);
      return { alias, kind: row.picture ? "picture" : "video", label: row.label };
    });
    return { ask: { clips: named, stock }, clips };
  } catch {
    return undefined;
  }
}

/** `body` with the B-roll ask after its other members. */
export function withBrollAsk(body: PlanRequest, asked: BrollAsked): PlanRequest {
  return { ...body, broll: asked.ask };
}

/** A whole number a word index can be. */
function wordIndex(value: unknown): value is number {
  return typeof value === "number" && Number.isInteger(value) && value >= 0;
}

/** The answer's rows that have the shape the server writes; anything else is no row. */
export function picksOf(data: unknown): BrollPick[] {
  if (typeof data !== "object" || data === null || !("broll" in data) || !Array.isArray(data.broll)) {
    return [];
  }
  return (data.broll as unknown[]).filter((pick): pick is BrollPick => {
    if (typeof pick !== "object" || pick === null || !("words" in pick) || !Array.isArray(pick.words)) {
      return false;
    }
    const [start, end] = pick.words as unknown[];
    const clip = "clip" in pick && typeof pick.clip === "string";
    const search = "search" in pick && typeof pick.search === "string";
    return pick.words.length === 2 && wordIndex(start) && wordIndex(end) && start < end && clip !== search;
  });
}

/** What the edit says of a clip the AI placed: from its beginning (D-873). */
function assetOf(row: AssetRow): AssetRef {
  const { id, picture, width, height, rotation, duration } = row;
  return { id, picture, width, height, rotation, duration, start: placeIn(row, 0) };
}

/** An answer's rows: clips to the AI's B-rolls, each clip once; searches to suggestions, at most `IDEAS_MOST`. */
export function aiBrollOf(picks: readonly BrollPick[], asked: BrollAsked): AiBroll {
  const rows: Broll[] = [];
  const ideas: BrollIdea[] = [];
  for (const pick of picks) {
    const at: BrollAt = { kind: "words", start: pick.words[0], end: pick.words[1] };
    const clip = pick.clip === undefined ? undefined : asked.clips.get(pick.clip);
    if (clip !== undefined && !rows.some((row) => row.asset.id === clip.id)) {
      rows.push({ id: newId(), at, asset: assetOf(clip), fit: defaultFit(clip), by: "ai" });
    } else if (pick.clip === undefined && pick.search !== undefined && ideas.length < IDEAS_MOST) {
      ideas.push({ at, search: pick.search });
    }
  }
  return { rows, ideas };
}

/** The model's choice with its B-roll, when the request asked and the answer is a plan. */
export function withAnswerBroll<C extends PlanChoice>(choice: C, sent: { ok: boolean; data?: unknown }, asked: BrollAsked): C | (C & { broll: AiBroll }) {
  if (choice.source !== "model" || !sent.ok || typeof sent.data !== "object" || sent.data === null || !("broll" in sent.data)) {
    return choice;
  }
  return { ...choice, broll: aiBrollOf(picksOf(sent.data), asked) };
}

/** A row the person placed, or one of the AI's they switched off, moved in its clip or fitted otherwise: theirs (X-4). */
export function personsRow(row: Broll): boolean {
  return row.by === "person" || row.off === true || row.asset.start !== 0 || row.fit !== defaultFit(row.asset);
}

/** `edit` with the AI's B-rolls and suggestions replaced by `ai`'s; the person's stay. Each field left out while empty (DC-46). */
export function withAiBroll(edit: EditState, ai: AiBroll): EditState {
  const rows = withBrolls(edit, [...(edit.broll ?? []).filter(personsRow), ...ai.rows]);
  const rest: EditState = { ...rows };
  delete rest.broll_ideas;
  return ai.ideas.length === 0 ? rest : { ...rest, broll_ideas: [...ai.ideas] };
}

/** The choice's B-roll, when it carries one. */
export function aiBrollIn(choice: PlanChoice): AiBroll | undefined {
  return "broll" in choice ? (choice as { broll: AiBroll }).broll : undefined;
}

/** Whether two edits hold the same B-rolls and suggestions. */
function sameBroll(a: EditState, b: EditState): boolean {
  return JSON.stringify([a.broll, a.broll_ideas]) === JSON.stringify([b.broll, b.broll_ideas]);
}

/**
 * Step 12b's addition (§6.6): when the model's plan is the one used, `edit`
 * with its answer's B-rolls and suggestions; the clip store's edit too, when
 * it holds this clip (a short the queue prepares is not the one shown). The
 * pipeline gives the same edit to `setScene` and to the record. A choice
 * without B-roll (not asked, or refused) leaves `edit` as it is.
 */
export function takeAiBroll(clipId: ClipId, edit: EditState, choice: PlanChoice): EditState {
  const ai = aiBrollIn(choice);
  if (ai === undefined) {
    return edit;
  }
  const next = withAiBroll(edit, ai);
  if (sameBroll(next, edit)) {
    return edit;
  }
  if (clipStore.useClipStore.getState().clipId === clipId) {
    clipStore.setAiBroll((shown) => withAiBroll(shown, ai));
  }
  return next;
}

// --- P406 (D-877): "Regenerate plan" and the late plan ---

/** What `swapAiBroll` changed: the edit before, put back if a later step fails. */
export type Swapped = { before: EditState };

/**
 * `putPlan`'s first step, inside its queue: the clip's edit of this moment
 * with `ai`'s B-rolls and suggestions, **saved before** it is the clip's, and
 * only when it differs. `undefined`: the same, nothing to do; `null`: the
 * save failed, and nothing has changed on screen.
 */
export async function swapAiBroll(clipId: ClipId, ai: AiBroll): Promise<Swapped | null | undefined> {
  const before = clipStore.useClipStore.getState().edit;
  const next = withAiBroll(before, ai);
  if (sameBroll(next, before)) {
    return undefined;
  }
  try {
    await editsRepo.put(clipId, { editState: next });
  } catch {
    return null;
  }
  clipStore.setAiBroll(() => next);
  return { before };
}

/** A later step failed: the edit before back in the clip store and in the record. The caller sets its scene again. */
export async function putBack(clipId: ClipId, swapped: Swapped): Promise<void> {
  clipStore.setAiBroll(() => swapped.before);
  await editsRepo.put(clipId, { editState: swapped.before }).catch(() => undefined);
}

/** The new plan is shown: the undo history holds the same AI B-rolls, so no undo brings an old one back. */
export function rewriteHistory(ai: AiBroll): void {
  history.rewrite((edit) => withAiBroll(edit, ai));
}
