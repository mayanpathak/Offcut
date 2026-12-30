// @vitest-environment jsdom
// App (docs/app P525b, §6.8c; D-1235, D-1236, D-1238, D-1243): `/plans` in each row of the plan's table but the mail's two,
// through the real router row, the real guard in `platform/phone.ts` and the real paying functions. The server is a fake.
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { createMemoryRouter, RouterProvider } from "react-router";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { PRICES_USD } from "../../config/pricing";
import { messages } from "../../copy/messages";
import { phoneWords } from "../../copy/phone-words";
import type { MeResponse } from "../../gen/api";

const m = vi.hoisted(() => ({ me: vi.fn(), checkout: vi.fn(), portal: vi.fn(), refresh: vi.fn(), track: vi.fn(), zone: vi.fn() }));
vi.mock("../../net/api-client", async (real) => ({ ...(await real<typeof import("../../net/api-client")>()), getMe: m.me, createCheckout: m.checkout, getPortal: m.portal, refresh: m.refresh }));
vi.mock("../../analytics/client", () => ({ track: m.track, flush: vi.fn() }));
vi.mock("../../persistence/entitlement-repo", () => ({ put: () => Promise.resolve() }));
vi.mock("../../state/entitlement-store", async (real) => ({ ...(await real<typeof import("../../state/entitlement-store")>()), setToken: vi.fn() }));

type Store = (typeof import("../../state/auth-store"))["useAuthStore"];
let auth: Store;
let root: Root;
/** Every text that stood in the page at any moment, also for one frame. */
let ever: string[];
let watch: MutationObserver;
const words = phoneWords.plans;
const month = messages.upgrade.monthly(PRICES_USD.creatorMonthly);
const year = messages.upgrade.annual(PRICES_USD.creatorAnnual);
const get = (id: string) => document.querySelector<HTMLElement>(`[data-testid="${id}"]`);
const button = (id: string) => get(id) as HTMLButtonElement | null;
const text = () => document.body.textContent;
const wait = (ms = 20) => act(async () => { await new Promise((r) => setTimeout(r, ms)); });
const tap = async (id: string) => { act(() => { get(id)?.click(); }); await wait(); };
const DAY = Date.UTC(2027, 0, 3, 12) / 1000;
const sub = (over: object = {}) => ({ interval: "monthly", status: "active", cancel_at_period_end: false, current_period_end: DAY, ...over });
const holds = (plan: "free" | "creator", subscription: object | null = null): void => {
  m.me.mockResolvedValue({ ok: true, data: { email: "ann@example.com", plan, subscription, entitlement_token: "t" } as unknown as MeResponse });
};

/** A visit of its own, as the browser has it: the guard keeps what it was told for the whole visit. */
async function open(visit: "app" | "chrome" | "computer", status: "signed_in" | "anonymous" | "unknown" = "signed_in"): Promise<void> {
  vi.resetModules();
  const phone = await import("../../platform/phone");
  if (visit !== "computer") phone.hidePrices(visit === "app");
  auth = (await import("../../state/auth-store")).useAuthStore;
  auth.setState({ status, email: status === "signed_in" ? "ann@example.com" : null });
  const { PlansPage } = await import("./PlansPage");
  const router = createMemoryRouter(
    [{ path: "/plans", element: createElement(PlansPage, { accountPath: "/account" }) }, { path: "/account", element: createElement("p", null, "the account") }],
    { initialEntries: ["/plans"] },
  );
  act(() => { root.render(createElement(RouterProvider, { router })); });
  await wait();
}

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  vi.clearAllMocks();
  m.refresh.mockResolvedValue({ ok: false });
  m.checkout.mockResolvedValue({ ok: false, failure: { code: "E_NET_OFFLINE" } });
  m.portal.mockResolvedValue({ ok: false, failure: { code: "E_NET_OFFLINE" } });
  vi.spyOn(Intl.DateTimeFormat.prototype, "resolvedOptions").mockImplementation(() => ({ timeZone: m.zone() as string }) as Intl.ResolvedDateTimeFormatOptions);
  m.zone.mockReturnValue("Europe/Berlin");
  document.body.innerHTML = '<div id="root"></div>';
  ever = [];
  watch = new MutationObserver((changes) => { for (const change of changes) for (const node of change.addedNodes) ever.push(node.textContent ?? ""); });
  watch.observe(document.body, { childList: true, subtree: true, characterData: true });
  root = createRoot(document.getElementById("root") as HTMLElement);
});
afterEach(async () => {
  await act(async () => { root.unmount(); await Promise.resolve(); });
  watch.disconnect();
  vi.restoreAllMocks();
});

it.each(["app", "computer"] as const)("on a visit in the %s it is the account's address, and no price stood there for one frame", async (visit) => {
  holds("free");
  await open(visit);
  expect(text()).toBe("the account");
  expect(ever.join(" ")).not.toMatch(/\$|creator|manage/iu);
  expect(m.me).not.toHaveBeenCalled();
});

