// V6.10 (P555, D-1109): a new plan keeps a visual's switch only on the same visual. A switch is kept
// by the item's id, and the ids of two plans say nothing of each other: "5" may be a number in one
// and an emoji in the next. When a plan replaces a plan (Regenerate, a late plan, "Use the AI plan"),
// a switch moves to the new plan's item that shows the same thing, or goes. Reached only through a
// dynamic import behind `FEATURES.brand_kit`, from `putPlan` (review-update.ts).

import type { ClipId, EditPlan, EditState, EventId, EventKind, PlanItem, WordRange } from "../gen/domain";
import * as editsRepo from "../persistence/edits-repo";
import * as clipStore from "../state/clip-store";
import * as history from "../state/history";
import { usePreviewStore } from "../state/preview-store";
import { addedTitleId, modelTitleId } from "./toggle-rules-hook";

/** The kinds a plan holds once: matched by the kind alone, wherever they stand. */
const ONCE: ReadonlySet<EventKind> = new Set<EventKind>(["hook_title", "end_card"]);

/** A visual with a switch: the item's id and what it is matched by. */
type Switched = { id: EventId; kind: EventKind; anchors: WordRange | undefined };

/** What carries the switches from one plan to the next, and what the caller does with it. */
export type Carry = {
  /** The clip's edit for the new plan. */
  edit: EditState;
  /** The plan was not taken: the edit before, in the clip store while it holds the clip, and in the record. */
  putBack: () => Promise<void>;
  /** The plan is shown: the undo and redo steps carry their switches the same way. */
  rewrite: () => void;
};

/** How many words two ranges share. */
function shared(a: WordRange, b: WordRange): number {
  return Math.max(0, Math.min(a.end, b.end) - Math.max(a.start, b.start));
}

/**
 * The visuals of `before` that `edit` switches. The title the scene adds is one, though no plan
 * holds it (D-1168); while it is shown, no title item of the plan's own is, so theirs say nothing.
 */
function switchedIn(edit: EditState, before: EditPlan, kept: readonly EventId[]): Switched[] {
  const has = (id: EventId): boolean => id in edit.event_overrides;
  const items: Switched[] = before.items.filter((item) => has(item.id)).map(({ id, kind, anchors }) => ({ id, kind, anchors }));
  const id = addedTitleId(before, kept, true);
  if (id === undefined || before.items.some((item) => item.id === id)) {
    return items;
  }
  const others = items.filter((item) => item.kind !== "hook_title");
  return has(id) ? [...others, { id, kind: "hook_title", anchors: undefined }] : others;
}

/** How well `item` is the visual `old` was: the words they share, any number for a kind that occurs once; 0: another one. */
function match(old: Switched, item: PlanItem): number {
  if (old.kind !== item.kind) {
    return 0;
  }
  return ONCE.has(old.kind) ? 1 : old.anchors === undefined ? 0 : shared(old.anchors, item.anchors);
}

/**
 * D-1109's rule: `edit` with the switches of `before`'s visuals moved to
 * `after`'s. The same kind with the most shared words, each new item once; a
 * title or an end card by its kind alone, a title also to the one the scene
 * may add (D-1168). Every other switch is dropped.
 * `kept`: what the scene kept of `before`, which the added title's id is
 * counted from. The same object when nothing changes.
 */
export function carried(edit: EditState, before: EditPlan, after: EditPlan, kept: readonly EventId[]): EditState {
  const old = edit.event_overrides;
  const switched = switchedIn(edit, before, kept);
  const pairs = switched
    .flatMap((from) => after.items.map((to) => ({ from: from.id, to: to.id, words: match(from, to) })))
    .filter((pair) => pair.words > 0)
    .sort((a, b) => b.words - a.words);
  const next = new Map<EventId, boolean>();
  const moved = new Set<EventId>();
  for (const { from, to } of pairs) {
    const on = old[from];
    if (on !== undefined && !moved.has(from) && !next.has(to)) {
      next.set(to, on);
      moved.add(from);
    }
  }
  // D-1168: the title `after`'s scene adds when it keeps none of the plan's own. What it will keep is
  // not known here, so a title's switch goes to this id too, a pair of its own.
  const added = modelTitleId(after);
  const title = switched.find((from) => from.kind === "hook_title");
  const on = title === undefined ? undefined : old[title.id];
  if (added !== undefined && on !== undefined) {
    next.set(added, on);
  }
  const ids = Object.keys(old) as EventId[];
  if (ids.length === next.size && ids.every((id) => next.get(id) === old[id])) {
    return edit;
  }
  return { ...edit, event_overrides: Object.fromEntries(next) };
}

/** Whether the clip store still holds `clipId`: "Back to all shorts" waits for no save. */
function holds(clipId: ClipId): boolean {
  return clipStore.useClipStore.getState().clipId === clipId;
}

/**
 * In `putPlan`, after the AI's B-rolls were swapped (§6.7): the clip's edit of
 * this moment for the plan `after`, saved and in the clip store when it
 * differs. `null`: the clip cannot take a plan now, the edit could not be
 * saved, or the clip was left meanwhile. The plan is not taken then, and the
 * edit is the one before.
 */
export async function carryInto(after: EditPlan): Promise<Carry | null> {
  const { status, clipId, plan: before, planKept = [], edit } = clipStore.useClipStore.getState();
  if (status !== "ready" || clipId === undefined || usePreviewStore.getState().status === "locked") {
    return null;
  }
  const change = (of: EditState): EditState => (before === undefined ? of : carried(of, before, after, planKept));
  const next = change(edit);
  const putBack = async (): Promise<void> => {
    if (next === edit) {
      return;
    }
    if (holds(clipId)) {
      clipStore.restoreEdit(edit);
    }
    await editsRepo.put(clipId, { editState: edit }).catch(() => undefined);
  };
  if (next !== edit) {
    try {
      await editsRepo.put(clipId, { editState: next });
    } catch {
      return null;
    }
    if (!holds(clipId)) {
      await putBack();
      return null;
    }
    clipStore.restoreEdit(next);
  }
  return {
    edit: next,
    putBack,
    rewrite: () => {
      if (holds(clipId)) {
        history.rewrite(change);
      }
    },
  };
}
