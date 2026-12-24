// @vitest-environment jsdom
// V6.9 P441 (plan §12 "The list of shorts", D-939): the block above the list with `shorts_control` on. Each note
// in its words from `copy/control.ts`; the note is the wish entry's, so it is there after a reload; the three
// buttons are drawn and disabled until their prompts; a ready list with no short is the list page with the
// control on, and today's empty screen with it off.

import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { MemoryRouter } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { listNote, wishCard } from "../../copy/control";
import { shortsCopy } from "../../copy/shorts";
import type { AskNote } from "../../state/more-store";
import type { ListedShort } from "../../state/shorts-store";

const world = vi.hoisted(() => ({ control: true }));
vi.mock("../../config/features", async (actual) => {
  const real = await actual<typeof import("../../config/features")>();
  return { ...real, FEATURES: Object.defineProperties({ ...real.FEATURES, director: true, long_video: true }, { shorts_control: { get: () => world.control } }) };
});
// What the pages reach beside the list's block.
vi.mock("../../usecases/import-source", () => ({ dropSource: vi.fn(), recheckGate: vi.fn(), takeHandOff: () => undefined }));
vi.mock("../../usecases/run-source-pipeline", () => ({ cancelSource: vi.fn() }));
vi.mock("../../usecases/continue-source", () => ({ continueSource: vi.fn(), resumeSource: vi.fn() }));
vi.mock("../../usecases/open-short", () => ({ openShortFromList: vi.fn() }));
vi.mock("./SourceGate", () => ({ SourceGate: () => null }));
vi.mock("./SourceProgress", () => ({ SourceProgress: () => null }));
vi.mock("./SourceTranscript", () => ({ SourceTranscript: () => null }));
vi.mock("./ExportShortsBar", () => ({ ExportShortsBar: () => null }));
vi.mock("./FirstRunNote", () => ({ FirstRunNote: () => null }));
vi.mock("./ShortCard", () => ({ ShortCard: () => null }));
// P442: the meter's numbers are set in its store here; the block's own read asks no server.
const meterReads = vi.hoisted(() => ({ count: 0 }));
vi.mock("../../usecases/read-meter", () => ({
  readMeter: () => {
    meterReads.count += 1;
    return Promise.resolve(null);
  },
}));

const { MoreCard, noteText } = await import("./MoreCard");
const { LongPage } = await import("../pages/LongPage");
const { useSourceStore } = await import("../../state/source-store");
const { useShortsStore } = await import("../../state/shorts-store");
const wish = await import("../../state/wish-store");
const { useMeterStore } = await import("../../state/meter-store");

const S1 = "s1" as NonNullable<ReturnType<typeof useSourceStore.getState>["sourceId"]>;
let host: HTMLElement;
let root: Root;

const find = (id: string): HTMLElement | null => host.querySelector(`[data-testid="${id}"]`);
const settle = (): Promise<void> => act(async () => void (await vi.dynamicImportSettled()));
const note = (patch: Partial<AskNote>): AskNote => ({ asked: 8, got: 8, leftOutLength: 0, leftOutHave: 0, topic: null, why: "answered", ...patch });
const row = (kind: "rules" | "model", deleted = false): ListedShort =>
  ({ sourceId: S1, shortId: 0, spec: { source: { kind } }, clipId: "c", state: "ready", kept: false, deleted }) as unknown as ListedShort;

/** The entry as `directSource` leaves it when the shorts are stored. */
function stored(saved: AskNote | null): void {
  wish.makeWish(S1, false);
  wish.storedWish(S1, saved);
}
const draw = (): Promise<void> => act(() => Promise.resolve(root.render(createElement(MoreCard))));
const lines = (): string[] => [...(find("list-note")?.querySelectorAll("p") ?? [])].map((line) => line.textContent);

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  world.control = true;
  localStorage.clear();
  wish.useWishStore.setState({ sourceId: null, saved: null, waiting: null });
  useSourceStore.setState({ status: "shorts_ready", sourceId: S1 });
  useShortsStore.setState({ rows: [] });
  useMeterStore.setState({ on: null, usage: null, unused: null });
  meterReads.count = 0;
  host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
});
afterEach(async () => {
  await act(() => Promise.resolve(root.unmount()));
  host.remove();
  vi.unstubAllGlobals();
});

