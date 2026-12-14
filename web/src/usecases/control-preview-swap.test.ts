// V6.7 (v6.7implementation D-758, P343): control-preview's `swapBufferLive` on
// a Web Audio double: while playing, the old node fades out and the new buffer
// fades in over 25 ms from the same place, the position kept; paused, the
// next play takes the new buffer.

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../analytics/client", () => ({ track: () => undefined }));
vi.mock("../workers/pool", () => {
  class WorkerCallError extends Error {}
  const never = new Promise<never>(() => undefined);
  return {
    WorkerCallError,
    whenFree: <T>(call: () => Promise<T>) => call(),
    whenReleased: <T>(call: () => Promise<T>) => call(),
    pool: {
      render: {
        attachPreview: () => Promise.resolve({}),
        previewPlay: () => never,
        previewPause: () => Promise.resolve({}),
        previewSeek: () => Promise.resolve({}),
        notify: () => undefined,
        onCrash: () => undefined,
      },
    },
  };
});

/** A parameter's automation, as it was asked for. */
class FakeParam {
  events: [string, number, number][] = [];
  value = 1;
  setValueAtTime(v: number, t: number): void {
    this.events.push(["set", v, t]);
  }
  linearRampToValueAtTime(v: number, t: number): void {
    this.events.push(["ramp", v, t]);
  }
}

class FakeNode {
  readonly name: string;
  outputs: FakeNode[] = [];
  constructor(name: string) {
    this.name = name;
  }
  connect(to: FakeNode): FakeNode {
    this.outputs.push(to);
    return to;
  }
  disconnect(): void {
    this.outputs = [];
  }
}

class FakeGain extends FakeNode {
  gain = new FakeParam();
}

class FakeSource extends FakeNode {
  buffer: FakeBuffer | null = null;
  started: [number, number] | undefined;
  stopped: number | undefined;
  start(when: number, offset: number): void {
    this.started = [when, offset];
  }
  stop(when = 0): void {
    this.stopped = when;
  }
}

class FakeBuffer {
  readonly numberOfChannels: number;
  readonly length: number;
  readonly sampleRate: number;
  private readonly planes: Float32Array[];
  constructor(o: { numberOfChannels: number; length: number; sampleRate: number }) {
    this.numberOfChannels = o.numberOfChannels;
    this.length = o.length;
    this.sampleRate = o.sampleRate;
    this.planes = Array.from({ length: o.numberOfChannels }, () => new Float32Array(o.length));
  }
  getChannelData(c: number): Float32Array {
    const plane = this.planes[c];
    if (plane === undefined) {
      throw new Error("no such channel");
    }
    return plane;
  }
}

const sources: FakeSource[] = [];
const gains: FakeGain[] = [];

class FakeContext {
  static clock = 0;
  state = "running";
  destination = new FakeNode("destination");
  get currentTime(): number {
    return FakeContext.clock;
  }
  resume(): Promise<void> {
    return Promise.resolve();
  }
  suspend(): Promise<void> {
    return Promise.resolve();
  }
  createBufferSource(): FakeSource {
    const s = new FakeSource(`source ${String(sources.length)}`);
    sources.push(s);
    return s;
  }
  createGain(): FakeGain {
    const g = new FakeGain(`gain ${String(gains.length)}`);
    gains.push(g);
    return g;
  }
}

vi.stubGlobal("AudioContext", FakeContext);
vi.stubGlobal("AudioBuffer", FakeBuffer);

const preview = await import("./control-preview");
const previewStore = await import("../state/preview-store");

const canvas = { transferControlToOffscreen: () => ({}) } as unknown as HTMLCanvasElement;
const stereo = (): AudioBuffer =>
  new FakeBuffer({ numberOfChannels: 2, length: 48_000 * 10, sampleRate: 48_000 }) as unknown as AudioBuffer;

/** The sounding node's place in the program, in ms, from the double's clock (`positionMs`). */
function soundingAt(node: FakeSource, startedAtClock: number): number {
  const [, offset] = node.started ?? [0, 0];
  return (FakeContext.clock - startedAtClock) * 1000 + offset * 1000;
}

describe("swapBufferLive (D-758)", () => {
  beforeEach(async () => {
    sources.length = 0;
    gains.length = 0;
    FakeContext.clock = 100;
    await preview.attach(canvas, new Float32Array(48_000 * 10));
  });

  afterEach(async () => {
    await preview.detach();
  });

  it("while playing: the old node fades out and stops after 25 ms; the new one starts at the same place under a 25 ms ramp", async () => {
    await preview.play();
    expect(previewStore.usePreviewStore.getState().status).toBe("playing");
    const old = sources[0];
    expect(old?.started).toEqual([0, 0]);
    FakeContext.clock = 103.25; // 3.25 s into the clip
    const before = old === undefined ? Number.NaN : soundingAt(old, 100);
    const next = stereo();
    preview.swapBufferLive(next);

    const fresh = sources[1];
    expect(fresh?.buffer).toBe(next);
    expect(fresh?.started?.[0]).toBe(103.25);
    // The position kept within 10 ms (here exactly): the new node starts where the old one was.
    expect(Math.abs((fresh?.started?.[1] ?? Number.NaN) * 1000 - before)).toBeLessThanOrEqual(10);
    expect(before).toBeCloseTo(3250, 6);
    expect(old?.stopped).toBeCloseTo(103.275, 9);

    const [fadeOut, fadeIn] = gains;
    expect(fadeOut?.gain.events).toEqual([
      ["set", 1, 103.25],
      ["ramp", 0, 103.275],
    ]);
    expect(fadeIn?.gain.events).toEqual([
      ["set", 0, 103.25],
      ["ramp", 1, 103.275],
    ]);
    expect(old?.outputs).toEqual([fadeOut]);
    expect(fresh?.outputs).toEqual([fadeIn]);
    expect(fadeIn?.outputs.map((n) => n.name)).toEqual(["destination"]);

    // The clock goes on from the new node without a jump: a pause reads the same place.
    FakeContext.clock = 104.25;
    await preview.pause();
    expect(previewStore.usePreviewStore.getState().position).toBe(4250);
    expect(fresh?.stopped).toBe(0);
  });

  it("paused: nothing sounds; the next play takes the new buffer from where it was paused", async () => {
    await preview.play();
    FakeContext.clock = 102;
    await preview.pause();
    const count = sources.length;
    const next = stereo();
    preview.swapBufferLive(next);
    expect(sources.length).toBe(count);
    expect(gains.length).toBe(0);
    await preview.play();
    const played = sources[count];
    expect(played?.buffer).toBe(next);
    expect(played?.started).toEqual([0, 2]);
  });

  it("with nothing attached it does nothing", async () => {
    await preview.detach();
    preview.swapBufferLive(stereo());
    expect(sources.length).toBe(0);
  });
});
