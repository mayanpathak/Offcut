// @vitest-environment jsdom
// App (docs/app P529a; AP-29, D-1272): `/delete-account` through the real router row. What the store asks of such an address:
// it loads for anyone, names the app, lets a person ask without the app, and says what is kept. And no price stands on it.
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { createMemoryRouter, RouterProvider } from "react-router";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { PRICES_USD } from "../../config/pricing";
import { deleteAccountWords as words } from "../../copy/delete-account";
import { messages } from "../../copy/messages";

const m = vi.hoisted(() => ({ asked: [] as string[] }));
vi.mock("../../config/features", async (real) => {
  const { FEATURES } = await real<typeof import("../../config/features")>();
  return { FEATURES: { ...FEATURES, phone: true } };
});

let root: Root | undefined;
const text = () => document.body.textContent;
const wait = (ms = 20) => act(async () => { await new Promise((r) => setTimeout(r, ms)); });

async function open(): Promise<void> {
  const { router } = await import("../../routes");
  const here = createMemoryRouter(router.routes, { initialEntries: ["/delete-account"] });
  const made = createRoot(document.body.appendChild(document.createElement("div")));
  root = made;
  act(() => { made.render(createElement(RouterProvider, { router: here })); });
  // The page is fetched by its row: it comes a moment after the row is drawn.
  for (let i = 0; i < 500 && document.querySelector('[data-testid="delete-account-page"]') === null; i += 1) await wait();
  expect(document.querySelector('[data-testid="delete-account-page"]')).not.toBeNull();
}

beforeEach(() => {
  m.asked.length = 0;
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.stubGlobal("fetch", (input: RequestInfo | URL) => {
    m.asked.push(String(input instanceof Request ? input.url : input));
    return Promise.reject(new Error("the page asks nothing"));
  });
});
afterEach(() => {
  act(() => { root?.unmount(); });
  root = undefined;
  document.body.replaceChildren();
  vi.unstubAllGlobals();
});

it("loads for a person who is not signed in, names Offcut, and asks the server nothing", async () => {
  await open();
  expect(document.querySelector("h1")?.textContent).toBe(words.title);
  expect(words.title).toContain("Offcut");
  expect(text()).toContain(words.lead);
  expect(m.asked).toEqual([]);
}, 30_000);

it("a person can ask without the app: the mail address is the site's own, as a link", async () => {
  await open();
  const ask = document.querySelector('[data-testid="delete-account-ask"]');
  const link = ask?.querySelector("a");
  expect(link?.getAttribute("href")).toBe(`mailto:${messages.legal.contactEmail}`);
  expect(link?.textContent).toBe(messages.legal.contactEmail);
  expect(ask?.textContent).toContain("within 30 days");
  expect(words.lead).toContain("You do not need the app");
}, 30_000);

it("says how to do it oneself, what is deleted and what is kept", async () => {
  await open();
  expect([...document.querySelectorAll("ol li")].map((li) => li.textContent)).toEqual([...words.self.steps]);
  expect([...document.querySelectorAll("h2")].map((h) => h.textContent)).toEqual([words.self.heading, words.ask.heading, words.deleted.heading, words.kept.heading]);
  expect(text()).toContain(words.deleted.body);
  expect([...document.querySelectorAll("ul li")].map((li) => li.textContent)).toEqual([...words.kept.items]);
}, 30_000);

it("no price and no offer stands on it, and the way back is the landing page", async () => {
  await open();
  const all = text();
  expect(all).not.toMatch(/\$|\/month|\/year|Upgrade|Buy|Subscribe|Creator/u);
  for (const price of Object.values(PRICES_USD).filter((usd) => usd > 0)) expect(all).not.toContain(String(price));
  expect(document.querySelector("main a")?.getAttribute("href")).toBe("/");
}, 30_000);
