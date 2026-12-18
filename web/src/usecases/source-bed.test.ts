// V6.7 (P354a, CP 1 Q9, D-763): a long source's bed is read once, on its
// kept sound's windows with their words, while the Director answers; the
// queue waits for it; every short of the source takes it. Without `music`
// nothing runs; a failed read leaves the bed unknown and never throws.

import { beforeEach, describe, expect, it, vi } from "vitest";

import type { Transcript } from "../gen/domain";
import type { SourceRecord } from "../persistence/schema";
import { sourceBedOfClip, sourceBedRead, startSourceBed } from "./source-bed";

const m = vi.hoisted(() => ({
  flags: { music: true },
  windows: vi.fn(),
  bed: vi.fn(),
  cancel: vi.fn(),
  readWindow: vi.fn(),
  getSource: vi.fn(),
  getMaster: vi.fn(),
  update: vi.fn(),
  getClip: vi.fn(),
}));

vi.mock("../config/features", () => ({ FEATURES: m.flags }));
vi.mock("../workers/pool", () => ({
  pool: { audio: { sourceBedWindows: m.windows, sourceBed: m.bed }, cancel: m.cancel },
}));
vi.mock("../persistence/opfs", () => ({ readPcm16Window: m.readWindow }));
vi.mock("../persistence/sources-repo", () => ({ get: m.getSource, getMaster: m.getMaster, update: m.update }));
vi.mock("../persistence/clips-repo", () => ({ get: m.getClip }));

/** A 30-minute source: 23 windows of 90 s, a step of 80 s (D-405). */
const RECORD = { sourceId: "s1", sourceInfo: { duration: 1_800_000 } } as unknown as SourceRecord;
/** Words in window 2 ([160, 250) s), one across its end, one in window 5. */
const MASTER = {
  words: [
    { text: "a", start_ms: 160_100, end_ms: 160_400, confidence: 1 },
    { text: "b", start_ms: 200_000, end_ms: 200_500, confidence: 1 },
    { text: "c", start_ms: 249_800, end_ms: 250_300, confidence: 1 },
    { text: "d", start_ms: 400_000, end_ms: 400_200, confidence: 1 },
  ],
} as unknown as Transcript;

let sourceId = 0;
/** A record with an id of its own, so that no read in flight is shared between tests. */
function record(): SourceRecord {
  sourceId += 1;
  return { ...RECORD, sourceId: `s${sourceId}` } as SourceRecord;
}

beforeEach(() => {
  m.flags.music = true;
  m.windows.mockReset().mockResolvedValue([2, 5]);
  m.bed.mockReset().mockResolvedValue("music");
  m.cancel.mockReset().mockResolvedValue("cancelled");
  m.readWindow.mockReset().mockImplementation(() => Promise.resolve(new Float32Array(16)));
  m.getSource.mockReset().mockResolvedValue(undefined);
  m.getMaster.mockReset().mockResolvedValue(MASTER);
  m.update.mockReset().mockResolvedValue(undefined);
  m.getClip.mockReset().mockResolvedValue(undefined);
});

