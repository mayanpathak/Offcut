// V6.7 (v6.7implementation D-758, P343): attachStereo and swapStereo, with the
// preview's swap and the mix as doubles: the identity path never swaps; a mix
// swaps in a two-channel buffer; a fallback after a mix swaps the mono
// program back; an answer made stale is dropped.

import { beforeEach, describe, expect, it, vi } from "vitest";

import type { ClipId, Sound, SoundCue } from "../gen/domain";

const flags = vi.hoisted(() => ({ music: true }));
const swapBufferLive = vi.hoisted(() => vi.fn<(buffer: AudioBuffer) => void>());
type Answer =
  | { left: Float32Array; right: Float32Array; effects: number; byTime: boolean; trackId?: string; ownGone?: true; effectsGone?: true }
  | { fallback: "download" | "own_track" }
  | undefined;
const soundProgramOn = vi.hoisted(() =>
  vi.fn<
    (
      clipId: ClipId,
      o: { stored: Sound | undefined; prog48: Float32Array; signal: AbortSignal; onReads?: () => void; onCues?: (cues: readonly SoundCue[] | undefined) => void },
    ) => Promise<Answer>
  >(),
);
const sceneCues = vi.hoisted(() => vi.fn<() => Promise<readonly SoundCue[] | undefined>>());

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
vi.mock("./sound-program", () => ({ soundProgramOn, sceneCues }));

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
// QT5: the window's listeners, as the module adds them when it loads (this test runs without a window).
const windowListeners = new Map<string, () => void>();
vi.stubGlobal("addEventListener", (type: string, listener: () => void) => {
  windowListeners.set(type, listener);
});

const { attachStereo, swapStereo, swapStereoOnNewCues, swapStereoOnNewPlan } = await import("./control-preview-sound");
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

// V6.7 (P351, §12, B3-Q3): the swap's state, for the Music row: "getting" from
// the ask until its sound plays; "done" with the fallback that made the
// preview play the voice alone; a settled wait that resolves when it is done.
const controlPreviewSound = await import("./control-preview-sound");
const { onStereoState, stereoSettled, stereoState } = controlPreviewSound;

describe("the swap's state (P351, B3-Q3)", () => {
  beforeEach(() => {
    flags.music = true;
    swapBufferLive.mockReset();
    soundProgramOn.mockReset();
  });

  it("getting while the mix is made, done once it plays; the listeners hear both", async () => {
    open(SOUND);
    let answer: (value: Answer) => void = () => undefined;
    soundProgramOn.mockReturnValue(new Promise<Answer>((resolve) => (answer = resolve)));
    const heard: string[] = [];
    const stop = onStereoState(() => heard.push(stereoState()?.phase ?? "none"));
    const swap = swapStereo();
    expect(stereoState()).toEqual({ clipId: CLIP, phase: "getting" });
    let settled = false;
    const wait = stereoSettled().then(() => (settled = true));
    await Promise.resolve();
    expect(settled).toBe(false);
    answer(MIX);
    await swap;
    await wait;
    expect(stereoState()).toEqual({ clipId: CLIP, phase: "done" });
    expect(heard).toEqual(["getting", "done"]);
    stop();
  });

  it("a fallback is said with its reason; the identity path is done with none", async () => {
    open(SOUND);
    soundProgramOn.mockResolvedValueOnce({ fallback: "download" });
    await swapStereo();
    expect(stereoState()).toEqual({ clipId: CLIP, phase: "done", fallback: "download" });
    soundProgramOn.mockResolvedValueOnce(undefined);
    await swapStereo();
    expect(stereoState()).toEqual({ clipId: CLIP, phase: "done" });
    await stereoSettled();
  });

  it("your track gone (P353, D-753): the suggestion's mix plays and the state says your track is gone", async () => {
    open(SOUND);
    soundProgramOn.mockResolvedValueOnce({ ...MIX, trackId: "calm-lofi", ownGone: true });
    await swapStereo();
    expect(swapBufferLive).toHaveBeenCalledTimes(1);
    expect(stereoState()).toEqual({ clipId: CLIP, phase: "done", fallback: "own_track" });
    await stereoSettled();
  });

  it("an answer made stale by a later ask leaves the state to the later one", async () => {
    open(SOUND);
    let first: (value: Answer) => void = () => undefined;
    soundProgramOn.mockReturnValueOnce(new Promise<Answer>((resolve) => (first = resolve))).mockResolvedValueOnce(MIX);
    const one = swapStereo();
    await swapStereo();
    expect(stereoState()).toEqual({ clipId: CLIP, phase: "done" });
    first({ fallback: "download" });
    await one;
    expect(stereoState()).toEqual({ clipId: CLIP, phase: "done" });
    expect(swapBufferLive).toHaveBeenCalledTimes(1);
  });
});

