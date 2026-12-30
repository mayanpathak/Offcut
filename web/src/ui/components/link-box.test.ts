// @vitest-environment jsdom
// The link box drawn in each state (docs/link P374): the words of `copy/link.ts`, what Start and Cancel do, and
// that the title, the channel and the pasted text are in no attribute.

import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { linkCopy, linkFailures } from "../../copy/link";
import { messages } from "../../copy/messages";

const flow = vi.hoisted(() => ({
  pasteLink: vi.fn(() => Promise.resolve()),
  retryLink: vi.fn(() => Promise.resolve()),
  startLink: vi.fn<(height: number) => Promise<string>>(() => Promise.resolve("handed")),
  cancelLink: vi.fn(() => Promise.resolve()),
  waitForHelper: vi.fn<(ms?: number) => Promise<string>>(() => new Promise(() => undefined)),
  updateHelper: vi.fn<() => Promise<string>>(() => new Promise(() => undefined)),
}));
vi.mock("../../usecases/import-link", () => ({ ...flow, linkLimitMs: () => Promise.resolve(45 * 60_000) }));
type Setup = { url: string; bytes: number; version: string };
const page = vi.hoisted((): { setup: Setup | null } => ({ setup: { url: "https://assets.example/OffcutHelperSetup-0.1.2.exe", bytes: 56_675_954, version: "0.1.2" } }));
vi.mock("../../usecases/link-page", () => ({
  linksWorkHere: () => true,
  canRetry: (code: string) => code !== "private",
  findSetup: () => Promise.resolve(page.setup),
}));
vi.mock("../../state/blockers", () => ({ forSource: () => null }));

const { LinkBox } = await import("./LinkBox");
const { AbsentCards } = await import("./LinkCards");
const { useLinkStore } = await import("../../state/link-store");
const { useAuthStore } = await import("../../state/auth-store");

const DETAILS = {
  title: "A title that stays here",
  channel: "A channel that stays here",
  durationMs: 130 * 60_000,
  heights: [
    { height: 1080 as const, bytes: 900_000_000 },
    { height: 720 as const, bytes: 350_000_000 },
  ],
  limitMs: 45 * 60_000,
  trimmed: true,
};
const first = useLinkStore.getState();
const onSignIn = vi.fn();
const onClip = vi.fn();
let host: HTMLElement;
let root: Root;

const find = (id: string): HTMLElement | null => host.querySelector(`[data-testid="${id}"]`);
const click = (id: string): Promise<void> => act(() => Promise.resolve(find(id)?.click()));
const draw = (props: { works?: boolean } = {}): Promise<void> => act(() => Promise.resolve(root.render(createElement(LinkBox, { onSignIn, onClip, ...props }))));
const set = (change: Partial<typeof first>): Promise<void> => act(() => Promise.resolve(useLinkStore.setState(change)));
const type = (text: string): Promise<void> =>
  act(() => {
    const input = find("link-input") as HTMLInputElement;
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set?.call(input, text);
    input.dispatchEvent(new Event("input", { bubbles: true }));
    return Promise.resolve();
  });

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.clearAllMocks();
  useLinkStore.setState({ ...first, status: "idle", height: 1080 }, true);
  host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
});
afterEach(async () => {
  await act(() => Promise.resolve(root.unmount()));
  host.remove();
  vi.unstubAllGlobals();
});

