// V6.11 (P569; D-1181, D-1182): the cutout tool's file is used only when it is the manifest's, the first cut has
// 20 seconds, there is no way around a missing graphics chip, and whatever goes wrong is one of the plan's reasons
// with nothing held after it. The network, the chip and the model are fakes; the real model runs in a browser only.

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { BakeFailure, Tool } from "./bake-protocol";
import { type Build, CHIP_WAIT_MS, FIRST_CUT_MS, type From, type Net, openCutter, openWithin, Trouble } from "./cutter";
import { FIGURE, figureBox } from "./fake-cutter";

const FILE = new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8]);
const SHA = "66840dda154e8a113c31dd0ad32f7f3a366a80e8136979d8f5a101d3d29d6f72";
const TOOL: Tool = { url: "/models/cutout-v1/x.bin", bytes: 8, sha256: SHA };
const WIDE = { w: 1920, h: 1080 };
const TALL = { w: 1080, h: 1920 };
const FRAME = {} as unknown as ImageBitmap;
const CANVAS = {} as unknown as OffscreenCanvas;

/** An answer whose body comes in pieces of three bytes. */
const answer = (bytes: Uint8Array, status = 200): Response =>
  new Response(
    new ReadableStream({
      start(c) {
        for (let i = 0; i < bytes.length; i += 3) c.enqueue(bytes.slice(i, i + 3));
        c.close();
      },
    }),
    { status },
  );

type Fake = Net & { destroyed: number; why: BakeFailure | undefined };
const net = (o: Partial<Net> = {}): Fake => {
  const self: Fake = {
    render: () => Promise.resolve(CANVAS),
    settled: () => Promise.resolve(),
    reset: vi.fn(),
    destroy: () => {
      self.destroyed += 1;
    },
    trouble: () => self.why,
    destroyed: 0,
    why: undefined,
    ...o,
  };
  return self;
};

function from(o: { nets?: Fake[]; get?: typeof fetch; adapter?: { half: boolean } | null; build?: Build } = {}) {
  const nets = [...(o.nets ?? [net()])];
  const build = vi.fn<Build>(o.build ?? (() => Promise.resolve(nets.shift() ?? net())));
  const get = vi.fn<typeof fetch>(o.get ?? (() => Promise.resolve(answer(FILE))));
  const adapter = o.adapter === null ? null : { features: new Set(o.adapter?.half === false ? [] : ["shader-f16"]) };
  const all: From = { get, gpu: { requestAdapter: () => Promise.resolve(adapter as unknown as GPUAdapter | null) }, build };
  return { from: all, build, get };
}
const open = (f: From, signal = new AbortController().signal, onBytes?: (n: number) => void) =>
  openCutter(TOOL, "best", { signal, from: f, ...(onBytes === undefined ? {} : { onBytes }) });
const whyOf = async (work: Promise<unknown>): Promise<BakeFailure | "no trouble"> => {
  try {
    await work;
    return "no trouble";
  } catch (thrown) {
    expect(thrown).toBeInstanceOf(Trouble);
    return (thrown as Trouble).why;
  }
};

describe("the tool's file (D-1181, INV-20)", () => {
  it("comes in pieces, is counted, and is handed to the model whole", async () => {
    const f = from();
    const done: number[] = [];
    const cutter = await open(f.from, undefined, (n) => done.push(n));
    expect(done).toEqual([3, 6, 8]);
    expect(f.get).toHaveBeenCalledTimes(1);
    expect(f.get.mock.calls[0]?.[0]).toBe(TOOL.url);
    // Nothing is built before the picture's shape is known.
    expect(f.build).not.toHaveBeenCalled();
    expect(await cutter.cut(FRAME, WIDE)).toBe(CANVAS);
    const [name, file, how] = f.build.mock.calls[0] ?? [];
    expect([name, new Uint8Array(file ?? new ArrayBuffer(0)), how]).toEqual(["best", FILE, { half: true, tall: false }]);
  });

  const changed = FILE.map((b, i) => (i === 5 ? b + 1 : b));
  it.each<[string, typeof fetch]>([
    ["one byte changed", () => Promise.resolve(answer(changed))],
    ["cut short", () => Promise.resolve(answer(FILE.slice(0, 7)))],
    ["too long", () => Promise.resolve(answer(new Uint8Array([...FILE, 9])))],
    ["not found", () => Promise.resolve(answer(FILE, 404))],
    ["no connection", () => Promise.reject(new TypeError("Failed to fetch"))],
  ])("%s: `weights`, and no model is built", async (_, get) => {
    const f = from({ get });
    expect(await whyOf(open(f.from))).toBe("weights");
    expect(f.build).not.toHaveBeenCalled();
  });

  it("stopped while it comes in: `cancelled`", async () => {
    const stop = new AbortController();
    const f = from({
      get: (_, init) =>
        new Promise((_resolve, reject) => {
          init?.signal?.addEventListener("abort", () => reject(new DOMException("stopped", "AbortError")));
          stop.abort();
        }),
    });
    expect(await whyOf(open(f.from, stop.signal))).toBe("cancelled");
  });
});

