// V6.11 (D-1180 to D-1182, §6.1; P569): the tool that cuts a person out. Its
// file is fetched from our own address and used only when its length and its
// SHA-256 are the manifest's (INV-20); then the model is built on a graphics
// device of its own. "The model loaded" is no proof (D-1182): the first cut has
// 20 seconds. Whatever goes wrong is one of the plan's reasons, as a `Trouble`.
//
// This is the bake's one request (a same-origin GET of a file of the build). No
// frame, picture or cutout is in any request.

import type { BakeFailure, Cutter, Tool } from "./bake-protocol";
import { LongpipeInference } from "./longpipe/model/longpipe_inference";

/** After the download, building the model and the first cut take at most this long. */
export const FIRST_CUT_MS = 20_000;

/** Why the job ends, in the words of the protocol. */
export class Trouble extends Error {
  constructor(
    readonly why: BakeFailure,
    detail = "",
  ) {
    super(detail === "" ? why : `${why}: ${detail}`);
  }
}

export type Size = { w: number; h: number };
export type OpenCutter = {
  /**
   * The cutout of `frame`, which stands upright, as a grey picture of `size` (white: the person). The network's sides
   * follow the picture's: a tall one is cut by the turned network. The canvas is the cutter's own: read it before the
   * next cut. The flicker control takes the cuts for frames that follow one another, until `reset`.
   */
  cut: (frame: VideoFrame | ImageBitmap, size: Size) => Promise<OffscreenCanvas>;
  /** Waits until the graphics chip has done what it was given. */
  settled: () => Promise<void>;
  /** The next frame follows no other one: a new part, or the camera jumped. */
  reset: () => void;
  /** Gives the graphics device back. */
  close: () => void;
};

/** The model on its device, as `cutter.test.ts` replaces it. */
export type Net = {
  render: (frame: VideoFrame | ImageBitmap, size: Size) => Promise<OffscreenCanvas>;
  settled: () => Promise<void>;
  reset: () => void;
  destroy: () => void;
  /** The device is gone, or it could not do what it was asked. */
  trouble: () => BakeFailure | undefined;
};
export type Build = (cutter: Cutter, file: ArrayBuffer, o: { half: boolean; tall: boolean }) => Promise<Net>;
/** What the browser gives, replaced in the test. */
export type From = { get: typeof fetch; gpu: Pick<GPU, "requestAdapter"> | undefined; build: Build };

const NAMES = { best: "longpipe-xl", fast: "longpipe-large" } as const;

/** The library on a device of its own. Without half precision the same file is widened as it is put on the chip. */
const build: Build = async (cutter, file, { half, tall }) => {
  const model = await LongpipeInference.create(NAMES[cutter], { bin: file }, { backend: "webgpu", dtype: half ? "f16" : "f32", temporal: true, tall });
  // The library made the device; it is asked for here because its loss must be heard.
  const { device } = model["be"] as { device: GPUDevice };
  let trouble: BakeFailure | undefined;
  void device.lost.then(() => (trouble ??= "gpu_lost"));
  device.addEventListener("uncapturederror", () => (trouble ??= "failed"));
  return {
    render: (frame, size) => model.render(frame, { kind: "alpha" }, true, size),
    settled: async () => {
      await device.queue.onSubmittedWorkDone();
    },
    reset: () => model.reset(),
    destroy: () => model.destroy(),
    trouble: () => trouble,
  };
};

const own = (): From => ({ get: (...a) => fetch(...a), gpu: navigator.gpu, build });

/** Lower-case hex SHA-256 of `bytes`. */
async function sha256Hex(bytes: Uint8Array<ArrayBuffer>): Promise<string> {
  const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", bytes));
  return Array.from(digest, (byte) => byte.toString(16).padStart(2, "0")).join("");
}

/** The tool's file, whole and checked. */
export async function download(tool: Tool, signal: AbortSignal, onBytes: (done: number) => void, get: typeof fetch): Promise<ArrayBuffer> {
  const bytes = new Uint8Array(tool.bytes);
  let at = 0;
  try {
    const answer = await get(tool.url, { credentials: "omit", signal });
    if (!answer.ok || answer.body === null) {
      throw new Trouble("weights", `answer ${String(answer.status)}`);
    }
    const reader = answer.body.getReader();
    for (let piece = await reader.read(); !piece.done; piece = await reader.read()) {
      if (at + piece.value.length > bytes.length) {
        void reader.cancel().catch(() => undefined);
        throw new Trouble("weights", "too long");
      }
      bytes.set(piece.value, at);
      at += piece.value.length;
      onBytes(at);
    }
  } catch (thrown) {
    throw signal.aborted ? new Trouble("cancelled") : thrown instanceof Trouble ? thrown : new Trouble("weights", "fetch");
  }
  if (at !== bytes.length || (await sha256Hex(bytes)) !== tool.sha256) {
    throw new Trouble("weights", "not the file");
  }
  return bytes.buffer;
}