describe("the box", () => {
  it("has a label, its help, and finds the pasted link on the button and on Enter", async () => {
    await draw();
    const input = find("link-input") as HTMLInputElement;
    expect(host.querySelector(`label[for="${input.id}"]`)?.textContent).toBe(linkCopy.box.label);
    expect(host.textContent).toContain(linkCopy.box.help(45 * 60_000));
    expect((find("link-find") as HTMLButtonElement).disabled).toBe(true);
    // The browser keeps the text in no history, and sends it to no spelling service.
    expect([input.autocomplete, input.getAttribute("spellcheck"), input.name]).toEqual(["off", "false", ""]);

    await type("https://youtu.be/x");
    await click("link-find");
    await act(() => Promise.resolve(host.querySelector("form")?.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }))));
    expect(flow.pasteLink.mock.calls).toEqual([["https://youtu.be/x"], ["https://youtu.be/x"]]);
  });

  it("is there but switched off where links do not work yet", async () => {
    await draw({ works: false });
    expect((find("link-input") as HTMLInputElement).disabled).toBe(true);
    expect((find("link-find") as HTMLButtonElement).disabled).toBe(true);
    expect(host.textContent).toContain(linkCopy.box.windowsOnly);
    await act(() => Promise.resolve(host.querySelector("form")?.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }))));
    expect(flow.pasteLink).not.toHaveBeenCalled();
  });

  it("says what it looks for, with Cancel", async () => {
    await draw();
    await set({ status: "finding" });
    expect(find("link-line")?.textContent).toContain(linkCopy.findingAllow);
    await set({ status: "probing" });
    expect(find("link-line")?.textContent).toContain(linkCopy.probing);
    await click("link-cancel");
    expect(flow.cancelLink).toHaveBeenCalledOnce();
  });

  it("says a failure in its sentence: again, or the field cleared for another link", async () => {
    await draw();
    await type("https://youtu.be/x");
    await set({ status: "failed", failure: { code: "no_network" } });
    expect(find("link-failure")?.textContent).toBe(linkFailures.no_network());
    expect((find("link-input") as HTMLInputElement).value).toBe("https://youtu.be/x");
    await click("link-retry");
    expect(flow.retryLink).toHaveBeenCalledOnce();

    await set({ status: "failed", failure: { code: "private" } });
    expect(find("link-failure")?.textContent).toBe(linkFailures.private());
    expect(find("link-retry")).toBeNull();
    expect((find("link-input") as HTMLInputElement).value).toBe("");
  });
});

describe("the helper's cards", () => {
  it("open, then get it when none started, then what to do where Windows blocks it", async () => {
    const open = vi.fn();
    const outcomes: ((outcome: string) => void)[] = [];
    flow.waitForHelper.mockImplementation(() => new Promise((resolve) => outcomes.push(resolve)));
    await act(() => Promise.resolve(root.render(createElement(AbsentCards, { open }))));
    expect(find("link-card-open")?.textContent).toContain(linkCopy.cards.open.text);
    expect(document.activeElement).toBe(find("link-card-open"));
    await click("link-open-helper");
    expect(open).toHaveBeenCalledOnce();
    expect(host.textContent).toContain(linkCopy.cards.open.waiting);

    await act(() => Promise.resolve(outcomes[0]?.("missing")));
    const get = find("link-card-get");
    for (const step of linkCopy.cards.get.steps) {
      expect(get?.textContent).toContain(step);
    }
    expect(find("link-setup")?.getAttribute("href")).toBe("https://assets.example/OffcutHelperSetup-0.1.2.exe");
    expect(find("link-setup")?.textContent).toBe("Download (about 57 MB)");
    expect(flow.waitForHelper).toHaveBeenLastCalledWith(30 * 60_000);

    await click("link-blocked");
    expect(find("link-card-blocked")?.textContent).toContain(linkCopy.cards.blocked.text);
    page.setup = null;
    await click("link-back");
    expect(host.textContent).toContain(linkCopy.cards.get.unavailable);
    expect(find("link-setup")).toBeNull();
  });

  it("allow, with Try again", async () => {
    await draw();
    await set({ status: "denied" });
    expect(find("link-card-allow")?.textContent).toContain(linkCopy.cards.allow.text);
    await click("link-retry");
    expect(flow.retryLink).toHaveBeenCalledOnce();
  });

  it("the update starts by itself, once, and says when it did not finish", async () => {
    let end: (outcome: string) => void = () => undefined;
    flow.updateHelper.mockImplementation(() => new Promise((resolve) => (end = resolve)));
    await draw();
    await set({ status: "outdated", failure: { code: "extract_failed" } });
    expect(flow.updateHelper).toHaveBeenCalledOnce();
    expect(find("link-card-update")?.textContent).toContain(linkFailures.extract_failed());
    expect(find("link-retry")).toBeNull();
    await act(() => Promise.resolve(end("failed")));
    expect(find("link-card-update")?.textContent).toContain(linkCopy.cards.update.failed);
    await click("link-retry");
    expect(flow.retryLink).toHaveBeenCalledOnce();
  });
});

