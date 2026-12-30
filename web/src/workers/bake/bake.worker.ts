// V6.11 (v6.11implementation §6.1; P569): the worker that makes a short with
// another room. It takes one job, runs it, answers, lets go of its graphics
// device and its files, and is ended by the page. It throws nothing out: every
// ending is an answer.

import { OpfsError } from "../../persistence/opfs";
import { loadCore } from "../../wasm/load-core";
import { applyJob } from "./apply-job";
import type { BakeAnswer, BakeAsk, BakeFailure, BakeResult, BakeSay, Cutter, Look, Tool } from "./bake-protocol";
import { cutShort, holdOriginals } from "./cut-short";
import { noneComing, type OpenCutter, openCutter, Trouble } from "./cutter";
import { emptyRoomJob } from "./empty-room";
import { type OpenedLook, openLookJob } from "./look-job";
import { titleCut } from "./title-cut";

// Set by vite.config.ts from the build's mode, as in `rpc-worker.ts`. It is asked here by name and not taken from
// there: only so does a production build drop the import of the stand-in, its file with it (measured, P569).
declare const __OFFCUT_DEV_FAULTS__: boolean | undefined;

// `self` is typed as a window, because the app is compiled with both libraries.
type Scope = {
  postMessage(message: BakeAnswer | DevCutAnswer, transfer?: Transferable[]): void;
  addEventListener(type: "message", listener: (event: MessageEvent<BakeSay | DevCut>) => void): void;
};
const scope: Scope = self;
const stop = new AbortController();

/** A development build's one cut (`cutOnce` of `dev-faults.ts`): `times` cuts of one picture, then the last as a PNG. `loseAt`: the device is destroyed before that cut. */
export type DevCut = { type: "devCut"; tool: Tool; cutter: Cutter; picture: ImageBitmap; times: number; loseAt?: number };
export type DevCutAnswer = { type: "devCut"; png: Blob; ms: number[] };

/** The cutter the ask names, or in a test build its stand-in. */
export async function cutterFor(tool: Tool, cutter: Cutter, signal: AbortSignal, onBytes: () => void = () => undefined): Promise<OpenCutter> {
  if (typeof __OFFCUT_DEV_FAULTS__ !== "undefined" && __OFFCUT_DEV_FAULTS__) {
    if (tool.fake === true) {
      return (await import("./fake-cutter")).openFakeCutter();
    }
  }
  const told = (done: number): void => {
    onBytes();
    scope.postMessage({ type: "progress", stage: "download", done, total: tool.bytes });
  };
  return openCutter(tool, cutter, { signal, onBytes: told });
}

/** Step 1 alone (P573's checks). */
async function cut({ tool, parts, cuts, cutter, intoCut }: Extract<BakeAsk, { job: "cut" }>): Promise<BakeResult> {
  const letGo = await holdOriginals(parts);
  try {
    const core = await loadCore();
    const open = await cutterFor(tool, cutter, stop.signal);
    try {
      const made = await cutShort(core, open, { parts, cuts, cutter, into: intoCut }, { signal: stop.signal, onProgress: (done, total) => scope.postMessage({ type: "progress", stage: "cut", done, total }) }); // prettier-ignore
      return { job: "cut", cut: made };
    } finally {
      open.close();
    }
  } finally {
    letGo();
  }
}

/** The look that stays open for another wall or place, until it is cancelled. */
let opened: OpenedLook | undefined;
async function look(ask: Extract<BakeAsk, { job: "look" }>): Promise<Look> {
  opened = await openLookJob(ask, { signal: stop.signal, core: loadCore, cutter: (onBytes) => cutterFor(ask.tool, ask.cutter, stop.signal, onBytes) });
  return opened.look;
}

/** Answers the page's `cutKept`. */
let kept: (isKept: boolean) => void = () => undefined;