/**
 * The cutter `cutter` with `tool`'s file. Nothing is fetched on a computer whose browser gives no graphics chip. The
 * model is built at the first cut, when the picture's shape is known. Throws a `Trouble` and holds nothing then.
 */
export async function openCutter(
  tool: Tool,
  cutter: Cutter,
  { signal, onBytes = () => undefined, from = own() }: { signal: AbortSignal; onBytes?: (done: number) => void; from?: From },
): Promise<OpenCutter> {
  const adapter = await from.gpu?.requestAdapter().catch(() => null);
  if (adapter === undefined || adapter === null) {
    throw new Trouble("no_gpu");
  }
  const half = adapter.features.has("shader-f16");
  const file = await download(tool, signal, onBytes, from.get);

  let net: Net | undefined;
  let tallNow = false;
  let closed = false;
  const letGo = (): void => {
    net?.destroy();
    net = undefined;
  };
  /** What the chip said while it worked, or that the job was stopped. */
  const check = (of: Net): void => {
    if (closed || signal.aborted) {
      throw new Trouble("cancelled");
    }
    const why = of.trouble();
    if (why !== undefined) {
      throw new Trouble(why);
    }
  };
  /** The model built and its first cut really done, in time. */
  const first = async (frame: VideoFrame | ImageBitmap, size: Size, tall: boolean): Promise<OffscreenCanvas> => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    let late = false;
    const work = async (): Promise<OffscreenCanvas> => {
      const made = await from.build(cutter, file, { half, tall }).catch((thrown: unknown) => {
        throw new Trouble("no_gpu", String(thrown));
      });
      if (late || closed) {
        made.destroy();
        throw new Trouble(late ? "too_slow" : "cancelled");
      }
      net = made;
      tallNow = tall;
      const canvas = await made.render(frame, size);
      await made.settled();
      check(made);
      return canvas;
    };
    try {
      return await Promise.race([
        onItsWay(work()),
        new Promise<never>((_, reject) => {
          timer = setTimeout(() => {
            late = true;
            reject(new Trouble("too_slow"));
          }, FIRST_CUT_MS);
        }),
      ]);
    } finally {
      clearTimeout(timer);
    }
  };
  return {
    cut: async (frame, size) => {
      const tall = size.h > size.w;
      if (closed || signal.aborted) {
        throw new Trouble("cancelled");
      }
      try {
        if (net === undefined || tall !== tallNow) {
          letGo();
          return await first(frame, size, tall);
        }
        const now = net;
        const canvas = await now.render(frame, size);
        check(now);
        return canvas;
      } catch (thrown) {
        // A lost device makes other calls fail first: its loss is the reason.
        const why = net?.trouble();
        letGo();
        throw thrown instanceof Trouble ? thrown : new Trouble(why ?? "failed", String(thrown));
      }
    },
    settled: async () => {
      if (net !== undefined) {
        await net.settled();
        check(net);
      }
    },
    reset: () => net?.reset(),
    close: () => {
      closed = true;
      letGo();
    },
  };
}

// V6.11 (P595; §6.1, A-18): a graphics device that is still on its way when its job ends. The browser cannot be told to
// stop making one, so whoever asked for it lets it go when it comes, and the worker is ended only after that: one that
// is never let go of makes later ones wait.

/** How long an ending waits for one that is still being made. Under the page's own patience (`CANCEL_WAIT_MS`). */
export const CHIP_WAIT_MS = 3_000;

const coming = new Set<Promise<unknown>>();

/** `making` holds a device from its start to its end, or lets go of it by itself. It is handed on as it is. */
export function onItsWay<T>(making: Promise<T>): Promise<T> {
  const here = (): void => void coming.delete(making);
  coming.add(making);
  making.then(here, here);
  return making;
}

/** `opening`, unless `within` gives up first: then it is closed as soon as it is there. */
export async function openWithin<T extends { close: () => void }>(within: (work: Promise<T>) => Promise<T>, opening: Promise<T>): Promise<T> {
  try {
    return await within(opening);
  } catch (thrown) {
    void onItsWay(opening.then((one) => one.close())).catch(() => undefined);
    throw thrown;
  }
}

/** Resolves when none is on its way any more, or after `CHIP_WAIT_MS`. */
export async function noneComing(): Promise<void> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  await Promise.race([
    Promise.allSettled([...coming]),
    new Promise<void>((resolve) => {
      timer = setTimeout(resolve, CHIP_WAIT_MS);
    }),
  ]);
  clearTimeout(timer);
}
