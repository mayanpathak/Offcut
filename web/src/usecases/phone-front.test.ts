// @vitest-environment jsdom
// App (docs/app P525b, D-1238): what was paid for on another page is there when this one comes back to the front.
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { useAuthStore } from "../state/auth-store";

const m = vi.hoisted(() => ({ read: vi.fn() }));
vi.mock("./confirm-checkout", () => ({ readAccount: m.read }));

import { AWAY_MS, watchFront } from "./phone-front";

const ME = { plan: "creator" };
let shown: "visible" | "hidden";
const turn = (to: "visible" | "hidden"): void => { shown = to; document.dispatchEvent(new Event("visibilitychange")); };
const away = async (ms: number): Promise<void> => { turn("hidden"); vi.setSystemTime(Date.now() + ms); turn("visible"); await vi.advanceTimersByTimeAsync(0); };
const stops: (() => void)[] = [];
const watch = (tell = vi.fn()) => { stops.push(watchFront(tell)); return tell; };

beforeEach(() => {
  vi.useFakeTimers();
  shown = "visible";
  vi.spyOn(document, "visibilityState", "get").mockImplementation(() => shown);
  m.read.mockReset().mockResolvedValue({ ok: true, me: ME });
  useAuthStore.setState({ status: "signed_in" });
});
afterEach(() => {
  stops.splice(0).forEach((stop) => { stop(); });
  vi.restoreAllMocks();
  vi.useRealTimers();
});

it("reads once when the page comes back, however many watch, and tells each", async () => {
  const [one, two] = [watch(), watch()];
  await away(AWAY_MS);
  expect(m.read).toHaveBeenCalledOnce();
  expect([one.mock.calls, two.mock.calls]).toEqual([[[ME]], [[ME]]]);
});

it("a short look away, a visit without a session, and a page that nobody watches ask nothing", async () => {
  watch();
  await away(AWAY_MS - 1);
  useAuthStore.setState({ status: "anonymous" });
  await away(AWAY_MS * 10);
  useAuthStore.setState({ status: "signed_in" });
  stops.splice(0).forEach((stop) => { stop(); });
  await away(AWAY_MS * 10);
  expect(m.read).not.toHaveBeenCalled();
});

it("a read that fails tells nobody, and the next return asks again", async () => {
  const tell = watch();
  m.read.mockResolvedValueOnce({ ok: false, code: "E_NET_OFFLINE" });
  await away(AWAY_MS);
  expect(tell).not.toHaveBeenCalled();
  await away(AWAY_MS);
  expect(tell).toHaveBeenCalledExactlyOnceWith(ME);
});

it("two returns during one read ask once", async () => {
  watch();
  let answer: (read: object) => void = () => undefined;
  m.read.mockReturnValueOnce(new Promise((resolve) => { answer = resolve; }));
  await away(AWAY_MS);
  await away(AWAY_MS);
  expect(m.read).toHaveBeenCalledOnce();
  answer({ ok: true, me: ME });
});
