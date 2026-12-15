// V6.7 (P354b, CP 1 Q10, D-758): with `music` on, a play waits for the
// sound's reads of the render worker before it takes that worker
// (`previewPlay`): a change while playing, and Play pressed before a clip's
// first mix is ready, keep their music. Never longer than the bound; without
// the flag a play asks nothing of it. The Web Audio double is the swap test's.

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const flags = vi.hoisted(() => ({ music: true }));
const previewPlay = vi.hoisted(() => vi.fn(() => new Promise<never>(() => undefined)));

vi.mock("../config/features", async (actual) => {
  const real = await actual<typeof import("../config/features")>();
  return {
    ...real,
    get FEATURES() {
      return { ...real.FEATURES, finished_look: flags.music, music: flags.music };
    },
  };
});
vi.mock("../analytics/client", () => ({ track: () => undefined }));
vi.mock("../workers/pool", () => {
  class WorkerCallError extends Error {}
  return {
    WorkerCallError,
    whenFree: <T>(call: () => Promise<T>) => call(),
    whenReleased: <T>(call: () => Promise<T>) => call(),
    pool: {
      render: {
        attachPreview: () => Promise.resolve({}),
        previewPlay,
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
const reads = await import("../state/stereo-reads");

const canvas = { transferControlToOffscreen: () => ({}) } as unknown as HTMLCanvasElement;

/** Reads under way until the returned call ends them. */
function readsUnderWay(): () => void {
  let end: () => void = () => undefined;
  reads.readingStereo(new Promise<void>((resolve) => (end = resolve)));
  return end;
}

describe("play waits for the sound's reads of the render worker (P354b)", () => {
  beforeEach(async () => {
    flags.music = true;
    previewPlay.mockClear();
    sources.length = 0;
    gains.length = 0;
    FakeContext.clock = 100;
    await preview.attach(canvas, new Float32Array(48_000 * 10));
  });

  afterEach(async () => {
    vi.useRealTimers();
    await preview.detach();
  });

  it("the reads under way are answered before the play takes the worker", async () => {
    const end = readsUnderWay();
    const playing = preview.play();
    await Promise.resolve();
    await Promise.resolve();
    expect(previewPlay).not.toHaveBeenCalled();
    expect(previewStore.usePreviewStore.getState().status).not.toBe("playing");
    end();
    await playing;
    expect(previewPlay).toHaveBeenCalledTimes(1);
    expect(previewStore.usePreviewStore.getState().status).toBe("playing");
  });

  it("no reads under way: the play goes at once", async () => {
    await preview.play();
    expect(previewPlay).toHaveBeenCalledTimes(1);
  });

  it("reads that do not end: the play goes after the bound, never later", async () => {
    vi.useFakeTimers();
    readsUnderWay();
    const playing = preview.play();
    await vi.advanceTimersByTimeAsync(reads.STEREO_READS_WAIT_MS - 1);
    expect(previewPlay).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    await playing;
    expect(previewPlay).toHaveBeenCalledTimes(1);
    reads.readingStereo(Promise.resolve());
  });

  it("without the flag the play waits for nothing", async () => {
    flags.music = false;
    const end = readsUnderWay();
    await preview.play();
    expect(previewPlay).toHaveBeenCalledTimes(1);
    end();
  });
});
