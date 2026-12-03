// V6.5 (v6.5implementation D-626; INV-20 for the face model): the model's
// bytes are used only when their length and SHA-256 are the manifest's; one
// changed byte is refused. And the manifest names the file that is in the
// build, with its real length and digest.

import { beforeAll, describe, expect, it, vi } from "vitest";

import type { FaceModel } from "../protocol";
import { readTestFile } from "../worker-test-files";
import { faceModelUrl, loadFaceModel, sha256Hex } from "./face-model";

const ORIGIN = "https://offcut.example";

/** The digest by Web Crypto directly, apart from the function under test. */
async function digestOf(bytes: Uint8Array<ArrayBuffer>): Promise<string> {
  return Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", bytes)), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

const answering = (bytes: Uint8Array<ArrayBuffer>, status = 200) => vi.fn(() => Promise.resolve(new Response(bytes, { status })));

const BYTES = new Uint8Array(Array.from({ length: 4096 }, (_, i) => (i * 31 + 7) % 256));
/** The manifest entry of `BYTES`; its digest is set before the cases run. */
const MODEL: FaceModel = { modelId: "face-test", path: "models/face-v1/test.onnx", bytes: BYTES.byteLength, sha256: "" };
const modelOf = (): FaceModel => MODEL;

beforeAll(async () => {
  MODEL.sha256 = await digestOf(BYTES);
});

describe("loadFaceModel", () => {
  it("gives the bytes when their length and digest are the manifest's, from the page's own origin", async () => {
    const get = answering(BYTES);
    const loaded = await loadFaceModel(modelOf(), ORIGIN, get);
    expect(loaded.ok).toBe(true);
    expect(loaded.ok ? Array.from(loaded.bytes) : []).toEqual(Array.from(BYTES));
    expect(get).toHaveBeenCalledTimes(1);
    expect(get).toHaveBeenCalledWith("https://offcut.example/models/face-v1/test.onnx");
    expect(faceModelUrl(modelOf(), ORIGIN)).toBe("https://offcut.example/models/face-v1/test.onnx");
  });

  it("refuses bytes with one byte changed", async () => {
    for (const at of [0, 1, 2048, 4095]) {
      const changed = BYTES.slice();
      changed[at] = ((changed[at] ?? 0) + 1) % 256;
      expect(await loadFaceModel(modelOf(), ORIGIN, answering(changed)), `byte ${String(at)}`).toEqual({ ok: false, why: "digest" });
    }
  });

  it("refuses bytes of another length before it reads their digest", async () => {
    expect(await loadFaceModel(modelOf(), ORIGIN, answering(BYTES.slice(0, 4095)))).toEqual({ ok: false, why: "size" });
    expect(await loadFaceModel(modelOf(), ORIGIN, answering(new Uint8Array(0)))).toEqual({ ok: false, why: "size" });
    const longer = new Uint8Array(4097);
    longer.set(BYTES);
    expect(await loadFaceModel(modelOf(), ORIGIN, answering(longer))).toEqual({ ok: false, why: "size" });
  });

  it("refuses a manifest whose digest is not the bytes'", async () => {
    const model: FaceModel = { ...modelOf(), sha256: "0".repeat(64) };
    expect(await loadFaceModel(model, ORIGIN, answering(BYTES))).toEqual({ ok: false, why: "digest" });
  });

  it("a fetch that fails or is not answered with the file is not a model", async () => {
    expect(await loadFaceModel(modelOf(), ORIGIN, answering(BYTES, 404))).toEqual({ ok: false, why: "fetch" });
    expect(await loadFaceModel(modelOf(), ORIGIN, answering(BYTES, 500))).toEqual({ ok: false, why: "fetch" });
    expect(await loadFaceModel(modelOf(), ORIGIN, () => Promise.reject(new TypeError("offline")))).toEqual({ ok: false, why: "fetch" });
  });

  it("sha256Hex is the lower-case hex digest", async () => {
    expect(await sha256Hex(new Uint8Array(0))).toBe("e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855");
    // "abc": the standard's own example.
    expect(await sha256Hex(new Uint8Array([0x61, 0x62, 0x63]))).toBe("ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");
    expect(await sha256Hex(BYTES)).toBe(await digestOf(BYTES));
  });
});

type Manifest = FaceModel & { licence: string; origin: string };

describe("config/models/face.json", () => {
  // Read from disk, not imported: a worker's file (and its test) may not import `config`.
  let manifest: Manifest;
  let bytes: Uint8Array<ArrayBuffer>;
  let licence: string;

  beforeAll(async () => {
    const text = new TextDecoder().decode(await readTestFile(new URL("../../config/models/face.json", import.meta.url)));
    manifest = JSON.parse(text) as Manifest;
    bytes = await readTestFile(new URL(`../../../public/${manifest.path}`, import.meta.url));
    licence = new TextDecoder().decode(await readTestFile(new URL("../../../public/models/face-v1/LICENSE.txt", import.meta.url)));
  });

  it("names the file that is in the build, with its length and its SHA-256", async () => {
    expect(manifest.modelId).toBe("face-v1");
    expect(manifest.path).toMatch(/^models\/face-v1\/[\w.]+\.[0-9a-f]{16}\.onnx$/);
    expect(bytes.byteLength).toBe(manifest.bytes);
    expect(await digestOf(bytes)).toBe(manifest.sha256);
    // The 16 hex digits in the file's name are the start of its digest.
    expect(manifest.path).toContain(`.${manifest.sha256.slice(0, 16)}.onnx`);
    expect(manifest.bytes).toBeLessThanOrEqual(5_000_000);
    expect(["MIT", "Apache-2.0", "BSD-3-Clause", "BSD-2-Clause"]).toContain(manifest.licence);
  });

  it("the real file passes the check, and with one byte changed it is refused", async () => {
    const { modelId, path, bytes: length, sha256 } = manifest;
    const model: FaceModel = { modelId, path, bytes: length, sha256 };
    expect((await loadFaceModel(model, ORIGIN, answering(bytes))).ok).toBe(true);
    const changed = bytes.slice();
    changed[1000] = ((changed[1000] ?? 0) + 1) % 256;
    expect(await loadFaceModel(model, ORIGIN, answering(changed))).toEqual({ ok: false, why: "digest" });
  });

  it("holds no address with a scheme: the network gate reads every built file", () => {
    expect(JSON.stringify(manifest)).not.toMatch(/https?:\/\//);
    expect(licence).not.toMatch(/https?:\/\//);
    expect(licence).toContain("MIT License");
    expect(licence).toContain(manifest.sha256);
  });
});