// V6.7 (P354b, CP 1 Q10): a play waits for the ask's reads of the render worker, never for the mix.
describe("the ask's reads before a play (P354b, D-758)", () => {
  beforeEach(() => {
    flags.music = true;
    swapBufferLive.mockReset();
    soundProgramOn.mockReset();
  });

  it("said at once, done when the program says its reads are done, before the mix answers", async () => {
    const { stereoReadsDone } = await import("../state/stereo-reads");
    open(SOUND);
    let reads: () => void = () => undefined;
    let mixed: (a: Answer) => void = () => undefined;
    soundProgramOn.mockImplementation((_clip, o) => {
      reads = (o as { onReads?: () => void }).onReads ?? (() => undefined);
      return new Promise<Answer>((resolve) => (mixed = resolve));
    });
    const swap = swapStereo();
    let waited = false;
    const play = stereoReadsDone(60_000).then(() => (waited = true));
    await Promise.resolve();
    expect(waited).toBe(false);
    reads();
    await play;
    expect(waited).toBe(true);
    expect(swapBufferLive).not.toHaveBeenCalled();
    mixed(MIX);
    await swap;
    expect(swapBufferLive).toHaveBeenCalledTimes(1);
  });

  it("done however the program ends: the identity path, a fallback, a throw", async () => {
    const { stereoReadsDone } = await import("../state/stereo-reads");
    open(SOUND);
    for (const end of [() => Promise.resolve(undefined), () => Promise.resolve({ fallback: "download" as const }), () => Promise.reject(new Error("x"))]) {
      soundProgramOn.mockImplementationOnce(end);
      await swapStereo().catch(() => undefined);
      await stereoReadsDone(60_000);
    }
    expect(soundProgramOn).toHaveBeenCalledTimes(3);
  });

  it("an ask that throws is the voice alone, said, and its state settles (QT1, D-772)", async () => {
    open(SOUND);
    soundProgramOn.mockRejectedValueOnce(new Error("NotReadableError"));
    await swapStereo();
    expect(stereoState()).toEqual({ clipId: CLIP, phase: "done", fallback: "mix" });
    await stereoSettled();
  });

  it("a build without the flag says nothing: a play does not wait", async () => {
    const { stereoReadsDone } = await import("../state/stereo-reads");
    flags.music = false;
    open(SOUND);
    soundProgramOn.mockImplementation(() => new Promise<Answer>(() => undefined));
    await swapStereo();
    await stereoReadsDone(60_000);
    expect(soundProgramOn).not.toHaveBeenCalled();
  });
});

