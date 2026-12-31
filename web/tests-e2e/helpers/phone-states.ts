// App (docs/app §14.1, P492, P493): every state of the pages that a phone can be brought to without a finished clip, each in
// a browser of its own, so that one never leans on another. The walks of `phone.spec.ts` read them; later batches add
// their states here. The states that need a clip are in the spec, on one clip after another.

import { type Browser, expect, type Page } from "@playwright/test";

import { type FakeApi, type FakeApiOptions, type FakeSession, FAKE_EXPIRED_LINK, installFakeApi } from "./fake-api";
import { genFixture, routeAssets } from "./fixtures";

/** Inside the Android package; in a phone's ordinary Chrome; and a visit whose phone screens failed to load (D-1028). */
export type Visit = "app" | "chrome" | "denied";

export type Reached = { page: Page; api: FakeApi; visit: Visit; name: string };

type State = {
  name: string;
  path: string;
  options?: FakeApiOptions;
  /** What is done there, and how it is known that the screen stands. */
  go: (page: Page) => Promise<void>;
  /** Only in these visits; absent: in all three. */
  only?: readonly Visit[];
};

const SEEN_MS = 20_000;
/** What slides in has arrived. */
const SLID_MS = 450;
/** What is fetched late (the brand's rows, a box on the long page) is there: its words are the same three times in a row. */
async function stands(page: Page): Promise<void> {
  await page.waitForLoadState("networkidle");
  const read: string[] = [];
  await expect(async () => {
    read.push(await page.locator("body").innerText());
    expect(new Set(read.slice(-3)).size === 1 && read.length > 2).toBe(true);
  }).toPass({ timeout: SEEN_MS, intervals: [SLID_MS] });
}
const seen = (id: string) => async (page: Page): Promise<void> => { await expect(page.getByTestId(id).first()).toBeVisible({ timeout: SEEN_MS }); };
const PERIOD_END = Math.floor(Date.UTC(2030, 0, 3, 12) / 1000);
const pays = (over: object = {}): FakeSession => ({ plan: "creator", subscription: { interval: "monthly", status: "active", cancel_at_period_end: false, current_period_end: PERIOD_END, ...over } });
const FREE: FakeSession = { plan: "free", freeExportsRemaining: 2 };
const PHONE = ["app", "chrome"] as const;
const METER = { requests: { used: 1, limit: 3 }, styling: { used: 2, limit: 10 } };

const accountOf = (name: string, session: FakeSession, ends = "account-subscription"): State => ({ name: `the account, ${name}`, path: "/account", options: { session, meter: METER }, go: async (page) => { await seen("account-signed-in")(page); await seen(ends)(page); } });

/** The month's one long video is used up: chosen on Home, a long video stands at the gate, where the website has its offers. */
async function toTheGate(page: Page): Promise<void> {
  await page.getByTestId("choose-input").setInputFiles(genFixture("long_12min.mp4"));
  await expect(page.getByTestId("source-gate")).toHaveAttribute("data-reason", "ready", { timeout: 60_000 });
  await seen("source-pick-rules")(page);
}

async function brandSignIn(page: Page): Promise<void> {
  await seen("brand-setting")(page);
  await page.getByTestId("brand-setting").getByRole("button").first().click();
  await seen("sign-in-dialog")(page);
}

export const PAGES: readonly State[] = [
  { name: "the landing page's address", path: "/", go: seen("phone-home"), only: ["app"] },
  { name: "an unknown address", path: "/no/such/page", go: seen("phone-home"), only: ["app"] },
  // Today's landing page, without its price cards.
  { name: "the landing page inside the app", path: "/", go: async (page) => { await expect(page.getByRole("heading", { level: 1 })).toBeVisible({ timeout: SEEN_MS }); }, only: ["denied"] },
  { name: "Home, signed out", path: "/app", go: seen("phone-home"), only: PHONE },
  { name: "Home, Free", path: "/app", options: { session: FREE, meter: METER }, go: async (page) => { await seen("phone-home")(page); await seen("meter-line")(page); }, only: PHONE },
  { name: "the editor's address", path: "/app", go: async (page) => { await expect(page.getByRole("heading", { level: 1 })).toBeVisible({ timeout: SEEN_MS }); }, only: ["denied"] },
  // P503 (D-1252): a long page with no video leads to Home, where a video is chosen; there is no box for a link (§8.9).
  { name: "the long page without a video", path: "/app/long", options: { session: FREE, meter: METER }, go: async (page) => { await seen("phone-home")(page); await expect(page.getByTestId("link-box")).toHaveCount(0); }, only: PHONE },
  { name: "the long page without phone screens", path: "/app/long", options: { session: FREE, meter: METER }, go: async (page) => { await expect(page.locator("main").first()).toBeVisible({ timeout: SEEN_MS }); }, only: ["denied"] },
  { name: "the long page, the month used up", path: "/app", options: { healthz: { cloudTranscribe: true }, session: FREE, shorts: { response: {}, allowance: { long_videos_remaining: 0, this_source_granted: false } } }, go: toTheGate, only: PHONE },
  { name: "the sign-in's return without a token", path: "/auth/callback", go: seen("callback-failed") },
  { name: "the sign-in's return with a dead link", path: `/auth/callback?token=${FAKE_EXPIRED_LINK}`, go: async (page) => { await seen("callback-failed")(page); await seen("sign-in-email")(page); } },
  { name: "the account, signed out", path: "/account", go: seen("sign-in-email") },
  accountOf("Free", FREE, "account-plan-line"),
  accountOf("Creator", pays()),
  accountOf("Creator that ends", pays({ cancel_at_period_end: true })),
  // Without phone screens its line is left out (D-1230).
  accountOf("past due", pays({ status: "past_due" }), "account-plan-line"),
  // P525b, P525c: the plans' address inside the app; and back from paying, in the app and beside it.
  { name: "the plans page inside the app", path: "/plans", options: { session: FREE }, go: async (page) => { await seen("account-signed-in")(page); await expect(page).toHaveURL(/\/account$/); }, only: ["app", "denied"] },
  { name: "back from paying", path: "/account?checkout=success", options: { session: pays() }, go: async (page) => { await seen("account-subscription")(page); await expect(page.getByTestId("checkout-notice")).toContainText("You are on Creator now."); } },
  { name: "back without paying", path: "/account?checkout=cancel", options: { session: FREE }, go: seen("checkout-notice") },
  { name: "deleting the account", path: "/account", options: { session: FREE }, go: async (page) => { await seen("account-data")(page); await page.getByTestId("account-data").getByRole("button", { name: /delete/iu }).click(); await seen("delete-dialog")(page); } },
  { name: "Settings, signed out", path: "/settings", go: seen("brand-setting") },
  { name: "Settings, Free", path: "/settings", options: { session: FREE }, go: seen("brand-form") },
  { name: "Settings, the brand's sign-in", path: "/settings", go: brandSignIn },
  ...["privacy", "terms", "refunds"].map((doc): State => ({ name: `the page ${doc}`, path: `/legal/${doc}`, go: async (page) => { await expect(page.locator("article")).toBeVisible({ timeout: SEEN_MS }); } })),
  // P529a (D-1272): where an account is deleted without the app. It stands in every kind of visit, and names no price.
  { name: "the delete-account page", path: "/delete-account", go: async (page) => { await seen("delete-account-page")(page); await expect(page.getByRole("heading", { level: 1 })).toContainText("Offcut"); } },
];

