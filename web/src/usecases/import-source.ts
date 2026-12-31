// A long video dropped on `/app/long` (v6.1implementation §9.3, D-415, D-416,
// D-420, D-421). It is routed where it is (nothing is copied), gated (signed
// in, cloud available, room on the disk, then the line on what is sent and
// Start), and, once started, becomes the one source this device keeps. A file
// of at most 90 s is handed to the clip page. The `File` lives in memory only:
// never in a store, a URL or a log, and its name is never read (P-11).

import { longDurationBucket, resolutionBucket } from "../analytics/buckets";
import { track } from "../analytics/client";
import { FEATURES } from "../config/features";
import type { RouteFlags, SourceInfo } from "../gen/domain";
import * as clipsRepo from "../persistence/clips-repo";
import * as opfs from "../persistence/opfs";
import { currentShorts, removeReplacedShorts } from "../persistence/source-shorts";
import type { SourceId, SourceRecord } from "../persistence/schema";
import * as sources from "../persistence/sources-repo";
import { useAuthStore } from "../state/auth-store";
import { forSource } from "../state/blockers";
import { settledAvailability } from "../state/cloud-store";
import { phoneState } from "../state/phone-store";
import { usePlanStore } from "../state/plan-store";
import { useSourceStore } from "../state/source-store";
import { pool, WorkerCallError } from "../workers/pool";
import { releaseClipIfOpen } from "./cancel-job";
import { isPoor } from "./poor-recording";
import { hdrOk, phoneRefusal } from "./phone-video";
import { gateAllowance } from "./request-shorts";
import { runSourcePipeline } from "./run-source-pipeline";

/** How long the gate waits for an API that has not said whether it transcribes (CT D-374). */
export const SOURCE_WAKE_WAIT_MS = 45_000;
/** Room kept free beyond `pcm16.f32` (D-420, assumption until TE-17's second read). */
export const LONG_SCRATCH_BYTES = 2 * 1024 ** 3;

// --- The hand-over between the two pages (D-421) -----------------------------

let handed: { file: File; to: "clip" | "long" } | undefined;

/** Keeps `file` for the other page's mount. Memory only; read once. */
export function handOff(file: File, to: "clip" | "long"): void {
  handed = { file, to };
}

/** The file handed to this page, once; `undefined` when there is none. */
export function takeHandOff(to: "clip" | "long"): File | undefined {
  if (handed?.to !== to) {
    return undefined;
  }
  const { file } = handed;
  handed = undefined;
  return file;
}

// --- The source being started ----------------------------------------------

/** The dropped file, held while the gate waits for Start. Memory only. */
let pending: { file: File; info: SourceInfo; hash: string } | undefined;
/** V6.9 (D-937): whether the file in hand came from a pasted link. Only then does its source take the link's waiting draft. */
let fromLink = false;

/** App (D-1042): the size of the file at the gate, for the room one video needs. */
export const pendingBytes = (): number | undefined => pending?.file.size;

/** The one place of this file that makes a source's id. */
export function newSourceId(): SourceId {
  return crypto.randomUUID() as SourceId;
}

function flags(): RouteFlags {
  return { long_video: FEATURES.long_video, high_res: FEATURES.high_res, hdr_ok: hdrOk() };
}

/** Bytes `pcm16.f32` takes for `durationMs` of sound, with the scratch room (D-420). */
export function neededBytes(durationMs: number): number {
  return Math.round(durationMs * 16) * 4 + LONG_SCRATCH_BYTES;
}

/** The first gate reason that stands, or `ready` (§10.2). */
async function gateReason(info: SourceInfo): Promise<{ reason: "signed_out" | "unavailable" | "storage_low" | "ready"; neededBytes?: number }> {
  if (useAuthStore.getState().status !== "signed_in") {
    return { reason: "signed_out" };
  }
  useSourceStore.getState().patch({ gate: { reason: "checking" } });
  if ((await settledAvailability(SOURCE_WAKE_WAIT_MS)) !== "available") {
    return { reason: "unavailable" };
  }
  const free = await opfs.freeBytes();
  const needed = neededBytes(info.duration);
  if (free !== null && free < needed) {
    return { reason: "storage_low", neededBytes: needed };
  }
  return { reason: "ready" };
}