// V6.7 QT3 (D-758): a change that draws the scene again without changing the
// sound (an emoji switched off, Motion, a caption style) changed the scene's
// cues and the preview went on playing the old ones until the next change of
// the sound. `swapStereoOnNewCues` reads the cues after such a change and
// asks for the mix again only where they are no longer the ones mixed.
describe("swapStereoOnNewCues (QT3)", () => {
  const cue = (at: number, sound: SoundCue["sound"]): SoundCue => ({ at, sound, align: "peak", rel_db: -3, priority: 1 }) as unknown as SoundCue;
  const ONE = [cue(1500, "whoosh-soft")];
  const TWO = [cue(1500, "whoosh-soft"), cue(4000, "ding")];
  /** The program's double: it reads `cues` as the real one does, then answers the mix. */
  const mixOf = (cues: readonly SoundCue[] | undefined) => (_clip: ClipId, o: Parameters<typeof soundProgramOn>[1]) => {
    o.onCues?.(cues);
    o.onReads?.();
    return Promise.resolve<Answer>(MIX);
  };

  beforeEach(() => {
    flags.music = true;
    swapBufferLive.mockReset();
    soundProgramOn.mockReset();
    sceneCues.mockReset();
  });

  it("the cues the mix was made of ask nothing; other cues ask once, and the new mix swaps in", async () => {
    open(SOUND);
    soundProgramOn.mockImplementationOnce(mixOf(TWO));
    await attachStereo();
    sceneCues.mockResolvedValueOnce([...TWO]);
    await swapStereoOnNewCues();
    expect(soundProgramOn).toHaveBeenCalledTimes(1);

    sceneCues.mockResolvedValueOnce(ONE);
    soundProgramOn.mockImplementationOnce(mixOf(ONE));
    await swapStereoOnNewCues();
    expect(soundProgramOn).toHaveBeenCalledTimes(2);
    expect(swapBufferLive).toHaveBeenCalledTimes(2);

    sceneCues.mockResolvedValueOnce(ONE);
    await swapStereoOnNewCues();
    expect(soundProgramOn).toHaveBeenCalledTimes(2);
  });

  it("no cues left where the mix had some asks once: the last sound of the clip goes too", async () => {
    open(SOUND);
    soundProgramOn.mockImplementationOnce(mixOf(ONE));
    await attachStereo();
    sceneCues.mockResolvedValueOnce([]);
    soundProgramOn.mockImplementationOnce(mixOf([]));
    await swapStereoOnNewCues();
    expect(soundProgramOn).toHaveBeenCalledTimes(2);
  });

  it("an ask that ends before its own read of the cues does not bring another for the same cues", async () => {
    open(SOUND);
    soundProgramOn.mockImplementationOnce(mixOf(TWO));
    await attachStereo();
    sceneCues.mockResolvedValue(ONE);
    soundProgramOn.mockResolvedValue({ fallback: "download" });
    await swapStereoOnNewCues();
    await swapStereoOnNewCues();
    expect(soundProgramOn).toHaveBeenCalledTimes(2);
  });

  it("sound effects off, no sound stored, no clip, or a build without the flag: the scene is not read", async () => {
    open({ ...SOUND, effects: false });
    await swapStereoOnNewCues();
    open(undefined);
    const { edit } = useClipStore.getState();
    const plain = { ...edit };
    delete plain.sound;
    useClipStore.setState({ edit: plain });
    await swapStereoOnNewCues();
    flags.music = false;
    open(SOUND);
    await swapStereoOnNewCues();
    expect(sceneCues).not.toHaveBeenCalled();
    expect(soundProgramOn).not.toHaveBeenCalled();
  });

  it("while an ask is getting the sound (a track still downloading): the cues it read ask nothing, other cues ask again (QT3b)", async () => {
    open(SOUND);
    let end: (a: Answer) => void = () => undefined;
    /** An ask that read `cues` and then waits for its track. */
    const downloading = (cues: readonly SoundCue[]) => (_clip: ClipId, o: Parameters<typeof soundProgramOn>[1]) => {
      o.onCues?.(cues);
      o.onReads?.();
      return new Promise<Answer>((resolve) => {
        end = resolve;
      });
    };
    soundProgramOn.mockImplementationOnce(downloading(TWO));
    const getting = swapStereo();
    sceneCues.mockResolvedValueOnce([...TWO]);
    await swapStereoOnNewCues();
    expect(sceneCues).toHaveBeenCalledTimes(1);
    expect(soundProgramOn).toHaveBeenCalledTimes(1);

    // An emoji switched off while the track is still coming: the ask under way read the scene before.
    sceneCues.mockResolvedValueOnce(ONE);
    soundProgramOn.mockImplementationOnce(mixOf(ONE));
    await swapStereoOnNewCues();
    expect(soundProgramOn).toHaveBeenCalledTimes(2);
    expect(soundProgramOn.mock.calls[0]?.[1].signal.aborted).toBe(true);
    end(MIX);
    await getting;
    expect(swapBufferLive).toHaveBeenCalledTimes(1);
  });

  it("an older ask's cues are not a newer ask's: an ask that read none is asked again for the scene's", async () => {
    open(SOUND);
    soundProgramOn.mockImplementationOnce(mixOf(ONE));
    await attachStereo();
    // The next ask ends before its read of the cues.
    soundProgramOn.mockResolvedValueOnce({ fallback: "download" });
    await swapStereo();
    sceneCues.mockResolvedValueOnce(ONE);
    soundProgramOn.mockImplementationOnce(mixOf(ONE));
    await swapStereoOnNewCues();
    expect(soundProgramOn).toHaveBeenCalledTimes(3);
  });

  it("a scene that cannot say its cues, or a clip that changed during the read, keeps the mix that plays", async () => {
    open(SOUND);
    soundProgramOn.mockImplementationOnce(mixOf(TWO));
    await attachStereo();
    sceneCues.mockResolvedValueOnce(undefined);
    await swapStereoOnNewCues();
    sceneCues.mockImplementationOnce(() => {
      useClipStore.setState({ clipId: clipOf("clip-b") });
      return Promise.resolve(ONE);
    });
    await swapStereoOnNewCues();
    expect(soundProgramOn).toHaveBeenCalledTimes(1);
    useClipStore.setState({ clipId: CLIP });
  });

  it("a play waits for the read, and for the reads of the ask it leads to", async () => {
    const { stereoReadsDone } = await import("../state/stereo-reads");
    open(SOUND);
    soundProgramOn.mockImplementationOnce(mixOf(TWO));
    await attachStereo();
    let said: (cues: readonly SoundCue[]) => void = () => undefined;
    sceneCues.mockImplementationOnce(
      () =>
        new Promise<readonly SoundCue[]>((resolve) => {
          said = resolve;
        }),
    );
    let reads: () => void = () => undefined;
    let end: (a: Answer) => void = () => undefined;
    soundProgramOn.mockImplementationOnce((_clip, o) => {
      reads = (): void => o.onReads?.();
      return new Promise<Answer>((resolve) => {
        end = resolve;
      });
    });
    const check = swapStereoOnNewCues();
    let waited = false;
    const play = stereoReadsDone(60_000).then(() => (waited = true));
    said(ONE);
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(soundProgramOn).toHaveBeenCalledTimes(2);
    expect(waited).toBe(false);
    reads();
    await play;
    expect(waited).toBe(true);
    end(MIX);
    await check;
  });
});

