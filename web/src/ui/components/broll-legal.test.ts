// @vitest-environment jsdom
// What the settings page, the Terms and the Privacy Policy say with B-roll
// (v6.8implementation §12, DC-60, Y-5; P403), and that they say nothing new
// without it.

import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { MemoryRouter, Route, Routes } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { broll } from "../../copy/broll";

const flags = vi.hoisted(() => ({ layers: true, stock_broll: true }));
vi.mock("../../config/features", () => ({ FEATURES: flags }));

/** The pages as a build with these flags has them: a flag is read when a file is loaded. */
async function build(layers: boolean, stock_broll: boolean) {
  Object.assign(flags, { layers, stock_broll });
  vi.resetModules();
  const { WhatLeavesTable } = await import("./WhatLeavesTable");
  const { LegalPage } = await import("../pages/LegalPage");
  await import("./BrollLegal");
  return { WhatLeavesTable, LegalPage, flags: { layers, stock_broll } };
}
const OFF = await build(false, false);
const OWN = await build(true, false);
const STOCK = await build(true, true);

let host: HTMLElement;
let root: Root;
/** The page's text, with everything that loads by itself there. */
async function text(page: "settings" | "terms" | "privacy" | "refunds", { WhatLeavesTable, LegalPage, flags: built }: typeof OFF): Promise<string> {
  Object.assign(flags, built);
  const shown =
    page === "settings"
      ? createElement(WhatLeavesTable)
      : createElement(MemoryRouter, { initialEntries: [`/legal/${page}`] }, createElement(Routes, null, createElement(Route, { path: "/legal/:doc", element: createElement(LegalPage, { homePath: "/" }) })));
  await act(() => Promise.resolve(root.render(null)));
  await act(() => Promise.resolve(root.render(shown)));
  await act(() => new Promise<void>((done) => setTimeout(done, 10)));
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

describe("what the pages say of clips and stock", () => {
  it("with the flags off: nothing of it", async () => {
    for (const page of ["settings", "terms", "privacy", "refunds"] as const) {
      expect(await text(page, OFF)).not.toMatch(/Pixabay|[Yy]our clips|Stock searches/u);
      expect(host.querySelector('[data-testid="broll-legal"]')).toBeNull();
    }
  });

  it("with `layers`: the clips, and no word of searches", async () => {
    expect(await text("settings", OWN)).toContain(broll.leaves.names.data);
    expect(await text("terms", OWN)).toContain("You must have the right to use the clips and pictures you add.");
    const privacy = await text("privacy", OWN);
    expect(privacy).toContain(broll.legal.privacy.body[0]);
    expect(privacy).toContain(broll.legal.updated);
    for (const page of ["settings", "terms", "privacy"] as const) {
      expect(await text(page, OWN)).not.toMatch(/Pixabay|[Ss]tock/u);
    }
  });

  it("with `stock_broll`: the searches too, after everything that was there", async () => {
    expect(await text("settings", STOCK)).toContain(broll.leaves.searches.leaves);
    const rows = [...host.querySelectorAll('[data-testid="what-leaves"] tbody tr th')].map((cell) => cell.textContent);
    expect(rows.slice(-2)).toEqual(["Names of your clips", "Stock searches"]);
    expect(await text("privacy", STOCK)).toContain(broll.legal.searches);
    const headings = [...host.querySelectorAll("h2")].map((heading) => heading.textContent);
    expect(headings.at(-1)).toBe("Your clips and stock video");
    expect(await text("refunds", STOCK)).not.toMatch(/Pixabay|clips and/u);
  });
});
