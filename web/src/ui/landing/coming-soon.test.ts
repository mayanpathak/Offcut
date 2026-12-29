// @vitest-environment jsdom
// Section 9 as it is drawn (V6.10, DC-89): what is live has no "Coming soon", and a group with nothing in it is not there.

import { act, createElement } from "react";
import { createRoot } from "react-dom/client";
import { beforeEach, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({ brand_kit: false, new_background: false, words_behind: false }));
vi.mock("../../config/features", async (actual) => {
  const real = await actual<typeof import("../../config/features")>();
  return { ...real, FEATURES: { ...real.FEATURES, get brand_kit() { return m.brand_kit; }, get new_background() { return m.new_background; }, get words_behind() { return m.words_behind; } } };
});
beforeEach(() => void vi.resetModules());

it.each([
  [false, false, false, ["Also in Offcut today", "Next", "On the way"], ["Brand kit", "New backgrounds", "Your title behind you"]],
  [true, false, false, ["Also in Offcut today", "On the way"], ["New backgrounds", "Your title behind you"]],
  [true, true, false, ["Also in Offcut today", "On the way"], ["Your title behind you"]],
  [true, true, true, ["Also in Offcut today"], []],
])("the brand's flag %s, the background's %s, the title's %s", async (brand, background, title, groups, coming) => {
  Object.assign(m, { brand_kit: brand, new_background: background, words_behind: title });
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  vi.stubGlobal("IntersectionObserver", class { observe = vi.fn(); unobserve = vi.fn(); disconnect = vi.fn(); });
  const { ComingSoon } = await import("./ComingSoon");
  const host = document.createElement("div");
  const root = createRoot(host);
  await act(async () => {
    root.render(createElement(ComingSoon));
    await Promise.resolve();
  });
  expect([...host.querySelectorAll("h3")].map((h) => h.textContent)).toEqual(groups);
  const soon = [...host.querySelectorAll('[data-testid="soon-card"]')];
  expect(soon.map((card) => card.querySelector("h4")?.textContent)).toEqual(coming);
  expect(soon.every((card) => card.textContent?.startsWith("Coming soon"))).toBe(true);
  const today = [...host.querySelectorAll('[data-testid="today-card"]')];
  expect([today.length, today.some((card) => card.textContent?.includes("Coming soon"))]).toEqual([7 + Number(background) + Number(title), false]);
  expect(host.querySelector("video")).toBeNull();
  await act(async () => {
    root.unmount();
    await Promise.resolve();
  });
});