// V6.7 QT4 (D-758): a new plan in the clip's place (Regenerate, a late plan)
// may have another suggestion and other cues: the mix is asked for again,
// unless an ask is already getting the sound.
describe("swapStereoOnNewPlan (QT4)", () => {
  beforeEach(() => {
    flags.music = true;
    swapBufferLive.mockReset();
    soundProgramOn.mockReset();
  });

  it("asks for the mix again, and the new one swaps in", async () => {
    open(SOUND);
    soundProgramOn.mockResolvedValue(MIX);
    await attachStereo();
    await swapStereoOnNewPlan();
    expect(soundProgramOn).toHaveBeenCalledTimes(2);
    expect(swapBufferLive).toHaveBeenCalledTimes(2);
  });

  it("an ask that is getting the sound read the plan before: it is cancelled and the sound asked for again (QT3b)", async () => {
    open(SOUND);
    let end: (a: Answer) => void = () => undefined;
    soundProgramOn.mockImplementationOnce(
      () =>
        new Promise<Answer>((resolve) => {
          end = resolve;
        }),
    );
    soundProgramOn.mockResolvedValueOnce(MIX);
    const getting = swapStereo();
    await swapStereoOnNewPlan();
    expect(soundProgramOn).toHaveBeenCalledTimes(2);
    expect(soundProgramOn.mock.calls[0]?.[1].signal.aborted).toBe(true);
    end(MIX);
    await getting;
    expect(swapBufferLive).toHaveBeenCalledTimes(1);
  });

  it("asks nothing with no clip, or in a build without the flag", async () => {
    open(SOUND);
    soundProgramOn.mockResolvedValue(MIX);
    await swapStereo();

    flags.music = false;
    await swapStereoOnNewPlan();
    flags.music = true;
    const clip = useClipStore.getState();
    useClipStore.setState(useClipStore.getInitialState(), true);
    await swapStereoOnNewPlan();
    expect(soundProgramOn).toHaveBeenCalledTimes(1);
    useClipStore.setState(clip, true);
  });
});

