// App (P476, D-1039): a short HEVC clip is taken on a phone and refused on a computer, as today.

import { afterEach, describe, expect, it, vi } from "vitest";

const ROUTED = { clip: { duration: 20_000 } };
vi.mock("./media/import", () => ({ byteSize: () => 9, importToOpfs: () => Promise.resolve({ close: () => undefined }), openSource: () => Promise.reject(new Error("not here")) }));
vi.mock("../wasm/load-core", () => ({
  loadCore: () =>
    Promise.resolve({
      openDemuxer: () => ({ probe: () => ({ video: { codec: "hevc" }, audio: null }), videoDetail: () => ({ is_hdr: true, hevc_codec_string: "hvc1.2.4.L123.B0" }), hevcDescription: () => new Uint8Array(1), free: () => undefined }),
      routeProbeWith: () => ROUTED,
    }),
}));

type Posted = { type: string; jobId?: number; ok?: boolean; result?: unknown };

async function answerOn(phone: boolean, mobile: boolean): Promise<unknown> {
  vi.resetModules();
  const posted: Posted[] = [];
  let listener: ((e: { data: unknown }) => void) | undefined;
  vi.stubGlobal("self", {
    postMessage: (message: Posted) => posted.push(message),
    addEventListener: (type: string, heard: (e: { data: unknown }) => void) => {
      if (type === "message") {
        listener = heard;
      }
    },
  });
  // The answer is looked through for things to hand over.
  for (const name of ["OffscreenCanvas", "ImageBitmap", "VideoFrame"]) {
    vi.stubGlobal(name, class {});
  }
  vi.stubGlobal("VideoDecoder", { isConfigSupported: () => Promise.resolve({ supported: true }) });
  vi.stubGlobal("__OFFCUT_FEATURES__", { phone });
  vi.stubGlobal("navigator", { userAgentData: { mobile, platform: mobile ? "Android" : "Windows" } });
  await import("./media.worker");
  const params = { clipId: "c", file: new Blob(["123"]), flags: { long_video: true, high_res: true, hdr_ok: true }, accept: { opus: false } };
  listener?.({ data: { type: "req", jobId: 1, method: "importAndRoute", params } });
  return vi.waitFor(() => {
    const answer = posted.find((p) => p.type === "res");
    if (answer === undefined) {
      throw new Error("no answer");
    }
    return answer.result ?? answer;
  });
}
afterEach(() => {
  vi.unstubAllGlobals();
});

describe("a short HEVC clip", () => {
  it("is taken on a phone", async () => {
    expect(await answerOn(true, true)).toEqual({ ok: ROUTED.clip });
  });
  it.each([
    ["on a computer", true, false],
    ["with the flag off", false, true],
  ])("is refused as today %s", async (_what, phone, mobile) => {
    expect(await answerOn(phone, mobile)).toEqual({ rejected: "REJECT_HEVC" });
  });
});
