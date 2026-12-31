// @vitest-environment jsdom
// App (docs/app P525c, §12.4; D-1239): under each used-up limit: inside the app one sentence and nothing to tap; in a phone's
// Chrome the link; on a computer today's two offers.
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { phoneWords } from "../../copy/phone-words";
import { PHONE_OFF, setPhoneState } from "../../state/phone-store";

const m = vi.hoisted(() => ({ hidden: vi.fn(), now: vi.fn() }));
vi.mock("../../config/features", async (real) => {
  const { FEATURES } = await real<typeof import("../../config/features")>();
  return { FEATURES: { ...FEATURES, phone: true } };
});
vi.mock("../../usecases/start-phone", async (real) => ({ ...(await real<typeof import("../../usecases/start-phone")>()), pricesHidden: m.hidden }));
vi.mock("../../state/blockers", async (real) => ({ ...(await real<typeof import("../../state/blockers")>()), effectiveNow: m.now }));

import { AllowanceOffers } from "../components/AllowanceLine";
import { PhoneTell } from "./PhoneAsk";
import { PhoneLimitNote, useUsedUp } from "./PhoneLimitNote";
import { SeePlans } from "./SeePlans";

/** As `PhoneExportButton` and `PhoneExportShorts` draw it. */
function Tell() {
  return createElement(PhoneTell, { open: true, ...useUsedUp(), close: phoneWords.usedUp.close, more: createElement(SeePlans, { button: true }), onClose: () => undefined });
}

let root: Root;
const get = (id: string) => document.querySelector(`[data-testid="${id}"]`);
const draw = async (what: () => React.ReactNode, id: string) => {
  await act(async () => { root.render(createElement(what)); await Promise.resolve(); });
  await vi.waitFor(async () => { await act(async () => { await new Promise((r) => setTimeout(r, 5)); }); expect(get(id)).not.toBeNull(); }, { timeout: 15_000 });
};
const PLACES = [["the export's sheet", Tell, "phone-tell"], ["the line after an export", PhoneLimitNote, "limit-note"], ["the month's long video", AllowanceOffers, "plans-here"]] as const;

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  vi.stubGlobal("matchMedia", () => ({ matches: false, addEventListener: () => undefined, removeEventListener: () => undefined }));
  m.hidden.mockReturnValue(true);
  m.now.mockReturnValue({ plan: "free", freeExportsRemaining: 0 });
  document.body.innerHTML = '<div id="root"></div>';
  root = createRoot(document.getElementById("root") as HTMLElement);
});
afterEach(async () => {
  await act(async () => { root.unmount(); await new Promise((r) => setTimeout(r, 10)); });
  setPhoneState(PHONE_OFF);
  vi.unstubAllGlobals();
});

describe.each(PLACES)("%s", (_name, what, id) => {
  it("inside the app: the sentence, and nothing that leads anywhere", async () => {
    setPhoneState({ phone: true, inApp: true });
    await draw(what, id);
    expect(get(id)?.textContent).toContain("To go on now, go to Offcut's website to upgrade.");
    expect(document.querySelector("a")).toBeNull();
  });
  it("in a phone's Chrome: the link, and not the sentence", async () => {
    setPhoneState({ phone: true, inApp: false });
    await draw(what, id);
    expect(document.querySelectorAll('a[href="/plans"][target="_blank"]')).toHaveLength(1);
    expect(document.body.textContent).not.toMatch(/upgrade/iu);
  });
});

it("a computer has today's two offers, and a visit whose phone screens did not load has neither", async () => {
  m.hidden.mockReturnValue(false);
  await draw(AllowanceOffers, "source-offers");
  expect([document.querySelectorAll("button").length, get("plans-here")]).toEqual([2, null]);
  m.hidden.mockReturnValue(true);
  await act(async () => { root.render(createElement("div", null, createElement(AllowanceOffers, { key: "again" }))); await Promise.resolve(); });
  expect(document.getElementById("root")?.textContent).toBe("");
});