it("signed out: both offers are read and not yet tapped, over today's sign-in form", async () => {
  await open("chrome", "anonymous");
  expect([button("offer-creator_monthly")?.textContent, button("offer-creator_annual")?.textContent]).toEqual([month, year]);
  expect([button("offer-creator_monthly")?.disabled, button("offer-creator_annual")?.disabled]).toEqual([true, true]);
  expect(get("plans-first")?.textContent).toBe(words.first);
  expect(get("sign-in-email")).not.toBeNull();
  // The link was sent, and then its session is there: the offers can be tapped.
  await act(async () => { auth.setState({ status: "link_sent", email: "ann@example.com" }); await Promise.resolve(); });
  expect(get("plans-first")?.textContent).toBe(words.comeBack);
  holds("free");
  await act(async () => { auth.setState({ status: "signed_in" }); await Promise.resolve(); });
  await wait();
  expect(button("offer-creator_monthly")?.disabled).toBe(false);
  expect(get("sign-in-email")).toBeNull();
});

it("until the session is known nobody is asked to sign in", async () => {
  await open("chrome", "unknown");
  expect(text()).toContain(words.reading);
  expect(get("sign-in-email")).toBeNull();
});

it.each([["creator_monthly"], ["creator_annual"]] as const)("Free: %s is asked of the server once, and what fails is said", async (offer) => {
  holds("free");
  await open("chrome");
  expect(get("plans-plan")?.textContent).toBe(phoneWords.account.free);
  expect(text()).toContain("in up to 1080p where your phone can");
  let answer: (outcome: object) => void = () => undefined;
  m.checkout.mockReturnValueOnce(new Promise((resolve) => { answer = resolve; }));
  await tap(`offer-${offer}`);
  expect(get("plans-status")?.textContent).toBe(messages.upgrade.opening);
  await tap("offer-creator_monthly");
  await tap("offer-creator_annual");
  expect(m.checkout.mock.calls.map(([asked]: unknown[]) => asked)).toEqual([{ offer }]);
  await act(async () => { answer({ ok: false, failure: { code: "E_NET_OFFLINE" } }); await Promise.resolve(); });
  expect(get("plans-status")?.textContent).toContain(messages.errors.E_NET_OFFLINE.title);
  expect(button("offer-creator_monthly")?.disabled).toBe(false);
});

it("back from the merchant's page, shown as it was left, the offers can be tapped again", async () => {
  holds("free");
  await open("chrome");
  m.checkout.mockReturnValueOnce(new Promise(() => undefined));
  await tap("offer-creator_monthly");
  expect(button("offer-creator_monthly")?.disabled).toBe(true);
  await act(async () => { window.dispatchEvent(Object.assign(new Event("pageshow"), { persisted: true })); await Promise.resolve(); });
  expect(button("offer-creator_monthly")?.disabled).toBe(false);
});

it.each([
  ["renews", sub(), "Paid monthly. It renews on 3 January 2027."],
  ["ends", sub({ cancel_at_period_end: true }), "Paid monthly. It ends on 3 January 2027, and then you are on the Free plan."],
  ["past due", sub({ status: "past_due", interval: "annual" }), `Paid yearly. ${messages.account.pastDue}`],
])("Creator that %s: no offer, and the merchant's portal", async (_name, subscription, line) => {
  holds("creator", subscription);
  await open("chrome");
  expect(get("plans-plan")?.textContent).toBe(phoneWords.account.creator);
  expect(get("plans-period")?.textContent).toBe(line);
  expect(get("plans-offers")).toBeNull();
  expect(get("plans-manage")?.textContent).toBe("Manage or cancel");
  await tap("plans-manage");
  expect(m.portal).toHaveBeenCalledOnce();
  expect(m.checkout).not.toHaveBeenCalled();
});

it("who is still billed gets no second offer, and who was a subscriber once gets both", async () => {
  holds("free", sub({ status: "past_due" }));
  await open("chrome");
  expect([get("plans-offers") !== null, get("plans-manage") !== null]).toEqual([false, true]);
  act(() => { root.unmount(); });
  root = createRoot(document.getElementById("root") as HTMLElement);
  holds("free", sub({ status: "canceled" }));
  await open("chrome");
  expect([get("plans-offers") !== null, get("plans-manage") !== null]).toEqual([true, false]);
});

it("an account that could not be read says so and is read again; no offer stands beside it", async () => {
  m.me.mockResolvedValue({ ok: false, failure: { code: "E_NET_OFFLINE" } });
  await open("chrome");
  expect(get("plans-unread")?.textContent).toContain(messages.errors.E_NET_OFFLINE.title);
  expect(get("plans-offers")).toBeNull();
  holds("free");
  await tap("plans-again");
  expect(get("plans-offers")).not.toBeNull();
});

it.each([["Asia/Calcutta", true], ["Asia/Kolkata", true], ["Europe/Berlin", false]])("the UPI line where the clock is %s: %s", async (zone, stands) => {
  m.zone.mockReturnValue(zone);
  holds("free");
  await open("chrome");
  expect(get("plans-upi") !== null).toBe(stands);
});
