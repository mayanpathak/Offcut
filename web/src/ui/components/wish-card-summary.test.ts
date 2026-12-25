// @vitest-environment jsdom
// V6.9 P448 (D-936): the card's choice of one summary short. It is offered only while `ASK_SUMMARY` is true, so
// here the constant is true (the card's other tests run with the constant as committed). Chosen, the draft's
// kind is `summary` and "How many" and "How long" are not asked; unticked, the line is no longer read for it.

import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { wishCard } from "../../copy/control";

const world = vi.hoisted(() => ({ offered: true }));
vi.mock("../../config/features", async (actual) => {
  const real = await actual<typeof import("../../config/features")>();
  return { ...real, FEATURES: { ...real.FEATURES, director: true, shorts_control: true, ai_plan: true } };
});
vi.mock("../../usecases/wish-text", async (actual) => {
  const real = await actual<typeof import("../../usecases/wish-text")>();
  return Object.defineProperty({ ...real }, "ASK_SUMMARY", { get: () => world.offered, enumerable: true });
});
vi.mock("../../usecases/continue-source", () => ({ makeShortsFrom: () => Promise.resolve(), readMakeShortsAllowance: () => Promise.resolve() }));
vi.mock("../../usecases/read-meter", () => ({ readMeter: () => Promise.resolve(null) }));

const { WishCard } = await import("./WishCard");
const { useSourceStore } = await import("../../state/source-store");
const wish = await import("../../state/wish-store");
const { useAuthStore } = await import("../../state/auth-store");
const { usePlanStore } = await import("../../state/plan-store");
const { useMeterStore } = await import("../../state/meter-store");

const S1 = "s1" as NonNullable<ReturnType<typeof useSourceStore.getState>["sourceId"]>;
let host: HTMLElement;
let root: Root;

const find = (id: string): HTMLElement | null => host.querySelector(`[data-testid="${id}"]`);
const box = (): HTMLInputElement => find("wish-summary")?.querySelector("input") as HTMLInputElement;
const draft = () => wish.savedWish(S1)?.draft;
const hiddenField = (id: string): boolean => find(id)?.closest("[hidden]") !== null;

/** The card on a video of 40 minutes, with "Tell us what you want" chosen. */
async function tell(): Promise<void> {
  useSourceStore.setState({ info: { duration: 2_400_000 } as NonNullable<ReturnType<typeof useSourceStore.getState>["info"]> });
  wish.makeWish(S1, false);
  await act(() => Promise.resolve(root.render(createElement(WishCard, { place: "transcribing" }))));
  const way = find("wish-way-tell")?.querySelector("input") as HTMLInputElement;
  await act(() => Promise.resolve(way.click()));
}

beforeEach(() => {
  world.offered = true;
  useAuthStore.setState({ status: "signed_in", email: "a@example.invalid", accessToken: "token" });
  usePlanStore.setState({ switchOn: true });
  localStorage.clear();
  wish.useWishStore.setState({ sourceId: null, saved: null, waiting: null });
  useMeterStore.setState({ on: false, usage: null, unused: null });
  useSourceStore.setState({ status: "transcribing", sourceId: S1, transcript: null, info: null, allowance: null });
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
});
afterEach(async () => {
  await act(() => Promise.resolve(root.unmount()));
  host.remove();
});

describe("the card's choice of one summary short (P448)", () => {
  it("is not there while the summary is not offered, and a stored summary draft shows the two controls", async () => {
    world.offered = false;
    await tell();
    expect(find("wish-summary")).toBeNull();
    expect(hiddenField("wish-count")).toBe(false);
    expect(hiddenField("wish-length")).toBe(false);
    // A draft kept from a build that offered it does not hide what this build asks.
    await act(() => Promise.resolve(wish.editWish(S1, { kind: "summary" })));
    expect(find("wish-summary")).toBeNull();
    expect(hiddenField("wish-count")).toBe(false);
  });

  it("offered, it stands above 'How many' with its two lines of words, not chosen", async () => {
    await tell();
    expect(find("wish-summary")?.textContent).toBe(`${wishCard.summary.name} · ${wishCard.summary.detail}`);
    expect(box().type).toBe("checkbox");
    expect(box().checked).toBe(false);
    expect(draft()?.kind).toBe("moments");
    expect(hiddenField("wish-count")).toBe(false);
    expect(hiddenField("wish-length")).toBe(false);
    const order = [...host.querySelectorAll("[data-testid]")].map((node) => node.getAttribute("data-testid"));
    expect(order.indexOf("wish-summary")).toBeLessThan(order.indexOf("wish-count"));
    expect(order.indexOf("wish-summary")).toBeGreaterThan(order.indexOf("wish-to"));
  });

  it("chosen, the draft's kind is `summary` and 'How many' and 'How long' are not asked; unticked, they are back", async () => {
    await tell();
    await act(() => Promise.resolve(box().click()));
    expect(draft()).toMatchObject({ kind: "summary", way: "tell", touched: true });
    expect(box().checked).toBe(true);
    expect(hiddenField("wish-count")).toBe(true);
    expect(hiddenField("wish-length")).toBe(true);
    // The count and the length the person chose before are kept for when it is unticked.
    expect(draft()).toMatchObject({ count: 8, length: null });
    expect(find("wish-topic")).not.toBeNull();
    expect(find("wish-from")).not.toBeNull();

    await act(() => Promise.resolve(box().click()));
    expect(draft()?.kind).toBe("moments");
    expect(hiddenField("wish-count")).toBe(false);
    expect(hiddenField("wish-length")).toBe(false);
  });

  it("unticked, the line is no longer read for 'summary'; ticked again, it is", async () => {
    await tell();
    await act(() => Promise.resolve(box().click()));
    expect(draft()?.unread).toEqual([]);
    await act(() => Promise.resolve(box().click()));
    expect(draft()).toMatchObject({ kind: "moments", unread: ["summary"] });
    await act(() => Promise.resolve(box().click()));
    expect(draft()).toMatchObject({ kind: "summary", unread: [] });
  });

  it("P451: chosen with the meter on, the card says before the click that a summary that does not fit still uses the request", async () => {
    await tell();
    await act(() => Promise.resolve(useMeterStore.setState({ on: true, usage: { requests: { used: 3, limit: 100 }, styling: { used: 0, limit: 300 }, stopped: false } })));
    expect(find("wish-summary-used")).toBeNull();
    await act(() => Promise.resolve(box().click()));
    expect(find("wish-summary-used")?.textContent).toBe("If the AI cannot make one that fits, the request is still used.");
    // Not while another way is chosen, not with the meter off, and not while the summary is not offered.
    await act(() => Promise.resolve(wish.editWish(S1, { way: "best" })));
    expect(find("wish-summary-used")).toBeNull();
    await act(() => Promise.resolve(wish.editWish(S1, { way: "tell" })));
    expect(find("wish-summary-used")).not.toBeNull();
    await act(() => Promise.resolve(useMeterStore.setState({ on: false, usage: null })));
    expect(find("wish-summary-used")).toBeNull();
  });

  it("the label's ✕ puts the kind back, and the choice follows", async () => {
    await tell();
    await act(() => Promise.resolve(wish.editWish(S1, { kind: "summary" })));
    expect(box().checked).toBe(true);
    await act(() => Promise.resolve(wish.editWish(S1, { kind: "moments" })));
    expect(box().checked).toBe(false);
  });
});
