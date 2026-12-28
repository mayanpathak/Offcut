// The click that exports, as it was before V6.11 (v6.11implementation §12 P590): with the new flags off it loads
// nothing of a background, whatever the store holds. With them on: `before-export.test.ts`.

import { beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({ brand: false, loaded: false, settled: () => Promise.resolve() }));
vi.mock("../config/features", () => ({
  FEATURES: {
    get brand_kit() {
      return m.brand;
    },
    new_background: false,
    words_behind: false,
  },
}));
vi.mock("./before-export", () => {
  m.loaded = true;
  return { beforeExport: () => Promise.resolve("no") };
});
vi.mock("./apply-brand", () => ({ brandSettled: () => m.settled() }));
const { afterBrand } = await import("./after-brand");
const { useBackgroundStore } = await import("../state/background-store");

beforeEach(() => {
  Object.assign(m, { brand: false, settled: () => Promise.resolve() });
  useBackgroundStore.setState({ shown: { clipId: "a" as never, background: { id: "x" } } });
});

describe("with both flags off", () => {
  it.each([undefined, "list"] as const)("without the brand it runs in the same moment (%s)", (from) => {
    const run = vi.fn();
    afterBrand(run, from);
    expect(run).toHaveBeenCalledTimes(1);
    expect(m.loaded).toBe(false);
  });

  it.each([undefined, "list"] as const)("with the brand it waits for its last change alone (%s)", async (from) => {
    m.brand = true;
    let done: () => void = () => undefined;
    m.settled = () => new Promise((resolve) => (done = resolve));
    const run = vi.fn();
    afterBrand(run, from);
    await new Promise((resolve) => setTimeout(resolve, 10));
    expect(run).not.toHaveBeenCalled();
    done();
    await vi.waitFor(() => {
      expect(run).toHaveBeenCalledTimes(1);
    });
    expect(m.loaded).toBe(false);
  });

  it("a brand that does not answer as it should keeps nobody from exporting", async () => {
    m.brand = true;
    m.settled = () => Promise.reject(new Error("no"));
    const run = vi.fn();
    afterBrand(run);
    await vi.waitFor(() => {
      expect(run).toHaveBeenCalledTimes(1);
    });
  });
});
