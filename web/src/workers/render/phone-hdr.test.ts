import { afterEach, describe, expect, it, vi } from "vitest";

import {
  correctionOf,
  type HdrCurve,
  KNOWN_CODES,
  lookupTable,
  readAs,
  readingOf,
  type Rgb,
  rolledOff,
  storedValues,
  toLight,
  toNormal,
} from "./phone-hdr";

const grey = (x: number): Rgb => [x, x, x];
const of255 = (v: Rgb): number[] => v.map((x) => Math.round(x * 255));
/** A normal video's values as an HDR file holds them, normal white at 203 nits: the standards' own formulas, the other way round. */
function filmed(curve: HdrCurve, normal: Rgb): Rgb {
  const l = normal.map((x) => x ** 2.4) as [number, number, number];
  const wide = [
    [0.6274, 0.3293, 0.0433],
    [0.0691, 0.9195, 0.0114],
    [0.0164, 0.088, 0.8956],
  ].map((r) => (r[0] ?? 0) * l[0] + (r[1] ?? 0) * l[1] + (r[2] ?? 0) * l[2]);
  if (curve === "pq") {
    return wide.map((x) => {
      const p = ((x * 203) / 10_000) ** 0.1593017578125;
      return ((0.8359375 + 18.8515625 * p) / (1 + 18.6875 * p)) ** 78.84375;
    }) as [number, number, number];
  }
  const nits = wide.map((x) => x * 0.203);
  const bright = 0.2627 * (nits[0] ?? 0) + 0.678 * (nits[1] ?? 0) + 0.0593 * (nits[2] ?? 0);
  return nits.map((x) => {
    const scene = bright === 0 ? 0 : x * bright ** (-0.2 / 1.2);
    return scene <= 1 / 12 ? Math.sqrt(3 * scene) : 0.17883277 * Math.log(12 * scene - 0.28466892) + 0.55991073;
  }) as [number, number, number];
}
/** What Chrome hands over for a stored colour: Rec. 709 primaries, and the sRGB curve once. */
function handed(stored: Rgb): Rgb {
  const [r, g, b] = stored;
  return [1.6605 * r - 0.5876 * g - 0.0728 * b, -0.1246 * r + 1.1329 * g - 0.0083 * b, -0.0182 * r - 0.1006 * g + 1.1187 * b].map((x) => {
    const a = Math.abs(x);
    return Math.sign(x) * (a <= 0.0031308 ? 12.92 * a : 1.055 * a ** (1 / 2.4) - 0.055);
  }) as [number, number, number];
}

describe("an HDR colour made normal", () => {
  it.each(["hlg", "pq"] as const)("%s: black stays black, and what a normal video holds comes back", (curve) => {
    expect(of255(toNormal(curve, grey(0)))).toEqual([0, 0, 0]);
    for (const normal of [grey(0.25), grey(0.5), grey(0.75), [0.78, 0.55, 0.45], [0.45, 0.3, 0.24], [0.2, 0.35, 0.6]] as Rgb[]) {
      toNormal(curve, filmed(curve, normal)).forEach((x, i) => {
        expect(Math.abs(x - (normal[i] ?? 0)) * 255).toBeLessThan(1.5);
      });
    }
  });

  it("normal white is 203 nits: HLG's 75%, PQ's 58%", () => {
    toLight("hlg", grey(0.75)).forEach((x) => expect(x).toBeCloseTo(1, 1));
    toLight("pq", grey(0.5807)).forEach((x) => expect(x).toBeCloseTo(1, 1));
    expect(of255(toNormal("hlg", grey(0.75)))[0]).toBeGreaterThan(240);
    expect(of255(toNormal("pq", grey(0.5807)))[0]).toBeGreaterThan(240);
  });

  it("what is brighter than white still has steps, never falls back, and is full white at 1,000 nits", () => {
    const steps = [0.75, 0.8, 0.85, 0.9, 1].map((x) => toNormal("hlg", grey(x))[0]);
    steps.slice(1).forEach((x, i) => expect(x).toBeGreaterThan(steps[i] ?? 1));
    expect(steps.at(-1)).toBeCloseTo(1, 3);
    expect(rolledOff(0.8)).toBe(0.8);
    expect(rolledOff(0.801) - 0.8).toBeLessThan(0.0012);
    expect(rolledOff(50)).toBe(1);
    expect(toNormal("pq", grey(1))).toEqual(toNormal("pq", grey(0.7518)));
  });

  it("the roll-off keeps the hue: a bright colour's parts keep their proportion in light", () => {
    const stored = filmed("pq", [1.1, 0.9, 0.7]);
    const made = toNormal("pq", stored).map((x) => x ** 2.4);
    expect((made[1] ?? 0) / (made[0] ?? 1)).toBeCloseTo((0.9 / 1.1) ** 2.4, 1);
  });

  it("undoes what Chrome does to the stored values", () => {
    for (const stored of [grey(0), grey(0.58), [0.7, 0, 0], [0, 0.7, 0], [0, 0, 0.7], [0.55, 0.45, 0.4]] as Rgb[]) {
      storedValues(handed(stored)).forEach((x, i) => expect(x).toBeCloseTo(stored[i] ?? 0, 2));
    }
  });

  it("the table holds the arithmetic at its steps, red moving fastest", () => {
    const table = lookupTable("hlg");
    const side = Math.cbrt(table.length / 4);
    const [r, g, b] = [20, 30, 10];
    const at = 4 * (r + side * (g + side * b));
    expect([...table.slice(at, at + 4)]).toEqual([...of255(toNormal("hlg", [r / (side - 1), g / (side - 1), b / (side - 1)])), 255]);
  });
});

