// @vitest-environment jsdom
// V6.9 P441 (plan §12 "The list of shorts", D-939): the block above the list with `shorts_control` on. Each note
// in its words from `copy/control.ts`; the note is the wish entry's, so it is there after a reload; the three
// buttons; a ready list with no short is the list page with the control on, and today's empty screen with it
// off. P444: "Ask for more shorts" opens the card (the line first, the first card's controls, the counter), "Best
// moments without AI" is a later batch; both are held back with one line of why (D-938); while a batch runs
// the block says where it stands; the page holds "Start over" back, and the file note has the control's words.

import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { MemoryRouter } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { listNote, meterCopy, moreCard, wishCard } from "../../copy/control";
import { messages } from "../../copy/messages";
import { shortsCopy } from "../../copy/shorts";
import type { AskNote } from "../../state/more-store";
import type { ListedShort } from "../../state/shorts-store";

const world = vi.hoisted(() => ({ control: true }));
vi.mock("../../config/features", async (actual) => {
  const real = await actual<typeof import("../../config/features")>();
  return { ...real, FEATURES: Object.defineProperties({ ...real.FEATURES, director: true, long_video: true, ai_plan: true }, { shorts_control: { get: () => world.control } }) };
});
// What the pages reach beside the list's block.
vi.mock("../../usecases/import-source", () => ({ dropSource: vi.fn(), recheckGate: vi.fn(), takeHandOff: () => undefined }));
vi.mock("../../usecases/run-source-pipeline", () => ({ cancelSource: vi.fn() }));
// P444: the batches themselves are `ask-more.test.ts`'; here the real gate, and what the block calls.
const more = vi.hoisted(() => ({ calls: [] as unknown[][], restored: 0, given: "taken" }));
vi.mock("../../usecases/ask-more", async (actual) => {
  const real = await actual<typeof import("../../usecases/ask-more")>();
  const call =
    (name: string) =>
    (...given: unknown[]) => {
      more.calls.push([name, ...given]);
      return Promise.resolve();
    };
  return {
    moreBlock: real.moreBlock,
    askMore: call("askMore"),
    rulesMore: call("rulesMore"),
    cancelMore: call("cancelMore"),
    retryMore: call("retryMore"),
    restoreMore: () => {
      more.restored += 1;
      return Promise.resolve();
    },
    giveFile: (file: File) => {
      more.calls.push(["giveFile", file.name]);
      return Promise.resolve(more.given);
    },
  };
});
vi.mock("../../usecases/continue-source", () => ({ continueSource: vi.fn(), resumeSource: vi.fn() }));
vi.mock("../../usecases/open-short", () => ({ openShortFromList: vi.fn() }));
vi.mock("./SourceGate", () => ({ SourceGate: () => null }));
vi.mock("./SourceProgress", () => ({ SourceProgress: () => null }));
vi.mock("./SourceTranscript", () => ({ SourceTranscript: () => null }));
vi.mock("./ExportShortsBar", () => ({ ExportShortsBar: () => null }));
vi.mock("./FirstRunNote", () => ({ FirstRunNote: () => null }));
vi.mock("./ShortCard", () => ({ ShortCard: () => null }));
// P447: the picker itself is `transcript-picker.test.ts`'; here that the block opens it, holds it back and closes it.
vi.mock("./TranscriptPicker", () => ({
  TranscriptPicker: ({ held, onClose }: { held: boolean; onClose: () => void }) =>
    createElement("div", { "data-testid": "picker-stub", "data-held": String(held) }, createElement("button", { "data-testid": "picker-stub-close", onClick: onClose })),
}));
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
const { useMoreStore } = await import("../../state/more-store");
const { useClipStore } = await import("../../state/clip-store");
const { useAuthStore } = await import("../../state/auth-store");
const { usePlanStore } = await import("../../state/plan-store");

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
  useShortsStore.setState({ rows: [], open: null, opening: false, exporting: null, later: false });
  useMeterStore.setState({ on: null, usage: null, unused: null });
  useMoreStore.setState({ phase: { kind: "idle" }, waits: false, given: null });
  useClipStore.setState({ status: "idle" });
  useAuthStore.setState({ status: "signed_in", email: "a@example.invalid", accessToken: "token" });
  usePlanStore.setState({ switchOn: true });
  more.calls.length = 0;
  more.restored = 0;
  more.given = "taken";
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

  it("three on a list with no short, all alive: asking and the rules' batch (P444), the picker (P447)", async () => {
    stored(note({ asked: 0, got: 0, why: "picking" }));
    await draw();
    expect(buttons()).toEqual([
      ["Ask for more shorts", false],
      ["Pick a short yourself", false],
      ["Best moments without AI", false],
    ]);
    expect(find("more-why")).toBeNull();
  });

  const press = (id: string): Promise<void> => act(() => Promise.resolve(find(id)?.click()));

  it("'Pick a short yourself' opens the picker, and 'Ask for more shorts' puts the card in its place (P447)", async () => {
    stored(null);
    await draw();
    await press("more-pick");
    await act(() => Promise.resolve());
    expect(find("picker-stub")?.getAttribute("data-held")).toBe("false");
    expect((find("more-pick") as HTMLButtonElement).disabled).toBe(true);
    await press("more-ask");
    expect(find("picker-stub")).toBeNull();
    expect(find("more-form")).not.toBeNull();
    await press("more-pick");
    await act(() => Promise.resolve());
    expect(find("more-form")).toBeNull();
    // The picker's own "Cancel".
    await press("picker-stub-close");
    expect(find("picker-stub")).toBeNull();
  });

  it("'No shorts yet. Pick one…' is said only while the list has none: after a pick it is gone (P447)", async () => {
    stored(note({ asked: 0, got: 0, why: "picking" }));
    await draw();
    expect(lines()).toEqual(["No shorts yet. Pick one from the transcript, or ask for some."]);
    await act(() => Promise.resolve(useShortsStore.setState({ rows: [{ ...row("rules"), picked: true }] })));
    expect(find("list-note")).toBeNull();
  });

  it("the picker stays while its batch runs, held back, so a refusal is shown where the pick was made (P447)", async () => {
    stored(null);
    await draw();
    await press("more-pick");
    await act(() => Promise.resolve());
    await act(() => {
      useMoreStore.setState({ phase: { kind: "copying" } });
      return Promise.resolve();
    });
    expect(find("picker-stub")?.getAttribute("data-held")).toBe("true");
    expect(find("more-status")).not.toBeNull();
  });

  it("the picker is held back like every later batch: not opened while a short is open (D-938)", async () => {
    stored(null);
    useShortsStore.setState({ open: 0 });
    await draw();
    expect((find("more-pick") as HTMLButtonElement).disabled).toBe(true);
    expect(find("more-why")?.textContent).toBe(moreCard.blocked.open);
  });

  it("a hand-picked short is the person's, not one the rules chose", async () => {
    stored(null);
    useShortsStore.setState({ rows: [{ ...row("rules"), picked: true }] });
    await draw();
    expect(find("more-rules")).not.toBeNull();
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

describe("the 'Ask for more' card (P444)", () => {
  const click = (id: string): Promise<void> => act(() => Promise.resolve(find(id)?.click()));
  const type = (id: string, value: string): Promise<void> =>
    act(() => {
      const input = find(id);
      if (input instanceof HTMLInputElement) {
        Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set?.call(input, value);
        input.dispatchEvent(new Event("input", { bubbles: true }));
      }
      return Promise.resolve();
    });

  it("opens with the line to type in first, the first card's controls under it and the counter", async () => {
    stored(null);
    useSourceStore.setState({ info: { duration: 600_000 } as never });
    useMeterStore.setState({ on: true, usage: { requests: { used: 3, limit: 100 }, styling: { used: 0, limit: 300 }, stopped: false }, unused: null });
    await draw();
    expect(find("more-form")).toBeNull();
    await click("more-ask");
    const form = find("more-form");
    expect(form?.querySelector("h3")?.textContent).toBe("What else do you want from this video?");
    const fields = [...(form?.querySelectorAll("input, select") ?? [])].map((field) => field.getAttribute("data-testid"));
    // P451: the summary's tick box (no test id of its own: its label holds it) stands above "How many".
    expect(fields).toEqual(["wish-line", "wish-from", "wish-to", null, "wish-count", "wish-length", "wish-topic"]);
    expect(find("wish-summary")?.querySelector("input")?.type).toBe("checkbox");
    // P451: the form repeats way 2's controls, and with them the line that the AI may miss places.
    expect(form?.contains(find("wish-may-miss"))).toBe(true);
    expect(find("wish-may-miss")?.textContent).toBe("The AI may miss places.");
    expect(find("more-summary-used")).toBeNull();
    await act(() => Promise.resolve(find("wish-summary")?.querySelector("input")?.click()));
    expect(find("more-summary-used")?.textContent).toBe(meterCopy.summaryUsed);
    await act(() => Promise.resolve(find("wish-summary")?.querySelector("input")?.click()));
    expect(find("more-summary-used")).toBeNull();
    const line = find("wish-line");
    expect(line?.getAttribute("placeholder")).toBe("a 90-second short about pricing");
    expect(line?.getAttribute("aria-labelledby")).toBe(form?.querySelector("h3")?.id);
    expect(find("meter-line")?.textContent).toBe(meterCopy.counter(97, 100));
    expect(find("more-uses")?.textContent).toBe(meterCopy.uses);
    // While the card is open its button is not offered a second time.
    expect((find("more-ask") as HTMLButtonElement).disabled).toBe(true);
  });

  it("'Make shorts' asks with what was typed, read on the device, and closes the card", async () => {
    stored(null);
    useSourceStore.setState({ info: { duration: 600_000 } as never });
    await draw();
    await click("more-ask");
    await type("wish-line", "2 shorts about pricing");
    await type("wish-topic", "pricing");
    await click("more-make");
    expect(more.calls).toHaveLength(1);
    expect(more.calls[0]?.[0]).toBe("askMore");
    expect(more.calls[0]?.[1]).toMatchObject({ count: 2, topic: "pricing", text: "2 shorts about pricing" });
    expect(find("more-form")).toBeNull();
  });

  it("'Cancel' closes the card and asks nothing; 'Best moments without AI' starts the rules' batch", async () => {
    stored(null);
    await draw();
    await click("more-ask");
    await click("more-close");
    expect(find("more-form")).toBeNull();
    expect(more.calls).toEqual([]);
    await click("more-rules");
    expect(more.calls).toEqual([["rulesMore"]]);
  });

  it.each([
    ["a short is open", () => useShortsStore.setState({ open: 2 }), moreCard.blocked.open],
    ["a short is being opened and still waits for the queue (P454)", () => useShortsStore.setState({ opening: true }), moreCard.blocked.open],
    ["an export runs", () => useShortsStore.setState({ exporting: { phase: "running", shortIds: [0], skipped: 0, at: 1, done: 0, failed: [] } }), moreCard.blocked.exporting],
    ["the first list is being copied", () => useSourceStore.setState({ status: "copying_parts" }), moreCard.blocked.making],
    ["a clip is importing", () => useClipStore.setState({ status: "importing" }), moreCard.blocked.clip],
  ])("while %s both are disabled, with one line of why", async (_name, make, words) => {
    stored(null);
    make();
    await draw();
    expect((find("more-ask") as HTMLButtonElement).disabled).toBe(true);
    expect((find("more-rules") as HTMLButtonElement).disabled).toBe(true);
    expect(find("more-why")?.textContent).toBe(words);
  });

  it("when the AI cannot be asked, asking is disabled with the reason, and the rules' batch still works", async () => {
    stored(null);
    useAuthStore.setState({ status: "anonymous", email: null, accessToken: null });
    await draw();
    expect((find("more-ask") as HTMLButtonElement).disabled).toBe(true);
    expect((find("more-rules") as HTMLButtonElement).disabled).toBe(false);
    expect(find("more-why")?.textContent).toBe(wishCard.cannotAsk.signed_out);
  });

  it("at the limit asking is disabled with the limit's words, and the rules' batch still works", async () => {
    stored(null);
    useMeterStore.setState({ on: true, usage: { requests: { used: 100, limit: 100 }, styling: { used: 0, limit: 300 }, stopped: false }, unused: null });
    await draw();
    expect((find("more-ask") as HTMLButtonElement).disabled).toBe(true);
    expect((find("more-rules") as HTMLButtonElement).disabled).toBe(false);
    expect(find("more-why")?.textContent).toBe(meterCopy.limit(100));
  });

  it("while a batch asks and copies it says where it stands, and that it waits for the short in hand", async () => {
    stored(null);
    useMoreStore.setState({ phase: { kind: "asking" }, waits: true });
    await draw();
    expect(find("more-status")?.textContent).toContain(moreCard.waits);
    // Its own batch is not a reason to read under the buttons.
    expect(find("more-why")).toBeNull();
    expect((find("more-ask") as HTMLButtonElement).disabled).toBe(true);
    await act(() => Promise.resolve(useMoreStore.setState({ waits: false })));
    expect(find("more-status")?.textContent).toContain(messages.long.stage.directing);
    await act(() => Promise.resolve(useMoreStore.setState({ phase: { kind: "copying" } })));
    expect(find("more-status")?.textContent).toContain(messages.long.stage.copying);
    await click("more-cancel");
    expect(more.calls).toEqual([["cancelMore"]]);
  });

  it.each([
    ["copy", "The new shorts could not be cut from the video."],
    ["no_room", "There is not enough room on this device."],
    ["file", "The video could not be read."],
  ] as const)("a later batch that failed (%s) has its words, 'Try again' and 'Cancel'", async (why, words) => {
    stored(null);
    useMoreStore.setState({ phase: { kind: "failed", why } });
    await draw();
    expect(find("more-failed")?.textContent).toBe(words);
    expect(find("more-retry")?.textContent).toBe("Try again");
    await click("more-retry");
    await click("more-cancel");
    expect(more.calls).toEqual([["retryMore"], ["cancelMore"]]);
  });

  it("new shorts that wait for the original video say so, with 'Choose the video' and 'Cancel' (P445)", async () => {
    stored(null);
    useMoreStore.setState({ phase: { kind: "need_file", rows: 2 } });
    await draw();
    expect(find("more-file")?.textContent).toBe("To cut new shorts, Offcut needs the original video again.");
    expect(find("more-file-choose")?.textContent).toBe("Choose the video");
    expect(find("more-cancel")).not.toBeNull();
    expect(find("more-file-different")).toBeNull();
  });

  const choose = (name: string): Promise<void> =>
    act(async () => {
      const input = find("more-file-input");
      if (input instanceof HTMLInputElement) {
        Object.defineProperty(input, "files", { configurable: true, value: [new File(["x"], name, { type: "video/mp4" })] });
        input.dispatchEvent(new Event("change", { bubbles: true }));
      }
      await Promise.resolve();
    });

  it("P445: the video chosen is handed to the batch; a different file is refused in words, until the right one comes", async () => {
    stored(null);
    useMoreStore.setState({ phase: { kind: "need_file", rows: 2 } });
    await draw();
    more.given = "different";
    await choose("other.mp4");
    expect(find("more-file-different")?.textContent).toBe("That is a different file. Choose the same video.");
    more.given = "taken";
    await choose("same.mp4");
    expect(find("more-file-different")).toBeNull();
    expect(more.calls).toEqual([
      ["giveFile", "other.mp4"],
      ["giveFile", "same.mp4"],
    ]);
  });

  it("P445: shown again, the block looks for rows a reload left waiting", async () => {
    stored(null);
    await draw();
    expect(more.restored).toBe(1);
  });

  it("the rules' batch with nothing new says that the list has these moments", async () => {
    stored(note({ asked: 0, got: 0, rules: true }));
    await draw();
    expect(lines()).toEqual(["You already have these moments."]);
  });
});

describe("the list page during a later batch (P444, D-929, D-938)", () => {
  const page = (): Promise<void> =>
    act(() => Promise.resolve(root.render(createElement(MemoryRouter, null, createElement(LongPage, { appPath: "/app", accountPath: "/account" })))));
  const startOver = (): HTMLButtonElement | undefined => [...host.querySelectorAll("button")].find((button) => button.textContent === messages.editor.startOver);

  it("'Start over' is held back while a later batch asks or copies", async () => {
    stored(null);
    await page();
    await settle();
    expect(startOver()?.disabled).toBe(false);
    await act(() => Promise.resolve(useShortsStore.getState().setLater(true)));
    expect(startOver()?.disabled).toBe(true);
  });

  it("the file note says to keep the original video (the page chooses its words when it is loaded: with the control off they are today's)", async () => {
    stored(null);
    useSourceStore.setState({ status: "preparing_shorts" });
    useShortsStore.setState({ rows: [row("model")] });
    await page();
    await settle();
    expect(find("shorts-file-note")?.textContent).toBe("Keep the original video if you want more shorts later.");
    expect(find("shorts-file-note")?.textContent).not.toContain(messages.long.stage.copyingNote);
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
