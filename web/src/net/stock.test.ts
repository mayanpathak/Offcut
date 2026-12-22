// The one other host (V6.8, v6.8implementation D-864, DC-49, §10): what is asked of it, and everything that ends it.

import { afterEach, describe, expect, it, vi } from "vitest";

import { connectAuth, searchStock } from "./api-client";
import { fetchStock, STOCK_VIDEO_BYTES } from "./stock";

const VIDEO = "https://cdn.pixabay.com/video/2020/01/01/1-2_medium.mp4";
const fetched = vi.fn<typeof fetch>();
vi.stubGlobal("fetch", fetched);
afterEach(() => fetched.mockReset());

const signal = (): AbortSignal => new AbortController().signal;
/** A body that comes in pieces of these sizes; `then` is called after the last, and the body is left open if it says so. */
function body(sizes: readonly number[], then: (c: ReadableStreamDefaultController<Uint8Array<ArrayBuffer>>) => void = (c) => c.close()): ReadableStream<Uint8Array<ArrayBuffer>> {
  const left = [...sizes];
  return new ReadableStream({
    pull: (c) => {
      const next = left.shift();
      return next === undefined ? then(c) : c.enqueue(new Uint8Array(next));
    },
  });
}
const gives = (sizes: readonly number[], then?: Parameters<typeof body>[1]): void =>
  void fetched.mockResolvedValue(new Response(body(sizes, then), { headers: { "Content-Type": "video/mp4" } }));

it("a search is waited for as long as our server may try again (QT4, D-888), and is sent once", async () => {
  vi.useFakeTimers();
  vi.stubGlobal("navigator", { onLine: true });
  try {
    connectAuth({ accessToken: () => "access", refreshed: () => undefined, sessionExpired: () => undefined });
    // The server's longest: a lost answer, a refusal, the pause it asks for, and the last try.
    fetched.mockImplementation(() => new Promise((resolve) => setTimeout(() => resolve(new Response('{"results":[]}')), 25_000)));
    const asked = searchStock("city", signal());
    await vi.advanceTimersByTimeAsync(25_500);
    expect(await asked).toMatchObject({ ok: true, data: { results: [] } });
    expect(fetched).toHaveBeenCalledTimes(1);
  } finally {
    vi.useRealTimers();
  }
});

/** A file of the repo as text (as `config/helper-hosts.test.ts` reads one). */
async function text(path: string): Promise<string> {
  const name = "node:fs";
  const { readFileSync } = (await import(/* @vite-ignore */ name)) as { readFileSync: (url: URL) => Uint8Array };
  return new TextDecoder().decode(readFileSync(new URL(path, import.meta.url)));
}

describe("a file of the stock host", () => {
  it("is one plain GET of the whole file, and the bytes are told as they come", async () => {
    gives([3, 4]);
    const told: number[] = [];
    const got = await fetchStock(VIDEO, { most: 7, signal: signal(), onBytes: (n) => told.push(n) });
    expect(got.ok && [got.blob.size, got.blob.type]).toEqual([7, "video/mp4"]);
    expect(told).toEqual([3, 7]);
    expect(fetched).toHaveBeenCalledTimes(1);
    const [url, init] = fetched.mock.calls[0] ?? [];
    expect(url).toBe(VIDEO);
    expect(init).toEqual({ signal: expect.any(AbortSignal) as AbortSignal, method: "GET", mode: "cors", credentials: "omit", referrerPolicy: "no-referrer", redirect: "error", cache: "no-store" });
  });

  it("one byte more than allowed stops it, and the download with it", async () => {
    gives([4, 4], () => undefined);
    expect(await fetchStock(VIDEO, { most: 7, signal: signal() })).toEqual({ ok: false, cause: "too_large" });
    expect(fetched.mock.calls[0]?.[1]?.signal?.aborted).toBe(true);
    expect(STOCK_VIDEO_BYTES).toBe(41_943_040);
  });

  it.each([
    "http://cdn.pixabay.com/a.mp4",
    "https://cdn.pixabay.com.example.org/a.mp4",
    "https://pixabay.com/a.mp4",
    "https://cdn.pixabay.com:444/a.mp4",
    "https://someone@cdn.pixabay.com/a.mp4",
    "/a.mp4",
    "",
  ])("another address is never asked: %s", async (url) => {
    expect(await fetchStock(url, { most: 7, signal: signal() })).toEqual({ ok: false, cause: "address" });
    expect(fetched).not.toHaveBeenCalled();
  });

  it("no connection or a redirect, a refusal, and a file that ends early give nothing", async () => {
    fetched.mockRejectedValueOnce(new TypeError("Failed to fetch"));
    expect(await fetchStock(VIDEO, { most: 7, signal: signal() })).toEqual({ ok: false, cause: "cut_off" });
    for (const status of [206, 403, 404, 429]) {
      fetched.mockResolvedValueOnce(new Response("no", { status }));
      expect(await fetchStock(VIDEO, { most: 7, signal: signal() })).toEqual({ ok: false, cause: "status" });
    }
    gives([3], (c) => c.error(new TypeError("network error")));
    expect(await fetchStock(VIDEO, { most: 7, signal: signal() })).toEqual({ ok: false, cause: "cut_off" });
  });

  it("cancelled before or during it: nothing, and it says so", async () => {
    const before = new AbortController();
    before.abort();
    expect(await fetchStock(VIDEO, { most: 7, signal: before.signal })).toEqual({ ok: false, cause: "cancelled" });
    expect(fetched).not.toHaveBeenCalled();

    const during = new AbortController();
    gives([3], (c) => {
      during.abort();
      c.error(new DOMException("Aborted", "AbortError"));
    });
    expect(await fetchStock(VIDEO, { most: 7, signal: during.signal })).toEqual({ ok: false, cause: "cancelled" });
  });

  it("is the same host in the code, in the security header and in its check (DC-49)", async () => {
    const host = new URL(VIDEO).origin;
    expect(await text("./stock.ts")).toContain(`const STOCK_HOST = "${host}/";`);
    expect(await text("../../../scripts/check-hosts.mjs")).toContain(`const STOCK_ORIGIN = "${host}";`);
    const policy = /default-src 'none';[^"]*/.exec(await text("../../vercel.json"))?.[0] ?? "";
    const naming = policy.split(";").map((part) => part.trim()).filter((part) => part.includes("pixabay"));
    expect(naming).toHaveLength(1);
    expect(naming[0]?.split(" ")[0]).toBe("connect-src");
    expect(naming[0]?.split(" ").filter((source) => source.includes("pixabay"))).toEqual([host]);
  });
});
