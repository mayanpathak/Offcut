// V6.8 (v6.8implementation D-880, §12; P407): the AI's suggestions, below the
// rows of B-roll, with `stock_broll`. One is shown only while its words have no
// B-roll and there is room for one there, and never more than the AI's number
// less the B-rolls it placed. "Find a clip on Pixabay" opens the picker's Stock
// tab with the search made: that click is the person's search, and nothing goes
// to Pixabay before it. The clip chosen is an ordinary B-roll placed by the
// person; undoing it gives the words back, and the suggestion with them.

import { FEATURES } from "../config/features";
import type { BrollAt, BrollIdea, EditState, OutSpan } from "../gen/domain";
import { useBrollStore } from "../state/broll-store";
import { useClipStore } from "../state/clip-store";
import { usePreviewStore } from "../state/preview-store";
import { pause } from "./control-preview";
import { brollReport, roomFor, textOf } from "./edit-broll";

/** A suggestion that may be shown, and where its B-roll would stand. */
export type IdeaShown = { idea: BrollIdea; span: OutSpan };

const meet = (a: BrollAt, b: BrollAt): boolean => a.start < b.end && b.start < a.end;

/**
 * The suggestions of `edit` to show now, in the AI's order; `null` when nobody
 * can say (an export runs): they are then not shown, and asked again after it.
 */
export async function ideasShown(edit: EditState): Promise<IdeaShown[] | null> {
  const ideas = edit.broll_ideas ?? [];
  if (!FEATURES.stock_broll || ideas.length === 0) {
    return [];
  }
  const report = await brollReport();
  if (report === null) {
    return null;
  }
  const rows = edit.broll ?? [];
  // A B-roll on those words, even one switched off, is the answer to it (D-854).
  let left = report.ai_most - rows.filter(({ by }) => by === "ai").length;
  const shown: IdeaShown[] = [];
  for (const idea of ideas) {
    if (left <= 0) {
      break;
    }
    if (rows.some(({ at }) => meet(at, idea.at))) {
      continue;
    }
    const room = await roomFor(idea.at);
    if (room === null) {
      return null;
    }
    if ("span" in room) {
      shown.push({ idea, span: room.span });
      left -= 1;
    }
  }
  return shown;
}

/** "Find a clip on Pixabay": the picker on the suggestion's words, its Stock tab searching the suggestion's words. */
export async function findClip({ idea, span }: IdeaShown): Promise<void> {
  if (!FEATURES.stock_broll || useClipStore.getState().status !== "ready" || usePreviewStore.getState().status === "locked") {
    return;
  }
  await pause();
  useBrollStore.getState().pick({ at: idea.at, words: textOf(idea.at), span, search: idea.search });
}
