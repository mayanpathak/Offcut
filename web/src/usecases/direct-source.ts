// V6.4: the directing stage (v6.4implementation §11.1, D-582, D-595, D-600).
// The whole source's 10 ms profile, the detector's events on the master
// transcript, then the list: the Director's when the AI switch is on and it
// answers, the rules' otherwise (`request-shorts.ts` decides, D-595: this
// file never sends anything itself), validated and topped up (S-10), kept as
// rows "queued", then the source's stage `directed`. It works without the
// file (D-582): a reload in `directing` runs it again from the stored master.
// Every outcome ends with a list of at least one short, or with none at all
// (`shorts.empty`): a model plan the check refuses falls back to the rules'.

import { track } from "../analytics/client";
import { FEATURES } from "../config/features";
import type { DirectorOutcome } from "../gen/api";
import type { DetectedEvent, DroppedShort, DropShortReason, ShortsPlan, ShortSpec, Transcript } from "../gen/domain";
import { OpfsError } from "../persistence/opfs";
import type { ShortRow, SourceRecord } from "../persistence/schema";
import * as shortsRepo from "../persistence/shorts-repo";
import * as sources from "../persistence/sources-repo";
import { usePlanStore } from "../state/plan-store";
import { useShortsStore } from "../state/shorts-store";
import { type Cancelled, pool, WorkerCallError } from "../workers/pool";
import type { ShortsInput } from "../workers/protocol";
import type { FirstAsk } from "./ask-shorts";
import { newClipId } from "./import-clip";
import { type ShortsFallback, shortsFor } from "./request-shorts";

/** Whose list it is: the Director's, or the rules' and why (D-595, D-579). */
export type DirectedBy = { by: "model" } | { by: "rules"; why: ShortsFallback };

/** How the stage ended. `stopped`: the job was cancelled meanwhile, and nothing more is written. */
export type DirectOutcome =
  | { kind: "directed"; rows: ShortRow[]; directedBy: DirectedBy }
  | { kind: "empty"; directedBy: DirectedBy }
  | { kind: "failed"; code: string; detail?: string }
  | { kind: "stopped" };

const STOPPED: DirectOutcome = { kind: "stopped" };

/** A worker's call cancelled under it: the job was cancelled (its signal says so), or the worker restarted. */
class CallCancelled extends Error {}

/** The answer of a worker's call, a cancel being an error here (the signal is read after each await). */
async function answer<T extends object>(call: Promise<T | Cancelled>): Promise<T> {
  const result = await call;
  if ("cancelled" in result) {
    throw new CallCancelled("Cancelled");
  }
  return result;
}

function failedWith(error: unknown, fallback: string): DirectOutcome {
  if (error instanceof WorkerCallError) {
    const { code, detail } = error.failure;
    return detail === undefined ? { kind: "failed", code } : { kind: "failed", code, detail };
  }
  if (error instanceof OpfsError) {
    return { kind: "failed", code: error.kind === "quota" ? "E_STORAGE_QUOTA" : "E_STORAGE_IO" };
  }
  return { kind: "failed", code: fallback };
}

/** What `validateShorts` keeps of `plan` and drops, or `undefined` when it refuses the plan or cannot check it. */
async function checked(input: ShortsInput, plan: ShortsPlan): Promise<{ shorts: ShortSpec[]; dropped: DroppedShort[] } | undefined> {
  const check = await answer(pool.render.validateShorts({ ...input, plan })).catch(() => undefined);
  if (check === undefined || "refused" in check) {
    return undefined;
  }
  return { shorts: check.shorts, dropped: check.dropped };
}

/**
 * V6.4 (D-592, D-595, D-597): whose list the source got and why, how many
 * shorts, how many of several parts, and the check's drops by reason (each
 * at most 99, as the server caps them). Enums and counts only.
 */
export function directorResult(directedBy: DirectedBy, specs: readonly ShortSpec[], dropped: readonly DroppedShort[]) {
  const outcome: DirectorOutcome = directedBy.by === "model" ? "ok" : directedBy.why;
  const byReason: Partial<Record<DropShortReason, number>> = {};
  for (const drop of dropped) {
    byReason[drop.reason] = Math.min((byReason[drop.reason] ?? 0) + 1, 99);
  }
  return {
    name: "director_result" as const,
    props: {
      source: directedBy.by,
      outcome,
      shorts: specs.length,
      dropped_by_reason: byReason,
      // One sentence range per part (`validate_shorts`): a joined short has several.
      joined_shorts: specs.filter((spec) => spec.ranges.length > 1).length,
    },
  };
}

/** V6.9 (P440, D-930, D-939): the first request's answer when the person asked for something, or chose to pick by hand. */
type Wished = Extract<FirstAsk, { kind: "wished" }>;

/** Why a wish's list is empty, in the names `director_result` has; "I will pick them myself" asks no AI. */
const WISH_WHY: Record<Exclude<Wished["note"]["why"], "answered">, ShortsFallback> = {
  unreachable: "unavailable",
  limit: "quota",
  too_large: "too_large",
  off: "off",
  signed_out: "signed_out",
  offline: "offline",
  picking: "off",
};

