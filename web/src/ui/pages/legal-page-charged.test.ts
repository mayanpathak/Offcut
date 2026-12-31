// @vitest-environment jsdom
// App (docs/app P531, D-996): the Refund Policy where prices are hidden. Its one sentence that names buying has the
// app's words, also in a visit that shows the website's own pages (a phone whose screens did not load, the package on a
// tablet). A computer reads the website's sentence.
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { MemoryRouter, Route, Routes } from "react-router";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { CHARGED, layCharged } from "../../copy/phone-legal-pay";

const m = vi.hoisted(() => ({ hidden: false }));
vi.mock("../../usecases/start-phone", () => ({ pricesHidden: () => m.hidden }));

import { LegalPage } from "./LegalPage";

let root: Root | undefined;
const text = () => document.body.textContent;

function open(doc: string): void {
  const made = createRoot(document.body.appendChild(document.createElement("div")));
  root = made;
  act(() => {
    made.render(createElement(MemoryRouter, { initialEntries: [`/legal/${doc}`] }, createElement(Routes, null, createElement(Route, { path: "/legal/:doc", element: createElement(LegalPage, { homePath: "/" }) }))));
  });
}

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
});
afterEach(() => {
  act(() => { root?.unmount(); });
  root = undefined;
  document.body.replaceChildren();
  m.hidden = false;
});

// In this order: the words are laid once for a visit, and are not taken back.
it("a computer reads the website's sentence", () => {
  open("refunds");
  expect(text()).toContain(CHARGED[0]);
  expect(text()).not.toContain(CHARGED[1]);
});

it("where prices are hidden the sentence names no buying, on the Refund Policy and on no other page", () => {
  m.hidden = true;
  open("refunds");
  expect(text()).toContain(CHARGED[1]);
  expect(text()).not.toMatch(/\bbuy\b/iu);
  act(() => { root?.unmount(); });
  document.body.replaceChildren();
  for (const doc of ["terms", "privacy"]) {
    open(doc);
    expect(text(), doc).not.toMatch(/\b(buy|upgrade|subscribe)\b/iu);
    act(() => { root?.unmount(); });
    document.body.replaceChildren();
  }
  root = undefined;
});

it("laid twice, it is the same", () => {
  layCharged();
  layCharged();
  m.hidden = true;
  open("refunds");
  expect(text().split(CHARGED[1])).toHaveLength(2);
});