describe("how the device reads HDR", () => {
  const BT2020 = { red: 0.2627, blue: 0.0593 };
  const BT601 = { red: 0.299, blue: 0.114 };
  /** An 8-bit picture's rounding on top. */
  const rounded = (v: Rgb): Rgb => v.map((x) => Math.round(x * 255) / 255) as [number, number, number];

  it.each([
    [{ with: BT2020, dropsBits: false }],
    [{ with: BT2020, dropsBits: true }],
    [{ with: BT601, dropsBits: true }],
    [{ with: { red: 0.2126, blue: 0.0722 }, dropsBits: false }],
  ])("is found from the known picture: %j", (reading) => {
    expect(readingOf(KNOWN_CODES.map((codes) => rounded(readAs(reading, codes))))).toEqual(reading);
  });

  it("nothing read: the way the file says, and nothing is corrected", () => {
    const { turn, add } = correctionOf(readingOf([]));
    turn.forEach((r, i) => r.forEach((x, j) => expect(x).toBeCloseTo(i === j ? 1 : 0, 6)));
    expect(add).toEqual([0, 0, 0]);
  });

  it("the correction brings a wrongly read colour back", () => {
    const reading = { with: BT601, dropsBits: false };
    const { turn } = correctionOf(reading);
    for (const codes of KNOWN_CODES) {
      const wrong = readAs(reading, codes);
      const right = readAs({ with: BT2020, dropsBits: false }, codes);
      turn.forEach((r, i) => expect(r[0] * wrong[0] + r[1] * wrong[1] + r[2] * wrong[2]).toBeCloseTo(right[i] ?? 0, 5));
    }
  });
});

