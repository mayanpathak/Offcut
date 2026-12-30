// @vitest-environment jsdom
// App (docs/app P491, §8.7; D-1230): the account on a phone in each of its states, through the page that reads it; and the
// same page in a visit whose phone screens failed to load, where today's page is drawn and may show no price.
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { MemoryRouter } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { PRICES_USD } from "../../config/pricing";
import { messages } from "../../copy/messages";
import { phoneWords } from "../../copy/phone-words";
import type { MeResponse } from "../../gen/api";
import { useAuthStore } from "../../state/auth-store";
import { useMeterStore } from "../../state/meter-store";
import { PHONE_OFF, setPhoneState } from "../../state/phone-store";

const m = vi.hoisted(() => ({ read: vi.fn(), now: vi.fn(), out: vi.fn(), data: vi.fn(), remove: vi.fn(), hidden: vi.fn(), buy: vi.fn(), portal: vi.fn(), confirm: vi.fn(), wait: vi.fn() }));
vi.mock("../../config/features", async (real) => {
  const { FEATURES } = await real<typeof import("../../config/features")>();
  return { FEATURES: { ...FEATURES, phone: true, shorts_control: true } };
});
vi.mock("../../usecases/confirm-checkout", async (real) => ({ ...(await real<typeof import("../../usecases/confirm-checkout")>()), readAccount: m.read, confirmCheckout: m.confirm, waitForCreator: m.wait }));
vi.mock("../../state/blockers", async (real) => ({ ...(await real<typeof import("../../state/blockers")>()), effectiveNow: m.now }));
vi.mock("../../usecases/sign-out", () => ({ signOut: m.out }));
vi.mock("../../usecases/export-account-data", () => ({ exportAccountData: m.data }));
vi.mock("../../usecases/delete-account", () => ({ deleteAccount: m.remove }));
vi.mock("../../usecases/read-meter", () => ({ readMeter: () => Promise.resolve() }));
vi.mock("../../usecases/start-checkout", () => ({ startCheckout: m.buy }));
vi.mock("../../usecases/open-billing-portal", () => ({ openBillingPortal: m.portal }));
vi.mock("../../usecases/start-phone", async (real) => ({ ...(await real<typeof import("../../usecases/start-phone")>()), pricesHidden: m.hidden }));

import { AccountPage } from "../pages/AccountPage";

let root: Root;
const words = phoneWords.account;
const get = (id: string) => document.querySelector<HTMLElement>(`[data-testid="${id}"]`);
const wait = (ms = 30) => act(async () => { await new Promise((r) => setTimeout(r, ms)); });
const tap = async (id: string) => { await act(async () => { get(id)?.click(); await Promise.resolve(); }); await wait(); };
/** What stands there, without the one sentence the app may say: Google allows it as words, never as a link (D-1239). */
const said = () => document.body.textContent.replace(get("account-managed")?.querySelector("a, button") === null ? words.managed : "", "");
const draw = async () => {
  await act(async () => { root.render(createElement(MemoryRouter, null, createElement(AccountPage, { homePath: "/" }))); await Promise.resolve(); });
  // The phone's page is a chunk of its own.
  await vi.waitFor(async () => { await wait(10); expect(document.querySelector("main")).not.toBeNull(); }, { timeout: 15_000 });
  await wait();
};

type Sub = MeResponse["subscription"];
/** As it arrives: from the server's JSON. */
const sub = (over: Partial<NonNullable<Sub>> = {}): Sub => ({ ...(JSON.parse(`{"interval":"monthly","status":"active","cancel_at_period_end":false,"current_period_end":${String(Date.UTC(2027, 0, 3, 12) / 1000)}}`) as NonNullable<Sub>), ...over });
const signIn = (plan: "free" | "creator", subscription: Sub = null, left = 2) => {
  useAuthStore.setState({ status: "signed_in", email: "ann@example.com" });
  m.now.mockReturnValue({ plan, freeExportsRemaining: left });
  m.read.mockResolvedValue({ ok: true, me: { email: "ann@example.com", plan, subscription } as MeResponse });
};
const PRICE = new RegExp(`[$€₹]|/month|/year|upgrade|buy|subscribe|manage subscription|${String(PRICES_USD.creatorMonthly)}`, "iu");

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  vi.clearAllMocks();
  vi.stubGlobal("matchMedia", () => ({ matches: false }));
  setPhoneState({ phone: true, inApp: true });
  m.hidden.mockReturnValue(true);
  m.now.mockReturnValue(null);
  useAuthStore.setState({ status: "anonymous", email: null });
  useMeterStore.setState({ usage: null });
  document.body.innerHTML = '<div id="root"></div>';
  root = createRoot(document.getElementById("root") as HTMLElement);
});
afterEach(async () => {
  await act(async () => { root.unmount(); await new Promise((r) => setTimeout(r, 30)); });
  setPhoneState(PHONE_OFF);
  vi.unstubAllGlobals();
});

