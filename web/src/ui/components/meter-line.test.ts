// @vitest-environment jsdom
// V6.9 P442 (plan §12, D-935, AB-17, AB-20): the month's meter where a person sees it: beside the card's button,
// at the gate and on the account page. Without numbers nothing is drawn; what is left is never below zero; the
// money stop says that the AI is paused, not that the requests are used.

import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { meterCopy } from "../../copy/control";

const world = vi.hoisted(() => ({ reads: 0 }));
vi.mock("../../usecases/read-meter", () => ({
  readMeter: () => {
    world.reads += 1;
    return Promise.resolve(null);
  },
}));

const { AccountMeterLines, GateMeterLine, MeterLine } = await import("./MeterLine");
const { useMeterStore } = await import("../../state/meter-store");
const { useAuthStore } = await import("../../state/auth-store");

const usage = (used: number, limit: number, stopped = false) => ({ requests: { used, limit }, styling: { used: 14, limit: 300 }, stopped });
let host: HTMLElement;
let root: Root;
const find = (id: string): HTMLElement | null => host.querySelector(`[data-testid="${id}"]`);
const draw = (component: () => unknown): Promise<void> => act(() => Promise.resolve(root.render(createElement(component as () => null))));
const set = (state: Partial<ReturnType<typeof useMeterStore.getState>>): Promise<void> => act(() => Promise.resolve(useMeterStore.setState(state)));

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  world.reads = 0;
  useMeterStore.setState({ on: null, usage: null, unused: null });
  host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
});
afterEach(async () => {
  await act(() => Promise.resolve(root.unmount()));
  host.remove();
  vi.unstubAllGlobals();
});

describe("the counter beside the button (P442)", () => {
  it("reads the numbers when it is first shown, and draws nothing without them", async () => {
    await draw(MeterLine);
    expect(world.reads).toBe(1);
    expect(host.textContent).toBe("");
    // The meter on, and the route failed: still nothing.
    await set({ on: true, usage: null });
    expect(host.textContent).toBe("");
  });

  it("reads again when the sign-in changes: after a reload the session comes back after the card", async () => {
    useAuthStore.setState({ status: "unknown" });
    await draw(MeterLine);
    expect(world.reads).toBe(1);
    await act(() => Promise.resolve(useAuthStore.setState({ status: "signed_in" })));
    expect(world.reads).toBe(2);
  });

  it("says how many requests are left this month", async () => {
    await draw(MeterLine);
    await set({ on: true, usage: usage(3, 100) });
    expect(find("meter-line")?.textContent).toBe("97 of 100 requests left this month");
    expect(find("meter-line")?.getAttribute("data-state")).toBe("left");
    await set({ usage: usage(1, 3) });
    expect(find("meter-line")?.textContent).toBe("2 of 3 requests left this month");
  });

  it("with none left: the limit's words; `used` over `limit` is none left, never a number below zero", async () => {
    await draw(MeterLine);
    await set({ on: true, usage: usage(100, 100) });
    expect(find("meter-line")?.textContent).toBe(
      "You have used this month's 100 requests. They come back on the 1st. You can still pick shorts yourself, or get the best moments without AI.",
    );
    expect(find("meter-line")?.getAttribute("data-state")).toBe("limit");
    await set({ usage: usage(41, 3) });
    expect(find("meter-line")?.textContent).toBe(meterCopy.limit(3));
    expect(host.textContent).not.toMatch(/-\d/u);
  });

  it("at the money stop: the AI is paused, not that the requests are used", async () => {
    await draw(MeterLine);
    await set({ on: true, usage: usage(5, 100, true) });
    expect(find("meter-line")?.textContent).toBe("The AI is paused for this account until the 1st. You can still pick shorts yourself, edit and export.");
    expect(find("meter-line")?.getAttribute("data-state")).toBe("stopped");
    expect(host.textContent).not.toContain("have used");
  });
});

describe("the gate's line (P442)", () => {
  it("with the meter on: the plan's two numbers; with it off or not known: nothing", async () => {
    await draw(GateMeterLine);
    expect(world.reads).toBe(1);
    expect(find("gate-meter")).toBeNull();
    await set({ on: false });
    expect(find("gate-meter")).toBeNull();
    await set({ on: true });
    expect(find("gate-meter")?.textContent).toBe("Free: 3 requests for shorts a month. Creator: 100.");
  });
});

describe("the account page's lines (P442)", () => {
  it("both lines with numbers, nothing without", async () => {
    await draw(AccountMeterLines);
    expect(host.textContent).toBe("");
    await set({ on: true, usage: usage(3, 100) });
    expect(find("account-requests")?.textContent).toBe("97 of 100 requests left this month");
    expect(find("account-styling")?.textContent).toBe("286 of 300 AI stylings left this month");
  });

  it("the stylings are never below zero either, and the money stop is said", async () => {
    await draw(AccountMeterLines);
    await set({ on: true, usage: { requests: { used: 0, limit: 3 }, styling: { used: 320, limit: 40 }, stopped: true } });
    expect(find("account-requests")?.textContent).toBe(meterCopy.stopped);
    expect(find("account-styling")?.textContent).toBe("0 of 40 AI stylings left this month");
  });
});
