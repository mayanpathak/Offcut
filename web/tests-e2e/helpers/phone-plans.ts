// App (docs/app P525b, §6.8c; D-1235 to D-1239): `/plans` as it is opened: in a phone's own browser, inside the app, on a
// computer; and the return from the merchant's page. The server is the fake one, and so is the merchant.

import { type Browser, expect, type Page } from "@playwright/test";

import { FAKE_CHECKOUT_URL, FAKE_PORTAL_URL, type FakeApi, type FakeApiOptions, installFakeApi } from "./fake-api";

const RENEWS = Math.floor(Date.UTC(2030, 0, 3, 12) / 1000);
export const PAYS = { plan: "creator", subscription: { interval: "monthly", status: "active", cancel_at_period_end: false, current_period_end: RENEWS } } as const;
const PRICE = /[$€£₹]\s?\d/u;

export const billing = (api: FakeApi) => api.requests.filter(({ path }) => path.startsWith("/billing/"));

/** The merchant's two pages, each with a name of its own. */
async function routeMerchant(page: Page): Promise<void> {
  for (const [url, title] of [[FAKE_CHECKOUT_URL, "Fake checkout"], [FAKE_PORTAL_URL, "Fake portal"]] as const) {
    await page.route(url, (route) => route.fulfill({ contentType: "text/html", body: `<!doctype html><title>${title}</title>` }));
  }
}

export type PlansVisit = "app" | "chrome" | "denied";

export async function openAt(page: Page, address: string, visit: PlansVisit, options: FakeApiOptions = {}): Promise<FakeApi> {
  await page.addInitScript((as) => {
    if (as === "app") window.__offcutDev ??= { phoneSeed: { inApp: true } } as unknown as NonNullable<Window["__offcutDev"]>;
    if (as === "denied") window.sessionStorage.setItem("offcut.phone.denied", "1");
  }, visit);
  const api = await installFakeApi(page, options);
  await routeMerchant(page);
  await page.goto(address, { waitUntil: "domcontentloaded" });
  return api;
}

/** Writes down every text that is ever in the page, also one that is gone in the next frame. */
export async function keepEveryText(page: Page): Promise<() => Promise<string[]>> {
  await page.addInitScript(() => {
    const w = window as unknown as { e2eEver: string[] };
    w.e2eEver = [];
    new MutationObserver((changes) => {
      for (const { addedNodes, target, type } of changes) {
        if (type === "characterData") w.e2eEver.push(target.textContent ?? "");
        for (const node of addedNodes) if (!["SCRIPT", "STYLE", "LINK"].includes(node.nodeName)) w.e2eEver.push(node.textContent ?? "");
      }
    }).observe(document, { childList: true, subtree: true, characterData: true });
  });
  return async () => (await page.evaluate(() => (window as unknown as { e2eEver: string[] }).e2eEver)).filter((text) => text !== "");
}

/** Inside the app the address is the account's, and no price ever stood in the page. */
export async function noPriceInTheApp(page: Page): Promise<void> {
  const ever = await keepEveryText(page);
  const api = await openAt(page, "/plans", "app", { session: { plan: "free" } });
  await expect(page).toHaveURL(/\/account$/);
  await expect(page.getByTestId("account-plan-line")).toBeVisible();
  const texts = await ever();
  expect(texts.length).toBeGreaterThan(3);
  expect(texts.filter((text) => PRICE.test(text))).toEqual([]);
  expect(billing(api)).toEqual([]);
}

/** A computer, and a tablet: the account's page, with today's offers. */
export async function aComputer(browser: Browser): Promise<void> {
  const context = await browser.newContext({ isMobile: false, hasTouch: false, userAgent: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36", viewport: { width: 1280, height: 800 } });
  try {
    const page = await context.newPage();
    const asked: string[] = [];
    page.on("request", (request) => { asked.push(new URL(request.url()).pathname); });
    await openAt(page, "/plans", "chrome", { session: { plan: "free" } });
    await expect(page).toHaveURL(/\/account$/);
    await expect(page.getByRole("button", { name: "$15/month" })).toBeVisible();
    // The page that sends it on is fetched, and no screen of a phone, nor its start.
    expect(asked.some((path) => path.includes("/assets/PlansPage-"))).toBe(true);
    expect(asked.filter((path) => /\/assets\/(Phone[A-Z]|boot-)/u.test(path)), "no phone screen").toEqual([]);
  } finally {
    await context.close();
  }
}
