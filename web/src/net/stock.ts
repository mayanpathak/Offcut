// Pixabay's file host (V6.8, v6.8implementation D-864, DC-49; TS §24.1): a search result's small picture, and the
// one clip a person chose. This is the only file that calls it. The search itself goes through our own server.
//
// Each is one plain `GET` of the whole file: no credentials, no referrer, no header of ours, a redirect refused,
// and no host but the one. The bytes are counted as they come, as the size that was told before is approximate.

/** Every address begins with this: the one host. The security header (web/vercel.json) and scripts/check-hosts.mjs
 *  name the same; a test compares them. */
const STOCK_HOST = "https://cdn.pixabay.com/";

const MIB = 1024 * 1024;
/** The most a clip may weigh (§10): one byte more stops it. */
export const STOCK_VIDEO_BYTES = 40 * MIB;
/** The most a result's picture may weigh. They are about 20 kB. */
export const STOCK_THUMB_BYTES = 2 * MIB;

/** `address`: not this host's. `cut_off`: no connection, a redirect, or the file ended early. */
export type StockFailure = "address" | "cut_off" | "status" | "too_large" | "cancelled";
export type StockFile = { ok: true; blob: Blob } | { ok: false; cause: StockFailure };

/** One file, at most `most` bytes; `onBytes` is told after each piece how many have come. */
export async function fetchStock(url: string, o: { most: number; signal: AbortSignal; onBytes?: (received: number) => void }): Promise<StockFile> {
  const failed = (cause: StockFailure): StockFile => ({ ok: false, cause: o.signal.aborted ? "cancelled" : cause });
  if (o.signal.aborted || !url.startsWith(STOCK_HOST)) {
    return failed("address");
  }
  // Ends the download when it is too large; the person's own signal ends it as well.
  const stop = new AbortController();
  try {
    const response = await fetch(url, {
      method: "GET",
      mode: "cors",
      credentials: "omit",
      referrerPolicy: "no-referrer",
      redirect: "error",
      cache: "no-store",
      signal: AbortSignal.any([o.signal, stop.signal]),
    });
    if (response.status !== 200 || response.body === null) {
      stop.abort();
      return failed("status");
    }
    const pieces: Uint8Array<ArrayBuffer>[] = [];
    let received = 0;
    const reader = response.body.getReader();
    for (let piece = await reader.read(); !piece.done; piece = await reader.read()) {
      received += piece.value.byteLength;
      if (received > o.most) {
        stop.abort();
        return failed("too_large");
      }
      pieces.push(piece.value);
      o.onBytes?.(received);
    }
    return o.signal.aborted ? failed("cancelled") : { ok: true, blob: new Blob(pieces, { type: response.headers.get("Content-Type") ?? "" }) };
  } catch {
    return failed("cut_off");
  }
}