it("signed out: the phone's sign-in, the way to the privacy page, no price, and nothing is read", async () => {
  await draw();
  expect(get("phone-account")).not.toBeNull();
  expect(get("sign-in-email")).not.toBeNull();
  expect([...document.querySelectorAll("nav a")].map((a) => a.getAttribute("href"))).toEqual(["/settings", "/legal/privacy", "/legal/terms"]);
  expect(said()).not.toMatch(PRICE);
  expect(m.read).not.toHaveBeenCalled();
});

it("until the session is known it asks nobody to sign in", async () => {
  useAuthStore.setState({ status: "unknown" });
  await draw();
  expect(get("sign-in-email")).toBeNull();
  expect(said()).toContain(phoneWords.home.connecting);
});

it("Free: the plan, the month's numbers, one sentence on plans without a link; the account is read once", async () => {
  signIn("free");
  useMeterStore.setState({ usage: { requests: { used: 1, limit: 3 }, styling: { used: 0, limit: 10 }, stopped: false } });
  await draw();
  expect(said()).toContain("ann@example.com");
  expect(get("account-plan-line")?.textContent).toBe(words.free);
  expect(get("account-exports")?.textContent).toBe("2 of 3 exports left this month");
  expect(get("account-requests")?.textContent).toContain("2 of 3");
  expect(get("account-managed")?.textContent).toBe("Plans are managed on Offcut's website. Go there to upgrade or cancel.");
  expect(document.querySelector('[data-testid="account-plan"] :is(a, button)')).toBeNull();
  expect(said()).not.toMatch(PRICE);
  expect(m.read).toHaveBeenCalledTimes(1);
});

it.each([
  ["Creator", sub(), "It renews on 3 January 2027."],
  ["Creator that ends", sub({ cancel_at_period_end: true }), "It ends on 3 January 2027, and then you are on the Free plan."],
  ["past due", sub({ status: "past_due" }), words.pastDue],
])("%s: what the period does, and nowhere to pay", async (_name, subscription, line) => {
  signIn("creator", subscription);
  await draw();
  expect(get("account-plan-line")?.textContent).toBe(words.creator);
  expect(get("account-subscription")?.textContent).toBe(line);
  expect(get("account-exports")).toBeNull();
  expect(said()).not.toMatch(PRICE);
  expect(said()).not.toMatch(/payment details/iu);
});

it("the read that failed says so, and the rest stands", async () => {
  signIn("free");
  m.read.mockResolvedValue({ ok: false, code: "E_NET_OFFLINE" });
  await draw();
  expect(get("account-status")?.textContent).toContain(messages.errors.E_NET_OFFLINE.title);
  expect(get("account-plan-line")?.textContent).toBe(words.free);
});

it("the person's data: a line that is true whatever Chrome then asks, and a failure in words", async () => {
  signIn("free");
  await draw();
  m.data.mockResolvedValueOnce({ ok: true });
  await tap("account-download");
  expect(get("data-status")?.textContent).toBe(words.dataReady);
  m.out.mockResolvedValueOnce({ ok: false, code: "E_NET_OFFLINE" });
  await tap("account-sign-out");
  expect(get("data-status")?.textContent).toContain(messages.errors.E_NET_OFFLINE.title);
});

it("deleting asks first, the safe answer first; then nobody is signed in, and it is still said", async () => {
  signIn("free");
  await draw();
  await tap("account-delete");
  expect([...document.querySelectorAll('[data-testid="delete-dialog"] button')].map((b) => b.textContent)).toEqual([words.ask.no, words.ask.yes]);
  await tap("delete-keep");
  expect(m.remove).not.toHaveBeenCalled();
  await tap("account-delete");
  m.remove.mockResolvedValueOnce({ ok: false, code: "E_NET_OFFLINE" });
  await tap("delete-yes");
  expect(get("delete-status")?.textContent).toContain(messages.errors.E_NET_OFFLINE.title);
  m.remove.mockImplementationOnce(() => { useAuthStore.setState({ status: "anonymous", email: null }); return Promise.resolve({ ok: true }); });
  await tap("delete-yes");
  expect(get("account-deleted")?.textContent).toBe(words.deleted);
  expect(get("account-signed-in")).toBeNull();
  expect(get("sign-in-email")).not.toBeNull();
});

it("a visit whose phone screens failed to load draws today's page without a price or a way to pay (D-1230)", async () => {
  setPhoneState(PHONE_OFF);
  signIn("free");
  await draw();
  expect(get("phone-account")).toBeNull();
  expect(get("account-plan")).not.toBeNull();
  expect(document.querySelectorAll('[data-testid="account-plan"] button')).toHaveLength(0);
  expect(said()).not.toMatch(PRICE);
  signIn("creator", sub({ status: "past_due" }));
  await act(async () => { root.unmount(); await Promise.resolve(); });
  root = createRoot(document.getElementById("root") as HTMLElement);
  await draw();
  expect(said()).not.toMatch(PRICE);
  expect(said()).not.toMatch(/payment details/iu);
});

