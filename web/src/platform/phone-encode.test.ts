// App (D-1084): a phone whose encoder takes no upright Full HD exports at 720 x 1280; nobody else is asked or changed.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import startExport from "../usecases/start-export.ts?raw";

/** A fresh copy of the modules: "only 720" is decided once in a page's life and never taken back. */
async function fresh() {
  vi.resetModules();
  const phone = await import("./phone");
  const { orUpright720 } = await import("./phone-encode");
  return { ...phone, orUpright720 };
}
let page: Awaited<ReturnType<typeof fresh>>;
beforeEach(async () => {
  page = await fresh();
});
afterEach(() => {
  vi.unstubAllGlobals();
});

describe("the gate's answer about the encoder", () => {
  it("on a computer is the one that was read, and nothing more is asked", async () => {
    const takes = vi.fn(() => Promise.resolve(true));
    expect(await page.orUpright720(false, takes)).toBe(false);
    expect(await page.orUpright720(true, takes)).toBe(true);
    expect(takes).not.toHaveBeenCalled();
    expect(page.upright720Only()).toBe(false);
  });
  it("on a phone that takes Full HD is yes, and its exports keep their size", async () => {
    page.allowPhone();
    const takes = vi.fn(() => Promise.resolve(true));
    expect(await page.orUpright720(true, takes)).toBe(true);
    expect(takes).not.toHaveBeenCalled();
    expect(page.upright720Only()).toBe(false);
  });
  it("on a phone that takes only the smaller size is yes, and every export is that size", async () => {
    page.allowPhone();
    const asked: string[] = [];
    const answer = await page.orUpright720(false, (config) => {
      asked.push(`${String(config.width)}x${String(config.height)}`);
      // One entry of the ladder is enough; one that cannot be asked is a no.
      return asked.length === 2 ? Promise.resolve(true) : Promise.reject(new Error("no"));
    });
    expect(answer).toBe(true);
    expect(new Set(asked)).toEqual(new Set(["720x1280"]));
    expect(page.upright720Only()).toBe(true);
  });
  it("on a phone that takes neither is no", async () => {
    page.allowPhone();
    expect(await page.orUpright720(false, () => Promise.resolve(false))).toBe(false);
    expect(page.upright720Only()).toBe(false);
  });
  it("where the browser has no encoder at all is no", async () => {
    page.allowPhone();
    vi.stubGlobal("VideoEncoder", undefined);
    expect(await page.orUpright720(false)).toBe(false);
  });
});

it("the export asks for the smaller size on such a phone, and otherwise only when the person did", () => {
  // `start-export.test.ts` holds what `faster` does, and stays as it was; here is who may set it.
  expect(startExport).toContain("const faster = FEATURES.finished_look === true && (options.faster === true || upright720Only());");
  expect(startExport.match(/upright720Only/g)).toHaveLength(2);
});
