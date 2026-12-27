// @vitest-environment jsdom
// The section "Background" (v6.11implementation §10.1, §10.4): each state as a person reads it. The stores and
// `still-background.ts` are the real ones; the worker, the disk and the walls are stand-ins.

import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { backgroundFailed, backgroundPanel as copy, chatGptText, emptyRoom } from "../../copy/background";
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
};
const m = vi.hoisted<Stood>(() => ({ walls: [], taken: undefined, answer: undefined, progress: undefined, drawn: [], opened: 0, stopped: 0, plan: "creator" }));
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
vi.mock("../../persistence/room-files", () => ({ readRoom: () => Promise.resolve(undefined) }));
vi.mock("../../workers/render/text-top", () => ({ readTop: () => Promise.resolve(undefined) }));
vi.mock("../../state/blockers", () => ({ effectiveNow: () => ({ plan: m.plan }) }));

const { useBackgroundStore } = await import("../../state/background-store");
const { useClipStore } = await import("../../state/clip-store");
const { usePreviewStore } = await import("../../state/preview-store");
const { BackgroundPanel } = await import("./BackgroundPanel");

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
  Object.assign(m, { walls: [], drawn: [], opened: 0, stopped: 0, plan: "creator" });
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue({ drawImage: vi.fn() } as never);
  useBackgroundStore.setState({ panel: null });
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