/**
 * V6.4 (D-591, the founder's B7 Q2): the gate's line on the month's long
 * video, read once the gate is ready (a director build only). The answer is
 * kept only while the same video is still at the gate; Start never waits for it.
 */
async function readAllowance(hash: string, info: SourceInfo): Promise<void> {
  if (!FEATURES.director || useSourceStore.getState().allowance !== null) {
    return;
  }
  const line = await gateAllowance(hash, info.duration, usePlanStore.getState().switchOn);
  const state = useSourceStore.getState();
  if (pending?.hash === hash && state.status === "gated" && state.gate?.reason === "ready") {
    state.patch({ allowance: line });
  }
}

/** The outcome of a drop, for the page: where it went. */
export type DropOutcome = "gated" | "rejected" | "handed_over" | "failed" | "blocked";

/**
 * A file dropped on the long page: routed in place, then gated. Nothing is
 * written before Start. A short file goes to the clip page (D-421).
 * Link release (docs/link D-810): `origin` is "link" for a file that came
 * from a pasted link, which may be up to 90 minutes long.
 */
export async function dropSource(file: File, origin?: "link"): Promise<DropOutcome> {
  if (!FEATURES.long_video || forSource() !== null) {
    return "blocked";
  }
  const store = useSourceStore.getState();
  store.clear();
  useSourceStore.getState().send("drop");
  let hash: string;
  let routed: Awaited<ReturnType<typeof pool.media.routeFile>>;
  try {
    hash = await clipsRepo.hashPrefix(file);
    // V6.4 (D-562): the build's acceptance of Opus; the worker reads no flag.
    if (origin === "link" && FEATURES.link_source) {
      routed = await pool.media.routeLinkFile({ file, flags: flags(), accept: { opus: FEATURES.opus_audio } });
    } else if (FEATURES.finished_look) {
      // V6.6b (QT31, known issue 4): an AV1 or VP9 video is routed as the H.264 its shorts are converted to.
      routed = await pool.media.routeConvertFile({ file, entry: "long", flags: flags(), accept: { opus: FEATURES.opus_audio } });
    } else {
      routed = await pool.media.routeFile({ file, entry: "long", flags: flags(), accept: { opus: FEATURES.opus_audio } });
    }
  } catch (error) {
    const failure = error instanceof WorkerCallError ? error.failure : undefined;
    useSourceStore.getState().patch({ failure: { code: failure?.code ?? "E_SOURCE_READ" } });
    useSourceStore.getState().send("fail");
    return "failed";
  }
  if (typeof routed !== "object" || routed === null || "cancelled" in routed) {
    useSourceStore.getState().patch({ failure: { code: "E_INTERNAL" } });
    useSourceStore.getState().send("fail");
    return "failed";
  }
  if ("failed" in routed) {
    useSourceStore.getState().patch({ failure: { code: routed.failed, detail: routed.detail } });
    useSourceStore.getState().send("fail");
    return "failed";
  }
  if ("rejected" in routed) {
    useSourceStore.getState().patch({ rejected: routed.rejected });
    useSourceStore.getState().send("reject");
    return "rejected";
  }
  if ("clip" in routed) {
    // "This one is short, so it opens as a clip."
    handOff(file, "clip");
    useSourceStore.getState().send("hand_over");
    return "handed_over";
  }
  // App (D-1087): what this phone's video hardware cannot play is refused here, before anything is paid for.
  const refusal = phoneState().phone ? await phoneRefusal(routed.long) : undefined;
  if (refusal !== undefined) {
    useSourceStore.getState().patch({ rejected: refusal });
    useSourceStore.getState().send("reject");
    return "rejected";
  }
  pending = { file, info: routed.long, hash };
  fromLink = origin === "link";
  // V6.4 (D-592, the founder's B7 Q8): a long video accepted, at the drop, as a clip's is.
  const accepted = routed.long;
  track({
    name: "long_source_accepted",
    props: {
      duration_bucket: longDurationBucket(accepted.duration),
      resolution_bucket: resolutionBucket(accepted.display_width, accepted.display_height),
      codec: accepted.video_codec,
    },
  });
  useSourceStore.getState().patch({ info: routed.long });
  // V6.11 (P566, D-1167): a very poor recording is told once, above Start. The bytes are the file's, sound included.
  const fps = accepted.avg_fps / 1000;
  useSourceStore.getState().patch({ poor: isPoor({ width: accepted.display_width, height: accepted.display_height, bytes: file.size, durationMs: accepted.duration, fps }) });
  // V6.4 (D-581, F-11): a new video replaces the old one's shorts, so the gate
  // says so above Start; nothing is removed before Start.
  const replaced = await currentShorts().catch(() => null);
  useSourceStore.getState().patch({ replaces: replaced === null ? null : { count: replaced.clips.length, since: replaced.source.createdAt } });
  const gate = await gateReason(routed.long);
  useSourceStore.getState().patch({ gate });
  useSourceStore.getState().send("gate");
  if (gate.reason === "ready") {
    void readAllowance(hash, routed.long);
  }
  return "gated";
}

