// V6.9 P429 (D-917): `audio_quota` from a window is handed on as its own
// reason, after one attempt. A file of its own, with its own fake.

import { describe, expect, it, vi } from "vitest";

import type { SourceId } from "../persistence/schema";

vi.mock("../workers/pool", () => ({ pool: {} }));
vi.mock("../net/api-client", () => ({ transcribeAudio: vi.fn(), checkHealth: vi.fn() }));
vi.mock("../persistence/opfs", () => ({ readPcm16Window: vi.fn() }));
vi.mock("../persistence/sources-repo", () => ({}));

const { transcribeSourceWindows } = await import("./transcribe-source");
type Deps = Parameters<typeof transcribeSourceWindows>[1] & object;
type SendResult = Awaited<ReturnType<Deps["send"]>>;

/** What `net/http.ts` gives for a 429 whose body says `audio_quota`. */
const REFUSED = {
  ok: false,
  failure: { code: "E_API_RATE_LIMITED", stage: "api", retryable: false },
  apiError: { code: "audio_quota" },
} as unknown as SendResult;

/** Every window is refused; nothing else is ever reached. */
function refusing() {
  const sent: number[] = [];
  const waits: number[] = [];
  const unreached = () => Promise.reject(new Error("not reached"));
  const deps: Deps = {
    readWindow: () => Promise.resolve(new Float32Array(16)),
    encode: () => Promise.resolve({ ogg: new Uint8Array([1, 2, 3]) }),
    send: (_ogg, _signal, window) => {
      sent.push(window.index);
      return Promise.resolve(REFUSED);
    },
    windowWords: unreached,
    buildMaster: unreached,
    windows: () => Promise.resolve(new Map()),
    putWindow: unreached,
    putMaster: unreached,
    cloudOn: () => Promise.resolve(true),
    wait: (ms) => {
      waits.push(ms);
      return Promise.resolve();
    },
  };
  return { deps, sent, waits };
}

describe("transcribe-source, the month's hours of video (V6.9)", () => {
  it("hands `audio_quota` on and tries no window again", async () => {
    const f = refusing();
    const result = await transcribeSourceWindows(
      { sourceId: "s1" as SourceId, durationMs: 720_000, levelP95: -21, signal: new AbortController().signal, onWindow: () => undefined },
      f.deps,
    );
    expect(result).toEqual({ paused: "audio_quota" });
    // The two lanes' first windows, once each, and no wait before a retry.
    expect(f.sent).toEqual([0, 1]);
    expect(f.waits).toEqual([]);
  });
});