describe("what the list says (P441)", () => {
  it.each([
    ["fewer found, on a topic", note({ asked: 10, got: 4, topic: "pricing" }), ['You asked for 10. The video talks about "pricing" in 4 places, so here are 4.']],
    ["one found, on a topic", note({ asked: 3, got: 1, topic: "pricing" }), ['You asked for 3. The video talks about "pricing" in 1 place, so here is 1.']],
    ["fewer found, no topic", note({ asked: 8, got: 3 }), ["You asked for 8. Here are 3."]],
    ["none, on a topic", note({ got: 0, topic: "sailing" }), ['This video does not talk about "sailing".']],
    ["none, no topic", note({ got: 0 }), ["Nothing in this video fits what you asked."]],
    [
      "left out for length",
      note({ asked: 8, got: 5, leftOutLength: 2 }),
      ["You asked for 8. Here are 5.", "2 were left out: they could not be cut to that length without stopping mid-thought."],
    ],
    ["left out as already there", note({ asked: 8, got: 6, leftOutHave: 1 }), ["You asked for 8. Here are 6.", "1 was left out: you already have that moment."]],
    ["the AI could not be reached", note({ got: 0, why: "unreachable" }), ["The AI could not be reached."]],
    ["too large", note({ got: 0, why: "too_large" }), ["This video is too long to ask about in one go. Choose a part of it."]],
    ["after 'I will pick them myself'", note({ asked: 0, got: 0, why: "picking" }), ["No shorts yet. Pick one from the transcript, or ask for some."]],
    ["the AI switch off", note({ got: 0, why: "off" }), [wishCard.cannotAsk.off]],
    ["signed out", note({ got: 0, why: "signed_out" }), [wishCard.cannotAsk.signed_out]],
    ["offline", note({ got: 0, why: "offline" }), [wishCard.cannotAsk.offline]],
  ])("%s", async (_name, saved, words) => {
    stored(saved);
    await draw();
    expect(lines()).toEqual(words);
    expect(find("list-note")?.getAttribute("data-why")).toBe(saved.why);
    expect(find("list-note")?.getAttribute("role")).toBe("status");
  });

  it("the limit's words hold the number when the page knows it, and read well without", () => {
    expect(noteText({ key: "limit" })).toBe(
      "You have used this month's requests. They come back on the 1st. You can still pick shorts yourself, or get the best moments without AI.",
    );
    expect(listNote.limit(100)).toContain("this month's 100 requests");
  });

  it("says nothing when everything asked for came back, and when there is no note", async () => {
    stored(note({ asked: 3, got: 3 }));
    await draw();
    expect(find("list-note")).toBeNull();
    stored(null);
    await draw();
    expect(find("list-note")).toBeNull();
    expect(find("more-card")).not.toBeNull();
  });

  it("the note comes back after a reload, from the wish's entry on the device", async () => {
    stored(note({ got: 0, topic: "sailing" }));
    wish.useWishStore.setState({ sourceId: null, saved: null, waiting: null });
    wish.restoreWish(S1);
    await draw();
    expect(lines()).toEqual(['This video does not talk about "sailing".']);
  });

  it("without the meter nothing is said of what was used", async () => {
    stored(note({ got: 0, topic: "sailing" }));
    await draw();
    expect(meterReads.count).toBe(1);
    expect(host.textContent).not.toContain(listNote.used);
    stored(note({ got: 0, why: "unreachable" }));
    await draw();
    expect(host.textContent).not.toMatch(/was used/u);
    // The meter on, and whether the count moved not known: still nothing.
    await act(() => Promise.resolve(useMeterStore.setState({ on: true, unused: null })));
    expect(host.textContent).not.toMatch(/was used/u);
  });

  it("P442: with the meter on, an answer with nothing in it says that the request was used", async () => {
    useMeterStore.setState({ on: true });
    stored(note({ got: 0, topic: "sailing" }));
    await draw();
    expect(lines()).toEqual(['This video does not talk about "sailing". This request was used.']);
    stored(note({ got: 0 }));
    await draw();
    expect(lines()).toEqual(["Nothing in this video fits what you asked. This request was used."]);
  });

  it("P442 (D-930): 'Nothing was used.' only when the count was read and did not move", async () => {
    stored(note({ got: 0, why: "unreachable" }));
    useMeterStore.setState({ on: true, unused: true });
    await draw();
    expect(lines()).toEqual(["The AI could not be reached. Nothing was used."]);
    await act(() => Promise.resolve(useMeterStore.setState({ unused: false })));
    expect(lines()).toEqual(["The AI could not be reached."]);
  });

  it("P442: the limit's note holds the month's number, and at the money stop says that the AI is paused", async () => {
    stored(note({ got: 0, why: "limit" }));
    useMeterStore.setState({ on: true, usage: { requests: { used: 100, limit: 100 }, styling: { used: 0, limit: 300 }, stopped: false } });
    await draw();
    expect(lines()).toEqual(["You have used this month's 100 requests. They come back on the 1st. You can still pick shorts yourself, or get the best moments without AI."]);
    await act(() => Promise.resolve(useMeterStore.setState({ usage: { requests: { used: 2, limit: 100 }, styling: { used: 0, limit: 300 }, stopped: true } })));
    expect(lines()).toEqual(["The AI is paused for this account until the 1st. You can still pick shorts yourself, edit and export."]);
  });
});

