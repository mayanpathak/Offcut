// @vitest-environment jsdom
// "Your clips and pictures" (v6.8implementation D-856 to D-862, P397): the box
// on the page over a stand-in for the store and for the one door files go
// through. What is added, named, deleted and refused; that a file dropped on it
// never starts a long video, nor the other way round; and that a page without
// the flag has nothing of it.

import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { MemoryRouter } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { broll } from "../../copy/broll";
import type { BoxItem } from "../../state/broll-store";

const flags = vi.hoisted(() => ({ layers: true }));
vi.mock("../../config/features", async (original) => {
  const real = await original<typeof import("../../config/features")>();
  return {
    ...real,
    FEATURES: {
      ...real.FEATURES,
      get layers() {
        return flags.layers;
      },
    },
  };
});
const repo = vi.hoisted(() => ({
  list: vi.fn<() => Promise<unknown[]>>(),
  rename: vi.fn<(id: string, label: string) => Promise<void>>(),
  remove: vi.fn<(id: string) => Promise<void>>(),
  usedBy: vi.fn<(id: string) => Promise<string[]>>(),
  forgetExports: vi.fn<(ids: string[]) => Promise<void>>(),
}));
vi.mock("../../persistence/assets-repo", () => ({ ...repo, LABEL_CHARS: 40 }));
const ask = vi.hoisted(() => ({ ASK_BROLL: false }));
vi.mock("../../usecases/broll-ask", () => ask);
const door = vi.hoisted(() => ({ importAsset: vi.fn<(file: Blob, signal?: AbortSignal) => Promise<unknown>>() }));
vi.mock("../../usecases/import-asset", () => door);
const source = vi.hoisted(() => ({ dropSource: vi.fn(() => Promise.resolve("started")) }));
vi.mock("../../usecases/import-source", () => ({ ...source, recheckGate: vi.fn(), takeHandOff: () => undefined }));
vi.mock("../../usecases/run-source-pipeline", () => ({ cancelSource: vi.fn() }));
vi.mock("../../usecases/continue-source", () => ({ continueSource: vi.fn(), resumeSource: vi.fn() }));
vi.mock("./LinkBox", () => ({ LinkBox: () => null }));
vi.mock("../pages/ShortsPage", () => ({ ShortsPage: () => null }));
vi.mock("./SourceTranscript", () => ({ SourceTranscript: () => null }));

const { AssetBox } = await import("./AssetBox");
const { useBrollStore } = await import("../../state/broll-store");

const A = "00000000000000aa";
const B = "00000000000000bb";
const item = (id: string, more: Record<string, unknown> = {}): BoxItem =>
  ({
    id,
    picture: false,
    width: 1280,
    height: 720,
    rotation: "r0",
    duration: 12_300,
    bytes: 1_000,
    label: "",
    thumb: new Blob(["jpeg"]),
    addedAt: 1,
    ...more,
  }) as unknown as BoxItem;
const first = useBrollStore.getState();
let host: HTMLElement;
let root: Root;
let urls: Set<string>;

const all = (id: string): HTMLElement[] => [...host.querySelectorAll<HTMLElement>(`[data-testid="${id}"]`)];
const find = (id: string): HTMLElement | undefined => all(id)[0];
const settle = (): Promise<void> => act(() => new Promise<void>((done) => setTimeout(done, 0)));
const draw = async (element: Parameters<Root["render"]>[0]): Promise<void> => {
  await act(() => Promise.resolve(root.render(element)));
  await settle();
};
const click = async (id: string, at = 0): Promise<void> => {
  await act(() => Promise.resolve(all(id)[at]?.click()));
  await settle();
};
const type = async (at: number, text: string): Promise<void> => {
  await act(() => {
    const input = all("asset-name")[at] as HTMLInputElement;
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set?.call(input, text);
    input.dispatchEvent(new Event("input", { bubbles: true }));
    return Promise.resolve();
  });
  await settle();
};
const drop = async (on: Element | undefined | null, files: File[]): Promise<boolean> => {
  const event = new Event("drop", { bubbles: true, cancelable: true });
  Object.defineProperty(event, "dataTransfer", { value: { files } });
  await act(() => Promise.resolve(on?.dispatchEvent(event)));
  await settle();
  return event.defaultPrevented;
};

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  urls = new Set();
  let made = 0;
  URL.createObjectURL = () => {
    made += 1;
    urls.add(`blob:${String(made)}`);
    return `blob:${String(made)}`;
  };
  URL.revokeObjectURL = (url) => void urls.delete(url);
  Object.defineProperty(navigator, "storage", { configurable: true, value: { persisted: () => Promise.resolve(false) } });
  vi.clearAllMocks();
  repo.list.mockResolvedValue([]);
  repo.rename.mockResolvedValue();
  repo.remove.mockResolvedValue();
  repo.usedBy.mockResolvedValue([]);
  repo.forgetExports.mockResolvedValue();
  door.importAsset.mockResolvedValue({ cancelled: true });
  flags.layers = true;
  ask.ASK_BROLL = false;
  useBrollStore.setState({ ...first }, true);
  host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
});
afterEach(async () => {
  await act(() => Promise.resolve(root.unmount()));
  host.remove();
  vi.unstubAllGlobals();
});

