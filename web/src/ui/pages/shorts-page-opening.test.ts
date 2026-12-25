// @vitest-environment jsdom
// V6.9 P454 (D-957; D-938): from the press on Open until the short is open, the list's store says that a short is
// being opened, so the gate of a later batch ("Ask for more shorts", a pick, the rules) holds: the press waits
// for the queue to let go of the short in hand, and `open` is set only after that. With `shorts_control` off the
// store is not written.

import { act, createElement } from "react";
import { createRoot } from "react-dom/client";
import { MemoryRouter } from "react-router";
import { afterEach, describe, expect, it, vi } from "vitest";

import type { ListedShort } from "../../state/shorts-store";

type World = { control: boolean; opened: number[]; end: (outcome: string) => void };
const w = vi.hoisted((): World => ({ control: true, opened: [], end: () => undefined }));

vi.mock("../../config/features", async (actual) => {
  const real = await actual<typeof import("../../config/features")>();
  return {
    ...real,
    FEATURES: Object.defineProperty({ ...real.FEATURES, layers: false }, "shorts_control", { get: () => w.control, enumerable: true }),
  };
});
vi.mock("../../usecases/open-short", () => ({
  openShortFromList: (shortId: number) => {
    w.opened.push(shortId);
    return new Promise<string>((resolve) => {
      w.end = resolve;
    });
  },
}));
vi.mock("../../usecases/run-source-pipeline", () => ({ cancelSource: () => Promise.resolve() }));
vi.mock("../components/ExportShortsBar", () => ({ ExportShortsBar: () => null }));
vi.mock("../components/FirstRunNote", () => ({ FirstRunNote: () => null }));
vi.mock("../components/MoreCard", () => ({ MoreCard: () => null, KeepFileNote: () => null }));
vi.mock("../components/ShortCard", () => ({
  ShortCard: (props: { row: ListedShort; onOpen: (row: ListedShort) => void }) =>
    createElement("li", null, createElement("button", { "data-testid": "open", onClick: () => props.onOpen(props.row) }, "Open")),
}));

const { ShortsPage } = await import("./ShortsPage");
const { useShortsStore } = await import("../../state/shorts-store");
const { useSourceStore } = await import("../../state/source-store");

const ROW = { sourceId: "s1", shortId: 2, clipId: "c2", state: "ready", kept: false, deleted: false, spec: { id: 2, title: "t", assembly: { parts: [] }, ranges: [], source: { kind: "model" } } } as unknown as ListedShort;

async function press(): Promise<{ host: HTMLElement; unmount: () => void }> {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  useSourceStore.setState({ status: "preparing_shorts", sourceId: "s1" as never });
  useShortsStore.getState().setRows("s1" as never, [ROW]);
  const host = document.createElement("div");
  const root = createRoot(host);
  await act(async () => {
    root.render(createElement(MemoryRouter, null, createElement(ShortsPage, { appPath: "/app" })));
    await Promise.resolve();
  });
  await act(async () => {
    host.querySelector<HTMLButtonElement>('[data-testid="open"]')?.click();
    await Promise.resolve();
  });
  return { host, unmount: () => act(() => root.unmount()) };
}

afterEach(() => {
  useShortsStore.getState().clear();
  useShortsStore.getState().setOpening(false);
  w.opened.length = 0;
  w.control = true;
});

describe("the list page, a short being opened (V6.9 P454)", () => {
  it.each(["opened", "failed", "ignored"])("says so from the press until the opening has ended (%s)", async (outcome) => {
    const page = await press();
    expect(w.opened).toEqual([2]);
    // The open waits (for the queue): no short is open yet, and the store already holds a later batch back.
    expect(useShortsStore.getState().open).toBeNull();
    expect(useShortsStore.getState().opening).toBe(true);
    await act(async () => {
      w.end(outcome);
      await Promise.resolve();
    });
    expect(useShortsStore.getState().opening).toBe(false);
    page.unmount();
  });

  it("with shorts_control off the store is not written", async () => {
    w.control = false;
    let writes = 0;
    const stop = useShortsStore.subscribe((now, before) => {
      writes += now.opening === before.opening ? 0 : 1;
    });
    const page = await press();
    expect(w.opened).toEqual([2]);
    await act(async () => {
      w.end("opened");
      await Promise.resolve();
    });
    stop();
    expect(writes).toBe(0);
    page.unmount();
  });
});
