// V6.9 P447 (v6.9implementation §6.2, §6.4 "Later batches", D-931, D-932, D-934, D-938, AB-5, AB-10): a short
// picked by hand. `pickShort` is a later batch, in the one order every later batch has (`laterBatch` of
// `ask-more.ts`): the gate; the queue paused before the first call to a worker; the door `pick_short`, which
// places the edges by the sound and holds the length; the row written `queued` with the mark `picked`, after
// the highest row; the marker record (`rules-plan.ts`); then the file, the copy and the queue. **A refusal of
// the door is handed back and shown in the picker;** nothing is written for it. A cancel removes the marker
// record with the row. **No request leaves the device:** nothing here knows the network.

import { pool } from "../workers/pool";
import type { PickRefused } from "../workers/protocol";
import { wordRange } from "../workers/protocol-control";
import { answer, laterBatch } from "./ask-more";
import { markRulesPlan, unmarkRulesPlan } from "./rules-plan";

/** Why the door makes no short of a pick; the picker words it. */
export type { PickRefused };

/**
 * What became of a pick: `made` once its row and its marker are stored (the copy goes on by itself); the door's
 * refusal; `held` when the batch did not come to the door (the gate holds it, a cancel, a worker that failed:
 * the list's block says which).
 */
export type Picked = "made" | "held" | PickRefused;

/**
 * The short of the words `first` to `last` (both inside, of the master transcript), with the typed title
 * (empty: the short's first words). Answers as soon as the door has spoken and the row is stored; never rejects.
 */
export function pickShort(words: { first: number; last: number }, title: string): Promise<Picked> {
  return new Promise<Picked>((tell) => {
    const typed = title.trim();
    void laterBatch("copying", async ({ record, master, firstId }) => {
      const { silence } = await answer(pool.media.sourceSilence({ sourceId: record.sourceId }));
      const check = await answer(
        pool.render.pickShort({
          transcript: master,
          pick: { words: wordRange(words.first, words.last + 1), ...(typed === "" ? {} : { title: typed }), id: firstId },
          duration: record.sourceInfo.duration,
          silence,
        }),
      );
      if ("refused" in check) {
        tell(check.refused);
        return { shorts: [], request: false };
      }
      return {
        shorts: [check.short],
        request: false,
        picked: true,
        // D-932: the marker, before the queue can prepare the short.
        stored: async (rows) => {
          await Promise.all(rows.map((row) => markRulesPlan(row.clipId)));
          tell("made");
        },
        undo: async (rows) => {
          await Promise.all(rows.map((row) => unmarkRulesPlan(row.clipId)));
        },
      };
    }).then(() => {
      // The batch ended without the door's word: a promise settles once, so this is the answer only then.
      tell("held");
    });
  });
}
