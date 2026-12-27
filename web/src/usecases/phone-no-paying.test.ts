// App (docs/app P492, D-996): on a phone the two paying functions do nothing: no event, no request, no other address. With
// prices shown, as on a computer, they ask the server as today.
import { beforeEach, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({ hidden: vi.fn(), track: vi.fn(), flush: vi.fn(), checkout: vi.fn(), portal: vi.fn(), assign: vi.fn() }));
vi.mock("../platform/phone", async (real) => ({ ...(await real<typeof import("../platform/phone")>()), pricesHidden: m.hidden }));
vi.mock("../analytics/client", () => ({ track: m.track, flush: m.flush }));
vi.mock("../net/api-client", () => ({ createCheckout: m.checkout, getPortal: m.portal }));
vi.mock("../state/blockers", () => ({ forCheckout: () => null }));

import { openBillingPortal } from "./open-billing-portal";
import { startCheckout } from "./start-checkout";

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubGlobal("window", { location: { assign: m.assign } });
  m.checkout.mockResolvedValue({ ok: true, data: { url: "https://pay.invalid/1" } });
  m.portal.mockResolvedValue({ ok: true, data: { url: "https://pay.invalid/2" } });
});

it.each([
  ["startCheckout", () => startCheckout("creator_monthly", "limit_reached")],
  ["startCheckout, the year", () => startCheckout("creator_annual")],
  ["openBillingPortal", () => openBillingPortal()],
])("%s does nothing while prices are hidden", async (_name, pay) => {
  m.hidden.mockReturnValue(true);
  expect(await pay()).toEqual({ ok: false, code: "E_BILLING_UNAVAILABLE" });
  for (const one of [m.track, m.flush, m.checkout, m.portal, m.assign]) {
    expect(one).not.toHaveBeenCalled();
  }
});

it("a computer is taken to both, as today", async () => {
  m.hidden.mockReturnValue(false);
  expect(await startCheckout("creator_monthly", "limit_reached")).toEqual({ ok: true });
  expect(m.checkout).toHaveBeenCalledOnce();
  expect(await openBillingPortal()).toEqual({ ok: true });
  expect(m.assign.mock.calls).toEqual([["https://pay.invalid/1"], ["https://pay.invalid/2"]]);
});