describe("startSourceBed / sourceBedRead", () => {
  it("reads the windows the worker names, each with its words from its start, and keeps the bed on the source", async () => {
    const r = record();
    startSourceBed(r, MASTER, new AbortController().signal, m.flags);
    expect(await sourceBedRead(r, new AbortController().signal, m.flags)).toBe("music");
    expect(m.windows).toHaveBeenCalledWith({ windowCount: 23 });
    expect(m.readWindow.mock.calls).toEqual([[r.sourceId, 2], [r.sourceId, 5]]);
    const [p, o] = m.bed.mock.calls[0] as [{ windows: { spans: Uint32Array }[] }, { transfer: unknown[] }];
    expect(p.windows.map((w) => [...w.spans])).toEqual([[100, 400, 40_000, 40_500], [0, 200]]);
    expect(o.transfer).toHaveLength(4);
    expect(m.update).toHaveBeenCalledWith(r.sourceId, { soundBed: "music" });
  });

  it("reads once: a second start while it is in flight asks nothing more", async () => {
    const r = record();
    startSourceBed(r, MASTER, new AbortController().signal, m.flags);
    startSourceBed(r, MASTER, new AbortController().signal, m.flags);
    await sourceBedRead(r, new AbortController().signal, m.flags);
    expect(m.bed).toHaveBeenCalledTimes(1);
  });

  it("a bed already kept on the record: nothing read", async () => {
    const r = { ...record(), soundBed: "quiet" } as SourceRecord;
    startSourceBed(r, MASTER, new AbortController().signal, m.flags);
    expect(m.windows).not.toHaveBeenCalled();
    m.getSource.mockResolvedValue(r);
    expect(await sourceBedRead(r, new AbortController().signal, m.flags)).toBe("quiet");
    expect(m.bed).not.toHaveBeenCalled();
  });

  it("after a reload with no bed kept, the queue reads it from the master", async () => {
    const r = record();
    m.getSource.mockResolvedValue(r);
    expect(await sourceBedRead(r, new AbortController().signal, m.flags)).toBe("music");
    expect(m.getMaster).toHaveBeenCalledWith(r.sourceId);
    expect(m.update).toHaveBeenCalledWith(r.sourceId, { soundBed: "music" });
  });

  it("without the flag: nothing runs", async () => {
    m.flags.music = false;
    const r = record();
    startSourceBed(r, MASTER, new AbortController().signal, m.flags);
    expect(await sourceBedRead(r, new AbortController().signal, m.flags)).toBeNull();
    expect(m.windows).not.toHaveBeenCalled();
    expect(m.getSource).not.toHaveBeenCalled();
  });

  it("a read that fails or is refused keeps nothing and never throws", async () => {
    for (const failure of [() => m.bed.mockRejectedValue(new Error("Busy")), () => m.bed.mockResolvedValue(null), () => m.readWindow.mockRejectedValue(new Error("gone"))]) {
      failure();
      const r = record();
      startSourceBed(r, MASTER, new AbortController().signal, m.flags);
      expect(await sourceBedRead(r, new AbortController().signal, m.flags)).toBeNull();
    }
    expect(m.update).not.toHaveBeenCalled();
  });

  it("the job ending cancels the worker's read; nothing kept", async () => {
    const r = record();
    const job = new AbortController();
    let answer: (v: unknown) => void = () => undefined;
    m.bed.mockImplementation(() => new Promise((resolve) => (answer = resolve)));
    startSourceBed(r, MASTER, job.signal, m.flags);
    await vi.waitFor(() => expect(m.bed).toHaveBeenCalled());
    job.abort();
    expect(m.cancel).toHaveBeenCalledWith("audio");
    answer({ cancelled: true });
    expect(await sourceBedRead(r, new AbortController().signal, m.flags)).toBeNull();
    expect(m.update).not.toHaveBeenCalled();
  });
});

describe("sourceBedOfClip", () => {
  it("a long source's short takes its source's bed", async () => {
    m.getClip.mockResolvedValue({ short: { sourceKey: "s9" } });
    m.getSource.mockResolvedValue({ soundBed: "music" });
    expect(await sourceBedOfClip("c1" as never)).toBe("music");
    expect(m.getSource).toHaveBeenCalledWith("s9");
  });

  it("a short made from a clip takes the clip's bed (read on its whole sound)", async () => {
    m.getClip.mockImplementation((id: string) => Promise.resolve(id === "c1" ? { short: { sourceKey: "k", sourceClip: "c0" } } : { soundBed: "quiet" }));
    expect(await sourceBedOfClip("c1" as never)).toBe("quiet");
    expect(m.getSource).not.toHaveBeenCalled();
  });

  it("a clip that is not a short, or a source not read: unknown", async () => {
    m.getClip.mockResolvedValue({});
    expect(await sourceBedOfClip("c1" as never)).toBeUndefined();
    m.getClip.mockResolvedValue({ short: { sourceKey: "s9" } });
    m.getSource.mockResolvedValue({});
    expect(await sourceBedOfClip("c1" as never)).toBeUndefined();
    m.getSource.mockRejectedValue(new Error("db"));
    expect(await sourceBedOfClip("c1" as never)).toBeUndefined();
  });
});
