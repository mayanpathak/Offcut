// V6.8 (P398): the person's B-rolls, over the real update queue, history and
// undo, with fake workers, storage and preview (as edit-parts.test.ts). Each
// change is undone to the byte; a refusal is said before any clip is chosen;
// which words a click on one word means.

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { EditPlan, EditState, TimeMap, Transcript, WordIdx } from "../gen/domain";
import { type BoxItem, type BrollSpot, useBrollStore } from "../state/broll-store";
import * as clipStore from "../state/clip-store";
import * as history from "../state/history";
import { usePreviewStore } from "../state/preview-store";
import { redo, undo } from "./undo-redo";

vi.mock("../config/features", async (original) => {
  const real = await original<typeof import("../config/features")>();
  return { ...real, FEATURES: { ...real.FEATURES, layers: true } };
});
interface Fakes {
  scenes: EditState[];
  stored: EditState[];
  room: unknown;
  report: { placed: unknown[]; refused: unknown[]; ai_most: number };
  asked: unknown[];
  scrubbed: number[];
  paused: number;
}
const m = vi.hoisted((): Fakes => ({
  scenes: [],
  stored: [],
  room: undefined,
  report: { placed: [], refused: [], ai_most: 0 },
  asked: [],
  scrubbed: [],
  paused: 0,
}));
vi.mock("../analytics/client", () => ({ track: () => undefined }));
vi.mock("../persistence/edits-repo", () => ({
  put: (_id: string, { editState }: { editState: EditState }) => {
    m.stored.push(editState);
    return Promise.resolve();
  },
}));
vi.mock("./control-preview", () => ({
  pause: () => Promise.resolve(void (m.paused += 1)),
  play: () => Promise.resolve(),
  swapAudio: () => undefined,
  scrub: (at: number) => Promise.resolve(void m.scrubbed.push(at)),
}));
vi.mock("./control-preview-sound", () => ({ swapStereo: () => undefined, swapStereoOnNewCues: () => undefined, swapStereoOnNewPlan: () => undefined }));
vi.mock("../workers/pool", async () => {
  const rpc = await vi.importActual<typeof import("../workers/rpc")>("../workers/rpc");
  return {
    WorkerCallError: rpc.WorkerCallError,
    whenFree: <T>(call: () => Promise<T>) => call(),
    pool: {
      render: {
        setScene: (p: { edit: EditState }) => Promise.resolve(void m.scenes.push(p.edit)).then(() => ({ dropped: [], chunks: [] })),
        brollRoom: (p: unknown) => Promise.resolve(void m.asked.push(p)).then(() => m.room),
        brollReport: () => Promise.resolve(m.report),
      },
    },
  };
});

const { addBroll, brollHere, changeBroll, changeHere, defaultFit, partAround, removeBroll, setBrollFit, switchBroll, textOf } = await import("./edit-broll");

/** `"word word, word"` as a transcript: `lasting` ms a word, sentences end at a full stop. */
function said(text: string, lasting = 400): Transcript {
  const words = text.split(" ").map((word, i) => ({ text: word, start_ms: i * lasting, end_ms: (i + 1) * lasting, confidence: 1 }));
  const ends = words.flatMap((word, i) => (word.text.endsWith(".") || i === words.length - 1 ? [i + 1] : []));
  const sentences = ends.map((end, i) => ({ words: { start: ends[i - 1] ?? 0, end }, start_ms: 0, end_ms: 0 }));
  return { words, sentences, numbers: [], model_version: "t" } as unknown as Transcript;
}
const word = (i: number): WordIdx => i as unknown as never;
const partOf = (text: string, at: number, lasting?: number): string => {
  const transcript = said(text, lasting);
  const { start, end } = partAround(transcript, word(at));
  return transcript.words
    .slice(start, end)
    .map((w) => w.text)
    .join(" ");
};

const item = (id: string, more: Record<string, unknown> = {}): BoxItem =>
  ({ id, picture: false, width: 1920, height: 1080, rotation: "r0", duration: 12_000, bytes: 9, label: "a city", thumb: new Blob(), addedAt: 5, ...more }) as unknown as BoxItem;
