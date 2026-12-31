// @vitest-environment jsdom
// App (docs/app P490, §12.4, §12.6): what says no on a phone: the page of a phone that cannot run Offcut, and a used-up
// month. The reason in a phone's words; no form, no demo, no price, no pointer to a plan.
import { act, createElement, type FunctionComponent } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { messages } from "../../copy/messages";
import { layOver, phoneOverlay } from "../../copy/phone-overlay";
import { UNSUPPORTED_REASONS } from "../../gen/domain";
import { useEntitlementStore } from "../../state/entitlement-store";
import { PHONE_OFF, setPhoneState } from "../../state/phone-store";

const now = vi.hoisted(() => ({ is: null as null | { plan: string; freeExportsRemaining: number } }));
const app = vi.hoisted(() => ({ hidden: false }));
vi.mock("../../usecases/start-phone", async (real) => ({ ...(await real<typeof import("../../usecases/start-phone")>()), pricesHidden: () => app.hidden }));
vi.mock("../../state/blockers", async (real) => ({ ...(await real<typeof import("../../state/blockers")>()), effectiveNow: () => now.is }));

import { UnsupportedPage } from "../pages/UnsupportedPage";
import { PhoneLimitNote } from "./PhoneLimitNote";

const COMPUTER = structuredClone({ unsupported: messages.unsupported, recovery: messages.recovery, lost: messages.errors.E_GPU_LOST });
/** The last second of December 2026, in UTC. */
const DECEMBER = Date.UTC(2027, 0, 1) / 1000 - 1;
let root: Root;
const draw = async <P extends object>(what: FunctionComponent<P>, props: P): Promise<string> => {
  await act(async () => { root.render(createElement(what, props)); await Promise.resolve(); });
  return document.body.textContent ?? "";
};

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  setPhoneState({ phone: true, inApp: true });
  const { unsupported, recovery, errors } = phoneOverlay.messages ?? {};
  layOver(messages, { unsupported, recovery, errors: { E_GPU_LOST: errors?.E_GPU_LOST } });
  document.body.innerHTML = '<div id="root"></div>';
  root = createRoot(document.getElementById("root") as HTMLElement);
});
afterEach(async () => {
  await act(async () => { root.unmount(); await Promise.resolve(); });
  layOver(messages, { unsupported: COMPUTER.unsupported, recovery: COMPUTER.recovery, errors: { E_GPU_LOST: COMPUTER.lost } });
  setPhoneState(PHONE_OFF);
});

describe("a phone that cannot run Offcut", () => {
  // Never a phone's in phone mode: the check that gives it is passed over there (D-1027).
  it.each(UNSUPPORTED_REASONS.filter((one) => one !== "UNSUPPORTED_MOBILE"))("%s: its reason and its words only", async (reason) => {
    const said = await draw(UnsupportedPage, { reason });
    expect(said).toBe(messages.unsupported.title + messages.unsupported.reasons[reason]);
    expect(said).not.toMatch(/browser|computer|Windows|decode|encode|processor|GB|[$€₹]/i);
    expect(document.querySelector("form, video, input, button, a")).toBeNull();
  });

  it("in the app whose phone screens did not load: no form and no demo either", async () => {
    setPhoneState(PHONE_OFF);
    app.hidden = true;
    await draw(UnsupportedPage, { reason: "UNSUPPORTED_MOBILE" });
    app.hidden = false;
    expect(document.querySelector("form, video")).toBeNull();
  });

  it("a computer's page keeps its demo and its form", async () => {
    setPhoneState(PHONE_OFF);
    await draw(UnsupportedPage, { reason: "UNSUPPORTED_WEBGPU" });
    expect(document.querySelector("video")).not.toBeNull();
    expect(document.querySelector("form")).not.toBeNull();
  });
});

describe("PhoneLimitNote", () => {
  it("says what is used and when it comes back, once nothing is left on Free; in the app where to go on, never a price, nothing to tap", async () => {
    useEntitlementStore.setState({ claims: { period_end: DECEMBER } as never });
    now.is = { plan: "free", freeExportsRemaining: 0 };
    const said = await draw(PhoneLimitNote, {});
    expect(said.trim()).toMatch(/^You have used this month's \d+ free exports\. They come back on 1 January\. To go on now, go to Offcut's website to upgrade\.$/);
    expect(said).not.toMatch(/[$€₹]/u);
    expect(document.querySelector("a, button")).toBeNull();
  });

  it.each([null, { plan: "free", freeExportsRemaining: 1 }, { plan: "creator", freeExportsRemaining: 0 }])("is not there for %o", async (is) => {
    now.is = is;
    expect(await draw(PhoneLimitNote, {})).toBe("");
  });
});

it("the lost video's card does not say its button twice: the line it leaves out is the button's word", () => {
  expect(messages.errors.E_GPU_LOST.action).toBe(messages.recovery.reloadPreview);
  expect(messages.recovery.reloadPreview).not.toMatch(/reload|preview/i);
});