/** After a sign-in, or when the cloud may be back: the gate asks again. */
export async function recheckGate(): Promise<void> {
  const state = useSourceStore.getState();
  if (state.status !== "gated" || pending === undefined) {
    return;
  }
  state.send("ungate");
  const { hash, info } = pending;
  const gate = await gateReason(info);
  useSourceStore.getState().patch({ gate });
  useSourceStore.getState().send("gate");
  if (gate.reason === "ready") {
    void readAllowance(hash, info);
  }
}

/** Start, from the gate's last line: the previous source goes (D-415), this one is made and runs. */
export async function startSource(): Promise<void> {
  const state = useSourceStore.getState();
  if (state.status !== "gated" || state.gate?.reason !== "ready" || pending === undefined || forSource() !== null) {
    return;
  }
  const { file, info, hash } = pending;
  pending = undefined;
  const sourceId = newSourceId();
  const now = Date.now();
  const record: SourceRecord = {
    sourceId,
    createdAt: now,
    lastOpenedAt: now,
    sourceInfo: info,
    sourceBytes: file.size as SourceRecord["sourceBytes"],
    sourceHashPrefix: hash,
    stage: "extracting_audio",
    pcm16Seconds: 0,
    levelP95: null,
    windowsDone: 0,
    windowsTotal: 0,
    // V6.4 (D-600, B5 Q3): a job started at the gate of a director build directs after `transcribed`.
    ...(FEATURES.director ? { direct: true as const } : {}),
  };
  // V6.4 (D-581): the old source's shorts go with it, as the gate said. A
  // failure leaves them to the next clip import's sweep, which keeps only the
  // current source's: it does not stop the new video.
  await removeReplacedShorts({ rows: FEATURES.director, release: releaseClipIfOpen }).catch(() => undefined);
  try {
    await sources.removeAll();
    await sources.put(record);
  } catch {
    useSourceStore.getState().send("ungate");
    useSourceStore.getState().patch({ failure: { code: "E_STORAGE_IO" } });
    useSourceStore.getState().send("fail");
    return;
  }
  if (FEATURES.shorts_control) {
    // V6.9 (D-923, D-937): the source's entry is made here, the one place, before its card can show: untouched, or
    // the waiting draft of the link this file came from. Every other source's entry goes. Without it the job waits.
    const link = fromLink;
    await import("../state/wish-store").then((wish) => wish.makeWish(sourceId, link)).catch(() => undefined);
  }
  useSourceStore.getState().send("ungate");
  useSourceStore.getState().patch({ sourceId, gate: null, replaces: null, allowance: null });
  useSourceStore.getState().send("accept");
  await runSourcePipeline(record, file);
}
