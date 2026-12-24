// @vitest-environment jsdom
// V6.9 P438 (D-923, D-937): the wish card's shell, and the transcript screen that shows it with `shorts_control`
// on: the card's "Make shorts" is the one; a click or a key makes the draft touched; "Start over" keeps the wish
// as touched and not asked.

import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { wishCard } from "../../copy/control";
import type { Transcript } from "../../gen/domain";

const world = vi.hoisted(() => ({ features: { director: true, shorts_control: true }, made: 0, allowanceRead: 0 }));
vi.mock("../../config/features", async (actual) => {
  const real = await actual<typeof import("../../config/features")>();
  return {
    ...real,
    FEATURES: Object.defineProperties(
      { ...real.FEATURES },
      { director: { get: () => world.features.director }, shorts_control: { get: () => world.features.shorts_control } },
    ),
  };
});
vi.mock("../../usecases/continue-source", () => ({
  makeShortsFrom: () => {
    world.made += 1;
    return Promise.resolve();
  },
  readMakeShortsAllowance: () => {
    world.allowanceRead += 1;
    return Promise.resolve();
  },
}));

const { WishCard } = await import("./WishCard");
const { SourceTranscript } = await import("./SourceTranscript");
const { useSourceStore } = await import("../../state/source-store");
const wish = await import("../../state/wish-store");

const S1 = "s1" as NonNullable<ReturnType<typeof useSourceStore.getState>["sourceId"]>;
const TRANSCRIPT = { words: [], sentences: [] } as unknown as Transcript;
let host: HTMLElement;
let root: Root;

const find = (id: string): HTMLElement | null => host.querySelector(`[data-testid="${id}"]`);
const click = (id: string): Promise<void> => act(() => Promise.resolve(find(id)?.click()));
const settle = (): Promise<void> => act(async () => void (await vi.dynamicImportSettled()));
const draw = (place: "reading" | "transcribing" | "downloading" | "waiting"): Promise<void> => act(() => Promise.resolve(root.render(createElement(WishCard, { place }))));
const drawScreen = async (): Promise<void> => {
  await act(() => Promise.resolve(root.render(createElement(SourceTranscript))));
  await settle();
};

beforeEach(() => {
  world.features.director = true;
  world.features.shorts_control = true;
  world.made = 0;
  world.allowanceRead = 0;
  localStorage.clear();
  wish.useWishStore.setState({ sourceId: null, saved: null, waiting: null });
  useSourceStore.setState({ status: "transcribing", sourceId: S1, transcript: null, info: null, allowance: null });
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
});
afterEach(async () => {
  await act(() => Promise.resolve(root.unmount()));
  host.remove();
});

describe("the wish card", () => {
  it("shows its title, and the waiting line only on the waiting screen", async () => {
    await draw("transcribing");
    expect(find("wish-card")?.textContent).toContain(wishCard.title);
    expect(find("wish-waiting")).toBeNull();
    expect(find("wish-make")?.textContent).toBe(wishCard.make);
    await draw("waiting");
    expect(find("wish-waiting")?.textContent).toBe(wishCard.waiting);
  });

  it("showing it writes nothing: an untouched entry stays untouched", async () => {
    wish.makeWish(S1, false);
    const before = localStorage.getItem(wish.WISH_KEY + S1);
    await draw("transcribing");
    expect(localStorage.getItem(wish.WISH_KEY + S1)).toBe(before);
    expect(wish.goesOnByItself(wish.savedWish(S1))).toBe(true);
  });

  it("a click inside the card makes the draft touched", async () => {
    wish.makeWish(S1, false);
    await draw("transcribing");
    await act(() => Promise.resolve(find("wish-card")?.click()));
    expect(wish.savedWish(S1)?.draft.touched).toBe(true);
    expect(wish.goesOnByItself(wish.savedWish(S1))).toBe(false);
  });

  it("a key inside the card makes the draft touched", async () => {
    wish.makeWish(S1, false);
    await draw("transcribing");
    await act(() => Promise.resolve(find("wish-make")?.dispatchEvent(new KeyboardEvent("keydown", { key: "Tab", bubbles: true }))));
    expect(wish.savedWish(S1)?.draft.touched).toBe(true);
  });

  it("'Make shorts' while the video transcribes only saves: asked, a new ask id, and no job is started", async () => {
    wish.makeWish(S1, false);
    await draw("transcribing");
    await click("wish-make");
    expect(wish.savedWish(S1)).toMatchObject({ asked: true });
    expect(wish.savedWish(S1)?.askId).toMatch(/^[0-9a-f]{64}$/u);
    expect(wish.goesOnByItself(wish.savedWish(S1))).toBe(true);
    expect(world.made).toBe(0);
    expect((find("wish-make") as HTMLButtonElement).disabled).toBe(true);
  });

  it("'Make shorts' on the waiting screen saves and starts the job, as today's button does", async () => {
    useSourceStore.setState({ status: "transcribed" });
    await draw("waiting");
    await click("wish-make");
    expect(wish.savedWish(S1)?.asked).toBe(true);
    expect(world.made).toBe(1);
  });

  it("a link that downloads has no source: its draft waits in memory, and nothing is on the device", async () => {
    useSourceStore.setState({ status: "idle", sourceId: null });
    await draw("downloading");
    await click("wish-make");
    expect(wish.useWishStore.getState().waiting).toMatchObject({ asked: true });
    expect(localStorage.length).toBe(0);
    expect(world.made).toBe(0);
  });
});

describe("the transcript screen", () => {
  beforeEach(() => {
    useSourceStore.setState({ status: "transcribed", transcript: TRANSCRIPT });
  });

  it("with the control on: the card, no button and no allowance line of its own", async () => {
    await drawScreen();
    expect(find("wish-card")?.getAttribute("data-place")).toBe("waiting");
    expect(find("source-make-shorts")).toBeNull();
    expect(world.allowanceRead).toBe(0);
  });

  it("with the control off: today's button, today's allowance read, and no card", async () => {
    world.features.shorts_control = false;
    await drawScreen();
    expect(find("wish-card")).toBeNull();
    expect(find("source-make-shorts")).not.toBeNull();
    expect(world.allowanceRead).toBe(1);
    await click("source-make-shorts");
    expect(world.made).toBe(1);
  });

  it("'Start over' keeps the wish as touched and not asked, so the next visit waits", async () => {
    wish.makeWish(S1, false);
    await drawScreen();
    const startOver = [...host.querySelectorAll("button")].find((button) => button.getAttribute("data-testid") === null);
    await act(() => Promise.resolve(startOver?.click()));
    await settle();
    expect(useSourceStore.getState().status).toBe("idle");
    expect(wish.savedWish(S1)).toMatchObject({ asked: false });
    expect(wish.savedWish(S1)?.draft.touched).toBe(true);
    wish.useWishStore.setState({ sourceId: null, saved: null, waiting: null });
    expect(wish.goesOnByItself(wish.restoreWish(S1))).toBe(false);
  });

  it("'Start over' with the control off writes nothing", async () => {
    world.features.shorts_control = false;
    await drawScreen();
    const startOver = [...host.querySelectorAll("button")].find((button) => button.getAttribute("data-testid") === null);
    await act(() => Promise.resolve(startOver?.click()));
    await settle();
    expect(localStorage.length).toBe(0);
  });
});