describe("the video", () => {
  it("shows the details, the trim, the two sizes and what is replaced; the choice is kept", async () => {
    await draw();
    await set({ status: "details", details: DETAILS, freeBytes: 40_000_000_000, replaces: { count: 8, since: 0 } });
    const text = find("link-details")?.textContent ?? "";
    for (const said of [DETAILS.title, DETAILS.channel, "2 h 10 min", linkCopy.details.trim(DETAILS.durationMs, DETAILS.limitMs), "about 900 MB", "about 350 MB", "40.0 GB", "This replaces your 8 shorts"]) {
      expect(text).toContain(said);
    }
    expect(text).toContain(linkCopy.details.heights[720].note);
    expect(text).toContain(linkCopy.details.heights[1080].note);
    expect((find("link-height-1080") as HTMLInputElement).checked).toBe(true);
    await click("link-height-720");
    expect(useLinkStore.getState().height).toBe(720);
    await click("link-start");
    expect(flow.startLink).toHaveBeenCalledWith(720);
    await click("link-cancel");
    expect(flow.cancelLink).toHaveBeenCalledOnce();
  });

  // P609: Start moved down when the picture came, under a pointer that was about to press it.
  it("keeps the picture's room until the picture is there", async () => {
    await draw();
    await set({ status: "details", details: DETAILS });
    const room = () => find("link-details")?.querySelector('[aria-hidden="true"]');
    const kept = room()?.className;
    expect(kept).toBeTruthy();
    await set({ status: "details", details: DETAILS, thumbnail: "blob:picture" });
    expect(room()).toBeNull();
    expect(find("link-details")?.querySelector("img")?.className).toBe(kept);
  });

  it("keeps Start off while a check fails, with the gate's words", async () => {
    await draw();
    await set({ status: "details", details: DETAILS });
    const gate = messages.long.gate;
    for (const [check, said] of [
      [{ reason: "checking" }, gate.checking],
      [{ reason: "unavailable" }, gate.unavailable],
      [{ reason: "storage_low", neededBytes: 5_000_000_000 }, linkCopy.details.noRoom(5_000_000_000, true)],
      [{ reason: "signed_out" }, gate.signedOut],
    ] as const) {
      await set({ check });
      expect(find("link-check")?.textContent).toContain(said);
      expect((find("link-start") as HTMLButtonElement).disabled).toBe(true);
    }
    await click("link-sign-in");
    expect(onSignIn).toHaveBeenCalledOnce();
    await act(() => Promise.resolve(useAuthStore.setState({ status: "signed_in" })));
    expect((find("link-start") as HTMLButtonElement).disabled).toBe(false);

    // The other size may fit; the same one may be tried again when room was made.
    await set({ check: { reason: "storage_low", neededBytes: 1 } });
    await click("link-check-again");
    expect(flow.startLink).toHaveBeenCalledWith(1080);
    await click("link-height-720");
    expect(find("link-check")).toBeNull();
  });

  it("goes to the clip page with a short video", async () => {
    flow.startLink.mockResolvedValueOnce("clip");
    await draw();
    await set({ status: "details", details: DETAILS });
    await click("link-start");
    expect(onClip).toHaveBeenCalledOnce();
  });

  it("shows the download, the copy and the hand-over, with Cancel", async () => {
    await draw();
    await set({ status: "downloading", details: DETAILS, progress: { done: 450, total: 900, speedBps: 4_700_000, etaMs: 229_000 } });
    expect(find("link-stage")?.textContent).toContain(linkCopy.downloading.title);
    expect(find("link-figures")?.textContent).toBe("50% · 4.7 MB a second · about 4 min left");
    expect(host.querySelector('[role="progressbar"]')?.getAttribute("aria-valuenow")).toBe("50");
    await set({ status: "storing", progress: { done: 90, total: 900, speedBps: 0, etaMs: null } });
    expect(find("link-stage")?.textContent).toContain(linkCopy.storing);
    expect(find("link-figures")?.textContent).toBe("10%");
    await set({ status: "handing" });
    expect(find("link-stage")?.textContent).toContain(linkCopy.handing);
    await click("link-cancel");
    expect(flow.cancelLink).toHaveBeenCalledOnce();
  });

  it("puts the title, the channel and the pasted text in no attribute", async () => {
    await draw();
    await type("https://youtu.be/secret");
    const attributes = (): string => [...host.querySelectorAll("*")].flatMap((element) => [...element.attributes].filter(({ name }) => name !== "value").map(({ value }) => value)).join("\n");
    expect(attributes()).not.toContain("secret");
    for (const status of ["details", "downloading", "storing", "handing"] as const) {
      await set({ status, details: DETAILS });
      expect(attributes()).not.toMatch(/stays here/);
    }
  });
});
