// V6.8 (P392, D-838, plan §6.4's table, §15.5): the stand-in the loops are
// given. With no B-roll it is none at all: the same two objects, by identity.
// The feed is a fake here; its own cases are in `asset-feed.test.ts`.

import { describe, expect, it, vi } from "vitest";

import type { OutMs, TimeMs } from "../../gen/domain";
import type { BrollReport, RenderSession, ShownBroll } from "../../wasm/load-render";
import type { AssetFeed } from "./asset-feed";
import type { VideoSource } from "./video-source";
import { forExport, missingBrolls } from "./with-assets";

type Span = { id: string; start: number; end: number; rotation?: string };
const FRAME_MS = 1000 / 30;
const ms = (n: number) => Math.floor(n * FRAME_MS) as OutMs;
const tag = (name: string) => name as unknown as VideoFrame;

/** What was drawn, frame by frame: `["speaker", t]` or `[id, frame, rotation, t]`. */
type Drawn = (string | number)[];

function fakeSession(spans: Span[], o: { throwsFor?: string; frames?: number } = {}) {
  const drawn: Drawn[] = [];
  const shown = (t: number) => spans.find((s) => t >= s.start && t < s.end);
  const session = {
    frame_count: () => o.frames ?? 30,
    source_at: (t: OutMs) => ({ at: t as number as TimeMs }),
    render_frame: (frame: VideoFrame, t: OutMs) => drawn.push(["speaker", frame as unknown as string, t]),
    broll_at: (t: OutMs) => {
      const s = shown(t);
      return s === undefined ? null : ({ id: s.id, asset: { id: `file-${s.id}`, rotation: s.rotation ?? "r0" }, at: t - s.start, span: { start: s.start, end: s.end } } as unknown as ShownBroll);
    },
    broll_report: () => ({ placed: spans.map((s) => ({ id: s.id, span: { start: s.start, end: s.end } })), refused: [], ai_most: 1 }) as unknown as BrollReport,
    render_broll: (frame: VideoFrame, rotation: string, t: OutMs) => {
      if (shown(t)?.id === o.throwsFor) {
        // eslint-disable-next-line @typescript-eslint/only-throw-error -- the render module throws the plain object
        throw { code: "E_INTERNAL", detail: "Draw" };
      }
      drawn.push([shown(t)?.id ?? "?", frame as unknown as string, rotation, t]);
    },
  };
  return { session: session as unknown as RenderSession, drawn };
}

function fakeSource() {
  const order: string[] = [];
  const source = {
    frameAtBlocking: (t: TimeMs) => {
      order.push(`speaker ${String(t)}`);
      return Promise.resolve(tag(`s${String(t)}`));
    },
    rewind: () => order.push("speaker rewinds"),
  };
  return { source: source as unknown as VideoSource, order };
}

/** A feed whose frame is named by the file's time; `bad` fails at that time of its own and after. */
function fakeFeed(order: string[], bad: Record<string, number> = {}) {
  const failed = new Map<string, string>();
  const feed = {
    wait: (at: ShownBroll) => {
      order.push(`${at.id} ${String(at.at)}`);
      if (failed.has(at.id) || at.at >= (bad[at.id] ?? Infinity)) {
        failed.set(at.id, "bad");
        return Promise.resolve(null);
      }
      return Promise.resolve(tag(`${at.id}@${String(at.at)}`));
    },
    rewind: () => order.push("feed rewinds"),
    fail: (at: ShownBroll) => failed.set(at.id, "drawn"),
    hasFailed: (id: string) => failed.has(id),
    failures: () => failed,
  };
  return feed as unknown as AssetFeed;
}

const going = () => false;

/** The export's loop, as `export-loop.ts` uses the two: `n` frames from the first. */
async function exported(given: Awaited<ReturnType<typeof forExport>>, n: number): Promise<void> {
  given.source.rewind();
  for (let i = 0; i < n; i += 1) {
    const t = ms(i);
    const pos = given.session.source_at(t);
    const frame = await given.source.frameAtBlocking(pos !== null && "at" in pos ? pos.at : (0 as TimeMs));
    given.session.render_frame(frame, t);
  }
}

describe("without a B-roll", () => {
  it("the loop is given the very same session and source", async () => {
    const { session } = fakeSession([]);
    const { source, order } = fakeSource();
    for (const feed of [undefined, fakeFeed(order)]) {
      const given = await forExport(session, source, feed, going);
      expect(given.session).toBe(session);
      expect(given.source).toBe(source);
    }
    expect(missingBrolls(undefined)).toEqual({});
    expect(order).toEqual([]);
  });

  it("a build without the flag does not even ask", async () => {
    const { session } = fakeSession([{ id: "a", start: 0, end: 100 }]);
    const asked = vi.spyOn(session, "broll_report");
    const { source } = fakeSource();
    expect((await forExport(session, source, undefined, going)).session).toBe(session);
    expect(asked).not.toHaveBeenCalled();
  });
});

