// @vitest-environment jsdom
// The section "Background" (v6.11implementation §10.1, §10.4): each state as a person reads it. The stores and
// `still-background.ts` are the real ones; the worker, the disk and the walls are stand-ins.

import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { backgroundDone, backgroundExport, backgroundFailed, backgroundNotes, backgroundPanel as copy, backgroundRun, chatGptText, emptyRoom } from "../../copy/background";
import { messages } from "../../copy/messages";
import type { ClipId, ClipInfo } from "../../gen/domain";
import type { BakeFailure, Look, Place } from "../../workers/bake/bake-protocol";

type Stood = {
  walls: string[];
  taken: unknown;
  answer: ((look: unknown) => void) | undefined;
  progress: ((step: unknown) => void) | undefined;
  drawn: Place[];
  opened: number;
  stopped: number;
  plan: string;
  waits: string | null;
  asked: string[];
};
const m = vi.hoisted<Stood>(() => ({ walls: [], taken: undefined, answer: undefined, progress: undefined, drawn: [], opened: 0, stopped: 0, plan: "creator", waits: null, asked: [] }));
vi.mock("../../workers/bake/bake-protocol", () => ({
  openLook: (_: unknown, { signal, onProgress }: { signal: AbortSignal; onProgress: (p: unknown) => void }) => {
    m.opened += 1;
    m.progress = onProgress;
    signal.addEventListener("abort", () => (m.stopped += 1));
    return {
      first: new Promise((resolve) => {
        m.answer = resolve;
      }),
      again: (__: unknown, place: Place) => {
        m.drawn.push(place);
        return Promise.resolve(still());
      },
    };
  },
}));
vi.mock("../../config/features", async (original) => {
  const real = await original<typeof import("../../config/features")>();
  return { ...real, FEATURES: { ...real.FEATURES, new_background: true } };
});
vi.mock("../../usecases/wall-intake", () => ({
  listWalls: () => Promise.resolve([...m.walls]),
  openWall: () => Promise.resolve(null),
  removeWall: (sha16: string) => {
    m.walls = m.walls.filter((one) => one !== sha16);
    return Promise.resolve();
  },
  readyWallUrl: (name: string) => `/walls/${name}.jpg`,
  takeWall: () => {
    const taken = m.taken as { sha16?: string };
    if (taken.sha16 !== undefined) {
      m.walls = [taken.sha16, ...m.walls];
    }
    return Promise.resolve(taken);
  },
  wallToDraw: (ref: unknown) => Promise.resolve({ picture: ref, area: [] }),
}));
vi.mock("../../usecases/save-empty-room", () => ({ saveEmptyRoom: () => Promise.resolve("no_gpu") }));
vi.mock("../../usecases/frame-clip", () => ({
  readsOf: () => ({ files: [{ path: "clip", startsAt: 0, fromMs: 0, toMs: 9000, at: 0 }], joins: [] }),
  holdReadForExport: () => undefined,
  readWholeForExport: () => Promise.resolve(),
}));
vi.mock("../../usecases/frame-unread", () => ({ unreadAsPartial: () => Promise.resolve(false) }));
vi.mock("../../usecases/control-preview", () => ({ pause: () => Promise.resolve() }));
vi.mock("../../persistence/clips-repo", () => ({ get: () => Promise.resolve({ clipInfo: INFO }) }));
vi.mock("../../persistence/opfs", () => ({ paths: { clipSource: () => "clip" } }));
vi.mock("../../persistence/frame-store", () => ({ read: () => Promise.resolve(undefined) }));
vi.mock("../../persistence/room-files", () => ({ readRoom: () => Promise.resolve(undefined), wholeCut: () => Promise.resolve(undefined) }));
vi.mock("../../workers/render/text-top", () => ({ readTop: () => Promise.resolve(undefined) }));
vi.mock("../../state/blockers", () => ({ effectiveNow: () => ({ plan: m.plan }), forBake: () => m.waits }));
vi.mock("../../usecases/apply-background", async (original) => ({
  ...(await original<typeof import("../../usecases/apply-background")>()),
  applyBackground: () => Promise.resolve(void m.asked.push("apply")),
  deleteCut: () => Promise.resolve(void m.asked.push("delete cut")),
  ownRoom: () => Promise.resolve(void m.asked.push("own room")),
  newRoomAgain: () => Promise.resolve(void m.asked.push("new room")),
  changeIt: () => Promise.resolve(void m.asked.push("change")),
  deleteBackground: () => Promise.resolve(void m.asked.push("delete room")),
  lookAtRoom: () => Promise.resolve(void m.asked.push("look")),
}));

