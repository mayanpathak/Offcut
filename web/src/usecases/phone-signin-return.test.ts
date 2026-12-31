// @vitest-environment jsdom
// App (docs/app P472, D-995): asking for the session as the page comes forward, and the way from the link's page to Home.
import { beforeEach, expect, it, vi } from "vitest";

import { useAuthStore } from "../state/auth-store";

const m = vi.hoisted(() => ({ refresh: vi.fn(), elsewhere: false }));
vi.mock("../net/api-client", () => ({ refresh: m.refresh }));
vi.mock("./phone-waiting", () => ({ waitsElsewhere: () => Promise.resolve(m.elsewhere) }));

import { leaveCallback, linkIsOut, watchReturn } from "./phone-signin-return";

const comeForward = () => { document.dispatchEvent(new Event("visibilitychange")); };
beforeEach(() => {
  vi.restoreAllMocks();
  m.refresh.mockReset().mockResolvedValue({ ok: false });
  m.elsewhere = false;
  sessionStorage.clear();
  useAuthStore.setState({ status: "link_sent" });
});

it("asks each time the page comes forward, one request at a time, and no more once signed in", async () => {
  const stop = watchReturn();
  let answer: (value: unknown) => void = () => undefined;
  m.refresh.mockReturnValueOnce(new Promise((resolve) => { answer = resolve; }));
  comeForward();
  window.dispatchEvent(new Event("pageshow"));
  expect(m.refresh).toHaveBeenCalledTimes(1);
  answer({ ok: false });
  await new Promise((r) => setTimeout(r, 0));
  const hidden = vi.spyOn(document, "visibilityState", "get").mockReturnValue("hidden");
  comeForward();
  expect(m.refresh).toHaveBeenCalledTimes(1);
  hidden.mockReturnValue("visible");
  comeForward();
  expect(m.refresh).toHaveBeenCalledTimes(2);
  await new Promise((r) => setTimeout(r, 0));
  useAuthStore.setState({ status: "signed_in" });
  comeForward();
  expect(m.refresh).toHaveBeenCalledTimes(2);
  useAuthStore.setState({ status: "link_sent" });
  stop();
  comeForward();
  expect(m.refresh).toHaveBeenCalledTimes(2);
});

it("the window that asked for the link goes one step back; if nothing comes of it, Home is opened", async () => {
  vi.useFakeTimers();
  history.pushState({}, "", "/x");
  const back = vi.spyOn(history, "back").mockImplementation(() => undefined);
  const home = vi.fn();
  linkIsOut();
  await leaveCallback(home);
  expect(back).toHaveBeenCalledOnce();
  expect(home).not.toHaveBeenCalled();
  await vi.advanceTimersByTimeAsync(2000);
  expect(home).toHaveBeenCalledOnce();
  // The mark is spent.
  await leaveCallback(home);
  expect(back).toHaveBeenCalledOnce();
  expect(home).toHaveBeenCalledTimes(2);
  vi.useRealTimers();
});

it("a window of its own opens Home; beside a page that has the video it stays", async () => {
  const home = vi.fn();
  await leaveCallback(home);
  expect(home).toHaveBeenCalledOnce();
  m.elsewhere = true;
  await leaveCallback(home);
  expect(home).toHaveBeenCalledOnce();
});
