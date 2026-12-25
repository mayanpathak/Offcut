// V6.9 (v6.9implementation §6.4, D-912, D-930, D-939, P440): a request for
// shorts with a wish. **`reasonNotToAsk` first:** with the AI switch off,
// nobody signed in or the browser offline, nothing is built and nothing is
// sent. Else the part's times become whole sentences of the master, the
// render worker's `shortsRequestAsked` makes the body (a body over 256 kB is
// never sent), the allowance is read (no AI), and one `POST /shorts` leaves
// through `api-client.ts` with the source's hash and, only while the meter
// is on, the request's own id. The answer is checked here and kept through
// `validateShortsAsked`. Whatever happens, nothing is invented (D-930): a
// wish the AI does not answer ends with no short and the reason. **It writes
// no row,** throws nothing, and logs nothing: the wish and the ask id are in
// no log line. Reached only by `await import()` with `shorts_control` on.

import type { DroppedShort, SentenceRange, ShortSpec, ShortsPlan, ShortsWish, Span, Transcript } from "../gen/domain";
import { SHORTS_FORMAT, SHORTS_LIMITS, WISH_LIMITS } from "../gen/domain";
import { requestShorts } from "../net/api-client";
import type { SourceRecord } from "../persistence/schema";
import { setUnused } from "../state/meter-store";
import type { AskNote } from "../state/more-store";
import { usePlanStore } from "../state/plan-store";
import { askIdFor, savedWish, type WishDraft } from "../state/wish-store";
import { type Cancelled, pool } from "../workers/pool";
import type { Asked } from "../workers/protocol";
import { sentenceRange } from "../workers/protocol-control";
import { meterOn, readMeter } from "./read-meter";
import { reasonNotToAsk } from "./request-plan";
import { bodyBytes, gateAllowance, prefixHashOf } from "./request-shorts";
import { wishRest } from "./wish-text";

/** What a request with a wish ends with: the shorts that were kept, or none and why. The note's numbers are for the list. */
export type AskOutcome =
  | { answered: true; plan: ShortsPlan; shorts: ShortSpec[]; dropped: DroppedShort[]; note: AskNote }
  | { answered: false; note: AskNote };

/**
 * A source's first request, by its saved wish (§6.4). `today`: no wish, so
 * `directSource` runs every statement as before; `askId` is the request's id
 * while the meter is on, else `undefined`. `wished`: the list is these shorts
 * (none after "I will pick them myself", and none when the AI did not answer).
 */
export type FirstAsk =
  | { kind: "today"; askId: string | undefined }
  | { kind: "wished"; plan: ShortsPlan; shorts: ShortSpec[]; dropped: DroppedShort[]; note: AskNote };

type Failed = Extract<Awaited<ReturnType<typeof requestShorts>>, { ok: false }>;

/** A worker's call that was cancelled under it: the caller reads its own signal. */
class CallCancelled extends Error {}

async function answer<T extends object>(call: Promise<T | Cancelled>): Promise<T> {
  const result = await call;
  if ("cancelled" in result) {
    throw new CallCancelled("Cancelled");
  }
  return result;
}

/**
 * At most `max` characters, counted as the server counts them. P454 (§6.1): a control character (a pasted tab)
 * is sent as a space, since the server refuses the whole request for one.
 */
function clipped(text: string, max: number): string {
  return Array.from(text.replace(/\p{Cc}/gu, " ").trim()).slice(0, max).join("");
}

/**
 * The part's times as whole sentences of the master (§8.1): the ones that
 * start inside it, so no short of the part starts before it. Half-open;
 * `start === end` when no sentence starts there.
 */
export function partSentences(master: Transcript, part: { fromMs: number; toMs: number }): SentenceRange {
  const starts = master.sentences.map((sentence) => sentence.start_ms);
  const first = starts.findIndex((at) => at >= part.fromMs);
  const start = first === -1 ? starts.length : first;
  const after = starts.findIndex((at, index) => index >= start && at >= part.toMs);
  const end = after === -1 ? starts.length : after;
  return sentenceRange(start, end);
}

/** Why a request that was sent has no answer: the limit, a session that ended, the network; anything else is "not reached". */
function whyOf(failed: Failed): AskNote["why"] {
  if (failed.apiError?.code === "shorts_quota") {
    return "limit";
  }
  if (failed.apiError?.code === "payload_too_large") {
    return "too_large";
  }
  if (failed.failure.code === "E_AUTH_SESSION_EXPIRED") {
    return "signed_out";
  }
  return failed.failure.code === "E_NET_OFFLINE" ? "offline" : "unreachable";
}

function isAnswer(data: unknown): data is { plan: ShortsPlan } {
  return typeof data === "object" && data !== null && "plan" in data && typeof data.plan === "object" && data.plan !== null;
}

/**
 * P442 (D-930): after a request that was sent with the meter on, the count is
 * read again, so the counter is the server's. When the request failed:
 * whether the count stayed where `before` had it. Only then may the page say
 * that nothing was used; with either number missing it says nothing.
 */
async function counted(metered: boolean, before: number | null, failed: boolean): Promise<void> {
  if (!metered) {
    return;
  }
  const after = await readMeter();
  if (failed) {
    setUnused(before === null || after === null ? null : after.requests.used === before);
  }
}

/**
 * P444 (D-938): what a later batch adds to a request. `have`: where the
 * shorts of the list lie, so the AI and the rules leave those places out;
 * `firstId`: the id the kept shorts count from. `built` is called when the
 * request is made and before anything is sent (the last call to a worker
 * before the AI answers), and `answered` is awaited before the answer is
 * validated: the caller lets the queue run in between, and pauses it again.
 */
export type LaterAsk = { have: Span[]; firstId: number; built: () => void; answered: () => Promise<void> };

