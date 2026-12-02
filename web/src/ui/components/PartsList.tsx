// V6.4 (D-587, F-10, §12; P264): a short's parts, at the top of the Cuts tab
// (the founder's B6 Q10). One row per part in play order: its time in the
// program (a tap goes there), its role and length, its first words, and
// "Remove part" or "Restore part". The last part kept cannot be removed (the
// button says why). Every change is a review change (edit-parts.ts): instant
// (D-516) and undoable. Nothing for a dropped clip: only a short has parts.

import { useId } from "react";

import { shortsCopy } from "../../copy/shorts";
import { messages } from "../../copy/messages";
import type { TimeMap } from "../../gen/domain";
import { programAt, useClipStore } from "../../state/clip-store";
import { usePreviewStore } from "../../state/preview-store";
import { type PartRow, partRows } from "../../state/short-parts";
import { pause, scrub } from "../../usecases/control-preview";
import { removePart, restorePart } from "../../usecases/edit-parts";
import { Button } from "../primitives/Button";
import { PanelSection } from "../primitives/PanelSection";
import cuts from "../styles/cuts.module.css";
import panel from "../styles/panel.module.css";

/** What a row shows and does (pure, for its test): its label, its second line, its button and why it is off. */
export function partView(row: PartRow, kept: number): { label: string; detail: string; action: string; disabledReason?: string } {
  const copy = shortsCopy.parts;
  const label = copy.label(copy.role[row.role], row.seconds);
  if (row.removed) {
    return { label, detail: copy.removed, action: copy.restore };
  }
  const last = kept <= 1 ? { disabledReason: copy.last } : {};
  return { label, detail: row.words, action: copy.remove, ...last };
}

function Row({ row, kept, timeMap, locked }: { row: PartRow; kept: number; timeMap: TimeMap; locked: boolean }) {
  const labelId = useId();
  const at = programAt(timeMap, row.span.start);
  const time = messages.preview.clock(at);
  const view = partView(row, kept);
  const lockedReason = locked ? messages.editor.availableAfterExport : undefined;
  const reason = lockedReason ?? view.disabledReason;
  return (
    <li className={row.removed ? `${panel.row} ${cuts.kept}` : panel.row} data-testid="part-row" data-removed={row.removed}>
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
            {view.label}
          </span>
          <span className={cuts.words}>{view.detail}</span>
        </span>
        <span className={cuts.action}>
          <Button
            variant="ghost"
            size="sm"
            disabled={reason !== undefined}
            {...(reason === undefined ? {} : { disabledReason: reason })}
            data-testid={row.removed ? "part-restore" : "part-remove"}
            onClick={() => {
              void (row.removed ? restorePart(row.index) : removePart(row.index));
            }}
          >
            {view.action}
          </Button>
        </span>
      </div>
    </li>
  );
}

export function PartsList() {
  const assembly = useClipStore((s) => s.cuts?.assembly);
  const transcript = useClipStore((s) => s.transcript);
  const edit = useClipStore((s) => s.edit);
  const timeMap = useClipStore((s) => s.timeMap);
  const locked = usePreviewStore((s) => s.status === "locked");
  if (assembly === undefined || transcript === undefined || timeMap === undefined) {
    return null;
  }
  const rows = partRows(assembly, transcript, edit);
  const kept = rows.filter((row) => !row.removed).length;
  const copy = shortsCopy.parts;
  return (
    <PanelSection title={copy.title} hint={copy.playing(kept, rows.length)}>
      <ul className={panel.rows} data-testid="part-rows">
        {rows.map((row) => (
          <Row key={row.index} row={row} kept={kept} timeMap={timeMap} locked={locked} />
        ))}
      </ul>
    </PanelSection>
  );
}
