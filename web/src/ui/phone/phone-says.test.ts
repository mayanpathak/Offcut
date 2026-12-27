// @vitest-environment jsdom
// App (docs/app P489, D-1097): the phone's short messages: said once, over an open sheet and over the buttons at the
// bottom edge, with an action that works. jsdom lays nothing out, so places are given; how it looks is looked at.
import { act, createElement, Fragment } from "react";
import { createRoot, type Root } from "react-dom/client";
import { MemoryRouter } from "react-router";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { messages } from "../../copy/messages";
import { useAuthStore } from "../../state/auth-store";
import { useUiStore } from "../../state/ui-store";
import { planFallbackToast } from "../components/plan-fallback";
import { ModalSheet } from "./ModalSheet";
import { liftOver, PhoneSays } from "./PhoneSays";

let root: Root;
const draw = (sheet = false) =>
  act(async () => {
    root.render(createElement(MemoryRouter, null, createElement(Fragment, null, createElement(PhoneSays, { view: "ready" }), createElement(ModalSheet, { open: sheet, onClose: () => undefined, label: "One", children: "words" }))));
    await new Promise((r) => setTimeout(r, 40));
  });
const push = (toast: Parameters<ReturnType<typeof useUiStore.getState>["pushToast"]>[0]) => act(async () => { useUiStore.getState().pushToast(toast); await new Promise((r) => setTimeout(r, 10)); });
const live = () => [...document.querySelectorAll<HTMLElement>("[aria-live]")];
const button = (name: string) => [...document.querySelectorAll<HTMLButtonElement>("button")].find((b) => b.textContent === name);

beforeEach(async () => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  vi.stubGlobal("matchMedia", () => ({ matches: false }));
  useUiStore.setState({ toasts: [], signIn: false });
  useAuthStore.setState({ status: "anonymous", email: null });
  document.body.innerHTML = '<div id="root"></div>';
  root = createRoot(document.getElementById("root") as HTMLElement);
  await draw();
});
afterEach(async () => {
  await act(async () => { root.unmount(); await new Promise((r) => setTimeout(r, 60)); });
  vi.unstubAllGlobals();
});

it("a message is said once: one live region, there before the message, and the message has none of its own", async () => {
  const region = live();
  expect(region).toHaveLength(1);
  await push({ id: "a", message: "Hidden." });
  expect(live()).toEqual(region);
  expect(document.body.textContent?.split("Hidden.")).toHaveLength(2);
  expect(region[0]?.textContent).toBe("Hidden.");
  expect(region[0]?.querySelector('[role="status"], [role="alert"]')).toBeNull();
});

it("can be read and tapped while a sheet is open, which makes the page unreachable", async () => {
  await draw(true);
  const run = vi.fn();
  await push({ id: "a", message: "Hidden.", action: { label: "Undo", run } });
  expect(document.getElementById("root")?.hasAttribute("inert")).toBe(true);
  expect(live()[0]?.closest("[inert]")).toBeNull();
  await act(async () => { button("Undo")?.click(); await Promise.resolve(); });
  expect(run).toHaveBeenCalledOnce();
  expect(useUiStore.getState().toasts).toHaveLength(0);
});

it("a tap on it leaves the focus in the word that is being typed", async () => {
  await push({ id: "a", message: "Hidden.", action: { label: "Undo", run: () => undefined } });
  const down = new MouseEvent("mousedown", { bubbles: true, cancelable: true });
  button("Undo")?.dispatchEvent(down);
  expect(down.defaultPrevented).toBe(true);
});

it("the one that asks to sign in opens the phone's sheet, not the website's box", async () => {
  await push(planFallbackToast("signed_out"));
  await act(async () => { button(messages.plan.signIn)?.click(); await new Promise((r) => setTimeout(r, 40)); });
  expect(document.querySelector('[data-testid="phone-sign-in"]')).not.toBeNull();
  expect(document.querySelector("dialog")).toBeNull();
  await act(async () => { useAuthStore.setState({ status: "signed_in", email: "ann@example.com" }); await new Promise((r) => setTimeout(r, 40)); });
  expect(useUiStore.getState().signIn).toBe(false);
});

it("stands over the buttons at the bottom edge, also above a keyboard, and never leaves the screen", () => {
  // The page is as tall as the keyboard leaves it: 400 of 780 px here, with the word's surface from 260 px down.
  expect(liftOver({ top: 260, bottom: 460 }, 400)).toBe(140);
  expect(liftOver({ top: 700, bottom: 764 }, 780)).toBe(80);
  // Buttons in the middle of a screen are in nobody's way.
  expect(liftOver({ top: 420, bottom: 540 }, 780)).toBe(0);
  expect(liftOver(undefined, 780)).toBe(0);
  // A sheet up to the app bar: under its top, not off the screen.
  expect(liftOver({ top: 56, bottom: 780 }, 780)).toBe(604);
});
