// @vitest-environment jsdom
// App (docs/app P505, D-1077): "Start over" under the list is asked about first; "yes" runs the website's own code once.
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { MemoryRouter } from "react-router";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { phoneWords } from "../../copy/phone-words";
import { useShortsStore } from "../../state/shorts-store";
import { useSourceStore } from "../../state/source-store";

const did = vi.hoisted(() => ({ cancel: vi.fn(() => Promise.resolve()), clear: vi.fn() }));
vi.mock("../../usecases/run-source-pipeline", () => ({ cancelSource: did.cancel, retryShortAt: vi.fn() }));

import { PhoneShorts } from "./PhoneShorts";

let root: Root;
const get = (id: string): HTMLElement => {
  const found = document.querySelector<HTMLElement>(`[data-testid="${id}"]`);
  if (found === null) throw new Error(`no ${id}`);
  return found;
};
const tap = (id: string): Promise<void> => act(async () => { get(id).click(); await Promise.resolve(); });

beforeEach(async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.clearAllMocks();
  vi.stubGlobal("matchMedia", () => ({ matches: true, addEventListener: vi.fn(), removeEventListener: vi.fn() }));
  document.body.innerHTML = '<div id="root"></div>';
  useShortsStore.setState({ ...useShortsStore.getInitialState() }, true);
  useSourceStore.setState({ ...useSourceStore.getInitialState(), status: "shorts_ready", clear: did.clear }, true);
  root = createRoot(document.getElementById("root") as HTMLElement);
  await act(async () => { root.render(createElement(MemoryRouter, null, createElement(PhoneShorts, { appPath: "/app" }))); await Promise.resolve(); });
});
afterEach(() => act(async () => { root.unmount(); await Promise.resolve(); }));

it("asks first, and No keeps the list", async () => {
  await tap("shorts-start-over");
  expect(did.clear).not.toHaveBeenCalled();
  expect(get("phone-ask").textContent).toContain(phoneWords.ask.leaveList.body);
  await tap("ask-no");
  expect(did.clear).not.toHaveBeenCalled();
  expect(get("shorts-page").dataset.status).toBe("shorts_ready");
});

it("Yes starts over, once; the next time it asks again", async () => {
  await tap("shorts-start-over");
  await tap("ask-yes");
  expect(did.clear).toHaveBeenCalledOnce();
  expect(did.cancel).not.toHaveBeenCalled();
  await tap("shorts-start-over");
  expect(did.clear).toHaveBeenCalledOnce();
});

it("Yes while the shorts are being made stops the work, by the website's own way", async () => {
  await act(async () => { useSourceStore.setState({ status: "preparing_shorts" }); await Promise.resolve(); });
  await tap("shorts-start-over");
  expect(did.cancel).not.toHaveBeenCalled();
  await tap("ask-yes");
  expect(did.cancel).toHaveBeenCalledOnce();
  expect(did.clear).toHaveBeenCalledOnce();
});

it("every other tap in the list goes through at once", async () => {
  await tap("shorts-list");
  expect(document.querySelector('[data-testid="ask-yes"]')).toBeNull();
});