const CITY = item("00000000000000aa");
const COFFEE = item("00000000000000bb");
const SPOT = { at: { kind: "words", start: 3, end: 7 }, words: "through the city, at", span: { start: 1_120, end: 2_800 } } as unknown as BrollSpot;
const edit = (): EditState => clipStore.useClipStore.getState().edit;
const bytes = (): string => JSON.stringify(edit());
const rowId = (): string => edit().broll?.[0]?.id ?? "";

beforeEach(() => {
  Object.assign(m, { scenes: [], stored: [], asked: [], scrubbed: [], paused: 0, room: { span: { start: 1_120, end: 2_800 } } });
  m.report = { placed: [], refused: [], ai_most: 0 };
  const initial = clipStore.useClipStore.getInitialState();
  clipStore.useClipStore.setState(
    {
      ...initial,
      status: "ready",
      clipId: "clip-1" as unknown as NonNullable<clipStore.ClipState["clipId"]>,
      transcript: said("I walked right through the city, at night. It was cold."),
      plan: { items: [], cuts: [] } as unknown as EditPlan,
      timeMap: { segments: [] } as unknown as TimeMap,
      prog48: new Float32Array(4),
    },
    true,
  );
  history.clear();
  usePreviewStore.setState({ status: "paused", position: undefined });
  useBrollStore.setState({ picking: null });
});
afterEach(() => {
  clipStore.useClipStore.setState(clipStore.useClipStore.getInitialState(), true);
});

describe("each change is one step, undone to the byte", () => {
  /** Makes the change, undoes it, makes it again: the edit, the store and the scene follow. */
  async function stepOf(change: () => Promise<void>): Promise<string> {
    const before = bytes();
    await change();
    const after = bytes();
    expect(after).not.toBe(before);
    await undo();
    expect(bytes()).toBe(before);
    expect([JSON.stringify(m.stored.at(-1)), JSON.stringify(m.scenes.at(-1))]).toEqual([before, before]);
    await redo();
    expect(bytes()).toBe(after);
    return after;
  }

  it("added: the row names the clip by its id alone, and the preview goes there", async () => {
    await stepOf(() => addBroll(SPOT, CITY, 2_500, "cover"));
    expect(edit().broll).toEqual([
      {
        id: expect.stringMatching(/^[0-9a-f]{16}$/u) as string,
        at: { kind: "words", start: 3, end: 7 },
        asset: { id: CITY.id, picture: false, width: 1920, height: 1080, rotation: "r0", duration: 12_000, start: 2_500 },
        fit: "cover",
        by: "person",
      },
    ]);
    expect(m.scrubbed).toEqual([1_160]);
    expect(m.stored.at(-1)).toEqual(edit());
  });

  it("the preview goes there also before its first play, and not while it plays", async () => {
    usePreviewStore.setState({ status: "stopped" });
    await addBroll(SPOT, CITY, 0, "cover");
    usePreviewStore.setState({ status: "playing" });
    await addBroll(SPOT, CITY, 0, "cover");
    expect(m.scrubbed).toEqual([1_160]);
  });

  it("changed, its fit, switched off and on, removed", async () => {
    await addBroll(SPOT, CITY, 0, "cover");
    const before = bytes();
    const id = rowId();
    await stepOf(() => changeBroll(id, COFFEE, 99_000, "whole"));
    // A start past the clip's end is its end: the rules then say what to do with it.
    expect(edit().broll?.[0]).toMatchObject({ id, fit: "whole", asset: { id: COFFEE.id, start: 12_000 } });
    await stepOf(() => setBrollFit(id, "cover"));
    await stepOf(() => switchBroll(id, false));
    expect(edit().broll?.[0]?.off).toBe(true);
    await stepOf(() => switchBroll(id, true));
    expect(edit().broll?.[0]).not.toHaveProperty("off");
    await stepOf(() => changeBroll(id, CITY, 0, "cover"));
    expect(bytes()).toBe(before);
    await stepOf(() => removeBroll(id));
    expect(edit()).not.toHaveProperty("broll");
  });

  it("an AI's row becomes the person's with another clip, and stays the AI's with another start or fit", async () => {
    await addBroll(SPOT, CITY, 0, "cover");
    const [row] = edit().broll ?? [];
    if (row === undefined) {
      throw new Error("no row");
    }
    clipStore.useClipStore.setState({ edit: { ...edit(), broll: [{ ...row, by: "ai" }] } });
    await changeBroll(row.id, CITY, 700, "whole");
    expect(edit().broll?.[0]).toMatchObject({ by: "ai", fit: "whole", asset: { start: 700 } });
    await changeBroll(row.id, COFFEE, 0, "cover");
    expect(edit().broll?.[0]?.by).toBe("person");
  });

  it("what is like that already, or a row that is gone, is no step", async () => {
    await addBroll(SPOT, CITY, 0, "cover");
    const steps = m.scenes.length;
    await setBrollFit(rowId(), "cover");
    await switchBroll(rowId(), true);
    await removeBroll("ffffffffffffffff");
    await switchBroll("ffffffffffffffff", false);
    expect(m.scenes.length).toBe(steps);
  });

  it("a picture wider than tall is shown whole, all else fills the frame (D-846)", () => {
    expect([defaultFit(item("a", { picture: true })), defaultFit(item("a", { picture: true, height: 4_000 })), defaultFit(CITY)]).toEqual(["whole", "cover", "cover"]);
  });
});

