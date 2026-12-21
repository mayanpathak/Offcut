// @vitest-environment jsdom
// What the settings page, the Terms and the Privacy Policy say with B-roll
// (v6.8implementation §12, DC-60, Y-5; P403), and that they say nothing new
// without it. P412 (CP 1 Q4b, Q8): what speaks of the AI's part only while it
// is on (`ASK_BROLL`).

import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { MemoryRouter, Route, Routes } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { broll } from "../../copy/broll";

const flags = vi.hoisted(() => ({ layers: true, stock_broll: true }));
vi.mock("../../config/features", () => ({ FEATURES: flags }));
const ask = vi.hoisted(() => ({ ASK_BROLL: false }));
vi.mock("../../usecases/broll-ask", () => ask);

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
  ask.ASK_BROLL = false;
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

  it("with `layers`: the clips, and no word of searches, of names or of the AI", async () => {
    const leaves = await text("settings", OWN);
    expect(leaves).toBe(await text("settings", OFF));
    expect(await text("terms", OWN)).toContain("You must have the right to use the clips and pictures you add.");
    const privacy = await text("privacy", OWN);
    expect(privacy).toContain(broll.legal.privacy.body[0]);
    expect(privacy).toContain(broll.legal.updated);
    for (const page of ["settings", "terms", "privacy"] as const) {
      expect(await text(page, OWN)).not.toMatch(/Pixabay|[Ss]tock|names you give|Names of your clips/u);
    }
  });

  it("with `stock_broll`: the searches too, after everything that was there", async () => {
    expect(await text("settings", STOCK)).toContain(broll.leaves.searches.leaves);
    expect(host.textContent).not.toMatch(/suggestion|Names of your clips/u);
    const rows = [...host.querySelectorAll('[data-testid="what-leaves"] tbody tr th')].map((cell) => cell.textContent);
    expect(rows.at(-1)).toBe("Stock searches");
    const privacy = await text("privacy", STOCK);
    expect(privacy).toContain(broll.legal.searches);
    expect(privacy).not.toMatch(/names you give/u);
    const headings = [...host.querySelectorAll("h2")].map((heading) => heading.textContent);
    expect(headings.at(-1)).toBe("Your clips and stock video");
    expect(await text("refunds", STOCK)).not.toMatch(/Pixabay|clips and/u);
  });

  it("while the AI's part is on: the names' row and sentence as approved, and a suggestion's search", async () => {
    ask.ASK_BROLL = true;
    expect(await text("settings", OWN)).toContain(broll.leaves.names.leaves);
    expect(await text("privacy", OWN)).toContain(`${broll.legal.privacy.body[0]} ${broll.legal.privacy.names}`);
    expect(await text("settings", STOCK)).toContain(broll.leaves.searches.leavesAsk);
    const rows = [...host.querySelectorAll('[data-testid="what-leaves"] tbody tr th')].map((cell) => cell.textContent);
    expect(rows.slice(-2)).toEqual(["Names of your clips", "Stock searches"]);
    expect(await text("terms", STOCK)).not.toMatch(/names you give/u);
    for (const page of ["settings", "terms", "privacy", "refunds"] as const) {
      expect(await text(page, OFF)).not.toMatch(/Pixabay|[Yy]our clips|Stock searches|DeepSeek, in China, when the AI plan/u);
    }
  });
});
