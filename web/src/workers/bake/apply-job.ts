// V6.11 (D-1169, D-1170, D-1209, §6.1; P576): "Apply": the cut of the short when
// there is none yet, then the drawing, in one worker. The recordings are held
// from the first step to the last, so that no other tab opens or deletes the
// short meanwhile. A cut that is whole is told to the page at once and waited
// for until it is written down: whatever happens after that, it is kept.

import { getFile, remove } from "../../persistence/opfs";
import type { CoreApi } from "../../wasm/load-core";
import type { BakeAsk, BakeProgress, BakeResult, CutFiles, TitleMade } from "./bake-protocol";
import { composeShort } from "./compose-short";
import { cutShort, holdOriginals } from "./cut-short";
import { type OpenCutter, Trouble } from "./cutter";
import { titleCut } from "./title-cut";

/** Replaced in the test. */
export type From = {
  hold: typeof holdOriginals;
  cutShort: typeof cutShort;
  composeShort: typeof composeShort;
  titleCut: typeof titleCut;
  getFile: (path: string) => Promise<Blob>;
  remove: (path: string) => Promise<void>;
};
const own = (): From => ({ hold: holdOriginals, cutShort, composeShort, titleCut, getFile, remove });

export async function applyJob(
  ask: Extract<BakeAsk, { job: "apply" }>,
  o: {
    signal: AbortSignal;
    core: () => Promise<CoreApi>;
    /** Opened only when there is something to cut. */
    cutter: () => Promise<OpenCutter>;
    onProgress: (progress: BakeProgress) => void;
    /** The cut is whole. Answers, once the page has tried to write it down, whether it could. */
    onCut: (cut: CutFiles) => Promise<boolean>;
    from?: From;
  },
): Promise<BakeResult> {
  const { signal, core: load, cutter, onProgress, onCut, from = own() } = o;
  const { parts, cuts, wall, place, light, into, intoCut } = ask;
  const letGo = await from.hold(parts);
  /** A cut was made here that no record names. */
  let isLoose = false;
  try {
    const core = await load();
    let cut = ask.cut;
    if (cut === undefined) {
      const open = await cutter();
      try {
        cut = await from.cutShort(core, open, { parts, cuts, cutter: ask.cutter, into: intoCut }, { signal, onProgress: (done, total) => onProgress({ stage: "cut", done, total }) });
      } finally {
        // The model's graphics device goes before the drawing opens its own.
        open.close();
      }
      // Not ended by a cancel: only the page knows whether the cut is written down.
      isLoose = !(await onCut(cut));
    }
    if (signal.aborted) {
      throw new Trouble("cancelled");
    }
    const made = await from.composeShort(core, { parts, cut, wall, place, into, ...(light === undefined ? {} : { light }) }, { signal, onProgress: (done, total) => onProgress({ stage: "compose", done, total }) });
    let sizes: number[];
    let title: TitleMade | undefined;
    try {
      // The last step (D-1204). Its failure leaves the background whole and the title in front; a cancel ends the job, as anywhere.
      if (ask.title !== undefined) {
        const room = { room: "baked" as const, parts, cut, place, paths: made.paths };
        title = await from.titleCut({ from: room, ask: ask.title, into }, { signal, core: load, cutter, onProgress: (done, total) => onProgress({ stage: "title", done, total }) }).catch((): TitleMade => ({ none: "failed" }));
        if (signal.aborted) {
          throw new Trouble("cancelled");
        }
      }
      sizes = (await Promise.all(made.paths.map((path) => from.getFile(path)))).map(({ size }) => size);
    } catch (thrown) {
      await from.remove(into).catch(() => undefined);
      throw thrown;
    }
    return { job: "apply", cut, paths: made.paths, sizes, codec: made.codec, bytes: sizes.reduce((sum, size) => sum + size, 0), light: made.light, ...(title === undefined ? {} : { title }) };
  } finally {
    if (isLoose) {
      await from.remove(intoCut).catch(() => undefined);
    }
    letGo();
  }
}