/**
 * One request for `draft`. With a reason not to ask, at once and with no
 * request. A cancel by the caller reads as not answered (the caller reads its
 * own signal). Never rejects.
 */
export async function askShorts(
  record: SourceRecord,
  master: Transcript,
  draft: WishDraft,
  askId: string,
  signal: AbortSignal,
  later?: LaterAsk,
): Promise<AskOutcome> {
  const topic = clipped(draft.topic, WISH_LIMITS.WISH_TOPIC_MAX_CHARS);
  // P448 (D-936): a summary is one short, and its length is its own (45 to 90 s): the card's two are not sent.
  const summary = draft.kind === "summary";
  const want = summary ? 1 : draft.count;
  const numbers = { asked: want, got: 0, leftOutLength: 0, leftOutHave: 0, topic: topic === "" ? null : topic };
  const none = (why: AskNote["why"]): AskOutcome => ({ answered: false, note: { ...numbers, why } });

  const switchOn = usePlanStore.getState().switchOn;
  const notAsked = reasonNotToAsk(switchOn);
  // What the last request left is not this one's.
  setUnused(null);
  if (notAsked !== undefined) {
    return none(notAsked);
  }
  try {
    const duration = record.sourceInfo.duration;
    const { silence } = await answer(pool.media.sourceSilence({ sourceId: record.sourceId }));
    const part = draft.part === null ? undefined : partSentences(master, draft.part);
    if (part !== undefined && part.start === part.end) {
      // Nothing is said in the part: there is nothing to ask about, and a request would be used for nothing.
      return none("unreachable");
    }
    const text = clipped(wishRest(draft, duration), WISH_LIMITS.WISH_TEXT_MAX_CHARS);
    const wish: ShortsWish = {
      kind: draft.kind,
      ...(topic === "" ? {} : { topic }),
      ...(text === "" ? {} : { text }),
      ...(draft.length === null || summary ? {} : { length: draft.length }),
    };
    const asked: Asked = { ...(part === undefined ? {} : { part }), want, wish, have: later?.have ?? [], first_id: later?.firstId ?? 0 };
    const { request, map } = await answer(pool.render.shortsRequestAsked({ master, asked, silence }));
    if (bodyBytes(request) > SHORTS_LIMITS.SHORTS_BODY_LIMIT) {
      return none("too_large");
    }
    later?.built();
    // No AI: none left and this video not counted is the limit, with no request. Unread: `/shorts` decides.
    const allowance = await gateAllowance(record.sourceHashPrefix, duration, switchOn);
    if (allowance?.kind === "none") {
      return none("limit");
    }
    const source = await prefixHashOf(record.sourceHashPrefix);
    // The id is this body's (D-912): a retry with the same body sends it again, another body has a new one.
    const id = askIdFor(record.sourceId, await prefixHashOf(JSON.stringify(request)), askId);
    const ask = (await meterOn()) ? id : undefined;
    // P442 (D-930): the count before the request, read now, so that a failure can be said to have used nothing.
    const before = ask === undefined ? null : ((await readMeter())?.requests.used ?? null);
    if (signal.aborted) {
      return none("unreachable");
    }
    const sent = await requestShorts(request, source, signal, ask);
    if (!sent.ok) {
      await counted(ask !== undefined, before, true);
      return none(whyOf(sent));
    }
    if (!isAnswer(sent.data)) {
      await counted(ask !== undefined, before, true);
      return none("unreachable");
    }
    await later?.answered();
    const check = await answer(pool.render.validateShortsAsked({ plan: sent.data.plan, map, transcript: master, asked, silence }));
    await counted(ask !== undefined, before, "refused" in check);
    if ("refused" in check) {
      return none("unreachable");
    }
    const leftOut = (why: "length" | "have") => check.left_out.filter((left) => left === why).length;
    return {
      answered: true,
      plan: sent.data.plan,
      shorts: check.shorts,
      dropped: check.dropped,
      note: { ...numbers, got: check.shorts.length, leftOutLength: leftOut("length"), leftOutHave: leftOut("have"), why: "answered" },
    };
  } catch {
    // Nothing of a failed request reaches the list (D-930): a worker that failed or was cancelled, a request that threw.
    return none("unreachable");
  }
}

/** A list with no short: its plan is never checked. */
const NOTHING = { plan: { format: SHORTS_FORMAT, source: { kind: "rules" as const }, shorts: [] }, shorts: [], dropped: [] };

/**
 * The first request of `record`, as its saved wish says (§6.4). "Best
 * moments", or no entry: today's request, with its id only while the meter is
 * on and a request will leave. "I will pick them myself": no request.
 * A wish: `askShorts`.
 */
export async function firstAsk(record: SourceRecord, master: Transcript, signal: AbortSignal): Promise<FirstAsk> {
  const saved = savedWish(record.sourceId);
  if (saved === null || saved.draft.way === "best") {
    const leaves = saved !== null && reasonNotToAsk(usePlanStore.getState().switchOn) === undefined;
    return { kind: "today", askId: leaves && (await meterOn()) ? askIdFor(record.sourceId, null) : undefined };
  }
  if (saved.draft.way === "pick") {
    return { kind: "wished", ...NOTHING, note: { asked: 0, got: 0, leftOutLength: 0, leftOutHave: 0, topic: null, why: "picking" } };
  }
  const outcome = await askShorts(record, master, saved.draft, saved.askId ?? askIdFor(record.sourceId, null), signal);
  return outcome.answered
    ? { kind: "wished", plan: outcome.plan, shorts: outcome.shorts, dropped: outcome.dropped, note: outcome.note }
    : { kind: "wished", ...NOTHING, note: outcome.note };
}
