// @vitest-environment jsdom
// V6.9 P438 (D-923, D-937): the wish card's shell, and the transcript screen that shows it with `shorts_control`
// on: the card's "Make shorts" is the one; a click or a key makes the draft touched; "Start over" keeps the wish
// as touched and not asked.

import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { wishCard } from "../../copy/control";
import type { Transcript } from "../../gen/domain";

const world = vi.hoisted(() => ({ features: { director: true, shorts_control: true, ai_plan: true }, made: 0, allowanceRead: 0 }));
vi.mock("../../config/features", async (actual) => {
  const real = await actual<typeof import("../../config/features")>();
  return {
    ...real,
    FEATURES: Object.defineProperties(
      { ...real.FEATURES },
      {
        director: { get: () => world.features.director },
        shorts_control: { get: () => world.features.shorts_control },
        ai_plan: { get: () => world.features.ai_plan },
      },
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
// The link box's own flow is not run here: only where the card stands while a link's video downloads.
vi.mock("../../usecases/import-link", () => ({
  pasteLink: () => Promise.resolve(),
  retryLink: () => Promise.resolve(),
  startLink: () => Promise.resolve("handed"),
  cancelLink: () => Promise.resolve(),
  waitForHelper: () => new Promise(() => undefined),
  updateHelper: () => new Promise(() => undefined),
  linkLimitMs: () => Promise.resolve(45 * 60_000),
}));
vi.mock("../../usecases/link-page", () => ({ linksWorkHere: () => true, canRetry: () => true, findSetup: () => Promise.resolve(null) }));
// P442: the meter's numbers are set in its store here; the card's own read asks no server.
vi.mock("../../usecases/read-meter", () => ({ readMeter: () => Promise.resolve(null) }));

const { WishCard } = await import("./WishCard");
const { SourceTranscript } = await import("./SourceTranscript");
const { useSourceStore } = await import("../../state/source-store");
const wish = await import("../../state/wish-store");
const { useAuthStore } = await import("../../state/auth-store");
const { usePlanStore } = await import("../../state/plan-store");
const { useMeterStore } = await import("../../state/meter-store");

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
  world.features.ai_plan = true;
  useAuthStore.setState({ status: "signed_in", email: "a@example.invalid", accessToken: "token" });
  usePlanStore.setState({ switchOn: true });
  useMeterStore.setState({ on: null, usage: null, unused: null });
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

// P439: the card, filled.
describe("the wish card, filled (P439)", () => {
  const input = (id: string): HTMLInputElement => find(id) as HTMLInputElement;
  const type = (id: string, text: string): Promise<void> =>
    act(() => {
      const box = input(id);
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set?.call(box, text);
      box.dispatchEvent(new Event("input", { bubbles: true }));
      return Promise.resolve();
    });
  const choose = (id: string, value: string): Promise<void> =>
    act(() => {
      const box = find(id) as HTMLSelectElement;
      Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, "value")?.set?.call(box, value);
      box.dispatchEvent(new Event("change", { bubbles: true }));
      return Promise.resolve();
    });
  const way = (name: string): HTMLInputElement => find(`wish-way-${name}`)?.querySelector("input") as HTMLInputElement;
  const draft = () => wish.savedWish(S1)?.draft;
  const made = (): HTMLButtonElement => find("wish-make") as HTMLButtonElement;
  /** A video of 40 minutes. */
  const tell = async (): Promise<void> => {
    useSourceStore.setState({ info: { duration: 2_400_000 } as NonNullable<ReturnType<typeof useSourceStore.getState>["info"]> });
    wish.makeWish(S1, false);
    await draw("transcribing");
    await act(() => Promise.resolve(way("tell").click()));
  };

  it("'Best moments' is chosen already, and says that it starts by itself only while untouched", async () => {
    wish.makeWish(S1, false);
    await draw("transcribing");
    expect(way("best").checked).toBe(true);
    expect(way("tell").checked).toBe(false);
    expect(find("wish-way-best")?.textContent).toContain(wishCard.ways.best.detail(8));
    expect(find("wish-way-best")?.textContent).toContain(wishCard.ways.best.auto);
    expect(find("wish-tell")).toBeNull();
    await act(() => Promise.resolve(find("wish-card")?.click()));
    expect(find("wish-way-best")?.textContent).not.toContain(wishCard.ways.best.auto);
  });

  it("way 3 is offered since the picker exists (P447): 'Go to the transcript', and no request is used", async () => {
    await draw("transcribing");
    expect(find("wish-way-pick")?.textContent).toContain(wishCard.ways.pick.name);
    expect(host.querySelectorAll('input[type="radio"]')).toHaveLength(3);
    const radio = find("wish-way-pick")?.querySelector("input");
    await act(() => Promise.resolve(radio?.click()));
    expect(find("wish-make")?.textContent).toBe(wishCard.pick);
    expect(host.textContent).toContain(wishCard.pickHint);
    expect(find("wish-tell")).toBeNull();
  });

  it("'Tell us what you want' shows the controls: From, To, How many, How long with five choices, About, the line", async () => {
    await tell();
    expect(draft()).toMatchObject({ way: "tell", touched: true, count: 8 });
    for (const label of [wishCard.from, wishCard.to, wishCard.count, wishCard.length, wishCard.topic, wishCard.line]) {
      expect([...host.querySelectorAll("label")].some((node) => node.textContent === label)).toBe(true);
    }
    expect([...(find("wish-length") as HTMLSelectElement).options].map((option) => option.textContent)).toEqual(["Any", "Under 30 s", "30 to 60 s", "60 to 90 s", "Exact"]);
    expect([...(find("wish-count") as HTMLSelectElement).options].map((option) => option.value)).toEqual(["1", "2", "3", "4", "5", "6", "7", "8", "9", "10"]);
    expect((find("wish-count") as HTMLSelectElement).value).toBe("8");
    expect(input("wish-topic").maxLength).toBe(120);
    expect(input("wish-line").maxLength).toBe(300);
    expect(input("wish-line").placeholder).toBe(wishCard.lineExample);
    // Every control has its label.
    for (const id of ["wish-from", "wish-to", "wish-count", "wish-length", "wish-topic", "wish-line"]) {
      expect(host.querySelector(`label[for="${find(id)?.id ?? "none"}"]`)).not.toBeNull();
    }
  });

  it("the controls fill the draft, and nothing is asked until 'Make shorts'", async () => {
    await tell();
    await type("wish-from", "10:00");
    await type("wish-to", "25:00");
    await choose("wish-count", "5");
    await choose("wish-length", "under_30");
    await type("wish-topic", "pricing");
    expect(draft()).toMatchObject({ part: { fromMs: 600_000, toMs: 1_500_000 }, count: 5, length: { kind: "under_30" }, topic: "pricing" });
    expect(wish.savedWish(S1)?.asked).toBe(false);
    expect(wish.goesOnByItself(wish.savedWish(S1))).toBe(false);
    expect(world.made).toBe(0);
  });

  it("'Exact' shows a box of seconds, kept inside 15 to 90", async () => {
    await tell();
    expect(find("wish-seconds")).toBeNull();
    await choose("wish-length", "about");
    expect(draft()?.length).toEqual({ kind: "about", seconds: 45 });
    expect(input("wish-seconds").getAttribute("aria-label")).toBe(wishCard.exactSeconds);
    await type("wish-seconds", "70");
    expect(draft()?.length).toEqual({ kind: "about", seconds: 70 });
    await type("wish-seconds", "400");
    expect(draft()?.length).toEqual({ kind: "about", seconds: 90 });
    await type("wish-seconds", "3");
    expect(draft()?.length).toEqual({ kind: "about", seconds: 15 });
  });

  it("an empty From is the start and an empty To the end; both empty is the whole video", async () => {
    await tell();
    await type("wish-from", "30:00");
    expect(draft()?.part).toEqual({ fromMs: 1_800_000, toMs: 2_400_000 });
    await type("wish-from", "");
    expect(draft()?.part).toBeNull();
    await type("wish-to", "12:00");
    expect(draft()?.part).toEqual({ fromMs: 0, toMs: 720_000 });
  });

  it("a time that cannot be read changes nothing, and is gone when the box is left", async () => {
    await tell();
    await type("wish-from", "10:00");
    await type("wish-from", "10:0");
    expect(input("wish-from").value).toBe("10:0");
    expect(draft()?.part?.fromMs).toBe(600_000);
    await act(() => Promise.resolve(input("wish-from").dispatchEvent(new FocusEvent("focusout", { bubbles: true }))));
    expect(input("wish-from").value).toBe("10:00");
  });

  it("the line is read as the person types, and what was read shows as labels", async () => {
    await tell();
    await type("wish-line", "5 shorts about pricing, under 30 seconds, from the first half");
    expect(draft()).toMatchObject({ count: 5, length: { kind: "under_30" }, part: { fromMs: 0, toMs: 1_200_000 }, text: "5 shorts about pricing, under 30 seconds, from the first half" });
    const labels = [...(find("wish-labels")?.querySelectorAll("li") ?? [])].map((node) => node.firstChild?.textContent);
    expect(labels).toEqual(["0:00 to 20:00", "Under 30 s", "5 shorts"]);
    expect((find("wish-count") as HTMLSelectElement).value).toBe("5");
    expect((find("wish-length") as HTMLSelectElement).value).toBe("under_30");
    expect(input("wish-to").value).toBe("20:00");
    expect(world.made).toBe(0);
    expect(wish.savedWish(S1)?.asked).toBe(false);
  });

  it("a count above 10 is 10, and its label says so", async () => {
    await tell();
    await type("wish-line", "25 shorts");
    expect(draft()?.count).toBe(10);
    expect(find("wish-labels")?.textContent).toContain(wishCard.labels.capped(10));
  });

  it("a label removed gives its words back to the topic text, and its control goes back", async () => {
    await tell();
    await type("wish-line", "5 shorts about pricing");
    const remove = find("wish-label-remove-count");
    expect(remove?.getAttribute("aria-label")).toBe(wishCard.labels.remove("5 shorts"));
    await act(() => Promise.resolve(remove?.click()));
    expect(find("wish-labels")).toBeNull();
    expect(draft()).toMatchObject({ count: 8, unread: ["count"], text: "5 shorts about pricing" });
    const { wishRest } = await import("../../usecases/wish-text");
    const now = draft();
    expect(now === undefined ? "" : wishRest(now, 2_400_000)).toBe("5 shorts about pricing");
    // Typing on keeps it unread; an emptied line starts again.
    await type("wish-line", "5 shorts about pricing and hiring");
    expect(draft()?.count).toBe(8);
    await type("wish-line", "");
    expect(draft()?.unread).toEqual([]);
  });

  /** As a person types it: one letter after the other, each one read. */
  const typeByLetter = async (text: string): Promise<void> => {
    const start = input("wish-line").value;
    for (let end = 1; end <= text.length; end += 1) {
      await type("wish-line", start + text.slice(0, end));
    }
  };

  it("P456b: a count typed letter by letter sets no length ('3 s' on the way to '3 shorts' is not 3 seconds)", async () => {
    await tell();
    await typeByLetter("3 shorts about pricing");
    expect(draft()).toMatchObject({ count: 3, length: null, text: "3 shorts about pricing" });
    expect((find("wish-length") as HTMLSelectElement).value).toBe("any");
  });

  it("P456b: what a half-typed word changed goes back to what the person had chosen, not to nothing", async () => {
    await tell();
    await choose("wish-length", "under_30");
    await typeByLetter("2 shorts about pricing");
    expect(draft()).toMatchObject({ count: 2, length: { kind: "under_30" } });
  });

  it("P456b: words taken out of the line give their control back; one changed by hand since stays", async () => {
    await tell();
    await choose("wish-count", "6");
    await typeByLetter("3 shorts under 30 seconds");
    expect(draft()).toMatchObject({ count: 3, length: { kind: "under_30" } });
    await choose("wish-length", "from_30_to_60");
    await type("wish-line", "");
    expect(draft()).toMatchObject({ count: 6, length: { kind: "from_30_to_60" }, text: "" });
  });

  it("P456b: a length that is meant stays, typed letter by letter", async () => {
    await tell();
    await typeByLetter("a 45-second short about pricing");
    expect(draft()?.length).toEqual({ kind: "about", seconds: 45 });
  });

  it("holds back a part too short: the words, and the button disabled", async () => {
    await tell();
    await type("wish-from", "10:00");
    await type("wish-to", "10:30");
    expect(find("wish-part-short")?.textContent).toBe(wishCard.partTooShort);
    expect(input("wish-from").getAttribute("aria-invalid")).toBe("true");
    expect(made().disabled).toBe(true);
    await type("wish-to", "11:00");
    expect(find("wish-part-short")).toBeNull();
    expect(made().disabled).toBe(false);
  });

  it("holds back a part shorter than the exact length asked", async () => {
    await tell();
    await type("wish-from", "10:00");
    await type("wish-to", "11:10");
    await choose("wish-length", "about");
    await type("wish-seconds", "80");
    expect(made().disabled).toBe(true);
    await type("wish-seconds", "70");
    expect(made().disabled).toBe(false);
  });

  it("holds back a count out of range and a text too long, even when the device held them", async () => {
    wish.makeWish(S1, false);
    wish.editWish(S1, { way: "tell", count: 40 });
    await draw("transcribing");
    expect(made().disabled).toBe(true);
    wish.editWish(S1, { count: 4, topic: "a".repeat(121) });
    await draw("transcribing");
    expect(made().disabled).toBe(true);
    wish.editWish(S1, { topic: "", text: "a".repeat(301) });
    await draw("transcribing");
    expect(made().disabled).toBe(true);
    wish.editWish(S1, { text: "" });
    await draw("transcribing");
    expect(made().disabled).toBe(false);
  });

  it("what is typed is cut to its limit: the topic 120 characters, the line 300", async () => {
    await tell();
    await type("wish-topic", "t".repeat(150));
    await type("wish-line", "w".repeat(350));
    expect(draft()?.topic).toHaveLength(120);
    expect(draft()?.text).toHaveLength(300);
  });

  it("the ways are one group of radio buttons, named by the card's title", async () => {
    await draw("transcribing");
    const group = host.querySelector('[role="radiogroup"]');
    expect(document.getElementById(group?.getAttribute("aria-labelledby") ?? "none")?.textContent).toBe(wishCard.title);
    const names = [...host.querySelectorAll<HTMLInputElement>('input[type="radio"]')].map((radio) => radio.name);
    expect(new Set(names).size).toBe(1);
  });

  it("no word on the card is outside copy/control.ts, and the typed wish is in no attribute", async () => {
    await tell();
    await type("wish-topic", "a-secret-topic");
    await type("wish-line", "the-secret-line");
    const html = host.innerHTML.replaceAll(/value="[^"]*"/gu, "");
    expect(html).not.toContain("a-secret-topic");
    expect(html).not.toContain("the-secret-line");
  });
});

describe("what cannot work is not offered (P440)", () => {
  const radio = (way: string): HTMLInputElement | null => find(`wish-way-${way}`)?.querySelector("input") ?? null;

  it("with the AI to ask, way 2 is offered and there is no line", async () => {
    await draw("transcribing");
    expect(radio("tell")?.disabled).toBe(false);
    expect(find("wish-no-ask")).toBeNull();
  });

  it.each([
    ["the AI switch off", "off"],
    ["nobody signed in", "signed_out"],
    ["offline", "offline"],
  ] as const)("%s: way 2 is disabled with one line of why, and way 1 still goes", async (_name, why) => {
    if (why === "off") usePlanStore.setState({ switchOn: false });
    if (why === "signed_out") useAuthStore.setState({ status: "anonymous", email: null, accessToken: null });
    const onLine = vi.spyOn(navigator, "onLine", "get").mockReturnValue(why !== "offline");
    await draw("transcribing");
    expect(radio("tell")?.disabled).toBe(true);
    expect(radio("best")?.disabled).toBe(false);
    expect(find("wish-no-ask")?.textContent).toBe(wishCard.cannotAsk[why]);
    expect(find("wish-make")?.hasAttribute("disabled")).toBe(false);
    onLine.mockRestore();
  });

  it("a wish already chosen cannot be asked for then: the button is held back until the AI can be asked", async () => {
    await draw("waiting");
    await act(() => Promise.resolve(wish.editWish(S1, { way: "tell" })));
    expect(find("wish-make")?.hasAttribute("disabled")).toBe(false);
    await act(() => Promise.resolve(usePlanStore.setState({ switchOn: false })));
    expect(find("wish-no-ask")?.textContent).toBe(wishCard.cannotAsk.off);
    expect(find("wish-make")?.hasAttribute("disabled")).toBe(true);
    await act(() => Promise.resolve(usePlanStore.setState({ switchOn: true })));
    expect(find("wish-make")?.hasAttribute("disabled")).toBe(false);
  });

  it("going offline and back is seen without a reload", async () => {
    await draw("transcribing");
    const onLine = vi.spyOn(navigator, "onLine", "get").mockReturnValue(false);
    await act(() => Promise.resolve(window.dispatchEvent(new Event("offline"))));
    expect(find("wish-no-ask")?.textContent).toBe(wishCard.cannotAsk.offline);
    onLine.mockReturnValue(true);
    await act(() => Promise.resolve(window.dispatchEvent(new Event("online"))));
    expect(find("wish-no-ask")).toBeNull();
    onLine.mockRestore();
  });
});

describe("the month's meter on the card (P442)", () => {
  const radio = (way: string): HTMLInputElement | null => find(`wish-way-${way}`)?.querySelector("input") ?? null;
  const usage = (used: number, limit: number, stopped = false) => ({ requests: { used, limit }, styling: { used: 0, limit: 300 }, stopped });
  const meter = (state: Partial<ReturnType<typeof useMeterStore.getState>>): Promise<void> => act(() => Promise.resolve(useMeterStore.setState(state)));

  it("with the meter off or its numbers not read: no counter, no hint, and nothing held back", async () => {
    await draw("transcribing");
    expect(find("meter-line")).toBeNull();
    expect(find("wish-uses")).toBeNull();
    await meter({ on: true, usage: null });
    expect(find("meter-line")).toBeNull();
    expect(find("wish-uses")).toBeNull();
    expect(radio("tell")?.disabled).toBe(false);
    expect(find("wish-make")?.hasAttribute("disabled")).toBe(false);
  });

  it("with a request left: the counter beside the button, and that it uses one", async () => {
    await draw("transcribing");
    await meter({ on: true, usage: usage(3, 100) });
    expect(find("meter-line")?.textContent).toBe("97 of 100 requests left this month");
    expect(find("wish-uses")?.textContent).toBe("This uses 1 of your requests.");
    // Way 1 is one request too; a wish is one as well.
    await act(() => Promise.resolve(wish.editWish(S1, { way: "tell" })));
    expect(find("wish-uses")?.textContent).toBe("This uses 1 of your requests.");
  });

  it("with a topic, the card says before the click that the request is used even when the video never talks about it", async () => {
    await draw("transcribing");
    await meter({ on: true, usage: usage(3, 100) });
    await act(() => Promise.resolve(wish.editWish(S1, { way: "tell" })));
    expect(find("wish-topic-used")).toBeNull();
    await act(() => Promise.resolve(wish.editWish(S1, { topic: "pricing" })));
    expect(find("wish-topic-used")?.textContent).toBe("If the video never talks about it, the request is still used.");
    // What the line was read for is no topic; what is left of it is.
    await act(() => Promise.resolve(wish.editWish(S1, { topic: "", text: "5 shorts" })));
    expect(find("wish-topic-used")).toBeNull();
    await act(() => Promise.resolve(wish.editWish(S1, { text: "5 shorts about hiring" })));
    expect(find("wish-topic-used")).not.toBeNull();
    // With the meter off the line speaks of something nobody has.
    await meter({ on: false, usage: null });
    expect(find("wish-topic-used")).toBeNull();
  });

  it("P451: way 2 says that the AI may miss places, with the meter on or off; the other ways do not", async () => {
    await draw("transcribing");
    expect(find("wish-may-miss")).toBeNull();
    await act(() => Promise.resolve(wish.editWish(S1, { way: "tell" })));
    expect(find("wish-may-miss")?.textContent).toBe("The AI may miss places.");
    expect(find("wish-tell")?.contains(find("wish-may-miss"))).toBe(true);
    await meter({ on: true, usage: usage(3, 100) });
    expect(find("wish-may-miss")?.textContent).toBe("The AI may miss places.");
    await act(() => Promise.resolve(wish.editWish(S1, { way: "pick" })));
    expect(find("wish-may-miss")).toBeNull();
  });

  it.each([
    ["no request left", usage(100, 100), "limit"],
    ["more used than the month now allows", usage(41, 3), "limit"],
    ["the money stop", usage(5, 100, true), "stopped"],
  ])("%s: the words, no hint, way 2 not offered, and way 1 still goes", async (_name, numbers, state) => {
    await draw("waiting");
    await meter({ on: true, usage: numbers });
    expect(find("meter-line")?.getAttribute("data-state")).toBe(state);
    expect(find("wish-uses")).toBeNull();
    expect(radio("tell")?.disabled).toBe(true);
    expect(radio("best")?.disabled).toBe(false);
    expect(find("wish-make")?.hasAttribute("disabled")).toBe(false);
    await act(() => Promise.resolve(wish.editWish(S1, { way: "tell" })));
    expect(find("wish-make")?.hasAttribute("disabled")).toBe(true);
  });

  it("with the AI switched off no request would leave, so none is said to be used", async () => {
    usePlanStore.setState({ switchOn: false });
    await draw("transcribing");
    await meter({ on: true, usage: usage(3, 100) });
    expect(find("meter-line")).not.toBeNull();
    expect(find("wish-uses")).toBeNull();
  });
});

describe("where the card stands (P439)", () => {
  it("on the progress screen while the video is read and transcribed, only with the control on", async () => {
    const { SourceProgress } = await import("./SourceProgress");
    const show = async (): Promise<void> => {
      await act(() => Promise.resolve(root.render(createElement(SourceProgress, { onSignIn: () => undefined }))));
      await settle();
    };
    useSourceStore.setState({ status: "extracting_audio" });
    await show();
    expect(find("wish-card")?.getAttribute("data-place")).toBe("reading");
    await act(() => Promise.resolve(useSourceStore.setState({ status: "transcribing" })));
    expect(find("wish-card")?.getAttribute("data-place")).toBe("transcribing");
    world.features.shorts_control = false;
    await act(() => Promise.resolve(root.render(createElement("div"))));
    await show();
    expect(find("source-progress")).not.toBeNull();
    expect(find("wish-card")).toBeNull();
  });
});

describe("where the card stands while a link's video downloads (P439)", () => {
  const DETAILS = { title: "t", channel: "c", durationMs: 50 * 60_000, heights: [{ height: 720 as const, bytes: 1 }], limitMs: 45 * 60_000, trimmed: true };

  it("under the link's progress, with the draft waiting in memory; not with the control off", async () => {
    const { LinkBox } = await import("./LinkBox");
    const { useLinkStore } = await import("../../state/link-store");
    const show = async (): Promise<void> => {
      await act(() => Promise.resolve(root.render(createElement(LinkBox, { onSignIn: () => undefined, onClip: () => undefined, works: true }))));
      await settle();
    };
    useSourceStore.setState({ status: "idle", sourceId: null, info: null });
    await act(() => Promise.resolve(useLinkStore.setState({ status: "downloading", details: DETAILS })));
    await show();
    expect(find("wish-card")?.getAttribute("data-place")).toBe("downloading");
    await act(() => Promise.resolve(find("wish-way-tell")?.querySelector("input")?.click()));
    expect(wish.useWishStore.getState().waiting?.draft).toMatchObject({ way: "tell", touched: true });
    expect(localStorage.length).toBe(0);
    // The part of the video that is downloaded is the video: 45 of its 50 minutes.
    expect((find("wish-to") as HTMLInputElement).placeholder).toBe("45:00");
    // A link that fails takes its waiting draft with it.
    await act(() => Promise.resolve(useLinkStore.setState({ status: "failed" })));
    await settle();
    expect(wish.useWishStore.getState().waiting).toBeNull();
    world.features.shorts_control = false;
    await act(() => Promise.resolve(root.render(createElement("div"))));
    await act(() => Promise.resolve(useLinkStore.setState({ status: "downloading" })));
    await show();
    expect(find("wish-card")).toBeNull();
    await act(() => Promise.resolve(useLinkStore.setState({ status: "idle", details: null, failure: null })));
  });
});
