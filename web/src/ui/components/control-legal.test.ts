// @vitest-environment jsdom
// V6.9 P441 (plan §12 "What leaves the device", §15.4, DC-70): what the settings page's list and the Privacy
// Policy say with `shorts_control` on (the four rows, the same in both places), and that they say nothing new
// without it, on any page.

import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { MemoryRouter, Route, Routes } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { controlLegal } from "../../copy/control";

const flags = vi.hoisted(() => ({ shorts_control: true }));
vi.mock("../../config/features", () => ({ FEATURES: flags }));

/** The pages as a build with this flag has them: the flag is read when a file is loaded. */
async function build(shorts_control: boolean) {
  Object.assign(flags, { shorts_control });
  vi.resetModules();
  const { WhatLeavesTable } = await import("./WhatLeavesTable");
  const { LegalPage } = await import("../pages/LegalPage");
  await import("./ControlLegal");
  return { WhatLeavesTable, LegalPage };
}
const OFF = await build(false);
const ON = await build(true);

let host: HTMLElement;
let root: Root;
/** The page's text, with everything that loads by itself there. */
async function text(page: "settings" | "terms" | "privacy" | "refunds", { WhatLeavesTable, LegalPage }: typeof OFF): Promise<string> {
  const legal = createElement(Route, { path: "/legal/:doc", element: createElement(LegalPage, { homePath: "/" }) });
  const shown = page === "settings" ? createElement(WhatLeavesTable) : createElement(MemoryRouter, { initialEntries: [`/legal/${page}`] }, createElement(Routes, null, legal));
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

describe("what the pages say of the typed wish (P441)", () => {
  it("with the control off: nothing of it, on any page", async () => {
    for (const page of ["settings", "terms", "privacy", "refunds"] as const) {
      const shown = await text(page, OFF);
      for (const row of controlLegal.rows) {
        expect(shown).not.toContain(row.data);
      }
      expect(shown).not.toContain(controlLegal.heading);
      expect(host.querySelector('[data-testid="control-legal"]')).toBeNull();
      expect(host.querySelector('[data-testid="control-leaves"]')).toBeNull();
    }
  });

  it("with the control on, the settings list ends with the four rows", async () => {
    const before = await text("settings", OFF);
    const shown = await text("settings", ON);
    const rows = [...host.querySelectorAll('[data-testid="control-leaves"]')].map((row) => [row.querySelector("th")?.textContent, row.querySelector("td")?.textContent]);
    expect(rows).toEqual(controlLegal.rows.map((row) => [row.data, row.leaves]));
    expect(rows).toHaveLength(4);
    // The rows are inside the table of what leaves, and every row of before is still there.
    expect(host.querySelector('[data-testid="what-leaves"] [data-testid="control-leaves"]')).not.toBeNull();
    expect(shown.length).toBeGreaterThan(before.length);
  });

  it("with the control on, the Privacy Policy ends with the same four rows under their heading and date", async () => {
    const shown = await text("privacy", ON);
    const section = host.querySelector('[data-testid="control-legal"]');
    expect(section?.querySelector("h2")?.textContent).toBe(controlLegal.heading);
    expect(section?.textContent).toContain(controlLegal.updated);
    for (const row of controlLegal.rows) {
      expect(section?.textContent).toContain(row.data);
      expect(section?.textContent).toContain(row.leaves);
    }
    expect(shown).toContain("DeepSeek");
  });

  it("the Terms and the refund page gain nothing", async () => {
    for (const page of ["terms", "refunds"] as const) {
      expect(await text(page, ON)).toBe(await text(page, OFF));
      expect(host.querySelector('[data-testid="control-legal"]')).toBeNull();
    }
  });

  it("the words are the plan's: the typed wish is not stored and not logged, and a pick never leaves", () => {
    // P451: the receiver is named with its country, as the founder chose at CP 1 and as the plan's words name it.
    expect(controlLegal.rows[0].leaves).toBe('With the transcript, to our server and to DeepSeek, in China, when you press "Make shorts". Not stored, not logged.');
    expect(controlLegal.rows[1].leaves).toBe("Stays in this browser.");
    expect(controlLegal.rows[3].leaves).toBe("Never. Once the short is in your list, editing and exporting it are counted like any other short.");
  });
});