function run(ask: BakeAsk): Promise<BakeResult | Look> {
  if (ask.job === "cut") {
    return cut(ask);
  }
  if (ask.job === "look") {
    return look(ask);
  }
  if (ask.job === "apply") {
    return applyJob(ask, {
      signal: stop.signal,
      core: loadCore,
      cutter: () => cutterFor(ask.tool, ask.cutter, stop.signal),
      onProgress: (progress) => scope.postMessage({ type: "progress", ...progress }),
      onCut: (made) =>
        new Promise((resolve) => {
          kept = resolve;
          scope.postMessage({ type: "cut", cut: made });
        }),
    });
  }
  if (ask.job === "title") {
    return title(ask);
  }
  return emptyRoomJob(ask, {
    signal: stop.signal,
    core: loadCore,
    cutter: (onBytes) => cutterFor(ask.tool, ask.cutter, stop.signal, onBytes),
    onProgress: (done, total) => scope.postMessage({ type: "progress", stage: "cut", done, total }),
  });
}

/** The title's cutouts alone (P597, P601). The short is closed: its recordings are held, so that no other tab opens it meanwhile. */
async function title({ tool, from, ask, into }: Extract<BakeAsk, { job: "title" }>): Promise<BakeResult> {
  const cutter = (): Promise<OpenCutter> => cutterFor(tool, from.room === "own" ? from.cutter : from.cut.cutter, stop.signal);
  const letGo = await holdOriginals(from.parts);
  try {
    return { job: "title", title: await titleCut({ from, ask, into }, { signal: stop.signal, core: loadCore, cutter, onProgress: (done, total) => scope.postMessage({ type: "progress", stage: "title", done, total }) }) };
  } finally {
    letGo();
  }
}

async function devCut({ tool, cutter, picture, times, loseAt }: DevCut): Promise<void> {
  const devices: GPUDevice[] = [];
  if (loseAt !== undefined) {
    const { requestDevice: ask } = GPUAdapter.prototype as { requestDevice: (this: GPUAdapter, o?: GPUDeviceDescriptor) => Promise<GPUDevice> };
    GPUAdapter.prototype.requestDevice = async function (this: GPUAdapter, ...a) {
      const device = await ask.apply(this, a);
      devices.push(device);
      return device;
    };
  }
  const open = await cutterFor(tool, cutter, stop.signal);
  try {
    const ms: number[] = [];
    let canvas: OffscreenCanvas | undefined;
    for (let i = 0; i < times; i += 1) {
      if (i === loseAt) {
        devices.forEach((device) => device.destroy());
      }
      const began = performance.now();
      canvas = await open.cut(picture, { w: picture.width, h: picture.height });
      await open.settled();
      ms.push(performance.now() - began);
    }
    const png = await canvas?.convertToBlob({ type: "image/png" });
    if (png !== undefined) {
      scope.postMessage({ type: "devCut", png, ms });
    }
  } finally {
    open.close();
  }
}

function whyOf(thrown: unknown): BakeFailure {
  if (stop.signal.aborted) {
    return "cancelled";
  }
  if (thrown instanceof OpfsError && thrown.kind === "quota") {
    return "no_room";
  }
  return thrown instanceof Trouble ? thrown.why : "failed";
}

scope.addEventListener("message", ({ data }) => {
  // The page ends this worker at the answer: a graphics device that is still being made is let go of first (§6.1).
  const failed = (thrown: unknown): void => {
    const why = whyOf(thrown);
    void noneComing().then(() => scope.postMessage({ type: "failed", why }));
  };
  if (data.type === "ask") {
    void run(data.ask).then((result) => {
      if ("job" in result) {
        scope.postMessage({ type: "done", result });
      } else {
        scope.postMessage({ type: "look", look: result }, [result.still]);
      }
    }, failed);
  } else if (data.type === "cutKept") {
    kept(data.kept);
  } else if (data.type === "again") {
    opened?.again(data).then((still) => scope.postMessage({ type: "still", still }, [still]), (thrown: unknown) => {
      opened?.close();
      failed(thrown);
    });
  } else if (data.type === "cancel") {
    stop.abort();
    // A job that runs ends by itself; a look that was answered is only open.
    if (opened !== undefined) {
      opened.close();
      failed(new Trouble("cancelled"));
    }
  } else if (typeof __OFFCUT_DEV_FAULTS__ !== "undefined" && __OFFCUT_DEV_FAULTS__ && data.type === "devCut") {
    devCut(data).catch(failed);
  }
});
