// V6.9 (v6.9implementation §12 "The list of shorts", D-939; P441): the block above the list of shorts with
// `shorts_control` on. It says honestly what the last request brought (`noteLines`, worded here from
// `copy/control.ts`), and holds the list's buttons. The note is the wish entry's, so it comes back after a
// reload. A ready list with no short is this block and "Start over": a page to go on from, not a dead end.
// **The buttons are drawn and disabled until their prompts:** "Ask for more shorts" and "Best moments without
// AI" come alive in P444, "Pick a short yourself" in P447. Loaded by `lazy()` only.

import { listNote, meterCopy, wishCard } from "../../copy/control";
import type { MeterState } from "../../state/meter-store";
import { useShortsStore } from "../../state/shorts-store";
import { useSourceStore } from "../../state/source-store";
import { shownWish, useWishStore } from "../../state/wish-store";
import { type NoteLine, noteLines } from "../../usecases/ask-note";
import { Button } from "../primitives/Button";
import control from "../styles/control.module.css";
import { useMeter } from "./MeterLine";

/** What the note's words need of the meter; without it nothing is said of what was used. */
type Meter = Pick<MeterState, "on" | "usage" | "unused">;
const NO_METER: Meter = { on: null, usage: null, unused: null };

/**
 * One line's words. P442 (D-930): "This request was used." ends a "none" line only while the meter is on;
 * "Nothing was used." ends "The AI could not be reached." only when the count was read and did not move; at
 * the money stop the limit's line says that the AI is paused.
 */
export function noteText(line: NoteLine, meter: Meter = NO_METER): string {
  switch (line.key) {
    case "fewer":
      return listNote.fewer(line.asked, line.got, line.topic);
    case "none":
      return meter.on === true ? `${listNote.none(line.topic)} ${listNote.used}` : listNote.none(line.topic);
    case "left_length":
      return listNote.leftLength(line.count);
    case "left_have":
      return listNote.leftHave(line.count);
    case "picking":
      return listNote.picking;
    case "unreachable":
      return meter.unused === true ? `${listNote.unreachable} ${meterCopy.nothingUsed}` : listNote.unreachable;
    case "too_large":
      return listNote.tooLarge;
    case "limit":
      return meter.usage?.stopped === true ? meterCopy.stopped : listNote.limit(meter.usage?.requests.limit ?? null);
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
  // P442: the note's words on what was used need the meter; it is read when the list is first shown, and again
  // when the sign-in changes (after a reload the list is drawn before the session is back).
  const meter = useMeter();
  const { buttons } = listNote;

  return (
    <div className={control.more} data-testid="more-card">
      {note === null || lines.length === 0 ? null : (
        <div className={control.note} role="status" aria-label={listNote.heading} data-testid="list-note" data-why={note.why}>
          {lines.map((line) => (
            <p key={line.key} className={control.line} data-key={line.key}>
              {noteText(line, meter)}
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
