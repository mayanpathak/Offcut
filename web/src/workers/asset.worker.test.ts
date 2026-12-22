// V6.8 (D-856 to D-858, P396): what the intake worker does with one file, with
// fakes of the storage, the render module, the decoder and the canvas. The
// real ones are P396's run in the browser, with TE-60's eight files.

import { beforeEach, describe, expect, it, vi } from "vitest";

import type { AssetDetail } from "../wasm/load-render";
import type { TakeAsk } from "./asset-protocol";

const m = vi.hoisted(() => ({
  stored: new Map<string, number>(),
  open: 0,
  writes: undefined as ((length: number) => number) | undefined,
  inPieces: false,
  describe: undefined as object | undefined,
  supported: true,
  frame: { displayWidth: 1920, displayHeight: 1080, colorSpace: { transfer: "bt709" } },
  decode: undefined as Error | undefined,
  sources: 0,
  canvases: [] as { width: number; height: number; did: unknown[] }[],
}));

vi.mock("../persistence/opfs", async (original) => ({
  ...(await original<typeof import("../persistence/opfs")>()),
  fileHandle: (path: string) =>
    Promise.resolve({
      createSyncAccessHandle: () => {
        m.open += 1;
        return Promise.resolve({
          truncate: () => m.stored.set(path, 0),
          write: (piece: Uint8Array) => {
            const wrote = m.writes?.(piece.length) ?? piece.length;
            m.stored.set(path, (m.stored.get(path) ?? 0) + wrote);
            return wrote;
          },
          getSize: () => m.stored.get(path) ?? 0,
          read: () => 0,
          flush: () => undefined,
          close: () => (m.open -= 1),
        });
      },
    }),
}));
vi.mock("./asset-index", () => ({
  giveOneIndex: (file: { getSize: () => number; write: (piece: Uint8Array) => number }) => {
    if (m.inPieces) {
      file.write(new Uint8Array(500));
    }
    return m.inPieces;
  },
}));
vi.mock("../wasm/load-render", () => ({
  loadRender: () =>
    Promise.resolve({
      describeAsset: () => {
        if (m.describe instanceof Error || (m.describe as { code?: string }).code !== undefined) {
          // eslint-disable-next-line @typescript-eslint/only-throw-error -- the render module throws the plain object
          throw m.describe;
        }
        return m.describe;
      },
    }),
}));
vi.mock("./render/asset-feed", () => ({
  LONGEST_SIDE: 3_840,
  openVideo: () => {
    m.sources += 1;
    return Promise.resolve({ firstMs: 0, source: { frameAtBlocking: () => (m.decode === undefined ? Promise.resolve(m.frame) : Promise.reject(m.decode)) } });
  },
  closeVideo: () => (m.sources -= 1),
}));

class Canvas {
  readonly did: unknown[] = [];
  fillStyle = "";
  constructor(
    readonly width: number,
    readonly height: number,
  ) {
    m.canvases.push({ width, height, did: this.did });
  }
  getContext() {
    const { did } = this;
    return {
      set fillStyle(colour: string) {
        did.push(colour);
      },
      fillRect: (...p: number[]) => did.push(["fill", ...p]),
      translate: () => undefined,
      rotate: (angle: number) => did.push(["turn", Math.round((angle * 180) / Math.PI)]),
      drawImage: (_image: unknown, ...p: number[]) => did.push(["draw", ...p]),
    };
  }
  convertToBlob(o: { type: string }) {
    return Promise.resolve(new Blob(["12345"], o));
  }
}

const posted: unknown[] = [];
vi.stubGlobal("self", { postMessage: (message: unknown) => posted.push(message), addEventListener: () => undefined });
vi.stubGlobal("OffscreenCanvas", Canvas);
vi.stubGlobal("VideoDecoder", { isConfigSupported: () => Promise.resolve({ supported: m.supported }) });

const { fitted, take } = await import("./asset.worker");

const VIDEO: TakeAsk = { id: "0123456789abcdef", file: new Blob([new Uint8Array(3_000)]), picture: false };
const PICTURE: TakeAsk = { ...VIDEO, picture: true };
const DETAIL = { video_codec_string: "avc1.640028", width: 1920, height: 1080, rotation: "r0", duration: 8_000, avg_fps: 30_000, is_hdr: false } as unknown as AssetDetail;

beforeEach(() => {
  m.stored.clear();
  m.canvases.length = 0;
  posted.length = 0;
  Object.assign(m, { open: 0, sources: 0, writes: undefined, inPieces: false, describe: DETAIL, supported: true, frame: { displayWidth: 1920, displayHeight: 1080, colorSpace: { transfer: "bt709" } }, decode: undefined });
});

function nothingOpen(): void {
  expect({ handles: m.open, sources: m.sources }).toEqual({ handles: 0, sources: 0 });
}