const { setBake, setPanel, useBackgroundStore } = await import("../../state/background-store");
const { useClipStore } = await import("../../state/clip-store");
const { usePreviewStore } = await import("../../state/preview-store");
const { BackgroundPanel } = await import("./BackgroundPanel");
const { BackgroundRun } = await import("./BackgroundRun");
const { CropOffsetControl } = await import("./CropOffsetControl");

const INFO = { display_width: 1920, display_height: 1080, rotation: "r0", video_codec_string: "avc1", duration: 9000 } as unknown as ClipInfo;
const PLACE: Place = { s: 1.25, cx: 960, foot: 1080 };
const still = () => ({ width: 1088, height: 1920, close: vi.fn() }) as unknown as ImageBitmap;
const LOOK = (): Look => ({ still: still(), place: PLACE, light: [0.1, 0.1, 0.1], facts: [], cutMs: 50, composeMs: 5, frames: 300 });

const clipOf = (name: string): ClipId => ({ id: name } as unknown as { id: ClipId }).id;

let root: Root;
let host: HTMLElement;
/** What a person does, and what follows it at once. */
const quiet = (does: () => unknown): Promise<void> =>
  act(async () => {
    does();
    await Promise.resolve();
  });
const at = <T extends HTMLElement = HTMLElement>(id: string): T | null => host.querySelector<T>(`[data-testid="${id}"]`);
const words = (): string => host.textContent;
const click = (id: string) => quiet(() => at(id)?.click());
const answer = (look: Look | { failed: BakeFailure }) => quiet(() => m.answer?.(look));
/** The thumb, moved in steps as a hand does. */
async function slide(id: string, ...values: number[]): Promise<void> {
  const input = at<HTMLInputElement>(id);
    for (const value of values) {
    await quiet(() => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set?.call(input, String(value));
      input?.dispatchEvent(new Event("input", { bubbles: true }));
    });
  }
}
async function choose(taken: unknown): Promise<void> {
  m.taken = taken;
  const input = at<HTMLInputElement>("background-own-file");
  Object.defineProperty(input, "files", { configurable: true, value: [new File([new Uint8Array(3_100_000)], "room.jpg")] });
  await quiet(() => input?.dispatchEvent(new Event("change", { bubbles: true })));
}

