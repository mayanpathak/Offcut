// V6.7 (v6.7implementation D-754): sound-store's cache, its checks and its
// failures, on an OPFS in memory and a fake asset host.

import { describe, expect, it, vi } from "vitest";

import { createSoundStore, FLIGHT_LINGER_MS, type ProcessingState, SOUND_DIR, soundPath } from "./sound-store";

// The store tells a storage failure by its class; this file reaches OPFS only through its fake.
const { OpfsError } = vi.hoisted(() => ({
  OpfsError: class OpfsError extends Error {
    constructor(kind: string, cause: unknown) {
      super(kind, { cause });
    }
  },
}));
vi.mock("../persistence/opfs", () => ({ OpfsError }));

type ManifestFile = Parameters<typeof soundPath>[0];
type Deps = Parameters<typeof createSoundStore>[0];
type AssetResult = Awaited<ReturnType<Deps["fetchAsset"]>>;

const BODY = new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8]);
/** SHA-256 of BODY, by `hashlib`. */
const BODY_SHA256 = "66840dda154e8a113c31dd0ad32f7f3a366a80e8136979d8f5a101d3d29d6f72";
const FILE: ManifestFile = { path: "sound/lib-v1/calm-acoustic.0123456789abcdef.m4a", bytes: BODY.length, sha256: BODY_SHA256 };

async function hex(bytes: Uint8Array<ArrayBuffer>): Promise<string> {
  const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", bytes));
  return Array.from(digest, (b) => b.toString(16).padStart(2, "0")).join("");
}

function memoryOpfs(): {
  files: Map<string, Uint8Array<ArrayBuffer>>;
  opfs: Deps["opfs"];
} {
  const files = new Map<string, Uint8Array<ArrayBuffer>>();
  const writable = (path: string): FileSystemWritableFileStream => {
    let staged = new Uint8Array(0);
    const stream: Pick<FileSystemWritableFileStream, "write" | "close" | "abort"> = {
      write: (data) => {
        if (data instanceof Uint8Array) {
          staged = new Uint8Array(data);
        }
        return Promise.resolve();
      },
      close: () => {
        files.set(path, staged);
        return Promise.resolve();
      },
      abort: () => Promise.resolve(),
    };
    return stream as FileSystemWritableFileStream;
  };
  return {
    files,
    opfs: {
      getFile: (path) => {
        const bytes = files.get(path);
        return bytes === undefined ? Promise.reject(new OpfsError("io", "absent")) : Promise.resolve(new File([bytes], "f"));
      },
      fileHandle: (path) => {
        const handle: Pick<FileSystemFileHandle, "createWritable"> = { createWritable: () => Promise.resolve(writable(path)) };
        return Promise.resolve(handle as FileSystemFileHandle);
      },
      remove: (path) => {
        files.delete(path);
        return Promise.resolve();
      },
    },
  };
}

type HostCall = (path: string, o: { signal: AbortSignal }) => Promise<AssetResult>;

/** A fake asset host: every GET is answered by `answer`, and recorded. */
function host(answer: () => AssetResult): ReturnType<typeof vi.fn<HostCall>> {
  return vi.fn<HostCall>(() => Promise.resolve(answer()));
}

const ok = (bytes: Uint8Array): AssetResult => ({ ok: true, status: 200, response: new Response(new Uint8Array(bytes)) });

