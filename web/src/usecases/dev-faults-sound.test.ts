// V6.7 (P342, D-726): the development hook `setSound`: one review change of the
// open clip's sound in a development or e2e build with the flag; refused in a
// production build (no development hooks) and in a build without `music`.

import { beforeEach, describe, expect, it, vi } from "vitest";

import type { EditState, Sound } from "../gen/domain";

const state = vi.hoisted(() => ({ devHooks: true, music: true }));
type Update = (change: (edit: EditState) => EditState, mode: string, action: null) => Promise<void>;
const update = vi.hoisted(() => vi.fn<Update>(() => Promise.resolve()));

vi.mock("../config/env", async (actual) => ({
  ...(await actual<typeof import("../config/env")>()),
  get DEV_HOOKS() {
    return state.devHooks;
  },
}));
vi.mock("../config/features", async (actual) => {
  const real = await actual<typeof import("../config/features")>();
  return {
    ...real,
    get FEATURES() {
      return { ...real.FEATURES, finished_look: state.music, music: state.music };
    },
  };
});
vi.mock("./review-update", () => ({ update }));
// V6.7 (P345): the render worker's answer for `soundCuesNow`.
const soundCues = vi.hoisted(() => vi.fn<() => Promise<unknown>>(() => Promise.resolve([])));
vi.mock("../workers/pool", async (actual) => ({
  ...(await actual<typeof import("../workers/pool")>()),
  pool: { render: { soundCues } },
  whenFree: <T>(call: () => Promise<T>) => call(),
}));

const { setSound } = await import("./dev-faults");
const { soundCuesNow } = await import("./dev-faults");

const SOUND: Sound = { effects: true, music: true, track: { kind: "library", id: "calm-acoustic" } };
const EDIT = { style: "clean" } as unknown as EditState;

describe("setSound (P342, D-726)", () => {
  beforeEach(() => {
    update.mockClear();
    state.devHooks = true;
    state.music = true;
  });

  it("sets the open clip's sound as one review change of the scene", async () => {
    await setSound(SOUND);
    expect(update).toHaveBeenCalledTimes(1);
    const [change, mode, action] = update.mock.calls[0] ?? [];
    expect(mode).toBe("scene");
    expect(action).toBeNull();
    expect(change?.(EDIT)).toEqual({ style: "clean", sound: SOUND });
  });

  it("is refused in a production build, which has no development hooks", async () => {
    state.devHooks = false;
    await expect(setSound(SOUND)).rejects.toThrow("setSound");
    expect(update).not.toHaveBeenCalled();
  });

  it("is refused on a build without the music flag, which writes nothing of the sound", async () => {
    state.music = false;
    await expect(setSound(SOUND)).rejects.toThrow("music flag");
    expect(update).not.toHaveBeenCalled();
  });
});

describe("soundCuesNow (P345, TE-52)", () => {
  beforeEach(() => {
    soundCues.mockClear();
    state.devHooks = true;
    state.music = true;
  });

  it("gives the render worker's cues as they are", async () => {
    const cues = [{ at: 1_200, sound: "whoosh-soft", align: "peak", rel_db: 0 }];
    soundCues.mockResolvedValueOnce(cues);
    expect(await soundCuesNow()).toEqual(cues);
  });

  it("is refused without development hooks or the music flag, and asks nothing", async () => {
    state.devHooks = false;
    await expect(soundCuesNow()).rejects.toThrow("soundCues");
    state.devHooks = true;
    state.music = false;
    await expect(soundCuesNow()).rejects.toThrow("music flag");
    expect(soundCues).not.toHaveBeenCalled();
  });

  it("a cancelled read is an error, not an empty list", async () => {
    soundCues.mockResolvedValueOnce({ cancelled: true });
    await expect(soundCuesNow()).rejects.toThrow("cancelled");
  });
});
