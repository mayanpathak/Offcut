// V6.9 P440 (D-911, D-912): whether `/healthz` says the meter is on. `ai_meter` is left out of the body while it
// is off; the answer is asked once a page load; an API that does not answer reads as off and is asked again.

import { beforeEach, describe, expect, it, vi } from "vitest";

const api = vi.hoisted((): { answers: unknown[]; asked: number } => ({ answers: [], asked: 0 }));
vi.mock("../net/api-client", () => ({
  checkHealth: () => {
    api.asked += 1;
    const next = api.answers.shift();
    return next instanceof Error ? Promise.reject(next) : Promise.resolve(next);
  },
}));

const health = (body: object) => ({ ok: true, status: 200, data: { ok: true, version: "v", cloud_transcribe: true, ...body } });

beforeEach(() => {
  vi.resetModules();
  api.answers.length = 0;
  api.asked = 0;
});

describe("meterOn (P440)", () => {
  it("is on only when the body says so, and asks once", async () => {
    const { meterOn } = await import("./read-meter");
    api.answers.push(health({ ai_meter: true }));
    expect(await meterOn()).toBe(true);
    expect(await meterOn()).toBe(true);
    expect(api.asked).toBe(1);
  });

  it("is off when the body leaves it out", async () => {
    const { meterOn } = await import("./read-meter");
    api.answers.push(health({}));
    expect(await meterOn()).toBe(false);
    expect(await meterOn()).toBe(false);
    expect(api.asked).toBe(1);
  });

  it("reads an API that does not answer as off, and asks again the next time", async () => {
    const { meterOn } = await import("./read-meter");
    api.answers.push({ ok: false, failure: { code: "E_API_5XX" } }, new Error("down"), health({ ai_meter: true }));
    expect(await meterOn()).toBe(false);
    expect(await meterOn()).toBe(false);
    expect(await meterOn()).toBe(true);
    expect(api.asked).toBe(3);
  });
});
