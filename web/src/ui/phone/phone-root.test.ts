// @vitest-environment jsdom
// App (docs/app P459): the root of a phone's page and the boundary around its screens.
import { act, createElement, lazy, Suspense } from "react";
import { createRoot, type Root } from "react-dom/client";
import { createMemoryRouter, type DataRouter, Navigate } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { useAuthStore } from "../../state/auth-store";
import { PHONE_OFF, setPhoneState } from "../../state/phone-store";
import { DENIED_MARK } from "../../usecases/start-phone";

const leaveCallback = vi.hoisted(() => vi.fn((goHome: () => void) => { void goHome; }));
vi.mock("../../usecases/phone-signin-return", () => ({ leaveCallback }));

import { PhoneBoundary } from "./PhoneBoundary";
import { PhoneRoot } from "./PhoneRoot";

let host: HTMLElement;
let root: Root;
let landingDrawn = 0;

function Landing() {
  landingDrawn += 1;
  return createElement("p", null, "landing");
}

const at = (path: string): DataRouter =>
  createMemoryRouter(
    [
      { path: "/", element: createElement(Landing) },
      { path: "/app", element: createElement("p", null, "editor") },
      { path: "/settings", element: createElement("p", null, "settings") },
      { path: "/auth/callback", element: createElement("p", null, "signing in") },
      { path: "*", element: createElement(Navigate, { to: "/", replace: true }) },
    ],
    { initialEntries: [path] },
  );
const draw = (router: DataRouter) => act(async () => { root.render(createElement(PhoneRoot, { router })); await Promise.resolve(); });
const viewport = () => document.querySelector("meta")?.getAttribute("content");

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  document.head.innerHTML = '<meta name="viewport" content="width=device-width, initial-scale=1.0">';
  document.body.innerHTML = '<div id="root"></div>';
  host = document.getElementById("root") as HTMLElement;
  root = createRoot(host);
  landingDrawn = 0;
  window.sessionStorage.clear();
  setPhoneState({ phone: true, inApp: false });
});
afterEach(async () => {
  await act(async () => { root.unmount(); await Promise.resolve(); });
  setPhoneState(PHONE_OFF);
});

describe("PhoneRoot", () => {
  it("dresses the page while the address is not the landing page, and takes it off there", async () => {
    const router = at("/app");
    await draw(router);
    expect(host.textContent).toBe("editor");
    expect(document.documentElement.dataset["device"]).toBe("phone");
    expect(viewport()).toBe("width=device-width, initial-scale=1.0, viewport-fit=cover, interactive-widget=resizes-content");
    await act(() => router.navigate("/"));
    expect(host.textContent).toBe("landing");
    expect(document.documentElement.hasAttribute("data-device")).toBe(false);
    expect(viewport()).toBe("width=device-width, initial-scale=1.0");
    await act(() => router.navigate("/settings"));
    expect(document.documentElement.dataset["device"]).toBe("phone");
    expect(viewport()?.match(/viewport-fit/gu)).toHaveLength(1);
  });
  it.each(["/", "/no/such/page"])("inside the app, %s opens the editor and the landing page is never drawn", async (path) => {
    setPhoneState({ phone: true, inApp: true });
    const router = at(path);
    await draw(router);
    await vi.waitFor(() => expect(host.textContent).toBe("editor"));
    expect(router.state.location.pathname).toBe("/app");
    expect(landingDrawn).toBe(0);
  });
  it("inside the app, a later move to the landing page opens the editor", async () => {
    setPhoneState({ phone: true, inApp: true });
    const router = at("/settings");
    await draw(router);
    await act(() => router.navigate("/"));
    await vi.waitFor(() => expect(host.textContent).toBe("editor"));
    expect(landingDrawn).toBe(0);
  });
  it("in a phone's ordinary Chrome the landing page stays", async () => {
    await draw(at("/"));
    expect(host.textContent).toBe("landing");
    expect(document.documentElement.hasAttribute("data-device")).toBe(false);
  });
});

describe("PhoneBoundary", () => {
  const broken = lazy(() => Promise.reject<{ default: () => null }>(new Error("the file did not load")));
  const drawBroken = (reload: () => void) =>
    act(async () => {
      root.render(createElement(PhoneBoundary, { reload, children: createElement(Suspense, { fallback: "…" }, createElement(broken)) }));
      await Promise.resolve();
    });
  beforeEach(() => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
  });
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("a screen that fails to load: the mark, then one reload", async () => {
    const reload = vi.fn(() => {
      expect(window.sessionStorage.getItem(DENIED_MARK)).toBe("1");
    });
    await drawBroken(reload);
    await vi.waitFor(() => expect(reload).toHaveBeenCalledTimes(1));
    expect(host.textContent).toBe("");
  });
  it("where no mark can be kept there is no reload, so no loop", async () => {
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new DOMException("full", "QuotaExceededError");
    });
    const reload = vi.fn();
    await drawBroken(reload);
    await vi.waitFor(() => expect(host.textContent).toBe(""));
    expect(reload).not.toHaveBeenCalled();
  });
});

it("the link's page is no end of the road: signed in there, the person is sent on; anywhere else, or signed out, nothing moves", async () => {
  useAuthStore.setState({ status: "anonymous" });
  const router = at("/auth/callback");
  await draw(router);
  expect(leaveCallback).not.toHaveBeenCalled();
  await act(async () => { useAuthStore.setState({ status: "signed_in" }); await Promise.resolve(); });
  expect(leaveCallback).toHaveBeenCalledOnce();
  await act(async () => { leaveCallback.mock.calls[0]?.[0](); await Promise.resolve(); });
  expect(router.state.location.pathname).toBe("/app");
  expect(leaveCallback).toHaveBeenCalledOnce();
  useAuthStore.setState({ status: "unknown" });
});