it("a computer has both offers and the portal's button as today, and they still ask the server", async () => {
  setPhoneState(PHONE_OFF);
  m.hidden.mockReturnValue(false);
  signIn("free", sub({ status: "canceled" }));
  m.buy.mockResolvedValue({ ok: false, code: "E_NET_OFFLINE" });
  await draw();
  const buttons = [...document.querySelectorAll<HTMLButtonElement>('[data-testid="account-plan"] button')];
  expect(buttons.map((b) => b.textContent)).toEqual([messages.upgrade.monthly(PRICES_USD.creatorMonthly), messages.upgrade.annual(PRICES_USD.creatorAnnual), messages.account.manage]);
  await act(async () => { buttons[0]?.click(); await Promise.resolve(); });
  expect(m.buy).toHaveBeenCalledExactlyOnceWith("creator_monthly");
});

describe("back from paying (D-1238)", () => {
  const come = async (result: string, inApp: boolean) => {
    window.history.replaceState(null, "", `/account?checkout=${result}`);
    setPhoneState({ phone: true, inApp });
    signIn("creator", sub());
    await draw();
  };
  const notice = () => get("checkout-notice")?.textContent;
  afterEach(() => { window.history.replaceState(null, "", "/"); });

  it.each([[true, "You are on Creator now."], [false, "You are on Creator now. Go back to the app."]])("inside the app: %s, it says “%s”", async (inApp, line) => {
    let answer: (outcome: object) => void = () => undefined;
    m.confirm.mockReturnValueOnce(new Promise((resolve) => { answer = resolve; }));
    await come("success", inApp);
    expect(m.confirm).toHaveBeenCalledExactlyOnceWith("success");
    expect(notice()).toContain(messages.account.confirming);
    // Read once: a page loaded again neither asks nor counts a second time.
    expect(window.location.search).toBe("");
    await act(async () => { answer({ kind: "active", me: { email: "ann@example.com", plan: "creator", subscription: sub() } }); await Promise.resolve(); });
    expect(notice()).toBe(line);
    expect(get("account-subscription")?.textContent).toContain("It renews on");
    expect(said()).not.toMatch(PRICE);
  });

  it("cancelled: nothing was charged", async () => {
    m.confirm.mockResolvedValueOnce({ kind: "cancelled" });
    await come("cancel", true);
    expect(notice()).toBe(messages.account.cancelled);
    expect(said()).not.toMatch(PRICE);
  });

  it("not confirmed within the minute: said with what to do, and asked again by a tap", async () => {
    m.confirm.mockResolvedValueOnce({ kind: "pending" });
    m.wait.mockResolvedValueOnce({ kind: "failed", code: "E_AUTH_SESSION_EXPIRED" });
    await come("success", true);
    expect(notice()).toContain(messages.errors.E_BILLING_PENDING.title);
    await tap("checkout-again");
    expect(m.wait).toHaveBeenCalledOnce();
    expect(notice()).toContain(messages.errors.E_AUTH_SESSION_EXPIRED.title);
    expect(said()).not.toMatch(PRICE);
  });
});

it("an account read again as the page comes to the front is what stands there", async () => {
  signIn("free");
  await draw();
  expect(get("account-subscription")).toBeNull();
  let shown = "hidden";
  const state = vi.spyOn(document, "visibilityState", "get").mockImplementation(() => shown as DocumentVisibilityState);
  const now = vi.spyOn(Date, "now");
  document.dispatchEvent(new Event("visibilitychange"));
  signIn("creator", sub());
  now.mockReturnValue(Date.now() + 60_000);
  shown = "visible";
  document.dispatchEvent(new Event("visibilitychange"));
  now.mockRestore();
  await wait();
  expect(get("account-subscription")?.textContent).toBe("It renews on 3 January 2027.");
  state.mockRestore();
});

it.each([["free", null], ["creator", sub()], ["creator", sub({ status: "past_due" })]] as const)("in a phone's Chrome (%s) “See plans” stands in place of the sentence, and opens beside the page (P525c)", async (plan, subscription) => {
  setPhoneState({ phone: true, inApp: false });
  signIn(plan, subscription);
  await draw();
  const link = get("see-plans");
  expect([link?.textContent, link?.getAttribute("href"), link?.getAttribute("target"), link?.getAttribute("rel")]).toEqual(["See plans", "/plans", "_blank", "noopener"]);
  expect(get("account-managed")).toBeNull();
  expect(document.body.textContent).not.toMatch(PRICE);
});

it("inside the app nothing leads to the plans (P525c)", async () => {
  signIn("creator", sub({ status: "past_due" }));
  await draw();
  expect(get("see-plans")).toBeNull();
  expect(document.querySelector('a[href*="plans"]')).toBeNull();
});
