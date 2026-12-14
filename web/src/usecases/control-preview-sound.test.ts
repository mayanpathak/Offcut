// V6.7 (v6.7implementation D-758, P343): attachStereo and swapStereo, with the
// preview's swap and the mix as doubles: the identity path never swaps; a mix
// swaps in a two-channel buffer; a fallback after a mix swaps the mono
// program back; an answer made stale is dropped.

import { beforeEach, describe, expect, it, vi } from "vitest";

import type { ClipId, Sound } from "../gen/domain";

const flags = vi.hoisted(() => ({ music: true }));
const swapBufferLive = vi.hoisted(() => vi.fn<(buffer: AudioBuffer) => void>());
type Answer = { left: Float32Array; right: Float32Array; effects: number; byTime: boolean } | { fallback: "download" } | undefined;
const soundProgramOn = vi.hoisted(() =>
  vi.fn<(clipId: ClipId, o: { stored: Sound | undefined; prog48: Float32Array; signal: AbortSignal }) => Promise<Answer>>(),
);

vi.mock("../config/features", async (actual) => {
  const real = await actual<typeof import("../config/features")>();
  return {
    ...real,
    get FEATURES() {
      return { ...real.FEATURES, finished_look: flags.music, music: flags.music };
    },
  };
});
vi.mock("./control-preview", () => ({ swapBufferLive }));
vi.mock("./sound-program", () => ({ soundProgramOn }));

class FakeBuffer {
  readonly numberOfChannels: number;
  readonly planes: Float32Array[];
  constructor(o: { numberOfChannels: number; length: number; sampleRate: number }) {
    this.numberOfChannels = o.numberOfChannels;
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
vi.stubGlobal("AudioBuffer", FakeBuffer);

const { attachStereo, swapStereo } = await import("./control-preview-sound");
const { useClipStore } = await import("../state/clip-store");
const { usePreviewStore } = await import("../state/preview-store");

const clipOf = (name: string): ClipId => ({ id: name } as unknown as { id: ClipId }).id;
const CLIP = clipOf("clip-a");
const SOUND: Sound = { effects: true, music: true, track: { kind: "library", id: "calm-acoustic" } };
const PROG = new Float32Array([0.1, 0.2, 0.3]);
const MIX = { left: new Float32Array([1, 2, 3]), right: new Float32Array([4, 5, 6]), effects: 2, byTime: false };

function open(sound: Sound | undefined, prog48: Float32Array = PROG): void {
  const { edit } = useClipStore.getState();
  useClipStore.setState({ clipId: CLIP, prog48, edit: { ...edit, ...(sound !== undefined && { sound }) } });
  usePreviewStore.setState({ status: "paused" });
}

const planesOf = (call: number): Float32Array[] => (swapBufferLive.mock.calls[call]?.[0] as unknown as FakeBuffer).planes;

describe("attachStereo and swapStereo (D-758)", () => {
  beforeEach(() => {
    flags.music = true;
    swapBufferLive.mockReset();
    soundProgramOn.mockReset();
    const { edit } = useClipStore.getState();
    const plain = { ...edit };
    delete plain.sound;
    useClipStore.setState({ edit: plain });
  });

  it("the identity path never calls swapBufferLive", async () => {
    open(undefined);
    soundProgramOn.mockResolvedValue(undefined);
    await attachStereo();
    expect(soundProgramOn).toHaveBeenCalledTimes(1);
    expect(soundProgramOn.mock.calls[0]?.[1].prog48).toBe(PROG);
    expect(swapBufferLive).not.toHaveBeenCalled();
  });

  it("a build without the flag asks nothing", async () => {
    flags.music = false;
    open(SOUND);
    await attachStereo();
    await swapStereo();
    expect(soundProgramOn).not.toHaveBeenCalled();
    expect(swapBufferLive).not.toHaveBeenCalled();
  });

  it("the mix swaps in as a two-channel buffer, after the preview opened on the voice", async () => {
    open(SOUND);
    soundProgramOn.mockResolvedValue(MIX);
    await attachStereo();
    expect(soundProgramOn.mock.calls[0]?.[1].stored).toEqual(SOUND);
    expect(swapBufferLive).toHaveBeenCalledTimes(1);
    expect(planesOf(0)).toEqual([MIX.left, MIX.right]);
  });

  it("a fallback after the mix swaps the mono program back; a fallback with no mix swaps nothing", async () => {
    open(SOUND);
    soundProgramOn.mockResolvedValueOnce(MIX).mockResolvedValueOnce({ fallback: "download" });
    await attachStereo();
    await swapStereo();
    expect(swapBufferLive).toHaveBeenCalledTimes(2);
    expect(planesOf(1)).toEqual([PROG]);
    soundProgramOn.mockResolvedValueOnce({ fallback: "download" });
    await attachStereo();
    expect(swapBufferLive).toHaveBeenCalledTimes(2);
  });

  it("an answer made stale by a later ask, a new program or a detached preview is dropped", async () => {
    open(SOUND);
    let first: (a: Answer) => void = () => undefined;
    soundProgramOn.mockImplementationOnce(
      () =>
        new Promise<Answer>((resolve) => {
          first = resolve;
        }),
    );
    soundProgramOn.mockResolvedValueOnce(MIX);
    const older = attachStereo();
    await swapStereo();
    first(MIX);
    await older;
    expect(swapBufferLive).toHaveBeenCalledTimes(1);
    expect(soundProgramOn.mock.calls[0]?.[1].signal.aborted).toBe(true);

    swapBufferLive.mockReset();
    soundProgramOn.mockImplementationOnce(() => {
      useClipStore.setState({ prog48: new Float32Array(3) });
      return Promise.resolve(MIX);
    });
    await swapStereo();
    soundProgramOn.mockImplementationOnce(() => {
      usePreviewStore.setState({ status: "detached" });
      return Promise.resolve(MIX);
    });
    await swapStereo();
    expect(swapBufferLive).not.toHaveBeenCalled();
  });
});