describe("Add B-roll here", () => {
  it("asks for the words' room first, then pauses and opens the picker", async () => {
    await expect(brollHere(word(5))).resolves.toBeNull();
    expect(m.asked).toEqual([{ words: clipStore.useClipStore.getState().transcript?.words, at: { kind: "words", start: 0, end: 6 } }]);
    expect(useBrollStore.getState().picking).toMatchObject({ words: "I walked right through the city,", span: { start: 1_120, end: 2_800 }, clicked: 5 });
    expect(m.paused).toBe(1);
  });

  it("a refusal is said, and no picker opens", async () => {
    m.room = { refused: "at_join" };
    await expect(brollHere(word(5))).resolves.toBe("at_join");
    expect([useBrollStore.getState().picking, m.paused]).toEqual([null, 0]);
  });

  it("nothing while an export runs, or when nobody can say", async () => {
    usePreviewStore.setState({ status: "locked" });
    await expect(brollHere(word(5))).resolves.toBeNull();
    expect(m.asked).toEqual([]);
    usePreviewStore.setState({ status: "paused" });
    m.room = null;
    await brollHere(word(5));
    expect(useBrollStore.getState().picking).toBeNull();
  });

  it("Change opens it on the row, with the time it is shown", async () => {
    await addBroll(SPOT, CITY, 0, "cover");
    m.report = { placed: [{ id: rowId(), span: { start: 2_000, end: 2_900 } }], refused: [], ai_most: 0 };
    await changeHere(rowId());
    expect(useBrollStore.getState().picking).toMatchObject({ span: { start: 2_000, end: 2_900 }, changes: { id: rowId() } });
    // Not shown now: its words' room, or no time at all.
    m.report = { placed: [], refused: [], ai_most: 0 };
    await changeHere(rowId());
    expect(useBrollStore.getState().picking?.span).toEqual({ start: 1_120, end: 2_800 });
    m.room = { refused: "not_played" };
    await changeHere(rowId());
    expect(useBrollStore.getState().picking?.span).toBeUndefined();
  });

  it("reads its words as the captions show them", () => {
    clipStore.useClipStore.setState({ edit: { ...edit(), word_edits: { 4: "a", 5: "" } } as EditState });
    expect(textOf(SPOT.at)).toBe("through a at");
  });
});

describe("the words a click on one word means", () => {
  it("its part of the sentence, up to where the sentence breathes", () => {
    expect(partOf("When I woke up, the whole city was dark, and cold. Then I slept.", 6)).toBe("the whole city was dark,");
    expect(partOf("It was late. The city slept. Then I slept.", 4)).toBe("The city slept.");
  });

  it("at most 4 s: from the word on, and back only where the sentence ends", () => {
    const long = "one two three four five six seven eight nine ten eleven twelve thirteen fourteen.";
    expect(partOf(long, 2, 500)).toBe("three four five six seven eight nine ten");
    expect(partOf(long, 12, 500)).toBe("seven eight nine ten eleven twelve thirteen fourteen.");
    // One word longer than that is still itself.
    expect(partOf("no. looooong.", 1, 5_000)).toBe("looooong.");
  });

  it("a part too short to show anything takes in what stands beside it", () => {
    expect(partOf("Yes, we walked home.", 0)).toBe("Yes, we walked");
    expect(partOf("We walked home, yes.", 3)).toBe("walked home, yes.");
    expect(partOf("Yes. No.", 0)).toBe("Yes.");
  });
});