describe("a video", () => {
  it("is stored whole, described, proved, and answered with its small picture; the sound track is never asked for", async () => {
    const result = await take(VIDEO);
    expect(result).toEqual({ taken: { picture: false, width: 1920, height: 1080, rotation: "r0", duration: 8_000, bytes: 3_000, thumb: expect.any(Blob) as Blob } });
    expect([...m.stored]).toEqual([["assets/0123456789abcdef/source", 3_000]]);
    expect(posted).toEqual([{ type: "written" }]);
    expect(m.canvases.map(({ width, height }) => [width, height])).toEqual([[320, 180]]);
    nothingOpen();
  });

  it("saved in pieces gets its one index before it is described, and is counted with it (QT1)", async () => {
    m.inPieces = true;
    expect(await take(VIDEO)).toHaveProperty("taken.bytes", 3_500);
    expect([...m.stored.values()]).toEqual([3_500]);
    nothingOpen();
  });

  it("stored turned is shown upright", async () => {
    m.describe = { ...DETAIL, width: 1080, height: 1920, rotation: "r90" };
    expect(await take(VIDEO)).toHaveProperty("taken.rotation", "r90");
    expect(m.canvases[0]).toMatchObject({ width: 180, height: 320 });
    expect(m.canvases[0]?.did).toContainEqual(["turn", 90]);
    expect(m.canvases[0]?.did).toContainEqual(["draw", -160, -90, 320, 180]);
  });

  it.each([
    ["over 2 minutes", { ...DETAIL, duration: 120_001 }, "too_long"],
    ["over 3840 px", { ...DETAIL, width: 4096, height: 2160 }, "too_many_pixels"],
    ["HDR", { ...DETAIL, is_hdr: true }, "hdr"],
    ["not a film the app reads", { code: "E_DECODE_VIDEO", detail: "NotIsoBmff" }, "unreadable"],
    ["a disk that cannot be read", { code: "E_STORAGE_IO", detail: "Read" }, "failed"],
  ])("%s is refused, and nothing stays open", async (_what, detail, why) => {
    m.describe = detail;
    expect(await take(VIDEO)).toEqual({ refused: why });
    nothingOpen();
  });

  it("of exactly 2 minutes and 3840 px is taken", async () => {
    m.describe = { ...DETAIL, duration: 120_000, width: 3840, height: 2160 };
    expect(await take(VIDEO)).toHaveProperty("taken");
  });

  it("this browser cannot decode, says it can and fails, or gives another shape for: cannot be read", async () => {
    m.supported = false;
    expect(await take(VIDEO)).toEqual({ refused: "unreadable" });
    m.supported = true;
    m.decode = Object.assign(new Error("no"), { code: "E_DECODE_VIDEO" });
    expect(await take(VIDEO)).toEqual({ refused: "unreadable" });
    m.decode = undefined;
    m.frame = { ...m.frame, displayWidth: 1440 };
    expect(await take(VIDEO)).toEqual({ refused: "unreadable" });
    nothingOpen();
  });

  it("that is HDR without saying so in its description is refused by its picture", async () => {
    for (const transfer of ["pq", "hlg"]) {
      m.frame = { displayWidth: 1920, displayHeight: 1080, colorSpace: { transfer } };
      expect(await take(VIDEO)).toEqual({ refused: "hdr" });
    }
    nothingOpen();
  });

  it("that does not fit on the disk is said so, whichever way the disk says it", async () => {
    m.writes = () => 10;
    expect(await take(VIDEO)).toEqual({ refused: "no_room" });
    m.writes = () => {
      throw new DOMException("full", "QuotaExceededError");
    };
    expect(await take(VIDEO)).toEqual({ refused: "no_room" });
    nothingOpen();
  });
});

describe("a picture", () => {
  const bitmap = (width: number, height: number) => ({ width, height, close: vi.fn() });

  it("a transparent one is drawn on white, once, and only that copy is stored", async () => {
    const image = bitmap(800, 600);
    vi.stubGlobal("createImageBitmap", () => Promise.resolve(image));
    expect(await take(PICTURE)).toEqual({ taken: { picture: true, width: 800, height: 600, rotation: "r0", duration: 0, bytes: 5, thumb: expect.any(Blob) as Blob } });
    expect(m.canvases[0]).toMatchObject({ width: 800, height: 600 });
    expect(m.canvases[0]?.did.slice(0, 2)).toEqual(["#ffffff", ["fill", 0, 0, 800, 600]]);
    expect([...m.stored.values()]).toEqual([5]);
    expect(image.close).toHaveBeenCalledTimes(1);
  });

  it("a very large one is kept at 3840 px on its long side", async () => {
    vi.stubGlobal("createImageBitmap", () => Promise.resolve(bitmap(12_000, 8_000)));
    expect(await take(PICTURE)).toMatchObject({ taken: { width: 3840, height: 2560 } });
    expect(m.canvases.map(({ width, height }) => [width, height])).toEqual([[3840, 2560], [320, 213]]);
    expect(fitted(10, 9_000, 3_840)).toEqual({ width: 4, height: 3840 });
  });

  it("that is damaged cannot be read", async () => {
    vi.stubGlobal("createImageBitmap", () => Promise.reject(new DOMException("no", "InvalidStateError")));
    expect(await take(PICTURE)).toEqual({ refused: "unreadable_picture" });
    expect(m.stored.size).toBe(0);
  });
});