describe("a frame", () => {
  class Frame {
    readonly displayWidth = 8;
    readonly displayHeight = 8;
    readonly colorSpace: { transfer: string };
    constructor(transfer: string) {
      this.colorSpace = { transfer };
    }
  }
  const frame = (transfer: string) => new Frame(transfer) as unknown as VideoFrame;

  /** A page of its own with the browser's two calls stubbed; `broken`: the graphics card refuses what the conversion needs. */
  async function on(phone: boolean, mobile: boolean, broken = false) {
    vi.resetModules();
    vi.stubGlobal("__OFFCUT_FEATURES__", { phone });
    vi.stubGlobal("VideoFrame", Frame);
    const copied = vi.fn();
    const drawn = vi.fn();
    class Queue {
      copyExternalImageToTexture(...copy: unknown[]): void {
        copied(this, ...copy);
      }
      submit = drawn;
      writeTexture = vi.fn();
    }
    const pass = { setPipeline: vi.fn(), setBindGroup: vi.fn(), draw: vi.fn(), end: vi.fn() };
    const device = () => ({
      queue: new Queue(),
      createSampler: vi.fn(() => {
        if (broken) {
          throw new Error("refused");
        }
        return {};
      }),
      createTexture: () => ({ createView: () => ({}) }),
      createShaderModule: () => ({}),
      createRenderPipeline: () => ({ getBindGroupLayout: () => ({}) }),
      createBindGroup: () => ({}),
      importExternalTexture: () => ({}),
      createCommandEncoder: () => ({ beginRenderPass: () => pass, finish: () => ({}) }),
    });
    class Adapter {
      requestDevice(): Promise<unknown> {
        return Promise.resolve(device());
      }
    }
    const requestAdapter = vi.fn(() => Promise.resolve(new Adapter()));
    vi.stubGlobal("navigator", { userAgentData: { mobile, platform: mobile ? "Android" : "Windows" }, gpu: { requestAdapter } });
    class Context {
      configure = vi.fn();
      getCurrentTexture = () => ({ createView: () => ({}) });
    }
    vi.stubGlobal("GPUCanvasContext", Context);
    vi.stubGlobal(
      "OffscreenCanvas",
      class {
        constructor(
          readonly width: number,
          readonly height: number,
        ) {}
        getContext = () => new Context();
      },
    );
    vi.stubGlobal("GPUQueue", Queue);
    vi.stubGlobal("GPUAdapter", Adapter);
    const calls = (): unknown[] => [Reflect.get(Queue.prototype, "copyExternalImageToTexture"), Reflect.get(Adapter.prototype, "requestDevice")];
    const own = calls();
    const hdr = await import("./phone-hdr");
    const touched = calls().some((call, i) => call !== own[i]);
    /** The engine's one copy of a frame, into its texture. */
    const copy = (gpu: { queue: Queue }, f: unknown, width = 8): void => gpu.queue.copyExternalImageToTexture({ source: f }, { texture: { width, height: 8, createView: () => ({}) } }, [8, 8]);
    return { ...hdr, requestAdapter, touched, copied, drawn, copy, engine: () => new Adapter().requestDevice() as Promise<{ queue: Queue }> };
  }
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it.each([
    ["on a computer", true, false],
    ["with the flag off", false, true],
  ])("%s the browser's calls are left alone, and an HDR frame waits for nothing", async (_what, phone, mobile) => {
    const { touched, hdrWait, expectHdr, engine, copy, copied, drawn } = await on(phone, mobile);
    expect(touched).toBe(false);
    expectHdr("hvc1.2.4.L123.B0");
    expect(hdrWait(frame("hlg"))).toBeUndefined();
    copy(await engine(), frame("hlg"));
    expect([copied.mock.calls.length, drawn.mock.calls.length]).toEqual([1, 0]);
  });

  it("in normal colour on a phone is the browser's copy with the same arguments, and waits for nothing", async () => {
    const { hdrWait, expectHdr, engine, copy, copied, drawn } = await on(true, true);
    expectHdr("hvc1.1.6.L123.B0");
    const gpu = await engine();
    const f = frame("bt709");
    expect(hdrWait(f)).toBeUndefined();
    copy(gpu, f);
    expect(copied).toHaveBeenCalledWith(gpu.queue, { source: f }, { texture: expect.anything() as unknown }, [8, 8]);
    expect(drawn).not.toHaveBeenCalled();
  });

  it.each(["hlg", "pq"])("in %s on a phone waits until the engine is ready, and is then drawn in place of the copy", async (transfer) => {
    const { hdrWait, expectHdr, engine, copy, copied, drawn } = await on(true, true);
    expectHdr("hvc1.2.4.L123.B0");
    // The first frame may come before the engine has its device.
    const wait = hdrWait(frame(transfer));
    expect(wait).toBeInstanceOf(Promise);
    expect(hdrWait(frame("hlg"))).toBe(wait);
    const gpu = await engine();
    await wait;
    expect(hdrWait(frame(transfer))).toBeUndefined();
    copy(gpu, frame(transfer));
    expect([copied.mock.calls.length, drawn.mock.calls.length]).toEqual([0, 1]);
    // A picture that is no frame, a texture of another size and another device's queue are none of its business.
    copy(gpu, { width: 8, height: 8 });
    copy(gpu, frame(transfer), 4);
    expect([copied.mock.calls.length, drawn.mock.calls.length]).toEqual([2, 1]);
  });

  it("the engine's next device is made ready anew", async () => {
    const { hdrWait, expectHdr, engine, copy, copied, drawn } = await on(true, true);
    expectHdr("hvc1.2.4.L123.B0");
    await engine();
    await hdrWait(frame("pq"));
    const next = await engine();
    await hdrWait(frame("pq"));
    copy(next, frame("pq"));
    expect([copied.mock.calls.length, drawn.mock.calls.length]).toEqual([0, 1]);
  });

  it("where nothing can be made, the browser copies it as ever and nobody waits again", async () => {
    const { hdrWait, engine, copy, copied, drawn } = await on(true, true, true);
    const gpu = await engine();
    await hdrWait(frame("pq"));
    expect(hdrWait(frame("pq"))).toBeUndefined();
    copy(gpu, frame("pq"));
    expect([copied.mock.calls.length, drawn.mock.calls.length]).toEqual([1, 0]);
  });

  it("no engine in three seconds: the wait ends", async () => {
    vi.useFakeTimers();
    const { hdrWait } = await on(true, true);
    const wait = hdrWait(frame("hlg"));
    await vi.advanceTimersByTimeAsync(3_000);
    await wait;
    expect(hdrWait(frame("hlg"))).toBeUndefined();
  });

  it("where there is no engine, one device stands in, and the small picture is drawn in normal colour", async () => {
    const { standInEngine, expectHdr, hdrWait, normalPicture, requestAdapter, drawn } = await on(true, true);
    const f = frame("hlg");
    expect(normalPicture(f)).toBe(f);
    standInEngine("hvc1.2.4.L123.B0");
    expectHdr("hvc1.2.4.L123.B0");
    await hdrWait(f);
    expect(normalPicture(f)).toMatchObject({ width: 8, height: 8 });
    expect(drawn).toHaveBeenCalledTimes(1);
    const normal = frame("bt709");
    expect(normalPicture(normal)).toBe(normal);
    standInEngine("hvc1.2.4.L123.B0");
    expect(requestAdapter).toHaveBeenCalledTimes(1);
  });

  it.each([
    ["on a computer", true, false, "hvc1.2.4.L123.B0"],
    ["with the flag off", false, true, "hvc1.2.4.L123.B0"],
    ["for an 8-bit file", true, true, "avc1.640028"],
  ])("%s no device stands in", async (_what, phone, mobile, codec) => {
    const { standInEngine, normalPicture, requestAdapter } = await on(phone, mobile);
    standInEngine(codec);
    const f = frame("hlg");
    expect(normalPicture(f)).toBe(f);
    expect(requestAdapter).not.toHaveBeenCalled();
  });
});
