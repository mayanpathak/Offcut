// V6.6b (Entry 303, known issue 1): the AI plan when the API is busy, in the
// browser. Project `media-look`, a development machine only: the flag-on
// build (dist-look/, port 4177), real workers, the fake API.
//
//  1. The API fails the first two plan requests (503 `plan_unavailable`) and
//     then answers: the clip opens on the AI plan (Entry 302's tries), with no
//     fallback toast and no line in the Visuals panel; three requests.
//  2. The API fails every plan request: the clip opens on the built-in plan,
//     the panel says "The AI plan didn't load." with "Try again" once the
//     late try has failed too; the API then answers, "Try again" is pressed,
//     and the AI plan takes the built-in plan's place ("AI plan ready.").
//  3. (Entry 304, known issue 2) The "AI edit plan" switch turned off, then the
//     page loaded again at once: the switch is still off, ten times in ten.

import { expect, type Page, test } from "@playwright/test";

import { latePlanCopy } from "../src/copy/look";
import { messages } from "../src/copy/messages";
import { type FakeApi, installFakeApi } from "./helpers/fake-api";
import { genFixture, openTab, patient, routeAssets } from "./helpers/fixtures";
import { openClipSignedIn } from "./helpers/long-windows";
import { LOOK_PLAN_ANSWER, PLAN_ANSWER } from "./helpers/plan-fixtures";

const CLIP = genFixture("speech/speech_60s_portrait.mp4");
const BUSY = { status: 503, code: "plan_unavailable" };

/** Records every toast's text from the first page load (as `ai-plan.spec.ts` does). */
async function countToasts(page: Page): Promise<void> {
  await page.addInitScript(() => {
    const w = window as unknown as { e2eToasts: string[] };
    w.e2eToasts = [];
    new MutationObserver((records) => {
      for (const record of records) {
        for (const node of record.addedNodes) {
          if (!(node instanceof HTMLElement)) {
            continue;
          }
          const host = node.matches("[data-testid=toasts]") ? [...node.children] : node.parentElement?.matches("[data-testid=toasts]") === true ? [node] : [];
          for (const toast of host) {
            w.e2eToasts.push(toast.textContent ?? "");
          }
        }
      }
    }).observe(document, { childList: true, subtree: true });
  });
}

function toasts(page: Page): Promise<string[]> {
  return page.evaluate(() => (window as unknown as { e2eToasts: string[] }).e2eToasts);
}

const planRequests = (api: FakeApi): number => api.requests.filter((request) => request.method === "POST" && request.path === "/plan").length;

/** The kinds the Visuals tab lists. */
async function listedKinds(page: Page): Promise<string[]> {
  await openTab(page, "Visuals");
  return page
    .getByTestId("plan-items")
    .locator("li")
    .evaluateAll((elements) => elements.map((element) => (element as HTMLElement).dataset.kind ?? ""));
}

const LOOK_KINDS = new Set(LOOK_PLAN_ANSWER.plan.items.map((item) => item.kind));
/** V4's kinds: what a rules plan holds (as `ai-plan.spec.ts` says). */
const RULES_KINDS = new Set(["number_reveal", "list_reveal", "from_to", "keyword_pop"]);

test.describe("the AI plan when the API is busy, on dist-look", () => {
  test.setTimeout(patient(900_000));

  test("two failures, then an answer: the clip opens on the AI plan, nothing said", async ({ page }) => {
    await countToasts(page);
    const api = await openClipSignedIn(page, CLIP, {
      plan: "creator",
      fakePlan: { response: PLAN_ANSWER, lookResponse: LOOK_PLAN_ANSWER, failFirst: { count: 2, failure: BUSY } },
    });
    expect(planRequests(api)).toBe(3);
    const kinds = await listedKinds(page);
    expect(kinds.length).toBeGreaterThan(4);
    expect(kinds.every((kind) => LOOK_KINDS.has(kind as never))).toBe(true);
    await expect(page.getByTestId("late-plan")).toHaveCount(0);
    const said = await toasts(page);
    for (const line of Object.values(messages.plan.fallback)) {
      expect(said.filter((toast) => toast.includes(line)), line).toEqual([]);
    }
    // The plan is kept: the late try asks nothing more.
    await page.waitForTimeout(3_000);
    expect(planRequests(api)).toBe(3);
  });

  test("every request fails: the panel says so, and 'Try again' brings the AI plan in", async ({ page }) => {
    const api = await openClipSignedIn(page, CLIP, { plan: "creator", fakePlan: { failure: BUSY } });
    await openTab(page, "Visuals");
    const line = page.getByTestId("late-plan");
    // The opening's three tries, then the late try's three: "didn't load", with Try again.
    await expect(line).toHaveAttribute("data-state", "failed", { timeout: 60_000 });
    await expect(line).toContainText(latePlanCopy.failed);
    expect(planRequests(api)).toBe(6);
    const before = await listedKinds(page);
    expect(before.every((kind) => RULES_KINDS.has(kind)), "the built-in plan").toBe(true);

    api.setPlan({ response: PLAN_ANSWER, lookResponse: LOOK_PLAN_ANSWER });
    await page.getByTestId("late-plan-again").click();
    await expect(line).toHaveAttribute("data-state", "ready", { timeout: 60_000 });
    await expect(line).toContainText(latePlanCopy.ready);
    expect(planRequests(api)).toBe(7);
    const after = await listedKinds(page);
    expect(after.length).toBeGreaterThan(before.length);
  });

  test("the switch turned off holds through a load at once, ten times in ten", async ({ page }) => {
    await installFakeApi(page, { session: { plan: "creator" } });
    await routeAssets(page);
    for (let run = 0; run < 10; run += 1) {
      await page.goto("/settings");
      const toggle = page.getByTestId("ai-plan-switch");
      await expect(toggle).toHaveAttribute("aria-checked", "true");
      await toggle.click();
      await expect(toggle).toHaveAttribute("aria-checked", "false");
      // No wait: the page is loaded again the moment the switch shows the choice.
      await page.goto("/settings");
      await expect(page.getByTestId("ai-plan-switch"), `run ${String(run + 1)}`).toHaveAttribute("aria-checked", "false");
      await page.getByTestId("ai-plan-switch").click();
      await expect(page.getByTestId("ai-plan-switch")).toHaveAttribute("aria-checked", "true");
    }
  });
});
