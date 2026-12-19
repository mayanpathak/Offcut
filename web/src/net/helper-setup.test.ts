import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("../config/env", () => ({ env: { assetBaseUrl: "https://assets.example" } }));
const { helperSetup } = await import("./helper-setup");

// The live list's shape (read on 2026-12-19), with numbers of no real file.
const LIST = {
  format: 1,
  serial: 4,
  helper: { version: "0.1.2", min_version: "0.1.0", blocked: [], file: { url: "https://assets.example/helper/v1/offcut-helper-0.1.2.exe", size: 1, sha256: "00" } },
  setup: { version: "0.1.2", file: { url: "https://assets.example/helper/v1/OffcutHelperSetup-0.1.2.exe", size: 56_000_000, sha256: "00" } },
};
const asked = vi.fn<(url: string, init: RequestInit) => void>();
const answer = (body: string, status = 200) =>
  vi.stubGlobal("fetch", (url: string, init: RequestInit) => {
    asked(url, init);
    return Promise.resolve(new Response(body, { status }));
  });
const ask = () => helperSetup(new AbortController().signal);

describe("helperSetup (D-787)", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("names the newest setup file, at this build's asset host", async () => {
    vi.stubGlobal("navigator", { onLine: true });
    answer(JSON.stringify(LIST));
    expect(await ask()).toEqual({ url: "https://assets.example/helper/v1/OffcutHelperSetup-0.1.2.exe", bytes: 56_000_000, version: "0.1.2" });
    expect(asked).toHaveBeenCalledWith("https://assets.example/helper/v1/manifest.json", expect.objectContaining({ credentials: "omit" }));
  });

  it("is nothing when the list is absent, broken, or names something else", async () => {
    vi.stubGlobal("navigator", { onLine: true });
    answer("gone", 404);
    expect(await ask()).toBeUndefined();
    const other = (url: string) => JSON.stringify({ ...LIST, setup: { version: "0.1.2", file: { url, size: 5 } } });
    for (const body of ["{", "null", "{}", other("https://assets.example/helper/v1/other.exe"), other("https://x.example/OffcutHelperSetup-0.1.2.exe?x=1")]) {
      answer(body);
      expect(await ask()).toBeUndefined();
    }
  });
});