describe("the graphics chip (D-1180: no other way)", () => {
  it("none, or a browser without WebGPU: `no_gpu`, and nothing is fetched", async () => {
    const none = from({ adapter: null });
    expect(await whyOf(open(none.from))).toBe("no_gpu");
    expect(await whyOf(open({ ...none.from, gpu: undefined }))).toBe("no_gpu");
    expect(none.get).not.toHaveBeenCalled();
  });

  it("no device is given: `no_gpu`", async () => {
    const f = from({ build: () => Promise.reject(new Error("no device")) });
    const cutter = await open(f.from);
    expect(await whyOf(cutter.cut(FRAME, WIDE))).toBe("no_gpu");
  });

  it("without half precision the same file is widened", async () => {
    const f = from({ adapter: { half: false } });
    await (await open(f.from)).cut(FRAME, WIDE);
    expect(f.build.mock.calls[0]?.[2]).toEqual({ half: false, tall: false });
  });

  it("a tall picture turns the network; the model before it is given back", async () => {
    const [one, two] = [net(), net()];
    const f = from({ nets: [one, two] });
    const cutter = await open(f.from);
    await cutter.cut(FRAME, WIDE);
    await cutter.cut(FRAME, WIDE);
    await cutter.cut(FRAME, TALL);
    expect(f.build.mock.calls.map((c) => c[2].tall)).toEqual([false, true]);
    expect([one.destroyed, two.destroyed]).toEqual([1, 0]);
    cutter.close();
    expect(two.destroyed).toBe(1);
  });

  it.each<[string, Partial<Net>, BakeFailure | undefined, BakeFailure]>([
    ["the device is lost", {}, "gpu_lost", "gpu_lost"],
    ["the chip could not do it", {}, "failed", "failed"],
    ["the call itself throws after the loss", { render: () => Promise.reject(new Error("lost")) }, "gpu_lost", "gpu_lost"],
    ["the call throws", { render: () => Promise.reject(new Error("x")) }, undefined, "failed"],
  ])("%s at a later cut: the reason, and the device is given back", async (_, later, why, expected) => {
    const one = net();
    const cutter = await open(from({ nets: [one] }).from);
    await cutter.cut(FRAME, WIDE);
    Object.assign(one, later);
    one.why = why;
    expect(await whyOf(cutter.cut(FRAME, WIDE))).toBe(expected);
    expect(one.destroyed).toBe(1);
  });

  it("a loss that shows while the chip is waited for", async () => {
    const one = net();
    const cutter = await open(from({ nets: [one] }).from);
    await cutter.cut(FRAME, WIDE);
    one.why = "gpu_lost";
    expect(await whyOf(cutter.settled())).toBe("gpu_lost");
  });
});

describe("the first cut's 20 seconds (D-1182)", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it.each<[string, Partial<Net>]>([
    ["the picture never comes", { render: () => new Promise<OffscreenCanvas>(() => undefined) }],
    ["the chip never ends", { settled: () => new Promise<void>(() => undefined) }],
  ])("%s: `too_slow` at 20 s, not before, and the device is given back", async (_, never) => {
    const one = net(never);
    const cutter = await open(from({ nets: [one] }).from);
    let why: string | undefined;
    void whyOf(cutter.cut(FRAME, WIDE)).then((w) => (why = w));
    await vi.advanceTimersByTimeAsync(FIRST_CUT_MS - 1);
    expect(why).toBeUndefined();
    await vi.advanceTimersByTimeAsync(1);
    expect(why).toBe("too_slow");
    expect(one.destroyed).toBe(1);
  });

  it("a model that is ready too late is given back at once", async () => {
    const one = net();
    let ready: (n: Net) => void = () => undefined;
    const cutter = await open(from({ build: () => new Promise((resolve) => (ready = resolve)) }).from);
    const cut = whyOf(cutter.cut(FRAME, WIDE));
    await vi.advanceTimersByTimeAsync(FIRST_CUT_MS);
    expect(await cut).toBe("too_slow");
    ready(one);
    await vi.advanceTimersByTimeAsync(0);
    expect(one.destroyed).toBe(1);
  });

  it("the job is over while the model is built: the ending waits, and the device is back before it (P595)", async () => {
    const one = net();
    let ready: (n: Net) => void = () => undefined;
    // A worker of its own: the tests before this one left models that are never ready.
    vi.resetModules();
    const { openCutter: openOne } = await import("./cutter");
    const { noneComing } = await import("./cutter");
    const { from: f } = from({ build: () => new Promise((resolve) => (ready = resolve)) });
    const cutter = await openOne(TOOL, "best", { signal: new AbortController().signal, from: f });
    const cut = cutter.cut(FRAME, WIDE).then(String, (thrown: Trouble) => thrown.why);
    await vi.advanceTimersByTimeAsync(0);
    cutter.close();
    let isOver = false;
    void noneComing().then(() => (isOver = true));
    await vi.advanceTimersByTimeAsync(1_000);
    expect([isOver, one.destroyed]).toEqual([false, 0]);
    ready(one);
    await vi.advanceTimersByTimeAsync(1);
    expect([isOver, one.destroyed, await cut]).toEqual([true, 1, "cancelled"]);
  });

  it("the limit is the first cut's alone, and no timer stays", async () => {
    const one = net();
    const cutter = await open(from({ nets: [one] }).from);
    await cutter.cut(FRAME, WIDE);
    expect(vi.getTimerCount()).toBe(0);
    await cutter.cut(FRAME, WIDE);
    expect(vi.getTimerCount()).toBe(0);
  });
});