describe("the box", () => {
  it("empty: its title, its words and one button", async () => {
    await draw(createElement(AssetBox));
    expect(host.querySelector("h2")?.textContent).toBe(broll.box.title);
    expect(host.textContent).toContain(broll.box.hint);
    expect(find("asset-add")?.textContent).toBe(broll.box.add);
    expect([all("asset-item").length, find("asset-cancel"), find("asset-refused")]).toEqual([0, undefined, undefined]);
  });

  it("promises that names show the clips only while the AI's part is on (P412, CP 1 Q4b)", async () => {
    await draw(createElement(AssetBox));
    expect(host.textContent).not.toContain(broll.box.hintAsk);
    ask.ASK_BROLL = true;
    await draw(createElement(AssetBox));
    expect(host.textContent).toContain(broll.box.hintAsk);
    expect(host.textContent).not.toContain(broll.box.hint);
  });

  it("shows the stored items with picture, length and name, and lets the pictures go with it", async () => {
    repo.list.mockResolvedValue([item(A, { label: "coffee" }), item(B, { picture: true, duration: 0 })]);
    await draw(createElement(AssetBox));
    expect(all("asset-item").map((li) => li.textContent?.startsWith("0:12"))).toEqual([true, false]);
    expect(all("asset-name").map((input) => (input as HTMLInputElement).value)).toEqual(["coffee", ""]);
    expect(all("asset-name").map((input) => input.getAttribute("aria-label"))).toEqual([`${broll.box.label} Video, 0:12`, `${broll.box.label} Picture`]);
    expect(all("asset-delete").map((button) => button.getAttribute("aria-label"))).toEqual(["Delete: coffee", "Delete: Picture"]);
    // The browser promised nothing, and it was asked nothing new.
    expect(host.textContent).toContain(broll.box.notLasting);
    expect(urls.size).toBe(2);
    await draw(null);
    expect(urls.size).toBe(0);
  });

  it("keeps an item that was taken in while the stored ones were read", async () => {
    let answer: (rows: unknown[]) => void = () => undefined;
    repo.list.mockReturnValue(new Promise((done) => (answer = done)));
    await draw(createElement(AssetBox));
    act(() => useBrollStore.getState().ended({ item: item(B) }));
    answer([item(A)]);
    await settle();
    expect(all("asset-item").map((li) => li.dataset.id)).toEqual([A, B]);
  });

  it("keeps a name as it is typed, and only the newest when they come fast", async () => {
    repo.list.mockResolvedValue([item(A)]);
    await draw(createElement(AssetBox));
    let written: () => void = () => undefined;
    repo.rename.mockReturnValueOnce(new Promise((done) => (written = done)));
    await type(0, "c");
    await type(0, "co");
    await type(0, "coffee ");
    expect((find("asset-name") as HTMLInputElement).value).toBe("coffee ");
    written();
    await settle();
    expect(repo.rename.mock.calls).toEqual([[A, "c"], [A, "coffee "]]);
    expect((find("asset-name") as HTMLInputElement).maxLength).toBe(40);
  });

  it("says how many are being added, cancels them, and says why one was refused", async () => {
    await draw(createElement(AssetBox));
    const signals: (AbortSignal | undefined)[] = [];
    door.importAsset.mockImplementation((_file, signal) => {
      useBrollStore.getState().started();
      signals.push(signal);
      return Promise.resolve(undefined);
    });
    await drop(find("asset-box"), [new File(["a"], "a.mp4"), new File(["b"], "b.mp4")]);
    expect(find("asset-line")?.textContent).toBe(broll.box.adding(2));
    await click("asset-cancel");
    expect(signals.map((signal) => signal?.aborted)).toEqual([true, true]);
    act(() => {
      useBrollStore.getState().ended(null);
      useBrollStore.getState().ended({ refused: "too_long" });
    });
    expect(find("asset-line")?.textContent).toBe("");
    expect(find("asset-refused")?.textContent).toBe(broll.box.refused.too_long);
    // The next one is not cancelled by the last Cancel.
    await drop(find("asset-box"), [new File(["c"], "c.mp4")]);
    expect(signals[2]?.aborted).toBe(false);
  });

  it("deletes at once what no short shows; asks for the rest, and lets their kept exports go", async () => {
    repo.list.mockResolvedValue([item(A, { label: "coffee" }), item(B)]);
    await draw(createElement(AssetBox));
    await click("asset-delete", 1);
    expect(repo.remove.mock.calls).toEqual([[B]]);
    expect(document.activeElement).toBe(find("asset-box"));

    const users = ["one", "two", "three"];
    repo.usedBy.mockResolvedValue(users);
    await click("asset-delete", 0);
    expect(find("asset-question")?.textContent).toContain("3 shorts use this clip. They will show you instead.");
    expect(document.activeElement).toBe(find("asset-keep"));
    await click("asset-keep");
    expect([all("asset-item").length, find("asset-question")]).toEqual([1, undefined]);
    await click("asset-delete", 0);
    await click("asset-delete-used");
    expect(repo.remove.mock.calls).toEqual([[B], [A]]);
    expect(repo.forgetExports.mock.calls.at(-1)).toEqual([users]);
    expect(all("asset-item").length).toBe(0);
  });

  it("a name still being written never comes after the deletion", async () => {
    repo.list.mockResolvedValue([item(A)]);
    await draw(createElement(AssetBox));
    let written: () => void = () => undefined;
    repo.rename.mockReturnValueOnce(new Promise((done) => (written = done)));
    await type(0, "c");
    await type(0, "coffee");
    await click("asset-delete", 0);
    expect(repo.remove).not.toHaveBeenCalled();
    written();
    await settle();
    expect(repo.rename.mock.calls).toEqual([[A, "c"]]);
    expect(repo.remove.mock.calls).toEqual([[A]]);
  });

  it("in the picker a picture is a button that chooses, and the box has no title", async () => {
    repo.list.mockResolvedValue([item(A, { label: "coffee" })]);
    const chosen = vi.fn();
    await draw(createElement(AssetBox, { onChoose: chosen }));
    expect([host.querySelector("h2"), find("asset-choose")?.getAttribute("aria-label")]).toEqual([null, "coffee"]);
    await click("asset-choose");
    expect((chosen.mock.calls[0]?.[0] as BoxItem).id).toBe(A);
  });
});

