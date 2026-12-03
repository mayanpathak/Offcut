// V6.5 (v6.5implementation D-626; INV-20): the face model's bytes, fetched
// from the page's own origin and used only when their length and SHA-256 are
// the manifest's (`config/models/face.json`, which the page hands over: a
// worker reads no configuration). Any difference, or a fetch that fails, is
// "not usable": the pass is then off for this page load, and nothing is shown.
//
// This is the vision pass's one request of its own (D-631): a same-origin GET
// of a file of the build. No frame, image or pixel is in any request.

import type { FaceModel } from "../protocol";

export type LoadedFaceModel = { ok: true; bytes: Uint8Array<ArrayBuffer> } | { ok: false; why: "fetch" | "size" | "digest" };

/** Lower-case hex SHA-256 of `bytes`, by Web Crypto. */
export async function sha256Hex(bytes: Uint8Array<ArrayBuffer>): Promise<string> {
  const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", bytes));
  return Array.from(digest, (byte) => byte.toString(16).padStart(2, "0")).join("");
}

/** The model's address: its path in the build, on `origin`. */
export function faceModelUrl(model: FaceModel, origin: string): string {
  return `${origin}/${model.path}`;
}

/**
 * The model's bytes, checked. `get` fetches an address of the page's own
 * origin; it is a parameter so that the check can be tested without a network.
 */
export async function loadFaceModel(
  model: FaceModel,
  origin: string,
  get: (url: string) => Promise<Response> = (url) => fetch(url, { credentials: "omit" }),
): Promise<LoadedFaceModel> {
  let bytes: Uint8Array<ArrayBuffer>;
  try {
    const answer = await get(faceModelUrl(model, origin));
    if (!answer.ok) {
      return { ok: false, why: "fetch" };
    }
    bytes = new Uint8Array(await answer.arrayBuffer());
  } catch {
    return { ok: false, why: "fetch" };
  }
  if (bytes.byteLength !== model.bytes) {
    return { ok: false, why: "size" };
  }
  if ((await sha256Hex(bytes)) !== model.sha256) {
    return { ok: false, why: "digest" };
  }
  return { ok: true, bytes };
}
