// @vitest-environment jsdom
// What the settings page and the Privacy Policy say of a new background, by the flag (v6.11implementation §14; P593).
// The model is `brand-legal.test.ts`.

import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { MemoryRouter, Route, Routes } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { backgroundLegal } from "../../copy/background";

const flags = vi.hoisted(() => ({ new_background: true, brand_kit: true }));
vi.mock("../../config/features", () => ({ FEATURES: flags }));

/** The pages as a build with this flag has them: the flag is read when a file is loaded. */
async function build(new_background: boolean) {
  Object.assign(flags, { new_background });
  vi.resetModules();
  const { SettingsPage } = await import("../pages/SettingsPage");
  const { LegalPage } = await import("../pages/LegalPage");
  await import("./BrandLegal");
  await import("./BackgroundLegal");
  return { SettingsPage, LegalPage };
}
const OFF = await build(false);
const ON = await build(true);

let host: HTMLElement;
let root: Root;
/** The page's text, with everything that loads by itself there. */
async function text(page: "settings" | "terms" | "privacy" | "refunds", { SettingsPage, LegalPage }: typeof OFF): Promise<string> {
  const routes = createElement(
    Routes,
    null,
    createElement(Route, { path: "/legal/:doc", element: createElement(LegalPage, { homePath: "/" }) }),
    createElement(Route, { path: "/settings", element: createElement(SettingsPage, { homePath: "/" }) }),
  );
  await act(() => Promise.resolve(root.render(null)));
  await act(() => Promise.resolve(root.render(createElement(MemoryRouter, { initialEntries: [page === "settings" ? "/settings" : `/legal/${page}`] }, routes))));
  await act(() => new Promise<void>((done) => setTimeout(done, 20)));
  return host.textContent;
}

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
});
afterEach(async () => {
  await act(() => Promise.resolve(root.unmount()));
  host.remove();
  vi.unstubAllGlobals();
});

describe("what the pages say of a new background (P593)", () => {
  it("with the flag off: nothing of it, on any page", async () => {
    for (const page of ["settings", "terms", "privacy", "refunds"] as const) {
      const shown = await text(page, OFF);
      expect(shown).not.toBe("");
      for (const words of [backgroundLegal.data, backgroundLegal.leaves, backgroundLegal.page]) {
        expect(shown).not.toContain(words);
      }
    }
  });

  it("with it on, the settings list ends with its row, and every row of before is there", async () => {
    const rows = () => [...host.querySelectorAll('[data-testid="what-leaves"] tbody tr')].map((row) => [...row.children].map((cell) => cell.textContent));
    await text("settings", OFF);
    const before = rows();
    await text("settings", ON);
    expect(before.length).toBeGreaterThan(3);
    expect(rows()).toEqual([...before, [backgroundLegal.data, backgroundLegal.leaves]]);
  });

  it("the Privacy Policy says it in its own words; the terms and the refunds do not", async () => {
    const before = await text("privacy", OFF);
    const shown = await text("privacy", ON);
    expect(shown).toContain(backgroundLegal.page);
    expect(shown.replace(`${backgroundLegal.data}${backgroundLegal.updated}${backgroundLegal.page}`, "")).toBe(before);
    for (const page of ["terms", "refunds"] as const) {
      expect(await text(page, ON)).not.toContain(backgroundLegal.data);
    }
  });
});