// V6.7 QT5 (D-773): the music without its sound effects is said by the
// state; and an ask that ended without part of the sound is made once more
// when the preview stops playing, when an export ends, and when the browser
// says the connection is back.
describe("the sound effects missing, and the ask made again (QT5)", () => {
  const { retryStereo } = controlPreviewSound;

  beforeEach(() => {
    flags.music = true;
    swapBufferLive.mockReset();
    soundProgramOn.mockReset();
    usePreviewStore.setState({ status: "paused" });
  });

  it("the mix without its sound effects swaps in, and the state says they are missing", async () => {
    open(SOUND);
    soundProgramOn.mockResolvedValueOnce({ ...MIX, effects: 0, effectsGone: true });
    await swapStereo();
    expect(swapBufferLive).toHaveBeenCalledTimes(1);
    expect(stereoState()).toEqual({ clipId: CLIP, phase: "done", effectsGone: true });
  });

  it("retryStereo asks again after a fallback or missing sound effects; not after a whole mix, your track gone, or while getting", async () => {
    open(SOUND);
    soundProgramOn.mockResolvedValueOnce({ fallback: "download" }).mockResolvedValueOnce({ ...MIX, effects: 0, effectsGone: true }).mockResolvedValueOnce(MIX);
    await swapStereo();
    await retryStereo();
    expect(soundProgramOn).toHaveBeenCalledTimes(2);
    await retryStereo();
    expect(soundProgramOn).toHaveBeenCalledTimes(3);
    expect(stereoState()).toEqual({ clipId: CLIP, phase: "done" });
    await retryStereo();
    expect(soundProgramOn).toHaveBeenCalledTimes(3);

    soundProgramOn.mockResolvedValueOnce({ fallback: "own_track" });
    await swapStereo();
    await retryStereo();
    expect(soundProgramOn).toHaveBeenCalledTimes(4);

    let end: (a: Answer) => void = () => undefined;
    soundProgramOn.mockImplementationOnce(
      () =>
        new Promise<Answer>((resolve) => {
          end = resolve;
        }),
    );
    const getting = swapStereo();
    await retryStereo();
    expect(soundProgramOn).toHaveBeenCalledTimes(5);
    end(MIX);
    await getting;
  });

  it("the preview stopping, an export's end and the connection coming back each ask once more; other moves of the preview do not", async () => {
    open(SOUND);
    soundProgramOn.mockResolvedValue({ fallback: "download" });
    await swapStereo();
    expect(soundProgramOn).toHaveBeenCalledTimes(1);
    const settled = async (): Promise<number> => {
      await stereoSettled();
      return soundProgramOn.mock.calls.length;
    };

    usePreviewStore.setState({ status: "playing" });
    expect(await settled()).toBe(1);
    usePreviewStore.setState({ status: "paused" });
    expect(await settled()).toBe(2);
    usePreviewStore.setState({ status: "playing" });
    usePreviewStore.setState({ status: "stopped" });
    expect(await settled()).toBe(3);
    usePreviewStore.setState({ status: "locked" });
    expect(await settled()).toBe(3);
    usePreviewStore.setState({ status: "paused" });
    expect(await settled()).toBe(4);
    usePreviewStore.setState({ status: "seeking" });
    usePreviewStore.setState({ status: "paused" });
    expect(await settled()).toBe(4);
    windowListeners.get("online")?.();
    expect(await settled()).toBe(5);
  });

  it("a whole mix, or a build without the flag, asks nothing when the preview stops", async () => {
    open(SOUND);
    soundProgramOn.mockResolvedValue(MIX);
    await swapStereo();
    usePreviewStore.setState({ status: "playing" });
    usePreviewStore.setState({ status: "paused" });
    await stereoSettled();
    expect(soundProgramOn).toHaveBeenCalledTimes(1);

    soundProgramOn.mockResolvedValue({ fallback: "download" });
    await swapStereo();
    flags.music = false;
    usePreviewStore.setState({ status: "playing" });
    usePreviewStore.setState({ status: "paused" });
    await stereoSettled();
    expect(soundProgramOn).toHaveBeenCalledTimes(2);
  });
});
