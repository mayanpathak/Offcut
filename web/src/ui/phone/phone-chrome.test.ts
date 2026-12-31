// @vitest-environment jsdom
// App (docs/app P491, §8.8; D-1231): the bar over the plain pages, and where back leads: by the bar and by Android's own.
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { createBrowserRouter, type DataRouter, RouterProvider } from "react-router";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { phoneWords } from "../../copy/phone-words";
import { PhoneChrome } from "./PhoneChrome";

let root: Root;
let router: DataRouter;
const get = (id: string) => document.querySelector<HTMLElement>(`[data-testid="${id}"]`);
const wait = (ms = 60) => act(async () => { await new Promise((r) => setTimeout(r, ms)); });
const path = () => router.state.location.pathname;
const page = (name: string) => createElement("p", { "data-testid": "page" }, name);

/** This window's first page is `first`; the address bar has nothing of ours before it. */
async function openAt(first: string): Promise<void> {
  window.history.pushState(null, "", first);
  router = createBrowserRouter(["/", "/app", "/app/long", "/account", "/settings", "/legal/:doc", "/auth/callback", "/delete-account"].map((p) => ({ path: p, element: page(p) })));
  await act(async () => { root.render(createElement("div", null, createElement(PhoneChrome, { router }), createElement(RouterProvider, { router }))); await Promise.resolve(); });
  await wait();
}
const go = async (to: string) => { await act(() => router.navigate(to)); await wait(); };
const bar = async () => { await act(async () => { get("page-back")?.click(); await Promise.resolve(); }); await wait(120); };
const android = async () => { window.history.back(); await wait(120); };

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  vi.stubGlobal("scrollTo", vi.fn());
  document.body.innerHTML = '<div id="root"></div>';
  root = createRoot(document.getElementById("root") as HTMLElement);
});
afterEach(async () => {
  await act(async () => { root.unmount(); await Promise.resolve(); });
  await wait();
  router.dispose();
  delete document.documentElement.dataset["way"];
  vi.unstubAllGlobals();
});

it.each([["/", null], ["/app", null], ["/app/long", phoneWords.home.longTitle], ["/account", "Account"], ["/settings", "Settings"], ["/legal/privacy", "Privacy"], ["/legal/terms", "Terms"], ["/legal/refunds", "Refunds"], ["/auth/callback", phoneWords.account.signIn], ["/delete-account", "Offcut"]])("%s: %s", async (at, name) => {
  await openAt(at);
  expect(get("phone-chrome")?.textContent ?? null).toBe(name);
});

it.each([["the bar", bar], ["Android's back", android]])("from Home and back by %s, one page at a time", async (_name, back) => {
  await openAt("/app");
  await go("/account");
  await go("/settings");
  expect(document.documentElement.dataset["way"]).toBe("forward");
  await back();
  expect(path()).toBe("/account");
  expect(document.documentElement.dataset["way"]).toBe("back");
  await back();
  expect(path()).toBe("/app");
  expect(get("phone-chrome")).toBeNull();
});

it.each([["the bar", bar], ["Android's back", android]])("a page opened directly leads to Home by %s, not to the landing page, and is not behind it", async (_name, back) => {
  await openAt("/account");
  await go("/settings");
  await back();
  expect(path()).toBe("/account");
  await back();
  expect(path()).toBe("/app");
  expect(window.location.pathname).toBe("/app");
  expect((window.history.state as { idx?: number }).idx).toBe(0);
});

it("the page of the mail's link takes no entry of its own, and its bar leads to Home", async () => {
  const push = vi.spyOn(window.history, "pushState");
  await openAt("/auth/callback?token=a-secret");
  // One: the test's own way to the address.
  expect(push).toHaveBeenCalledTimes(1);
  await bar();
  expect(path()).toBe("/app");
  push.mockRestore();
});