/** A processing state the test drives. */
function switchable(initial: boolean): ProcessingState & { set: (on: boolean) => void } {
  let on = initial;
  const listeners = new Set<() => void>();
  return {
    now: () => on,
    subscribe: (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    set: (next) => {
      on = next;
      for (const listener of listeners) {
        listener();
      }
    },
  };
}

function storeWith(fetchAsset: ReturnType<typeof host>, processing: ProcessingState = switchable(false)) {
  const memory = memoryOpfs();
  const store = createSoundStore({ fetchAsset, opfs: memory.opfs, sha256Hex: hex, processing });
  return { store, files: memory.files };
}

describe("sound-store (D-754)", () => {
  it("keeps a fetched file in OPFS sound/lib-v1/ and does not fetch it again", async () => {
    const fetchAsset = host(() => ok(BODY));
    const { store, files } = storeWith(fetchAsset);
    const first = await store.fileOf(FILE, new AbortController().signal);
    expect(first).toEqual({ bytes: BODY, from: "network" });
    expect(soundPath(FILE)).toBe(`${SOUND_DIR}/calm-acoustic.0123456789abcdef.m4a`);
    expect(files.get(soundPath(FILE))).toEqual(BODY);
    expect([...files.keys()]).toEqual([soundPath(FILE)]);
    const second = await store.fileOf(FILE, new AbortController().signal);
    expect(second).toEqual({ bytes: BODY, from: "cache" });
    expect(fetchAsset).toHaveBeenCalledTimes(1);
    expect(fetchAsset.mock.calls[0]?.[0]).toBe(FILE.path);
    expect(FILE.path).not.toContain("?");
  });

  it("refuses a download whose SHA-256 is not the manifest's, and keeps nothing", async () => {
    const wrong = new Uint8Array(BODY.length).fill(9);
    const { store, files } = storeWith(host(() => ok(wrong)));
    expect(await store.fileOf(FILE, new AbortController().signal)).toEqual({ unavailable: "hash" });
    expect(files.size).toBe(0);
  });

  it("deletes a kept file whose SHA-256 is wrong and fetches it again", async () => {
    const fetchAsset = host(() => ok(BODY));
    const { store, files } = storeWith(fetchAsset);
    files.set(soundPath(FILE), new Uint8Array(BODY.length).fill(7));
    expect(await store.fileOf(FILE, new AbortController().signal)).toEqual({ bytes: BODY, from: "network" });
    expect(fetchAsset).toHaveBeenCalledTimes(1);
    expect(files.get(soundPath(FILE))).toEqual(BODY);
  });

  it("gives unavailable when offline or the host fails, never a throw", async () => {
    const offline = storeWith(host(() => ({ ok: false, cause: "offline" })));
    expect(await offline.store.fileOf(FILE, new AbortController().signal)).toEqual({ unavailable: "offline" });
    const failing = storeWith(host(() => ({ ok: false, cause: "status", status: 503 })));
    expect(await failing.store.fileOf(FILE, new AbortController().signal)).toEqual({ unavailable: "download" });
    expect(offline.files.size + failing.files.size).toBe(0);
  });

  it("cancel aborts: before the call, and through the signal given to the fetch", async () => {
    const before = new AbortController();
    before.abort();
    const idle = storeWith(host(() => ok(BODY)));
    expect(await idle.store.fileOf(FILE, before.signal)).toEqual({ unavailable: "aborted" });

    const during = new AbortController();
    const fetchAsset = host(() => {
      during.abort();
      return { ok: false, cause: "aborted" };
    });
    const { store } = storeWith(fetchAsset);
    expect(await store.fileOf(FILE, during.signal)).toEqual({ unavailable: "aborted" });
    // QT2: the fetch has its flight's signal, which every ask of the file shares; the ask's own cancel ended the ask.
    expect(fetchAsset.mock.calls[0]?.[1].signal).toBeInstanceOf(AbortSignal);
  });

  describe("one getting of a file at a time (QT2)", () => {
    /** A host whose answer the test releases. */
    function held(): { fetchAsset: ReturnType<typeof vi.fn<HostCall>>; release: () => void; signals: AbortSignal[] } {
      const signals: AbortSignal[] = [];
      const releases: (() => void)[] = [];
      const fetchAsset = vi.fn<HostCall>(
        (_path, o) =>
          new Promise<AssetResult>((resolve) => {
            signals.push(o.signal);
            releases.push(() => {
              resolve(ok(BODY));
            });
            o.signal.addEventListener("abort", () => {
              resolve({ ok: false, cause: "aborted" });
            });
          }),
      );
      return { fetchAsset, release: () => releases.forEach((go) => go()), signals };
    }
    const started = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 5));

    it("two asks of a file not yet kept make one request, and both have its bytes", async () => {
      const { fetchAsset, release } = held();
      const { store, files } = storeWith(fetchAsset);
      const preview = store.fileOf(FILE, new AbortController().signal);
      const forExport = store.fileOf(FILE, new AbortController().signal);
      await started();
      release();
      expect(await preview).toEqual({ bytes: BODY, from: "network" });
      expect(await forExport).toEqual({ bytes: BODY, from: "network" });
      expect(fetchAsset).toHaveBeenCalledTimes(1);
      expect(files.get(soundPath(FILE))).toEqual(BODY);
    });

    it("an ask cancelled during the download ends at once; the next ask of the file joins the same download", async () => {
      const { fetchAsset, release, signals } = held();
      const { store } = storeWith(fetchAsset);
      const first = new AbortController();
      const cancelled = store.fileOf(FILE, first.signal);
      await started();
      first.abort();
      expect(await cancelled).toEqual({ unavailable: "aborted" });
      expect(signals[0]?.aborted).toBe(false);
      const next = store.fileOf(FILE, new AbortController().signal);
      await started();
      release();
      expect(await next).toEqual({ bytes: BODY, from: "network" });
      expect(fetchAsset).toHaveBeenCalledTimes(1);
    });

    it("a download nobody waits for is cancelled after FLIGHT_LINGER_MS, and a later ask fetches again", async () => {
      vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
      try {
        const { fetchAsset, release, signals } = held();
        const { store } = storeWith(fetchAsset);
        const only = new AbortController();
        const cancelled = store.fileOf(FILE, only.signal);
        await vi.advanceTimersByTimeAsync(5);
        only.abort();
        expect(await cancelled).toEqual({ unavailable: "aborted" });
        await vi.advanceTimersByTimeAsync(FLIGHT_LINGER_MS - 1);
        expect(signals[0]?.aborted).toBe(false);
        await vi.advanceTimersByTimeAsync(1);
        expect(signals[0]?.aborted).toBe(true);
        const later = store.fileOf(FILE, new AbortController().signal);
        await vi.advanceTimersByTimeAsync(5);
        release();
        expect(await later).toEqual({ bytes: BODY, from: "network" });
        expect(fetchAsset).toHaveBeenCalledTimes(2);
      } finally {
        vi.useRealTimers();
      }
    });
  });

  it("never fetches while processing runs: the call waits for its end", async () => {
    const processing = switchable(true);
    const fetchAsset = host(() => ok(BODY));
    const { store } = storeWith(fetchAsset, processing);
    const pending = store.fileOf(FILE, new AbortController().signal);
    await new Promise((resolve) => setTimeout(resolve, 10));
    expect(fetchAsset).not.toHaveBeenCalled();
    processing.set(true);
    await new Promise((resolve) => setTimeout(resolve, 10));
    expect(fetchAsset).not.toHaveBeenCalled();
    processing.set(false);
    expect(await pending).toEqual({ bytes: BODY, from: "network" });
    expect(fetchAsset).toHaveBeenCalledTimes(1);
  });

  it("a cancel while waiting for processing to end fetches nothing", async () => {
    const fetchAsset = host(() => ok(BODY));
    const { store } = storeWith(fetchAsset, switchable(true));
    const controller = new AbortController();
    const pending = store.fileOf(FILE, controller.signal);
    controller.abort();
    expect(await pending).toEqual({ unavailable: "aborted" });
    expect(fetchAsset).not.toHaveBeenCalled();
  });

  it("a kept file is used while processing runs (no request is made)", async () => {
    const fetchAsset = host(() => ok(BODY));
    const { store, files } = storeWith(fetchAsset, switchable(true));
    files.set(soundPath(FILE), BODY);
    expect(await store.fileOf(FILE, new AbortController().signal)).toEqual({ bytes: BODY, from: "cache" });
    expect(fetchAsset).not.toHaveBeenCalled();
  });

  it("a storage failure while keeping loses only the cache", async () => {
    const memory = memoryOpfs();
    const store = createSoundStore({
      fetchAsset: host(() => ok(BODY)),
      opfs: { ...memory.opfs, fileHandle: () => Promise.reject(new OpfsError("quota", "full")) },
      sha256Hex: hex,
      processing: switchable(false),
    });
    expect(await store.fileOf(FILE, new AbortController().signal)).toEqual({ bytes: BODY, from: "network" });
    expect(memory.files.size).toBe(0);
  });

  it("a kept file whose read fails is a file not kept: the network gives it (QT1, D-772)", async () => {
    const memory = memoryOpfs();
    const unreadable = { arrayBuffer: () => Promise.reject(new DOMException("changed since it was opened", "NotReadableError")) };
    const fetchAsset = host(() => ok(BODY));
    const store = createSoundStore({
      fetchAsset,
      opfs: { ...memory.opfs, getFile: () => Promise.resolve(unreadable as unknown as File) },
      sha256Hex: hex,
      processing: switchable(false),
    });
    expect(await store.fileOf(FILE, new AbortController().signal)).toEqual({ bytes: BODY, from: "network" });
    expect(fetchAsset).toHaveBeenCalledTimes(1);
  });

  it("a write that the storage refuses with its own DOMException loses only the cache (QT1)", async () => {
    const memory = memoryOpfs();
    const full: Pick<FileSystemWritableFileStream, "write" | "close" | "abort"> = {
      write: () => Promise.reject(new DOMException("no room", "QuotaExceededError")),
      close: () => Promise.resolve(),
      abort: () => Promise.resolve(),
    };
    const handle: Pick<FileSystemFileHandle, "createWritable"> = { createWritable: () => Promise.resolve(full as FileSystemWritableFileStream) };
    const store = createSoundStore({
      fetchAsset: host(() => ok(BODY)),
      opfs: { ...memory.opfs, fileHandle: () => Promise.resolve(handle as FileSystemFileHandle) },
      sha256Hex: hex,
      processing: switchable(false),
    });
    expect(await store.fileOf(FILE, new AbortController().signal)).toEqual({ bytes: BODY, from: "network" });
    expect(memory.files.size).toBe(0);
  });
});
