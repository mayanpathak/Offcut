// V6.9 P440, P442 (D-911, D-912, D-935): whether `/healthz` says the meter is on, and the month's numbers.
// `ai_meter` is left out of the body while it is off; the answer is asked once a page load; an API that does
// not answer reads as off and is asked again. The numbers are read only with the meter on and somebody signed
// in; a route that fails gives none, so no counter is shown and nothing is blocked.

import { beforeEach, describe, expect, it, vi } from "vitest";

const api = vi.hoisted((): { answers: unknown[]; asked: number; usage: unknown[]; usageAsked: number } => ({ answers: [], asked: 0, usage: [], usageAsked: 0 }));
vi.mock("../net/api-client", () => ({
  checkHealth: () => {
    api.asked += 1;
    const next = api.answers.shift();
    return next instanceof Error ? Promise.reject(next) : Promise.resolve(next);
  },
  getAiUsage: () => {
    api.usageAsked += 1;
    const next = api.usage.shift();
    return next instanceof Error ? Promise.reject(next) : Promise.resolve(next);
  },
}));

const health = (body: object) => ({ ok: true, status: 200, data: { ok: true, version: "v", cloud_transcribe: true, ...body } });
const USAGE = { requests: { used: 3, limit: 100 }, styling: { used: 14, limit: 300 }, stopped: false };

/** A page load: the files anew, somebody signed in unless `signedIn` is false. */
async function load(signedIn = true) {
  vi.resetModules();
  const { useAuthStore } = await import("../state/auth-store");
  useAuthStore.setState(signedIn ? { status: "signed_in", email: "a@example.invalid", accessToken: "token" } : { status: "anonymous", email: null, accessToken: null });
  const { useMeterStore } = await import("../state/meter-store");
  return { ...(await import("./read-meter")), useMeterStore };
}

beforeEach(() => {
  api.answers.length = 0;
  api.asked = 0;
  api.usage.length = 0;
  api.usageAsked = 0;
});

describe("meterOn (P440)", () => {
  it("is on only when the body says so, and asks once", async () => {
    const { meterOn } = await load();
    api.answers.push(health({ ai_meter: true }));
    expect(await meterOn()).toBe(true);
    expect(await meterOn()).toBe(true);
    expect(api.asked).toBe(1);
  });

  it("is off when the body leaves it out", async () => {
    const { meterOn } = await load();
    api.answers.push(health({}));
    expect(await meterOn()).toBe(false);
    expect(await meterOn()).toBe(false);
    expect(api.asked).toBe(1);
  });

  it("reads an API that does not answer as off, and asks again the next time", async () => {
    const { meterOn } = await load();
    api.answers.push({ ok: false, failure: { code: "E_API_5XX" } }, new Error("down"), health({ ai_meter: true }));
    expect(await meterOn()).toBe(false);
    expect(await meterOn()).toBe(false);
    expect(await meterOn()).toBe(true);
    expect(api.asked).toBe(3);
  });
});

describe("readMeter (P442)", () => {
  it("with the meter on: the numbers, into the store, each time it is asked", async () => {
    const { readMeter, useMeterStore } = await load();
    api.answers.push(health({ ai_meter: true }));
    api.usage.push({ ok: true, status: 200, data: USAGE }, { ok: true, status: 200, data: { ...USAGE, requests: { used: 4, limit: 100 } } });
    expect(await readMeter()).toEqual(USAGE);
    expect(useMeterStore.getState()).toMatchObject({ on: true, usage: USAGE });
    expect((await readMeter())?.requests.used).toBe(4);
    expect(useMeterStore.getState().usage?.requests.used).toBe(4);
    expect(api.usageAsked).toBe(2);
  });

  it("with the meter off: no request to the route, and no numbers", async () => {
    const { readMeter, useMeterStore } = await load();
    api.answers.push(health({}));
    expect(await readMeter()).toBeNull();
    expect(api.usageAsked).toBe(0);
    expect(useMeterStore.getState()).toMatchObject({ on: false, usage: null });
  });

  it("with nobody signed in: no request to the route", async () => {
    const { readMeter, useMeterStore } = await load(false);
    api.answers.push(health({ ai_meter: true }));
    expect(await readMeter()).toBeNull();
    expect(api.usageAsked).toBe(0);
    expect(useMeterStore.getState()).toMatchObject({ on: true, usage: null });
  });

  it.each([
    ["fails", { ok: false, failure: { code: "E_API_5XX" } }],
    ["throws", new Error("down")],
    ["answers something else", { ok: true, status: 200, data: { requests: { used: "3" } } }],
  ])("when the route %s: no numbers, so no counter and nothing blocked; the numbers of before are gone", async (_name, answer) => {
    const { readMeter, useMeterStore } = await load();
    api.answers.push(health({ ai_meter: true }));
    api.usage.push({ ok: true, status: 200, data: USAGE }, answer);
    await readMeter();
    expect(await readMeter()).toBeNull();
    expect(useMeterStore.getState()).toMatchObject({ on: true, usage: null });
  });
});
