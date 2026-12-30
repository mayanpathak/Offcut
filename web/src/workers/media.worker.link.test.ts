// The media worker's route for a pasted link's file (docs/link D-810, P379), through its own `serveWorker` on the real
// `offcut_core.wasm` and the generated fixtures, as `media.worker.test.ts` does.

import { beforeAll, expect, it, vi } from "vitest";

import type { RouteFlags } from "../gen/domain";
import { readTestFile } from "./worker-test-files";

type Answer = { type: string; jobId?: number; ok?: boolean; result?: unknown };
const posted: Answer[] = [];
let listener: ((e: { data: unknown }) => void) | undefined;
let nextJob = 1;
let unreadable = false;

async function call(method: string, params: unknown): Promise<unknown> {
  const jobId = nextJob++;
  listener?.({ data: { type: "req", jobId, method, params } });
  const answer = await vi.waitFor(() => {
    const hit = posted.find((p) => p.type === "res" && p.jobId === jobId);
    if (hit === undefined) {
      throw new Error(`no answer to ${method}`);
    }
    return hit;
  });
  expect(answer.ok, method).toBe(true);
  return answer.result;
}

/** A dropped file, as much of one as `fileRandomAccess` reads. */
async function file(name: string): Promise<File> {
  const bytes = await readTestFile(new URL(`../../../fixtures/.gen/${name}`, import.meta.url));
  return { size: bytes.length, slice: (start: number, end: number) => ({ held: bytes.slice(start, end) }) } as unknown as File;
}

beforeAll(async () => {
  const wasm = await readTestFile(new URL("../wasm/pkg/core/offcut_core_bg.wasm", import.meta.url));
  vi.stubGlobal("fetch", () => Promise.resolve(new Response(wasm, { headers: { "Content-Type": "application/wasm" } })));
  vi.stubGlobal("OffscreenCanvas", class {});
  vi.stubGlobal("ImageBitmap", class {});
  vi.stubGlobal("VideoDecoder", { isConfigSupported: () => Promise.resolve({ supported: true }) });
  vi.stubGlobal(
    "FileReaderSync",
    class {
      readAsArrayBuffer(slice: { held: Uint8Array }): ArrayBuffer {
        if (unreadable) {
          throw new DOMException("moved", "NotReadableError");
        }
        return slice.held.slice().buffer;
      }
    },
  );
  vi.stubGlobal("self", {
    postMessage: (message: Answer) => posted.push(message),
    addEventListener: (_type: string, l: (e: { data: unknown }) => void) => {
      listener = l;
    },
  });
  await import("./media.worker");
});

const FLAGS: RouteFlags = { long_video: true, high_res: true, hdr_ok: false };
const OVER_45 = "rej_too_long_46min.mp4";
const OVER_90 = "rej_too_long_91min.mp4";

it("a file of 46 minutes is a long source, from a link and when it is dropped", async () => {
  const given = { file: await file(OVER_45), flags: FLAGS };
  const routed = (await call("routeLinkFile", given)) as { long: { duration: number; video_codec: string } };
  expect(routed.long.video_codec).toBe("h264");
  expect(routed.long.duration).toBeGreaterThan(45 * 60_000);
  expect(await call("routeFile", { ...given, entry: "long" })).toEqual(routed);
  expect(await call("routeConvertFile", { ...given, entry: "long" })).toEqual(routed);
  expect(await call("routeLinkFile", { ...given, flags: { ...FLAGS, long_video: false } })).toEqual({ rejected: "REJECT_DURATION" });
});

it("a file of 91 minutes is refused either way", async () => {
  const given = { file: await file(OVER_90), flags: FLAGS };
  expect(await call("routeFile", { ...given, entry: "long" })).toEqual({ rejected: "REJECT_DURATION" });
  expect(await call("routeConvertFile", { ...given, entry: "long" })).toEqual({ rejected: "REJECT_DURATION" });
  expect(await call("routeLinkFile", given)).toEqual({ rejected: "REJECT_DURATION" });
});

it("any other file gets the long page's own answer", async () => {
  for (const name of ["long_12min.mp4", "rej_too_long_91s.mp4", "speech/speech_60s_markers.mp4", "rej_hevc.mov", "rej_hdr_hlg.mov"]) {
    const given = { file: await file(name), flags: FLAGS };
    expect(await call("routeLinkFile", given), name).toEqual(await call("routeFile", { ...given, entry: "long" }));
  }
});

it("a file that cannot be read is a failure, not an exception", async () => {
  const given = { file: await file(OVER_45), flags: FLAGS };
  unreadable = true;
  expect(await call("routeLinkFile", given)).toEqual({ failed: "E_SOURCE_READ", detail: "Read" });
  unreadable = false;
});
