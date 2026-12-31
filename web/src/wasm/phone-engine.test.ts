import { afterEach, describe, expect, it, vi } from "vitest";

import { boundMemories, engineMaxMb, forThisDevice, largestPiece, narrowBrowser, onPhone, PHONE_ENGINE_MAX_MB, PHONE_SOUND_MAX_MB, withMemoryMax } from "./phone-engine";

const HEAD = [0, 97, 115, 109, 1, 0, 0, 0];
const EXPORT_M = [7, 5, 1, 1, 109, 2, 0];
/** An engine file in small: one exported memory of 1 page, with a maximum of `max` pages or none. */
const engine = (max?: number): Uint8Array<ArrayBuffer> =>
  new Uint8Array([...HEAD, ...(max === undefined ? [5, 3, 1, 0, 1] : [5, 4, 1, 1, 1, max]), ...EXPORT_M]);
const memoryOf = (file: Uint8Array<ArrayBuffer>): WebAssembly.Memory =>
  new WebAssembly.Instance(new WebAssembly.Module(file)).exports.m as WebAssembly.Memory;

const phoneHints = { userAgentData: { mobile: true, platform: "Android" } };
/** A 32-bit browser: it refuses the wide length, and makes every other buffer. */
function narrow(): void {
  const Real = ArrayBuffer;
  vi.stubGlobal(
    "ArrayBuffer",
    class extends Real {
      constructor(length: number, options?: { maxByteLength?: number }) {
        if ((options?.maxByteLength ?? 0) > 2 ** 31) {
          throw new RangeError("Invalid array buffer max length");
        }
        super(length);
      }
    },
  );
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("the engines on a phone (D-1085)", () => {
  it("names a maximum in a file that has none, and the engine still grows up to it and no further", () => {
    const memory = memoryOf(withMemoryMax(engine(), 1));
    expect(memory.buffer.byteLength).toBe(65_536);
    expect(memory.grow(15)).toBe(1);
    expect(() => memory.grow(1)).toThrow(RangeError);
  });

  it("leaves a file alone that names its own maximum, or has no memory", () => {
    const own = engine(3);
    expect(withMemoryMax(own, 1)).toBe(own);
    const none = new Uint8Array(HEAD);
    expect(withMemoryMax(none, 1)).toBe(none);
  });

  it("writes a maximum that takes more than one byte", () => {
    const memory = memoryOf(withMemoryMax(engine(), PHONE_ENGINE_MAX_MB));
    expect(memory.grow(PHONE_ENGINE_MAX_MB * 16 - 1)).toBe(1);
    expect(() => memory.grow(1)).toThrow(RangeError);
  });

  it("is on a phone only with the flag on and an Android phone's hints", () => {
    expect(onPhone(true)).toBe(false);
    vi.stubGlobal("navigator", { userAgentData: { mobile: false, platform: "Windows" } });
    expect(onPhone(true)).toBe(false);
    vi.stubGlobal("navigator", phoneHints);
    expect(onPhone(true)).toBe(true);
    expect(onPhone(false)).toBe(false);
  });

  it("hands back the very same answer on a computer and on a 64-bit phone", () => {
    const answer = Promise.resolve(new Response(engine()));
    expect(forThisDevice(answer, false)).toBe(answer);
    expect(narrowBrowser()).toBe(false);
    expect(forThisDevice(answer, true)).toBe(answer);
  });

  it("gives a 32-bit phone the file with the maximum, as an engine file", async () => {
    narrow();
    expect(narrowBrowser()).toBe(true);
    const got = await forThisDevice(Promise.resolve(new Response(engine())), true);
    expect(got.headers.get("Content-Type")).toBe("application/wasm");
    const memory = memoryOf(new Uint8Array(await got.arrayBuffer()));
    expect(() => memory.grow(PHONE_ENGINE_MAX_MB * 16)).toThrow(RangeError);
  });

  it("gives the sound worker more than the others", async () => {
    expect(engineMaxMb("/assets/audio.worker-DLFLzWMN.js")).toBe(PHONE_SOUND_MAX_MB);
    expect(engineMaxMb("/assets/media.worker-BBHrse1A.js")).toBe(PHONE_ENGINE_MAX_MB);
    expect(engineMaxMb("/app")).toBe(PHONE_ENGINE_MAX_MB);
    narrow();
    vi.stubGlobal("location", { pathname: "/assets/audio.worker-DLFLzWMN.js" });
    const got = await forThisDevice(Promise.resolve(new Response(engine())), true);
    expect([...new Uint8Array(await got.arrayBuffer())]).toEqual([...withMemoryMax(engine(), PHONE_SOUND_MAX_MB)]);
  });

  it("asks for the largest piece that is free, never less than the others' maximum", () => {
    const Real = ArrayBuffer;
    let free = 280;
    vi.stubGlobal(
      "ArrayBuffer",
      class {
        constructor(length: number) {
          if (length > free * 2 ** 20) {
            throw new RangeError("Array buffer allocation failed");
          }
          return new Real(8);
        }
      },
    );
    expect(largestPiece(384)).toBe(280);
    free = 1000;
    expect(largestPiece(384)).toBe(384);
    free = 10;
    expect(largestPiece(384)).toBe(PHONE_ENGINE_MAX_MB);
  });

  it("does so however the file is cut into parts", async () => {
    narrow();
    const whole = engine();
    for (const size of [1, 7, 11, 13, whole.length]) {
      const parts = new ReadableStream<Uint8Array<ArrayBuffer>>({
        start(out) {
          for (let at = 0; at < whole.length; at += size) {
            out.enqueue(whole.slice(at, at + size));
          }
          out.close();
        },
      });
      const got = await forThisDevice(Promise.resolve(new Response(parts)), true);
      expect([...new Uint8Array(await got.arrayBuffer())], `parts of ${size}`).toEqual([...withMemoryMax(whole, PHONE_ENGINE_MAX_MB)]);
    }
  });

  it("bounds a memory made by script on a 32-bit phone, and only there", () => {
    const Real = WebAssembly.Memory;
    const load = WebAssembly.instantiateStreaming;
    try {
      boundMemories(false);
      boundMemories(true);
      expect(WebAssembly.Memory).toBe(Real);
      narrow();
      boundMemories(true);
      const memory = new WebAssembly.Memory({ initial: 1, maximum: 65_536, shared: true });
      expect(memory).toBeInstanceOf(Real);
      expect(memory.grow(PHONE_ENGINE_MAX_MB * 16 - 1)).toBe(1);
      expect(() => memory.grow(1)).toThrow(RangeError);
    } finally {
      WebAssembly.Memory = Real;
      Object.assign(WebAssembly, { instantiateStreaming: load });
    }
  });

  it("hands a file that the runtime loads to a 32-bit phone's browser without its address, so that no translation is kept", async () => {
    const Real = WebAssembly.Memory;
    const load = WebAssembly.instantiateStreaming;
    const seen: Response[] = [];
    const own = async (answer: Response | PromiseLike<Response>): Promise<string> => {
      seen.push(await answer);
      return "made";
    };
    try {
      Object.assign(WebAssembly, { instantiateStreaming: own });
      const file = new Response(engine());
      Object.defineProperty(file, "url", { value: "https://a.test/ort.wasm" });
      boundMemories(true);
      await WebAssembly.instantiateStreaming(Promise.resolve(file));
      expect(seen[0]).toBe(file);
      narrow();
      boundMemories(true);
      expect(await WebAssembly.instantiateStreaming(Promise.resolve(file))).toBe("made");
      expect(seen[1]?.url).toBe("");
      expect(seen[1]?.headers.get("Content-Type")).toBe("application/wasm");
      expect(new Uint8Array((await seen[1]?.arrayBuffer()) ?? [])).toEqual(engine());
      const failed = new Response("no", { status: 503 });
      await WebAssembly.instantiateStreaming(failed);
      expect(seen[2]).toBe(failed);
    } finally {
      WebAssembly.Memory = Real;
      Object.assign(WebAssembly, { instantiateStreaming: load });
    }
  });

  it("passes a failed download on as it came", async () => {
    narrow();
    const failed = new Response("no", { status: 503 });
    expect(await forThisDevice(Promise.resolve(failed), true)).toBe(failed);
  });
});
