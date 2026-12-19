// The download worker (docs/link D-797): the helper's file, written in place into the browser's private storage
// through a sync access handle, which only a worker may open. It ends with its one job.

import { helperInit } from "../net/helper-init";
import { linkPaths } from "../persistence/link-opfs";
import { fileHandle, remove } from "../persistence/opfs";
import type { LinkWorkerAnswer, LinkWorkerRequest, StoreAsk, StoreResult } from "./link-protocol";
import { storeLoop } from "./link-store-loop";

// `self` is typed as a window, because the app is compiled with both libraries.
type Scope = {
  postMessage(message: LinkWorkerAnswer): void;
  addEventListener(type: "message", listener: (event: MessageEvent<LinkWorkerRequest>) => void): void;
};
const scope: Scope = self;
const stop = new AbortController();

async function open(url: string, from: number): Promise<ReadableStreamDefaultReader<Uint8Array>> {
  const response = await fetch(url, helperInit({ signal: stop.signal, ...(from > 0 && { headers: { Range: `bytes=${String(from)}-` } }) }));
  // Going on from a byte needs the answer that says so: a whole file here would be written twice.
  if (response.status !== (from > 0 ? 206 : 200) || response.body === null) {
    throw new TypeError("the helper did not send the file");
  }
  return response.body.getReader();
}

async function store({ url, bytes }: StoreAsk): Promise<StoreResult> {
  let handle: FileSystemSyncAccessHandle;
  try {
    handle = await (await fileHandle(linkPaths.video, { create: true })).createSyncAccessHandle();
  } catch {
    // No room, or another tab of Offcut is writing it.
    return { failed: "storage" };
  }
  let result: StoreResult;
  try {
    handle.truncate(0);
    result = await storeLoop(bytes, {
      open: (from) => open(url, from),
      write: (piece, at) => {
        if (handle.write(piece, { at }) !== piece.length) {
          throw new Error("the storage took a part of the piece");
        }
      },
      progress: (done) => scope.postMessage({ type: "progress", bytes: done }),
      now: () => performance.now(),
      pause: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
      signal: stop.signal,
    });
    handle.flush();
  } catch {
    // `truncate` or `flush`: the disk is full.
    result = { failed: "storage" };
  } finally {
    handle.close();
  }
  if (!("ok" in result)) {
    // A part of a file is of no use: the next try starts from nothing.
    await remove(linkPaths.video).catch(() => undefined);
  }
  return result;
}

scope.addEventListener("message", ({ data }) => {
  switch (data.type) {
    case "store":
      void store(data.ask).then((result) => scope.postMessage({ type: "done", result }));
      break;
    case "cancel":
      stop.abort();
      break;
    default:
      break;
  }
});
