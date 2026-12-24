// V6.9 (v6.9implementation §12 "The list of shorts", D-939; P441): the block above the list of shorts with
// `shorts_control` on. It says honestly what the last request brought (`noteLines`, worded here from
// `copy/control.ts`), and holds the list's buttons. The note is the wish entry's, so it comes back after a
// reload. A ready list with no short is this block and "Start over": a page to go on from, not a dead end.
// **The buttons are drawn and disabled until their prompts:** "Ask for more shorts" and "Best moments without
// AI" come alive in P444, "Pick a short yourself" in P447. Loaded by `lazy()` only.

import { listNote, wishCard } from "../../copy/control";
import { useShortsStore } from "../../state/shorts-store";
import { useSourceStore } from "../../state/source-store";
import { shownWish, useWishStore } from "../../state/wish-store";
import { type NoteLine, noteLines } from "../../usecases/ask-note";
import { Button } from "../primitives/Button";
import control from "../styles/control.module.css";

/** One line's words. */
export function noteText(line: NoteLine): string {
  switch (line.key) {
    case "fewer":
      return listNote.fewer(line.asked, line.got, line.topic);
    case "none":
      return listNote.none(line.topic);
    case "left_length":
      return listNote.leftLength(line.count);
    case "left_have":
      return listNote.leftHave(line.count);
    case "picking":
      return listNote.picking;
    case "unreachable":
      return listNote.unreachable;
    case "too_large":
      return listNote.tooLarge;
    case "limit":
      return listNote.limit(null);
    case "off":
    case "signed_out":
    case "offline":
      return wishCard.cannotAsk[line.key];
  }
}

export function MoreCard() {
  const sourceId = useSourceStore((state) => state.sourceId);
  const note = useWishStore((state) => shownWish(state, sourceId)?.note ?? null);
  // D-939: "Best moments without AI" is offered only while the list holds no short the rules chose.
  const rulesChose = useShortsStore((state) => state.rows.some((row) => !row.deleted && row.spec.source.kind === "rules"));
  const lines = note === null ? [] : noteLines(note);
  const { buttons } = listNote;

  return (
    <div className={control.more} data-testid="more-card">
      {note === null || lines.length === 0 ? null : (
        <div className={control.note} role="status" aria-label={listNote.heading} data-testid="list-note" data-why={note.why}>
          {lines.map((line) => (
            <p key={line.key} className={control.line} data-key={line.key}>
              {noteText(line)}
            </p>
          ))}
        </div>
      )}
      <div className={control.actions}>
        <Button variant="secondary" disabled data-testid="more-ask">
          {buttons.askMore}
        </Button>
        <Button variant="secondary" disabled data-testid="more-pick">
          {buttons.pick}
        </Button>
        {rulesChose ? null : (
          <Button variant="secondary" disabled data-testid="more-rules">
            {buttons.rules}
          </Button>
        )}
      </div>
    </div>
  );
}