beforeEach(async () => {
  Object.assign(m, { walls: [], drawn: [], opened: 0, stopped: 0, plan: "creator", waits: null, asked: [] });
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue({ drawImage: vi.fn() } as never);
  useBackgroundStore.setState({ panel: null, paces: {} });
  useClipStore.setState({ clipId: clipOf("c1"), clipInfo: INFO });
  usePreviewStore.setState({ status: "paused" });
  host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
  await quiet(() => root.render(createElement(BackgroundPanel)));
});
afterEach(async () => {
  await quiet(() => root.unmount());
  host.remove();
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("before the first still", () => {
  it("the walls, what the tool costs, Show me; nothing is loaded, and Apply does nothing yet", async () => {
    expect(words()).toContain(copy.line);
    expect(words()).toContain(copy.toolFirst(15));
    expect(at("background-wall-shelf")?.getAttribute("aria-pressed")).toBe("true");
    expect([...host.querySelectorAll("img")].map((img) => img.getAttribute("src"))).toEqual(["/walls/shelf.jpg", "/walls/bright.jpg"]);
    expect(at("background-size")).toBeNull();
    expect(at<HTMLButtonElement>("background-apply")?.disabled).toBe(true);
    await click("background-wall-bright");
    expect(at("background-wall-bright")?.getAttribute("aria-pressed")).toBe("true");
    expect(m.opened).toBe(0);
  });

  it("the mark Creator stands beside the title on Free alone", async () => {
    expect(at("background-panel")?.querySelector("h2 + span")).toBeNull();
    m.plan = "free";
    await quiet(() => root.render(createElement(BackgroundPanel, { key: "again" })));
    expect(at("background-panel")?.querySelector("h2 + span")?.textContent).toBe(copy.plan);
  });
});

describe("the still", () => {
  it("each step is said, then the picture, its line and the three sliders, each with its name", async () => {
    await click("background-show");
    expect(words()).toContain(copy.cutting);
    expect(words()).not.toContain(copy.toolFirst(15));
    await quiet(() => m.progress?.({ stage: "download", done: 4, total: 10 }));
    expect(words()).toContain(copy.loadingTool(40));
    await answer(LOOK());
    expect(at("background-still")?.getAttribute("aria-label")).toBe(copy.stillName);
    expect(words()).toContain(copy.stillNote);
    expect(at("background-show")).toBeNull();
    const names = [...host.querySelectorAll<HTMLInputElement>('input[type="range"]')].map((input) => input.labels?.[0]?.textContent);
    expect(names).toEqual([copy.sliders.size, copy.sliders.side, copy.sliders.bottom]);
    expect(at("background-size")?.getAttribute("aria-valuetext")).toBe("25%");
    expect(words()).not.toContain("25%");
  });

  it("a slider moves the person at once; Back to automatic brings them back", async () => {
    await click("background-show");
    await answer(LOOK());
    expect(at<HTMLButtonElement>("background-automatic")?.disabled).toBe(true);
    await slide("background-size", 30, 40, 50);
    expect(m.drawn.at(-1)).toEqual({ s: 1.5, cx: 960, foot: 1080 });
    await slide("background-bottom", 10);
    expect(m.drawn.at(-1)?.foot).toBeCloseTo(1004.4);
    await click("background-automatic");
    expect(m.drawn.at(-1)).toEqual(PLACE);
    expect(at<HTMLInputElement>("background-size")?.value).toBe("25");
    expect(m.opened).toBe(1);
  });

  it("why there is none is said, and Show me is there again; the tab closed: the job ends, the still is there again without it", async () => {
    await click("background-show");
    await answer({ failed: "weights" });
    expect(words()).toContain(backgroundFailed.tool);
    await click("background-show");
    expect(words()).not.toContain(backgroundFailed.tool);
    await answer(LOOK());
    const before = m.stopped;
    await quiet(() => root.render(null));
    expect(m.stopped).toBe(before + 1);
    await quiet(() => root.render(createElement(BackgroundPanel)));
    expect(at("background-still")).not.toBeNull();
    expect(m.opened).toBe(2);
    await slide("background-side", 60);
    expect(words()).toContain(copy.cutting);
    expect(m.opened).toBe(3);
  });

  it("while an export runs everything waits, and says when it will be there", async () => {
    await click("background-show");
    await answer(LOOK());
    await quiet(() => usePreviewStore.setState({ status: "locked" }));
    expect(at("background-size")?.getAttribute("aria-disabled")).toBe("true");
    expect(at<HTMLButtonElement>("background-wall-shelf")?.disabled).toBe(true);
    await slide("background-size", 80);
    expect(m.drawn).toEqual([]);
    expect(messages.editor.availableAfterExport).not.toBe("");
  });
});

const cut = (cutter: "best" | "fast") => ({ cutter, parts: [{ matte: "m", fix: "f", frames: 2000, width: 1920, height: 1080, shift: [] }], bytes: 30_400_000 }) as never;
const CLIP = clipOf("c1");

describe("Apply", () => {
  it("is there with the first still and its place, and not while a picture is asked for or after a failure", async () => {
    await click("background-show");
    expect(at<HTMLButtonElement>("background-apply")?.disabled).toBe(true);
    await answer(LOOK());
    await click("background-apply");
    expect(m.asked).toEqual(["look", "apply"]);
    await quiet(() => setPanel(CLIP, { problem: "gpu_lost" }));
    expect(at<HTMLButtonElement>("background-apply")?.disabled).toBe(true);
  });

  it.each(["export", "exports", "video", "clip"] as const)("waits for what runs, and says so: %s", async (what) => {
    m.waits = what;
    await click("background-show");
    await answer(LOOK());
    const apply = at("background-apply");
    expect(apply?.getAttribute("aria-disabled")).toBe("true");
    await quiet(() => apply?.focus());
    expect(document.body.textContent).toContain(backgroundNotes.waitFor[what]);
    await click("background-apply");
    expect(m.asked).not.toContain("apply");
  });

  it("a short that is refused: the reason, and nothing to press (P588)", async () => {
    await click("background-show");
    await answer({ ...LOOK(), facts: ["head_cut", "desk"] });
    expect(at("background-refused")?.textContent).toBe(backgroundNotes.headCut);
    expect(host.querySelectorAll("button, input, canvas")).toHaveLength(0);
    expect(m.stopped).toBe(1);
  });

  it("what may look weak stands beside the picture, and Apply is there: the person decides (P588)", async () => {
    await click("background-show");
    expect(at("background-notes")).toBeNull();
    await answer({ ...LOOK(), facts: ["far"] });
    expect(at("background-notes")?.textContent).toBe(backgroundNotes.farBack);
    expect(at<HTMLButtonElement>("background-apply")?.disabled).toBe(false);
  });

  it("two ways to be cut out, each with its time; the other one says its size and loads nothing by itself (P589)", async () => {
    expect(at("background-cutters")).toBeNull();
    await click("background-show");
    await answer({ ...LOOK(), cutMs: 1000, frames: 60 });
    expect([at("background-cutter-best")?.textContent, at("background-cutter-fast")?.textContent]).toEqual([copy.cutter.best(2), copy.cutter.faster(1)]);
    expect(at("background-show")).toBeNull();
    await quiet(() => at("background-cutter-fast")?.querySelector("input")?.click());
    expect(m.opened).toBe(1);
    expect(words()).toContain(copy.toolFirst(7));
    expect(at("background-show")).not.toBeNull();
    // "Apply" may load it too.
    expect(at<HTMLButtonElement>("background-apply")?.disabled).toBe(false);
  });

  it("too slow here: the best one is not to be chosen and says why; both: the sentence alone, and it can be tried again (P589)", async () => {
    await click("background-show");
    await answer({ ...LOOK(), cutMs: 250 });
    expect(at("background-cutter-best")?.textContent).toBe(`${copy.cutter.best(2)}${copy.cutter.tooSlow(2)}`);
    expect(at("background-cutter-best")?.querySelector("input")?.disabled).toBe(true);
    expect(at("background-cutter-fast")?.querySelector("input")?.checked).toBe(true);
    await quiet(() => {
      useClipStore.setState({ clipId: clipOf("c2") });
      useBackgroundStore.setState({ panel: null, paces: {} });
    });
    await click("background-show");
    await answer({ ...LOOK(), cutMs: 2000, frames: 300 });
    expect(at("background-too-slow")?.textContent).toBe(backgroundNotes.tooSlow(9));
    expect(at("background-cutters")).toBeNull();
    expect(at<HTMLButtonElement>("background-apply")?.disabled).toBe(true);
    const before = m.opened;
    await click("background-show");
    expect(m.opened).toBe(before + 1);
  });

  // P591 (D-1217): only a video that was dropped in is lost with a reload; its sentence comes before "Apply".
  it("a dropped video says that this tab must stay open; a short of a long video does not", async () => {
    expect(at("background-dropped")).toBeNull();
    await click("background-show");
    await answer(LOOK());
    expect(at("background-dropped")?.textContent).toBe(copy.dropped);
    expect(at("background-dropped")?.compareDocumentPosition(at("background-apply") as Node)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
    await quiet(() => useClipStore.setState({ short: true }));
    expect(at("background-dropped")).toBeNull();
    await quiet(() => useClipStore.setState({ short: false } as never));
  });

  it("on Free there is its sentence in its place", async () => {
    m.plan = "free";
    await quiet(() => root.render(createElement(BackgroundPanel, { key: "again" })));
    expect(words()).toContain(copy.onFree);
    expect(at("background-apply")).toBeNull();
  });

  it.each([
    ["busy", copy.busy],
    ["record_gone", backgroundFailed.removed],
    ["held_elsewhere", backgroundFailed.otherTab],
    ["no_space", backgroundFailed.noSpace],
    ["wall", copy.refused.unreadable],
    ["weights", backgroundFailed.tool],
    ["gpu_lost", backgroundFailed.gpuLost],
    ["no_gpu", backgroundNotes.noGraphics],
    ["decode", backgroundFailed.failed],
    ["encode", backgroundFailed.failed],
    ["failed", backgroundFailed.failed],
  ] as const)("how it ended is said: %s", async (applied, said) => {
    await quiet(() => setPanel(CLIP, { applied }));
    expect(words()).toContain(said);
  });

  it("too little space is said with the number, a cancel with nothing, an unfinished one with what to do", async () => {
    await quiet(() => setPanel(CLIP, { applied: "no_room", needsMb: 400 }));
    expect(words()).toContain(backgroundNotes.noRoom(400));
    await quiet(() => setPanel(CLIP, { applied: "cancelled", needsMb: undefined }));
    expect([...host.querySelectorAll('[role="status"]')].every((el) => el.textContent === "")).toBe(true);
    await quiet(() => setPanel(CLIP, { applied: undefined, unfinished: true }));
    expect(words()).toContain(backgroundRun.notFinished);
  });

  it("a cut that nothing uses is said with the short time, instead of the tool's size, and can be deleted", async () => {
    await quiet(() => setPanel(CLIP, { room: { v: 1, cuts: { best: cut("best") } } }));
    // 2000 pictures of 40 ms.
    expect(words()).toContain(copy.cutKept.line(2));
    expect(words()).not.toContain(copy.toolFirst(15));
    expect(at("background-delete-cut")?.textContent).toBe(copy.cutKept.remove(30));
    await click("background-delete-cut");
    expect(m.asked).toContain("delete cut");
    // The other cutter's saves no time for this one.
    await quiet(() => setPanel(CLIP, { room: { v: 1, cuts: { fast: cut("fast") } } }));
    expect(words()).not.toContain(copy.cutKept.line(2));
    expect(words()).toContain(copy.toolFirst(15));
    expect(at("background-delete-cut")).not.toBeNull();
  });
});

describe("after it was made", () => {
  const room = (on: boolean) => ({ v: 1, cuts: { best: cut("best") }, background: { id: "00112233445566ff", on, wall: { kind: "ready", name: "shelf" }, place: PLACE, cutter: "best", bytes: 100_000_000 } }) as never;
  const said = () => at("background-done")?.querySelector('[role="status"]')?.textContent;

  it("done: the sentence, the own room, Change it; the own room again: the new one, and its deletion with its size", async () => {
    expect(at("background-done")).toBeNull();
    await quiet(() => setPanel(CLIP, { room: room(true), applied: "done" }));
    expect(said()).toBe(backgroundDone.done);
    // Its cut is in use: nothing is offered to be deleted.
    expect(at("background-delete-cut")).toBeNull();
    await click("background-own-room");
    await click("background-change");
    expect(m.asked).toEqual(["look", "own room", "change"]);
    await quiet(() => setPanel(CLIP, { room: room(false), applied: undefined }));
    expect(said()).toBe(backgroundDone.ownRoomBack);
    expect(at("background-delete")?.textContent).toBe(backgroundDone.removeSized(130));
    await click("background-use-new");
    await click("background-delete");
    expect(m.asked.slice(3)).toEqual(["new room", "delete room"]);
  });

  it("opened again later nothing is said, and everything is there; its file gone: it is said; locked: nothing to press", async () => {
    await quiet(() => setPanel(CLIP, { room: room(true) }));
    expect(said()).toBe("");
    await quiet(() => useBackgroundStore.setState({ shown: { clipId: CLIP, background: { id: "00112233445566ff" }, owed: "gone" } }));
    expect(said()).toBe(backgroundFailed.gone);
    await quiet(() => usePreviewStore.setState({ status: "locked" }));
    expect(at<HTMLButtonElement>("background-own-room")?.disabled).toBe(true);
    await quiet(() => useBackgroundStore.setState({ shown: null }));
  });

  it("opened while the token had run out: the own room is what is there, and it is not called done (P595)", async () => {
    await quiet(() => {
      setPanel(CLIP, { room: room(true), applied: "done" });
      useBackgroundStore.setState({ shown: { clipId: CLIP, background: { id: "00112233445566ff" }, owed: "plan" } });
    });
    expect(said()).toBe(backgroundDone.ownRoomBack);
    expect(at("background-own-room")).toBeNull();
    await click("background-use-new");
    expect(m.asked.at(-1)).toBe("new room");
    await quiet(() => useBackgroundStore.setState({ shown: null }));
  });

  it("its wall was removed: the panel asks for a picture", async () => {
    await quiet(() => setPanel(CLIP, { room: room(true), wall: null }));
    expect(words()).toContain(copy.sliders.wallGone);
  });

  it("the crop's slider is locked in the new room, with where to move instead; in the own room as today", async () => {
    await quiet(() => root.render(createElement(CropOffsetControl)));
    expect(at<HTMLInputElement>("crop-offset")?.disabled).toBe(false);
    expect(at("framing-locked")).toBeNull();
    await quiet(() => useBackgroundStore.setState({ shown: { clipId: CLIP, background: { id: "a" } } }));
    expect(at<HTMLInputElement>("crop-offset")?.disabled).toBe(true);
    await vi.waitFor(() => expect(at("framing-locked")?.textContent).toBe(backgroundExport.framing));
    await quiet(() => useBackgroundStore.setState({ shown: null }));
    expect(at("framing-locked")).toBeNull();
  });
});

describe("over the player while it is made", () => {
  const run = (over: object = {}) => ({ clipId: CLIP, stage: "cut" as const, done: 30, total: 200, leftMs: 180_000, end: () => void m.asked.push("ended"), ...over });
  const bar = () => host.querySelector('[role="progressbar"]')?.getAttribute("aria-valuenow");

  it("the still, how far it is, the time, Cancel once; nothing before and after", async () => {
    await quiet(() => root.render(createElement(BackgroundRun)));
    expect(host.innerHTML).toBe("");
    setPanel(CLIP, { still: { ...LOOK(), picture: still(), wall: { kind: "ready", name: "shelf" }, cutter: "best" } });
    await quiet(() => setBake(run()));
    expect(host.querySelector("canvas")?.getAttribute("aria-label")).toBe(copy.stillName);
    expect(words()).toContain(`${backgroundRun.making} ${backgroundRun.left(3)}`);
    expect(words()).toContain(backgroundRun.keepOpen);
    expect(words()).not.toContain(backgroundRun.otherTabs);
    expect(bar()).toBe("15");
    await click("background-cancel");
    await click("background-cancel");
    expect(m.asked).toEqual(["look", "ended"]);
    expect(at<HTMLButtonElement>("background-cancel")?.disabled).toBe(true);
    await quiet(() => setBake(null));
    expect(host.innerHTML).toBe("");
    await quiet(() => setBake(run()));
    expect(at<HTMLButtonElement>("background-cancel")?.disabled).toBe(false);
    await quiet(() => setBake(null));
  });

  it("without a time none is said; whole, nothing can be cancelled any more; a title's run is not here", async () => {
    await quiet(() => root.render(createElement(BackgroundRun)));
    await quiet(() => setBake(run({ leftMs: undefined, done: 0, total: 0 })));
    expect(words()).not.toContain("left");
    expect(bar()).toBe("0");
    await quiet(() => setBake(run({ done: 200 })));
    expect(at<HTMLButtonElement>("background-cancel")?.disabled).toBe(true);
    await quiet(() => setBake(run({ stage: "title" })));
    expect(host.innerHTML).toBe("");
    await quiet(() => setBake(null));
  });
});

describe("the person's own pictures", () => {
  it.each([
    ["heic", copy.refused.heic],
    ["kind", copy.refused.kind],
    ["too_big", copy.refused.tooLarge],
    ["unreadable", copy.refused.unreadable],
    ["no_room", "There is not enough free space on this computer. This needs about 4 MB."],
  ])("refused as %s: its sentence, and no wall", async (refused, said) => {
    await choose({ refused });
    expect(words()).toContain(said);
    expect(at("background-wall-own")).toBeNull();
  });

  it("taken: it is the wall; a small one is taken with a word; removed, another is asked for", async () => {
    await choose({ sha16: "00000000000000aa", small: true });
    expect(words()).toContain(copy.small);
    expect(at("background-wall-own")?.getAttribute("aria-pressed")).toBe("true");
    await click("background-show");
    await answer(LOOK());
    const remove = [...host.querySelectorAll("button")].find((button) => button.textContent === copy.walls.remove);
    await quiet(() => remove?.click());
    expect(at("background-wall-own")).toBeNull();
    expect(at("background-size")?.getAttribute("aria-disabled")).toBe("true");
    await click("background-wall-bright");
    expect(at("background-size")?.getAttribute("aria-disabled")).toBeNull();
  });
});

describe("the empty room", () => {
  it("three steps and the honest line; the text is copied, and says so for two seconds", async () => {
    vi.useFakeTimers();
    const written: string[] = [];
    vi.stubGlobal("navigator", { clipboard: { writeText: (text: string) => Promise.resolve(void written.push(text)) } });
    expect([...host.querySelectorAll("ol li")].map((li) => li.textContent)).toEqual([...emptyRoom.steps]);
    expect(words()).toContain(emptyRoom.honest);
    await click("background-copy");
    expect(written).toEqual([chatGptText]);
    expect(at("background-copy")?.textContent).toBe(emptyRoom.copied);
    await quiet(() => vi.advanceTimersByTime(2_000));
    expect(at("background-copy")?.textContent).toBe(emptyRoom.copy);
    expect(at("background-text")).toBeNull();
  });

  it("a clipboard that refuses shows the text, selected; one that is not there too", async () => {
    vi.stubGlobal("navigator", { clipboard: { writeText: () => Promise.reject(new Error("no")) } });
    await click("background-copy");
    const field = at<HTMLTextAreaElement>("background-text");
    expect(field?.value).toBe(chatGptText);
    expect([field?.selectionStart, field?.selectionEnd]).toEqual([0, chatGptText.length]);
    vi.stubGlobal("navigator", {});
    await click("background-copy");
    expect(at("background-text")).not.toBeNull();
  });

  it("why it could not be saved is said here", async () => {
    await click("background-save-room");
    expect(at("empty-room")?.textContent).toContain("graphics chip");
  });
});
