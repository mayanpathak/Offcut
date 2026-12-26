// @vitest-environment jsdom
// "Your brand is exported on Creator." (v6.10implementation §10.3; P550): for whom it is said, beside Export in the
// editor and in the export bar of the list, and that it comes with a plan that runs out while the page is open.

import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { MemoryRouter } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { brandExport } from "../../copy/brand";
import { messages } from "../../copy/messages";

vi.mock("../../config/features", async (original) => {
  const real = await original<typeof import("../../config/features")>();
  return { ...real, FEATURES: { ...real.FEATURES, brand_kit: true } };
});
vi.mock("../../usecases/start-export", () => ({ startExport: vi.fn(), confirmLastExport: vi.fn(), closeGate: vi.fn() }));
vi.mock("../../usecases/export-delivery", () => ({ downloadWaiting: vi.fn() }));
vi.mock("../../usecases/export-shorts", () => ({
  beginExport: vi.fn(),
  confirmExport: vi.fn(),
  retryFailed: vi.fn(),
  closeExport: vi.fn(),
  exportsLeft: () => null,
  keptShorts: (rows: unknown[]) => rows,
}));

const { useAuthStore } = await import("../../state/auth-store");
const { useBrandStore } = await import("../../state/brand-store");
const { useClipStore } = await import("../../state/clip-store");
const { useEntitlementStore } = await import("../../state/entitlement-store");
const { useShortsStore } = await import("../../state/shorts-store");
const { ExportButton } = await import("./ExportButton");
const { ExportShortsBar } = await import("./ExportShortsBar");
await import("./BrandExportNote");

const claims = (plan: string, freeLeft = 2) => ({ v: 1, sub: "a", plan, free_exports_remaining: freeLeft, period_end: 9e9, iat: 0, exp: 9e9 }) as never;
let host: HTMLElement;
let root: Root;
const settle = (step: () => void = () => undefined) =>
  act(async () => {
    step();
    await new Promise((resolve) => setTimeout(resolve, 5));
  });
const notes = () => [...host.querySelectorAll('[data-testid="brand-export-note"]')].map((el) => el.textContent);
/** Both places at once: the editor's top bar, and the list. */
const show = () =>
  settle(() => {
    root.render(createElement(MemoryRouter, null, createElement(ExportButton), createElement(ExportShortsBar)));
  });

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  for (const store of [useAuthStore, useBrandStore, useClipStore, useEntitlementStore, useShortsStore]) {
    (store as { setState(s: unknown, replace: true): void; getInitialState(): unknown }).setState(store.getInitialState(), true);
  }
  useAuthStore.setState({ status: "signed_in" });
  useEntitlementStore.setState({ claims: claims("free") });
  useBrandStore.setState({ drawn: { main: "#ff8877" } });
  useShortsStore.setState({ rows: [{ shortId: 1, clipId: "c", kept: true, state: "ready" }] as never });
  host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
});
afterEach(async () => {
  await settle(() => {
    root.unmount();
  });
  host.remove();
  vi.unstubAllGlobals();
});

describe("the brand on Free", () => {
  it("is said under the counter in the editor, and in the list's export bar", async () => {
    await show();
    expect(notes()).toEqual([brandExport.free, brandExport.free]);
    const counter = host.querySelector('[data-testid="export-counter"]');
    expect(counter?.firstChild?.textContent).toBe(messages.export.counter(2, 3));
    expect(counter?.lastElementChild?.textContent).toBe(brandExport.free);
    expect(host.querySelector('[data-testid="shorts-export"]')?.textContent).toContain(brandExport.free);
  });

  it.each([
    ["on Creator", () => { useEntitlementStore.setState({ claims: claims("creator") }); }],
    ["signed out", () => { useAuthStore.setState({ status: "anonymous" }); useEntitlementStore.setState({ claims: null }); }],
    ["signed out with a token still here", () => { useAuthStore.setState({ status: "anonymous" }); }],
    ["without a brand", () => { useBrandStore.setState({ drawn: null }); }],
  ])("%s it is not said", async (_, now) => {
    now();
    await show();
    expect(notes()).toEqual([]);
  });

  it("on a short that does not use the brand the editor does not say it; the list, where no short is open, does", async () => {
    useClipStore.setState({ edit: { ...useClipStore.getState().edit, brand_off: true } });
    await show();
    expect(notes()).toHaveLength(1);
    expect(host.querySelector('[data-testid="export-counter"]')?.textContent).toBe(messages.export.counter(2, 3));
  });

  it("a plan that runs out while the page is open: the line appears", async () => {
    useEntitlementStore.setState({ claims: claims("creator") });
    await show();
    expect(notes()).toEqual([]);
    await settle(() => {
      useEntitlementStore.setState({ claims: claims("free", 3) });
    });
    expect(notes()).toHaveLength(2);
  });
});
