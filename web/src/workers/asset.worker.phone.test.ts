// App (P476, D-1040): a phone's own HDR video as B-roll. `asset.worker.test.ts` holds a computer's refusals.

import { afterEach, describe, expect, it, vi } from "vitest";

import type { AssetDetail } from "../wasm/load-render";

const m = vi.hoisted(() => ({ hdrInFile: true, transfer: "iec61966-2-1", side: 1920, hardware: true }));
vi.mock("../persistence/opfs", async (original) => ({
  ...(await original<typeof import("../persistence/opfs")>()),
  fileHandle: () => Promise.resolve({ createSyncAccessHandle: () => Promise.resolve({ truncate: () => undefined, write: (p: Uint8Array) => p.length, getSize: () => 9, read: () => 0, flush: () => undefined, close: () => undefined }) }),
}));
vi.mock("./asset-index", () => ({ giveOneIndex: () => false }));
vi.mock("../wasm/load-render", () => ({
  loadRender: () =>
    Promise.resolve({
      describeAsset: () => ({ video_codec_string: "hvc1.2.4.L123.B0", width: m.side, height: 1080, rotation: "r0", duration: 8_000, avg_fps: 30_000, is_hdr: m.hdrInFile }) as unknown as AssetDetail,
    }),
}));
vi.mock("./render/asset-feed", () => ({
  LONGEST_SIDE: 3_840,
  openVideo: () => Promise.resolve({ firstMs: 0, source: { frameAtBlocking: () => Promise.resolve({ displayWidth: m.side, displayHeight: 1080, colorSpace: { transfer: m.transfer } }) } }),
  closeVideo: () => undefined,
}));

class Canvas {
  getContext() {
    return { fillStyle: "", fillRect: () => undefined, translate: () => undefined, rotate: () => undefined, drawImage: () => undefined };
  }
  convertToBlob() {
    return Promise.resolve(new Blob(["1"]));
  }
}

async function taken(phone: boolean, mobile: boolean) {
  vi.resetModules();
  vi.stubGlobal("self", { postMessage: () => undefined, addEventListener: () => undefined });
  vi.stubGlobal("OffscreenCanvas", Canvas);
  vi.stubGlobal("VideoDecoder", { isConfigSupported: (c: VideoDecoderConfig) => Promise.resolve({ supported: c.hardwareAcceleration === undefined || m.hardware }) });
  vi.stubGlobal("__OFFCUT_FEATURES__", { phone });
  vi.stubGlobal("navigator", { userAgentData: { mobile, platform: mobile ? "Android" : "Windows" } });
  const { take } = await import("./asset.worker");
  return take({ id: "0123456789abcdef", file: new Blob(["123"]), picture: false });
}
afterEach(() => {
  vi.unstubAllGlobals();
  Object.assign(m, { hdrInFile: true, transfer: "iec61966-2-1", side: 1920, hardware: true });
});

describe("an HDR video as B-roll", () => {
  it("is taken on a phone, also where only its picture says that it is HDR", async () => {
    expect(await taken(true, true)).toHaveProperty("taken.width", 1920);
    Object.assign(m, { hdrInFile: false, transfer: "pq" });
    expect(await taken(true, true)).toHaveProperty("taken.width", 1920);
  });
  it.each([
    ["on a computer", true, false],
    ["with the flag off", false, true],
  ])("is refused as today %s", async (_what, phone, mobile) => {
    expect(await taken(phone, mobile)).toEqual({ refused: "hdr" });
    Object.assign(m, { hdrInFile: false, transfer: "pq" });
    expect(await taken(phone, mobile)).toEqual({ refused: "hdr" });
  });
});

it("a clip over Full HD that this phone's hardware cannot play: too large, with the phone's own words (P501)", async () => {
  Object.assign(m, { hdrInFile: false, side: 2560, hardware: false });
  expect(await taken(true, true)).toEqual({ refused: "too_many_pixels" });
  // A computer is not asked, and takes it.
  expect(await taken(true, false)).toHaveProperty("taken.width", 2560);
  m.hardware = true;
  expect(await taken(true, true)).toHaveProperty("taken.width", 2560);
});
