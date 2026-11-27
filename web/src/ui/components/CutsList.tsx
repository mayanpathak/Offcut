// V6.3 (v6.3implementation §1.3, §8 step 5, §13; P237): the Cuts tab. One
// row per cut that removed something, and one per cut the person kept (so it
// can be cut again), in recording order: its kind, its time in the program
// (a tap goes there), what it removes, and "Keep this" or "Cut this". Then
// the "Remove filler words" switch, off by default. The title's hint is the
// total. Behind `cuts`, on the cuts path; no waveform and no playing across
// a cut from its row (F-3). Every change is a review change (edit-cuts.ts):
// instant (D-516) and undoable.

import { useId } from "react";

import { messages } from "../../copy/messages";
import type { CutKey, TimeMap } from "../../gen/domain";
import { type ClipState, programAt, programLength, useClipStore } from "../../state/clip-store";
import { usePreviewStore } from "../../state/preview-store";
import { insideRemoved } from "../../state/short-parts";
import { pause, scrub } from "../../usecases/control-preview";
import { removeCut, restoreCut, setFillerCuts } from "../../usecases/edit-cuts";
import { Button } from "../primitives/Button";
import { PanelSection } from "../primitives/PanelSection";
import { Switch } from "../primitives/Switch";
import cuts from "../styles/cuts.module.css";
import panel from "../styles/panel.module.css";

type Known = NonNullable<ClipState["cuts"]>["applied"][number];

/** V6.4 (D-587): a cut of the plan, not a short's removed part (the parts list shows those). */
type PlanCut = Known & { kind: Exclude<Known["kind"], "part"> };

/** A row: a cut as it removes, and whether it is cut now (or kept). */
export type CutRow = PlanCut & { cut: boolean };

function isPlanCut(c: Known): c is PlanCut {
  return c.kind !== "part";
}

/**
 * The rows (§8 step 5): every applied cut, and every restored key the clip
 * knows, in recording order. A cut neither applied nor restored (a filler
 * with the switch off, one that could not be placed) has no row.
 */
export function cutRows(applied: readonly Known[], known: readonly Known[], restores: readonly CutKey[]): CutRow[] {
  // V6.4 (D-587): no row for a removed part, nor for a kept cut inside one.
  const parts = applied.filter((c) => c.kind === "part").map((c) => c.removed);
  const rows: CutRow[] = applied.filter(isPlanCut).map((c) => ({ ...c, cut: true }));
  for (const key of restores) {
    const kept = known.find((c) => c.key === key);
    if (kept !== undefined && isPlanCut(kept) && !applied.some((c) => c.key === key) && !insideRemoved(kept.removed, parts)) {
      rows.push({ ...kept, cut: false });
    }
  }
  return rows.sort((a, b) => a.removed.start - b.removed.start);
}

/** The time the map removes: the clip's length less the program's. */
export function removedMs(duration: number, timeMap: TimeMap): number {
  return Math.max(0, duration - programLength(timeMap));
}

function Row({ row, timeMap, locked }: { row: CutRow; timeMap: TimeMap; locked: boolean }) {
  const labelId = useId();
  const at = programAt(timeMap, row.removed.start);
  const time = messages.preview.clock(at);
  const copy = messages.cuts;
  const reason = locked ? { disabledReason: messages.editor.availableAfterExport } : {};
  return (
    <li className={row.cut ? panel.row : `${panel.row} ${cuts.kept}`} data-testid="cut-row" data-kind={row.kind} data-cut={row.cut}>
      <div className={cuts.group} role="group" aria-labelledby={labelId}>
      <button
        type="button"
        className={panel.rowTime}
        aria-label={messages.visuals.goTo(time)}
        onClick={() => {
          void pause().then(() => scrub(at));
        }}
      >
        {time}
      </button>
      <span className={cuts.what}>
        <span id={labelId} className={cuts.kind}>
          {copy.kind[row.kind]}
        </span>
        <span className={cuts.length}>
          {row.cut ? copy.removed(row.removed.end - row.removed.start) : copy.kept}
        </span>
      </span>
      <span className={cuts.action}>
        <Button
          variant="ghost"
          size="sm"
          disabled={locked}
          {...reason}
          onClick={() => {
            void (row.cut ? restoreCut(row.key) : removeCut(row.key));
          }}
        >
          {row.cut ? copy.restore : copy.remove}
        </Button>
      </span>
      </div>
    </li>
  );
}

export function CutsList() {
  const state = useClipStore((s) => s.cuts);
  const timeMap = useClipStore((s) => s.timeMap);
  const duration = useClipStore((s) => s.clipInfo?.duration) ?? 0;
  const restores = useClipStore((s) => s.edit.cut_restores) ?? [];
  const fillers = useClipStore((s) => s.edit.filler_cuts) === true;
  const locked = usePreviewStore((s) => s.status === "locked");
  const copy = messages.cuts;
  if (state === undefined || timeMap === undefined) {
    return (
      <PanelSection title={copy.title}>
        <p className={panel.empty}>{copy.empty}</p>
      </PanelSection>
    );
  }
  const rows = cutRows(state.applied, state.known ?? state.applied, restores);
  const reason = locked ? { disabledReason: messages.editor.availableAfterExport } : {};
  return (
    <PanelSection title={copy.title} hint={copy.total(removedMs(duration, timeMap), state.applied.filter(isPlanCut).length)}>
      <div className={cuts.list}>
        {rows.length === 0 ? (
          <p className={panel.empty} data-testid="no-cuts">
            {copy.empty}
          </p>
        ) : (
          <ul className={panel.rows} data-testid="cut-rows">
            {rows.map((row) => (
              <Row key={row.key} row={row} timeMap={timeMap} locked={locked} />
            ))}
          </ul>
        )}
        <Switch
          checked={fillers}
          label={copy.fillers}
          hint={copy.fillersHelp}
          disabled={locked}
          {...reason}
          data-testid="filler-switch"
          onChange={(on) => {
            void setFillerCuts(on);
          }}
        />
      </div>
    </PanelSection>
  );
}
