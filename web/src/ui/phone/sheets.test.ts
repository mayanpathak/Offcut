// @vitest-environment jsdom
// App (docs/app P469): the sheet over a screen, the questions, and the editor's sheet. jsdom has no animations and lays
// nothing out, so a sheet is at its place at once; how it moves is looked at in a browser.
import { act, createElement, Fragment } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { phoneWords } from "../../copy/phone-words";
import { BottomSheet, type Detent } from "./BottomSheet";
import { ModalSheet } from "./ModalSheet";
import { PhoneAsk, type Question } from "./PhoneAsk";

let root: Root;
const draw = (what: Parameters<Root["render"]>[0]) => act(async () => { root.render(what); await new Promise((r) => setTimeout(r, 40)); });
const get = (id: string) => document.querySelector<HTMLElement>(`[data-testid="${id}"]`);
const tap = (el: HTMLElement | null) => act(async () => { el?.click(); await Promise.resolve(); });

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  vi.stubGlobal("matchMedia", () => ({ matches: false }));
  document.body.innerHTML = '<div id="root"></div>';
  root = createRoot(document.getElementById("root") as HTMLElement);
});
afterEach(async () => {
  await act(async () => { root.unmount(); await new Promise((r) => setTimeout(r, 60)); });
  vi.unstubAllGlobals();
});

it("takes the focus and gives it back; what is under it cannot be reached meanwhile", async () => {
  const at = (open: boolean) => createElement(Fragment, null, createElement("button", { id: "from" }, "x"), createElement(ModalSheet, { open, onClose: () => undefined, label: "One", children: "words" }));
  await draw(at(false));
  document.getElementById("from")?.focus();
  await draw(at(true));
  const sheet = document.querySelector<HTMLElement>('[role="dialog"]');
  expect(document.activeElement).toBe(sheet);
  expect(sheet?.getAttribute("aria-label")).toBe("One");
  expect(document.getElementById("root")?.hasAttribute("inert")).toBe(true);
  await draw(at(false));
  expect(document.querySelector('[role="dialog"]')).toBeNull();
  expect(document.getElementById("root")?.hasAttribute("inert")).toBe(false);
  expect(document.activeElement?.id).toBe("from");
});

it("of two sheets only the top one can be reached", async () => {
  const sheet = (label: string, open: boolean) => createElement(ModalSheet, { key: label, open, onClose: () => undefined, label, children: label });
  const layerOf = (label: string) => document.querySelector(`[aria-label="${label}"]`)?.parentElement;
  await draw([sheet("One", true), sheet("Two", false)]);
  await draw([sheet("One", true), sheet("Two", true)]);
  expect(layerOf("One")?.hasAttribute("inert")).toBe(true);
  expect(layerOf("Two")?.hasAttribute("inert")).toBe(false);
  await draw([sheet("One", true), sheet("Two", false)]);
  expect(layerOf("One")?.hasAttribute("inert")).toBe(false);
  expect(document.getElementById("root")?.hasAttribute("inert")).toBe(true);
});

it("asks each of the four questions in its words; beside it is the quiet answer", async () => {
  for (const question of Object.keys(phoneWords.ask) as Question[]) {
    const yes = vi.fn();
    const no = vi.fn();
    await draw(createElement(PhoneAsk, { key: question, question, open: true, onYes: yes, onNo: no }));
    const words = phoneWords.ask[question];
    expect(get("phone-ask")?.textContent).toBe(words.title + words.body + words.yes + words.no);
    await tap(get("ask-yes"));
    expect([yes.mock.calls.length, no.mock.calls.length]).toEqual([1, 0]);
    await tap(get("ask-no"));
    await tap(get("sheet-scrim"));
    expect(no).toHaveBeenCalledTimes(2);
  }
});

it("the editor's sheet: a tap on its handle goes one stop up, and from the top to the lowest", async () => {
  const asked: Detent[] = [];
  const at = (detent: Detent) => createElement(BottomSheet, { detent, onDetent: (d: Detent) => { asked.push(d); }, label: "Edit", children: "panel" });
  for (const detent of ["peek", "half", "full"] as const) {
    await draw(at(detent));
    await tap(get("sheet-handle"));
  }
  expect(asked).toEqual(["half", "full", "peek"]);
  expect(get("sheet-handle")?.getAttribute("aria-label")).toBe(phoneWords.sheet.smaller);
});
