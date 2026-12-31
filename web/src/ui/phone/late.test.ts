// App (P531, the audit's 4.1): a late part is asked for again before its failure is told.
import { describe, expect, it, vi } from "vitest";

import { fetchLateParts, late } from "./late";

describe("late", () => {
  it("a part that fails twice and then loads is given", async () => {
    const load = vi.fn<() => Promise<string>>().mockRejectedValueOnce(new Error("offline")).mockRejectedValueOnce(new Error("offline")).mockResolvedValue("the part");
    await expect(late(load, 1)()).resolves.toBe("the part");
    expect(load).toHaveBeenCalledTimes(3);
  });

  it("a part that loads at once is asked for once", async () => {
    const load = vi.fn<() => Promise<string>>().mockResolvedValue("the part");
    await expect(late(load, 1)()).resolves.toBe("the part");
    expect(load).toHaveBeenCalledTimes(1);
  });

  it("three failures are told, with the last one's reason", async () => {
    const load = vi.fn<() => Promise<string>>().mockRejectedValue(new Error("offline"));
    await expect(late(load, 1)()).rejects.toThrow("offline");
    expect(load).toHaveBeenCalledTimes(3);
  });

  it("the editor fetches every late part when it opens, and a failure there is silent", async () => {
    const good = vi.fn<() => Promise<string>>().mockResolvedValue("a");
    const bad = vi.fn<() => Promise<string>>().mockRejectedValue(new Error("offline"));
    late(good, 1);
    late(bad, 1);
    fetchLateParts();
    await vi.waitFor(() => { expect(bad).toHaveBeenCalledTimes(3); });
    expect(good).toHaveBeenCalledTimes(1);
  });
});