describe("an export with a B-roll", () => {
  it("the speaker, the B-roll's own frames from its first instant to its last, and the speaker", async () => {
    const { session, drawn } = fakeSession([{ id: "a", start: 66, end: 166, rotation: "r90" }]);
    const { source, order } = fakeSource();
    const feed = fakeFeed(order);
    const given = await forExport(session, source, feed, going);
    expect(order).toEqual(["a 0"]);
    expect(given.session.frame_count()).toBe(30);
    await exported(given, 7);
    expect(drawn).toEqual([
      ["speaker", "s0", 0],
      ["speaker", "s33", 33],
      ["a", "a@0", "r90", 66],
      ["a", "a@34", "r90", 100],
      ["a", "a@67", "r90", 133],
      ["speaker", "s166", 166],
      ["speaker", "s200", 200],
    ]);
    // The speaker's frame is waited for first, at every frame, also under the B-roll.
    expect(order.slice(1, 8)).toEqual(["speaker rewinds", "feed rewinds", "speaker 0", "speaker 33", "speaker 66", "a 0", "speaker 100"]);
    expect(missingBrolls(feed)).toEqual({});
  });

  it("two that touch: each its own frames, the second from its first instant", async () => {
    const { session, drawn } = fakeSession([{ id: "a", start: 0, end: 66 }, { id: "b", start: 66, end: 133 }]);
    const { source, order } = fakeSource();
    await exported(await forExport(session, source, fakeFeed(order), going), 4);
    expect(drawn.map((d) => d[1])).toEqual(["a@0", "a@33", "b@0", "b@34"]);
  });

  it("one that cannot be opened is missing as a whole, the others are shown", async () => {
    const { session, drawn } = fakeSession([{ id: "a", start: 0, end: 66 }, { id: "b", start: 66, end: 133 }]);
    const { source, order } = fakeSource();
    const feed = fakeFeed(order, { a: 0 });
    await exported(await forExport(session, source, feed, going), 4);
    expect(drawn.map((d) => d[0])).toEqual(["speaker", "speaker", "b", "b"]);
    expect(missingBrolls(feed)).toEqual({ brollsMissing: 1 });
  });

  it("none that can be opened: the very same objects, and the answer says how many", async () => {
    const { session } = fakeSession([{ id: "a", start: 0, end: 66 }, { id: "b", start: 66, end: 133 }]);
    const { source, order } = fakeSource();
    const feed = fakeFeed(order, { a: 0, b: 0 });
    const given = await forExport(session, source, feed, going);
    expect(given.session).toBe(session);
    expect(given.source).toBe(source);
    expect(missingBrolls(feed)).toEqual({ brollsMissing: 2 });
  });

  it("one that fails on the way gives the speaker from there on", async () => {
    const { session, drawn } = fakeSession([{ id: "a", start: 0, end: 200 }]);
    const { source, order } = fakeSource();
    const feed = fakeFeed(order, { a: 100 });
    await exported(await forExport(session, source, feed, going), 6);
    expect(drawn.map((d) => d[0])).toEqual(["a", "a", "a", "speaker", "speaker", "speaker"]);
    expect(missingBrolls(feed)).toEqual({ brollsMissing: 1 });
  });

  it("one that cannot be drawn is the speaker at that very frame, and the next B-roll is drawn", async () => {
    const { session, drawn } = fakeSession([{ id: "a", start: 0, end: 66 }, { id: "b", start: 66, end: 133 }], { throwsFor: "a" });
    const { source, order } = fakeSource();
    const feed = fakeFeed(order);
    await exported(await forExport(session, source, feed, going), 4);
    expect(drawn.map((d) => [d[0], d[1]])).toEqual([["speaker", "s0"], ["speaker", "s33"], ["b", "b@0"], ["b", "b@34"]]);
    expect(missingBrolls(feed)).toEqual({ brollsMissing: 1 });
  });

  it("a restart starts both again, and what had failed stays failed", async () => {
    const { session, drawn } = fakeSession([{ id: "a", start: 0, end: 133 }, { id: "b", start: 133, end: 200 }]);
    const { source, order } = fakeSource();
    const feed = fakeFeed(order, { a: 66 });
    const given = await forExport(session, source, feed, going);
    await exported(given, 4);
    expect(drawn.map((d) => d[0])).toEqual(["a", "a", "speaker", "speaker"]);
    drawn.length = 0;
    await exported(given, 6);
    expect(order.filter((o) => o === "feed rewinds")).toHaveLength(2);
    expect(drawn.map((d) => d[0])).toEqual(["speaker", "speaker", "speaker", "speaker", "b", "b"]);
  });

  it("a cancel stops the opening of the next files", async () => {
    const { session } = fakeSession([{ id: "a", start: 0, end: 66 }, { id: "b", start: 66, end: 133 }]);
    const { source, order } = fakeSource();
    await forExport(session, source, fakeFeed(order), () => order.length > 0);
    expect(order).toEqual(["a 0"]);
  });

  it("an answer of the scene that cannot be read is the speaker", async () => {
    const { session, drawn } = fakeSession([{ id: "a", start: 0, end: 66 }]);
    const { source, order } = fakeSource();
    const given = await forExport(session, source, fakeFeed(order), going);
    session.broll_at = () => {
      throw new Error("no");
    };
    await exported(given, 2);
    expect(drawn.map((d) => d[0])).toEqual(["speaker", "speaker"]);
  });
});
