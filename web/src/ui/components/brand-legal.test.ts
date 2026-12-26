// @vitest-environment jsdom
// What the settings page and the Privacy Policy say of the person's brand, by the flag, and the form in Settings
// (v6.10implementation §14, D-1129; P550). The model is `control-legal.test.ts`.

import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { MemoryRouter, Route, Routes } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { brandForm, brandPrivacy, brandSwitch } from "../../copy/brand";

const flags = vi.hoisted(() => ({ brand_kit: true, shorts_control: true }));
vi.mock("../../config/features", () => ({ FEATURES: flags }));

/** The pages as a build with this flag has them: the flag is read when a file is loaded. */
async function build(brand_kit: boolean) {
  Object.assign(flags, { brand_kit });
  vi.resetModules();
  const { SettingsPage } = await import("../pages/SettingsPage");
  const { LegalPage } = await import("../pages/LegalPage");
  const { useBrandStore } = await import("../../state/brand-store");
  await import("./BrandLegal");
  await import("./BrandForm");
  return { SettingsPage, LegalPage, useBrandStore };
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

describe("what the pages say of the brand (P550)", () => {
  it("with the flag off: nothing of it, on any page", async () => {
    for (const page of ["settings", "terms", "privacy", "refunds"] as const) {
      const shown = await text(page, OFF);
      for (const words of [brandPrivacy.what, brandPrivacy.page, brandForm.title]) {
        expect(shown).not.toContain(words);
      }
    }
  });

  it("with it on, the settings list ends with its row, and every row of before is there", async () => {
    await text("settings", OFF);
    const rows = () => [...host.querySelectorAll('[data-testid="what-leaves"] tbody tr')].map((row) => [...row.children].map((cell) => cell.textContent));
    const before = rows();
    await text("settings", ON);
    expect(rows()).toEqual([...before, [brandPrivacy.what, brandPrivacy.leaves]]);
  });

  it("the Privacy Policy says it in its own words; the terms and the refunds do not", async () => {
    const before = await text("privacy", OFF);
    const shown = await text("privacy", ON);
    expect(shown).toContain(brandPrivacy.page);
    expect(shown.replace(`${brandPrivacy.what}${brandPrivacy.updated}${brandPrivacy.page}`, "")).toBe(before);
    for (const page of ["terms", "refunds"] as const) {
      expect(await text(page, ON)).not.toContain(brandPrivacy.what);
    }
  });

  it("Settings has the form, and no \"Use my brand\", which is one short's", async () => {
    ON.useBrandStore.setState({ sub: "a", kit: { main: "#ff8877", font: "modern", logoOn: true, corner: "top_left" } });
    const shown = await text("settings", ON);
    expect(host.querySelector('[data-testid="brand-setting"] [data-testid="brand-form"]')).not.toBeNull();
    expect(shown).toContain(brandForm.title);
    expect(shown).not.toContain(brandSwitch.label);
  });
});
