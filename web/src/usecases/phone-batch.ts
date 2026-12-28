// App (docs/app §6.6, D-1056, D-1254, D-1255; P507): kept shorts on a phone, one after the other. The website's batch makes
// each one and waits; here is what a phone does with the one that waits, and how a person stops the rest.

import { useClipStore } from "../state/clip-store";
import { useExportStore } from "../state/export-store";
import { useShortsStore } from "../state/shorts-store";
import { cancelJob } from "./cancel-job";
import { letGoWaiting, waitingFile } from "./export-delivery";
import { closeExport, exportingShorts } from "./export-shorts";
import { handToPhone } from "./phone-deliver";
import { closeGate } from "./start-export";

/** `whole`: it stands in memory, and stays good when the next short's export removes the file it came from. */
export type Waiting = { file: File; whole: boolean };

/**
 * The finished short, before the person taps. The next export deletes its file, and Chrome may still be asking where to
 * save it, or another app still be reading it: so it is copied first (D-1254).
 */
export async function takeWaiting(): Promise<Waiting | undefined> {
  const file = waitingFile();
  if (file === null) return undefined;
  try {
    return { file: new File([await file.arrayBuffer()], file.name, { type: file.type }), whole: true };
  } catch {
    // No room for a copy: the file itself, and the next short waits until the person says so.
    return { file, whole: false };
  }
}

/** Save, from the tap. `true`: the batch went on with the next one. */
export function saveWaiting({ file, whole }: Waiting): boolean {
  handToPhone(file);
  if (whole) letGoWaiting();
  return whole;
}

/** What can be stopped of an export: a file being saved is whole. */
const EXPORTING: readonly string[] = ["gating", "rendering", "muxing"];
let ending: Promise<void> | undefined;

/** The short in hand is stopped and each one after it as it comes, until the batch has none left (D-1255). */
export function stopBatch(): Promise<void> {
  ending ??= stopped().finally(() => { ending = undefined; });
  return ending;
}

async function stopped(): Promise<void> {
  if (exportingShorts()) {
    await new Promise<void>((resolve) => {
      let busy = false;
      const look = (): void => {
        if (busy) return;
        if (!exportingShorts()) {
          stops.forEach((stop) => { stop(); });
          resolve();
          return;
        }
        if (waitingFile() !== null) {
          letGoWaiting();
          return;
        }
        const scope = useClipStore.getState().status === "processing" ? "pipeline" : EXPORTING.includes(useExportStore.getState().status) ? "export" : null;
        if (scope === null) return;
        busy = true;
        void cancelJob(scope).finally(() => {
          busy = false;
          look();
        });
      };
      const stops = [useShortsStore.subscribe(look), useClipStore.subscribe(look), useExportStore.subscribe(look)];
      look();
    });
  }
  endBatch();
}

/** The summary is closed. The month's limit was said there; a short opened next is not met by it again. */
export function endBatch(): void {
  closeExport();
  if (useExportStore.getState().gate === "upgrade") closeGate();
}