/** A wish's answer as the statements of `directSource` read a choice. Nothing is invented: unanswered, the plan is empty and never checked. */
function wishedChoice(wished: Wished): Awaited<ReturnType<typeof shortsFor>> {
  const { plan, note } = wished;
  return note.why === "answered" ? { outcome: "model", plan, longVideosRemaining: null } : { outcome: "rules", why: WISH_WHY[note.why], plan };
}

/**
 * Chooses the source's shorts and keeps them as rows "queued" (§11.1). The
 * caller moves the machine: `directed` (on to copying) or `no_shorts`.
 */
export async function directSource(record: SourceRecord, master: Transcript, signal: AbortSignal): Promise<DirectOutcome> {
  let silence: Float32Array;
  try {
    ({ silence } = await answer(pool.media.sourceSilence({ sourceId: record.sourceId })));
  } catch (error) {
    return signal.aborted ? STOPPED : failedWith(error, "E_STORAGE_IO");
  }
  // The detector's events, for the rules' list and the top-up: without them
  // the rules still pick by energy, so a failure here is not the job's.
  const events = await answer(pool.render.sourceEvents({ transcript: master })).catch((): DetectedEvent[] => []);
  if (signal.aborted) {
    return STOPPED;
  }
  const input: ShortsInput = { transcript: master, events, duration: record.sourceInfo.duration, silence };

  // V6.9 (§6.4): with the control on, the saved wish decides. With no wish `first` holds at most the request's id
  // (the meter on), and every statement below runs as before. `ask-shorts.ts` is fetched only here, under the flag.
  let first: FirstAsk | undefined;
  if (FEATURES.shorts_control) {
    first = await import("./ask-shorts").then(
      (control) => control.firstAsk(record, master, signal),
      () => undefined,
    );
    if (signal.aborted) {
      return STOPPED;
    }
  }
  const wished = first?.kind === "wished" ? first : undefined;
  const askId = first?.kind === "today" ? first.askId : undefined;

  let choice: Awaited<ReturnType<typeof shortsFor>>;
  try {
    choice = wished !== undefined ? wishedChoice(wished) : await shortsFor(
      {
        master,
        events,
        duration: record.sourceInfo.duration,
        silence,
        sourceHashPrefix: record.sourceHashPrefix,
        switchOn: usePlanStore.getState().switchOn,
        signal,
        ...(askId === undefined ? {} : { askId }),
      },
      { shortsRequestOf: (p) => answer(pool.render.shortsRequestOf(p)), shortsFromRules: (p) => answer(pool.render.shortsFromRules(p)) },
    );
  } catch (error) {
    // Only the rules' own list failing gets here (`shortsFor` never rejects otherwise).
    return signal.aborted ? STOPPED : failedWith(error, "E_INTERNAL");
  }
  if (signal.aborted) {
    return STOPPED;
  }

  let directedBy: DirectedBy = choice.outcome === "model" ? { by: "model" } : { by: "rules", why: choice.why };
  let check = wished !== undefined ? { shorts: wished.shorts, dropped: wished.dropped } : await checked(input, choice.plan);
  if (check === undefined && choice.outcome === "model") {
    // A model plan the check refuses (S-1) still ends with a list: the rules'.
    directedBy = { by: "rules", why: "invalid" };
    const rules = await answer(pool.render.shortsFromRules(input)).catch(() => undefined);
    check = rules === undefined ? undefined : await checked(input, rules);
  }
  if (signal.aborted) {
    return STOPPED;
  }
  if (check === undefined) {
    return { kind: "failed", code: "E_INTERNAL", detail: "ShortsCheck" };
  }
  const specs = check.shorts;

  const rows: ShortRow[] = specs.map((spec) => ({
    sourceId: record.sourceId,
    shortId: spec.id,
    spec,
    clipId: newClipId(),
    state: "queued",
    kept: false,
    deleted: false,
  }));
  try {
    // A run again after a reload starts the list afresh: no row of an earlier run is left.
    await shortsRepo.removeBySource(record.sourceId);
    for (const row of rows) {
      await shortsRepo.put(row);
    }
    await sources.update(record.sourceId, { stage: rows.length === 0 ? "shorts_ready" : "directed" });
  } catch (error) {
    return signal.aborted ? STOPPED : failedWith(error, "E_STORAGE_IO");
  }
  useShortsStore.getState().setRows(record.sourceId, rows);
  if (FEATURES.shorts_control) {
    // V6.9 (§6.4): the shorts are stored: the wish's entry is not asked any more, and keeps the list's note.
    const note = wished?.note ?? null;
    // P454 (D-957): a wish the AI did not answer keeps its id for the same request asked again; an answer spends it.
    const unanswered = wished !== undefined && wished.note.why !== "answered" && wished.note.why !== "picking";
    await import("../state/wish-store").then(
      (wish) => {
        if (unanswered) {
          wish.unansweredWish(record.sourceId, note);
        } else {
          wish.storedWish(record.sourceId, note);
        }
      },
      () => undefined,
    );
  }
  track(directorResult(directedBy, specs, check.dropped));
  return rows.length === 0 ? { kind: "empty", directedBy } : { kind: "directed", rows, directedBy };
}