describe("stopping", () => {
  it("after `close`, and after the job was stopped, a cut is `cancelled` and the device is back", async () => {
    const stop = new AbortController();
    const [one, two] = [net(), net()];
    const f = from({ nets: [one, two] });
    const closed = await open(f.from);
    await closed.cut(FRAME, WIDE);
    closed.reset();
    expect(one.reset).toHaveBeenCalledTimes(1);
    closed.close();
    expect(one.destroyed).toBe(1);
    expect(await whyOf(closed.cut(FRAME, WIDE))).toBe("cancelled");
    const stopped = await open(f.from, stop.signal);
    await stopped.cut(FRAME, WIDE);
    stop.abort();
    expect(await whyOf(stopped.cut(FRAME, WIDE))).toBe("cancelled");
    stopped.close();
    expect(two.destroyed).toBe(1);
  });
});

describe("the stand-in finds the drawn figure", () => {
  it("its box in shares of the picture; the middle without one", () => {
    const [w, h] = [10, 20];
    const picture = new Uint8ClampedArray(w * h * 4).fill(120);
    expect(figureBox(picture, w, h)).toEqual({ x0: 0.3, y0: 0.2, x1: 0.7, y1: 1 });
    for (let y = 5; y < 20; y += 1) for (let x = 2; x < 6; x += 1) picture.set([FIGURE.r - 9, FIGURE.g + 12, FIGURE.b - 20, 255], (y * w + x) * 4);
    expect(figureBox(picture, w, h)).toEqual({ x0: 0.2, y0: 0.25, x1: 0.6, y1: 1 });
  });
});

/** A promise and its ends. */
function gate<T>() {
  let end: (value: T) => void = () => undefined;
  const wait = new Promise<T>((resolve) => {
    end = resolve;
  });
  return { wait, end: (value: T) => end(value) };
}

describe("a device on its way", () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => void vi.useRealTimers());

  it("an ending waits for it, and not longer than it may", async () => {
    // A module of its own: the tests above left models that are never ready.
    vi.resetModules();
    const { noneComing, onItsWay } = await import("./cutter");
    const one = gate<string>();
    void onItsWay(one.wait);
    let over = false;
    void noneComing().then(() => (over = true));
    await vi.advanceTimersByTimeAsync(100);
    expect(over).toBe(false);
    one.end("here");
    await vi.advanceTimersByTimeAsync(0);
    expect([over, vi.getTimerCount()]).toEqual([true, 0]);

    void onItsWay(new Promise(() => undefined));
    over = false;
    void noneComing().then(() => (over = true));
    await vi.advanceTimersByTimeAsync(CHIP_WAIT_MS - 1);
    expect(over).toBe(false);
    await vi.advanceTimersByTimeAsync(1);
    expect(over).toBe(true);
  });

  it("given up on: it is closed when it comes, once; one that never could be made is no fault", async () => {
    const close = vi.fn();
    const one = gate<{ close: () => void }>();
    const stopped = () => Promise.reject(new Error("cancelled"));
    await expect(openWithin(stopped, one.wait)).rejects.toThrow("cancelled");
    expect(close).not.toHaveBeenCalled();
    one.end({ close });
    await vi.advanceTimersByTimeAsync(0);
    expect(close).toHaveBeenCalledTimes(1);
    await expect(openWithin(stopped, Promise.reject(new Error("no chip")))).rejects.toThrow("cancelled");
  });

  it("in time it is handed on, open", async () => {
    const close = vi.fn();
    const one = { close };
    expect(await openWithin((work) => work, Promise.resolve(one))).toBe(one);
    expect(close).not.toHaveBeenCalled();
  });
});