async function visitAs(page: Page, visit: Visit): Promise<void> {
  await page.addInitScript((as) => {
    if (as !== "chrome") window.__offcutDev ??= { phoneSeed: { inApp: true } } as unknown as NonNullable<Window["__offcutDev"]>;
    if (as === "denied") window.sessionStorage.setItem("offcut.phone.denied", "1");
  }, visit);
}

const AT_ONCE = 4;

/** Brings up each state of `visit` and hands it to `check`. Answers how many there were. */
export async function walkPages(browser: Browser, visit: Visit, check: (at: Reached) => Promise<void>): Promise<number> {
  const states = PAGES.filter(({ only }) => only === undefined || only.includes(visit));
  const waiting = [...states];
  await Promise.all(Array.from({ length: AT_ONCE }, async () => {
    for (let state = waiting.shift(); state !== undefined; state = waiting.shift()) {
      const context = await browser.newContext({ viewport: { width: 360, height: 740 } });
      try {
        const page = await context.newPage();
        await visitAs(page, visit);
        const api = await installFakeApi(page, state.options ?? {});
        await routeAssets(page);
        await page.goto(state.path, { waitUntil: "domcontentloaded" });
        await expect(state.go(page), `${state.name} (${visit}) is reached`).resolves.toBeUndefined();
        await stands(page);
        await check({ page, api, visit, name: state.name });
      } finally {
        await context.close();
      }
    }
  }));
  return states.length;
}

type Hooks = { fakeUpgrade: (placement: "after_export" | "limit_reached") => void; fakeExportDone: () => void };
const hook = (page: Page, name: keyof Hooks, value?: "after_export" | "limit_reached"): Promise<void> =>
  page.evaluate(([at, given]) => { (window.__offcutDev as unknown as Record<string, (one?: string) => void>)[at as string]?.(given); }, [name, value] as const);

/** The states around one finished clip, on an account with its last free export: where the website asks for money. */
export async function walkClip(page: Page, visit: "app" | "chrome", answer: unknown, check: (at: Reached) => Promise<void>): Promise<void> {
  await page.setViewportSize({ width: 360, height: 740 });
  await visitAs(page, visit);
  const api = await installFakeApi(page, { healthz: { cloudTranscribe: true }, transcribe: { response: answer }, session: { plan: "free", freeExportsRemaining: 1 } });
  await routeAssets(page);
  await page.goto("/app", { waitUntil: "domcontentloaded" });
  const at = async (name: string): Promise<void> => {
    await page.waitForTimeout(SLID_MS);
    await check({ page, api, visit, name });
  };
  await page.getByTestId("choose-input").setInputFiles(genFixture("speech/speech_20s_noevents.mp4"));
  await expect(page.getByTestId("export")).toBeEnabled({ timeout: 60_000 });
  await at("the editor");
  await page.getByTestId("export").click();
  await expect(page.getByTestId("phone-ask")).toBeVisible();
  await at("the question before the last free export");
  await page.getByTestId("ask-no").click();
  await hook(page, "fakeUpgrade", "limit_reached");
  await expect(page.getByTestId("phone-tell")).toBeVisible();
  await at("the month's exports used up");
  await page.getByTestId("tell-close").click();
  await hook(page, "fakeExportDone");
  await hook(page, "fakeUpgrade", "after_export");
  await at("after an export on Free");
  await page.locator("#phone-tab-style").click();
  await page.getByTestId("phone-brand").click();
  await expect(page.getByTestId("phone-brand-top")).toBeVisible();
  await at("the Style tab with the brand");
  await page.goBack();
  // Home, the account, and out: the video stays, and its export asks for the sign-in.
  await page.goBack();
  await page.getByTestId("home-account").click();
  await page.getByTestId("account-sign-out").click();
  await expect(page.getByTestId("sign-in-email")).toBeVisible();
  await page.getByTestId("page-back").click();
  await page.getByTestId("home-continue").click();
  await page.getByTestId("export").click();
  await expect(page.getByTestId("phone-sign-in")).toBeVisible();
  await at("the export's sign-in");
}