describe("the list's buttons (P441)", () => {
  const buttons = (): [string, boolean][] => [...host.querySelectorAll("button")].map((button) => [button.textContent, button.disabled]);

  it("three on a list with no short, drawn and disabled until their prompts", async () => {
    stored(note({ asked: 0, got: 0, why: "picking" }));
    await draw();
    expect(buttons()).toEqual([
      ["Ask for more shorts", true],
      ["Pick a short yourself", true],
      ["Best moments without AI", true],
    ]);
  });

  it("'Best moments without AI' is offered only while the list holds no short the rules chose", async () => {
    stored(null);
    useShortsStore.setState({ rows: [row("model")] });
    await draw();
    expect(find("more-rules")).not.toBeNull();
    await act(() => Promise.resolve(useShortsStore.setState({ rows: [row("model"), row("rules")] })));
    expect(find("more-rules")).toBeNull();
    expect(find("more-ask")).not.toBeNull();
    // A rules' short the person deleted is not in the list any more.
    await act(() => Promise.resolve(useShortsStore.setState({ rows: [row("model"), row("rules", true)] })));
    expect(find("more-rules")).not.toBeNull();
  });
});

describe("a ready list with no short (P441, D-939)", () => {
  const page = (): Promise<void> =>
    act(() => Promise.resolve(root.render(createElement(MemoryRouter, null, createElement(LongPage, { appPath: "/app", accountPath: "/account" })))));

  it("with the control on: the list page with its note and its buttons, not the empty screen", async () => {
    stored(note({ got: 0, why: "unreachable" }));
    await page();
    await settle();
    expect(find("shorts-empty")).toBeNull();
    expect(find("shorts-page")?.getAttribute("data-status")).toBe("shorts_ready");
    expect(lines()).toEqual(["The AI could not be reached."]);
    expect(find("more-ask")).not.toBeNull();
    expect(find("shorts-list")?.children).toHaveLength(0);
  });

  it("with the control off: today's empty screen, and nothing of the block", async () => {
    world.control = false;
    await page();
    await settle();
    expect(find("shorts-empty")?.textContent).toContain(shortsCopy.empty);
    expect(find("shorts-page")).toBeNull();
    expect(find("more-card")).toBeNull();
  });
});
