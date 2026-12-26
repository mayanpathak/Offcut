// V6.4 (D-589, D-590, F-6 A, AQ-6; P265): "Export kept shorts". For each
// kept, ready short in list order: open it (`openShort`), the existing export
// (`startExport`: one `ExportId`, one count, the entitlement check), deliver,
// then the next opens in its place; one at a time, so one export is on disk
// at a time (D-40). On Free the count left is shown before the click, and one
// confirm covers the batch: it is passed to every export as `lastConfirmed`,
// so the last-export dialog never stalls it (A-9); kept shorts beyond the
// count are not exported, and the upgrade prompt says why. The folder is asked
// for in the click that starts the batch (the founder's B6 Q6); with none, the
// batch waits for one click per short (AQ-6). A short that fails is recorded
// and the next starts; the summary at the end offers "Try again" for the
// failed ones (B6 Q7). P266 (D-592): each export says `from_short`, and each
// short exported sends `short_action` "exported".

import { shortActionProps } from "../analytics/buckets";
import { track } from "../analytics/client";
import { FEATURES } from "../config/features";
import type { ShortId } from "../gen/domain";
import { canChooseFolder, chooseFolder, type SaveFolder } from "../platform/save-folder";
import { effectiveNow } from "../state/blockers";
import { useClipStore } from "../state/clip-store";
import * as exportStore from "../state/export-store";
import { type ExportBatch, type ListedShort, useShortsStore } from "../state/shorts-store";
import { afterClick, intoFolder } from "./export-delivery";
import { backToShorts, openShort } from "./open-short";
import { startExport } from "./start-export";

/** The shorts "Export kept shorts" exports: kept, ready, not deleted, in list order. */
export function keptShorts(rows: readonly ListedShort[]): ListedShort[] {
  return rows.filter((row) => row.kept && !row.deleted && row.state === "ready");
}

/** Free: the exports left this month; `null` on Creator (no count). */
export function exportsLeft(): number | null {
  const now = effectiveNow();
  return now?.plan === "free" ? now.freeExportsRemaining : null;
}

function batch(): ExportBatch | null {
  return useShortsStore.getState().exporting;
}

function setBatch(change: Partial<ExportBatch>): void {
  const current = batch();
  if (current !== null) {
    useShortsStore.getState().setExporting({ ...current, ...change });
  }
}

/** The batch of `ids` as `left` allows: on Free, as many as are left; the others skipped. */
function planned(ids: readonly ShortId[], left: number | null): ExportBatch {
  const count = left === null ? ids.length : Math.min(ids.length, Math.max(0, left));
  return {
    phase: "confirm",
    shortIds: ids.slice(0, count),
    skipped: ids.length - count,
    ...(left !== null && { left }),
    at: 0,
    done: 0,
    failed: [],
  };
}

/** Whether a batch is running (a short exporting, the folder asked for, or a click awaited). */
export function exportingShorts(): boolean {
  const phase = batch()?.phase;
  return phase === "choosing" || phase === "running" || phase === "waiting";
}

/**
 * "Export kept shorts" (D-589), in its click. On Free, the one confirm is
 * asked first (`shorts.export.confirmFree`); on Creator the batch starts here.
 */
export async function beginExport(only?: readonly ShortId[], faster = false): Promise<void> {
  if (exportingShorts()) {
    return;
  }
  const ids = only ?? keptShorts(useShortsStore.getState().rows).map((row) => row.shortId);
  if (ids.length === 0) {
    return;
  }
  const left = exportsLeft();
  // V6.6b (QT22, known issue 3): "Faster: 720p" for a Creator with the finished look; Free is 720p already.
  const fast = faster && left === null && FEATURES.finished_look === true;
  useShortsStore.getState().setExporting({ ...planned(ids, left), ...(fast && { faster: true as const }) });
  if (left === null) {
    await runBatch(false);
  }
}

/** "Export it", in the Free confirm's click: the batch starts, each export confirmed once for all (A-9). */
export function confirmExport(): Promise<void> {
  return batch()?.phase === "confirm" ? runBatch(true) : Promise.resolve();
}

/** "Not now", in the Free confirm, or Close on the summary: no batch. */
export function closeExport(): void {
  if (!exportingShorts()) {
    useShortsStore.getState().setExporting(null);
  }
}

/** "Try again", on the summary (B6 Q7): the failed shorts only, as a batch of their own. */
export function retryFailed(): Promise<void> {
  const failed = batch()?.failed ?? [];
  if (batch()?.phase !== "done" || failed.length === 0) {
    return Promise.resolve();
  }
  const faster = batch()?.faster === true;
  useShortsStore.getState().setExporting(null);
  return beginExport(failed, faster);
}

/** The upgrade prompt, when Free left kept shorts out (D-589), as the gate shows it at the limit. */
function showLimit(): void {
  if (exportStore.useExportStore.getState().gate !== "upgrade") {
    track({ name: "upgrade_prompt", props: { placement: "limit_reached", action: "shown" } });
  }
  exportStore.setGate("upgrade");
}

/** How one short's export ended, from the export store. */
function outcomeOf(): "done" | "failed" | "limit" {
  const { status, gate } = exportStore.useExportStore.getState();
  if (status === "done") {
    return "done";
  }
  return status === "idle" && gate === "upgrade" ? "limit" : "failed";
}

async function runBatch(confirmed: boolean): Promise<void> {
  const planned = batch();
  if (planned === null) {
    return;
  }
  const ids = planned.shortIds;
  let folder: SaveFolder | null = null;
  if (ids.length > 0 && canChooseFolder()) {
    setBatch({ phase: "choosing" });
    folder = await chooseFolder();
  }
  setBatch({ phase: "running", ...(folder !== null && { folder: folder.name }) });
  const startedAt = new Date();
  let done = 0;
  let skipped = planned.skipped;
  const failed: ShortId[] = [];
  for (const [i, shortId] of ids.entries()) {
    const n = i + 1;
    setBatch({ phase: "running", at: n, done, failed: [...failed] });
    if ((await openShort(shortId)) !== "opened") {
      failed.push(shortId);
      continue;
    }
    const clipId = useClipStore.getState().clipId;
    if (clipId === undefined) {
      failed.push(shortId);
      continue;
    }
    const faster = planned.faster === true;
    const deliver = folder !== null ? intoFolder(folder, startedAt, n, faster) : afterClick(startedAt, n, () => setBatch({ phase: "waiting", at: n }), faster);
    await startExport(clipId, { lastConfirmed: confirmed, deliver, fromShort: true, ...(faster && { faster: true as const }) });
    const outcome = outcomeOf();
    if (outcome === "done") {
      done += 1;
      const row = useShortsStore.getState().rows.find((r) => r.shortId === shortId);
      // V6.10 (P556, D-1107): a short picked by hand is not counted.
      if (row !== undefined && row.picked !== true) {
        track({ name: "short_action", props: shortActionProps("exported", row.spec) });
      }
    } else if (outcome === "limit") {
      // The count ran out under the batch: this short and the rest are not exported.
      skipped += ids.length - i;
      break;
    } else {
      failed.push(shortId);
    }
  }
  // The last short let go of; the queue goes on where it stopped (F-5 A).
  if (useShortsStore.getState().open !== null) {
    await backToShorts();
  }
  if (exportStore.useExportStore.getState().status !== "idle") {
    exportStore.reset();
  }
  if (skipped > 0) {
    showLimit();
  }
  setBatch({ phase: "done", at: ids.length, done, failed, skipped });
}