describe("an item the open short shows", () => {
  it("its file is let go before it is removed, and the preview draws again (D-861)", async () => {
    const { createAssetBox } = await import("../../usecases/asset-box");
    const { useClipStore } = await import("../../state/clip-store");
    const did: string[] = [];
    const say = (what: string) => () => Promise.resolve(void did.push(what));
    repo.remove.mockImplementation(say("remove"));
    repo.forgetExports.mockImplementation(say("exports"));
    const box = createAssetBox({ flags: { layers: true }, importAsset: door.importAsset as never, repo: repo as never, persisted: () => Promise.resolve(true), letGo: say("let go"), redraw: say("redraw") });
    await box.deleteItem(A);
    const { edit } = useClipStore.getState();
    useClipStore.setState({ edit: { ...edit, broll: [{ id: "1", asset: { id: A } }] as never } });
    await box.deleteItem(A);
    useClipStore.setState({ edit });
    expect(did).toEqual(["remove", "exports", "let go", "remove", "exports", "redraw"]);
  });
});

describe("the long page", () => {
  const page = async (): Promise<void> => {
    vi.resetModules();
    const { LongPage } = await import("../pages/LongPage");
    await draw(createElement(MemoryRouter, null, createElement(LongPage, { appPath: "/app", accountPath: "/account" })));
    for (let i = 0; i < 20 && flags.layers && find("asset-box") === undefined; i += 1) {
      await act(() => new Promise((done) => setTimeout(done, 50)));
    }
  };

  it("a file dropped on the box starts no long video, and one dropped on the zone is no clip", async () => {
    await page();
    expect(await drop(find("asset-add"), [new File(["a"], "a.mp4")])).toBe(true);
    expect([door.importAsset.mock.calls.length, source.dropSource.mock.calls.length]).toEqual([1, 0]);
    expect(await drop(find("drop-zone"), [new File(["b"], "b.mp4")])).toBe(true);
    expect([door.importAsset.mock.calls.length, source.dropSource.mock.calls.length]).toEqual([1, 1]);
  });

  it("without the flag it has no node of it, and reads nothing", async () => {
    await page();
    const withBox = host.innerHTML;
    const box = find("asset-box")?.outerHTML ?? "";
    await act(() => Promise.resolve(root.unmount()));
    root = createRoot(host);
    repo.list.mockClear();
    flags.layers = false;
    await page();
    await settle();
    expect(box).not.toBe("");
    expect(host.innerHTML).toBe(withBox.replace(box, ""));
    expect(repo.list).not.toHaveBeenCalled();
  });
});
