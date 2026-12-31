// The browser database (TS §23.1). This file is the only place that names its
// stores. All eight exist from version 1, although V1 uses only `meta` (D-6).

import type { DBSchema } from "idb";

import type {
  Bytes,
  ChangeSummary,
  ClipId,
  ClipInfo,
  DetectedEvent,
  EditPlan,
  EditState,
  ExportId,
  Plan,
  Prosody,
  SourceInfo,
  Transcript,
  UserId,
} from "../gen/domain";

// V6.3 (D-547, P234): a short's facts in its clip record.
import type { Assembly, PartFile } from "../gen/domain";

// V6.4 (D-582, P256): a short of the list, in the `shorts` store.
import type { ShortId, ShortSpec } from "../gen/domain";
// V6.7 (P349, D-751): the plan record's music answer and the clip record's speech signals.
import type { MusicAnswer, SpeechSignals } from "../gen/domain";
// V6.8 (P395): what is known of a stored file.
import type { AssetRef } from "../gen/domain";
// V6.7 (P350): the source's bed.
import type { SoundBed } from "../gen/domain";
// V6.11 (P577): the clip record's new background.
import type { RoomRecord } from "./room-files";

export const DB_NAME = "offcut";
export const DB_VERSION = 1;

export const STORES = {
  clips: "clips",
  transcripts: "transcripts",
  events: "events",
  edits: "edits",
  renderCache: "renderCache",
  entitlement: "entitlement",
  receiptOutbox: "receiptOutbox",
  meta: "meta",
} as const;

/** V6.2 adds `aiPlan`, the settings switch "AI edit plan" (v6.2implementation D-466, P193). */
export const META_KEYS = {
  anonId: "anonId",
  persistRequested: "persistRequested",
  transcription: "transcription",
  aiPlan: "aiPlan",
  /** V6.2 (D-486, P208): the Enhance panel's last state, the start of the next clip. */
  enhanceDefault: "enhanceDefault",
  /** V6.6b (F-2, D-673, P313): the progress bar's last state, the start of the next clip. */
  lookDefault: "lookDefault",
  /** V6.7 (F-2, P349b): the music and sound-effect switches' last state, the start of the next clip. */
  soundDefault: "soundDefault",
  /** App (D-1257): "Remove filler words" as last left, the start of the next clip. */
  fillerDefault: "fillerDefault",
  /** V6.10 (D-1124, P544): each account's brand, `{ v: 1, kits }` (`brand-repo.ts`). */
  brandKit: "brandKit",
} as const;

/**
 * Every stored value is wrapped this way. A value whose `schemaVersion` is
 * newer than the code was written by a newer build: it is treated as absent
 * and deleted (TS §23.3).
 */
export type Versioned<T> = { schemaVersion: number; value: T };

// A time below is in milliseconds since the Unix epoch, as `Date.now()` gives it.

/** No file name and no path: the clip is known by its id only. */
export type ClipRecord = {
  clipId: ClipId;
  createdAt: number;
  lastOpenedAt: number;
  clipInfo: ClipInfo;
  sourceBytes: Bytes;
  /** SHA-256, in hex, over the first 4 MiB of the source plus its length. */
  sourceHashPrefix: string;
  /**
   * V6.3 (D-547, TS §44.7): a short's facts; absent for a dropped clip. For a
   * short `sourceHashPrefix` is its source's. No structure upgrade: records
   * stay at `schemaVersion` 1, and an older build ignores the field.
   */
  short?: ShortRecord;
  /**
   * V6.7 (P349, D-751): the speech signals measured with `music` on, whatever
   * the plan's outcome; absent for a clip made before V6.7 or without the
   * flag. No structure upgrade: an older build ignores the field.
   */
  speechSignals?: SpeechSignals;
  /**
   * V6.7 (P350, D-763): whether the source already has music under the voice,
   * read with `music` on; left out while unknown. A clip made before V6.7
   * reads as `quiet` (`soundBedOf`). No structure upgrade.
   */
  soundBed?: SoundBed;
  /**
   * V6.11 (P577, D-1178): what was made for the clip's new background and is whole. Read only through
   * `room-files.ts`, whose guard tries every member. No structure upgrade: an older build ignores the field.
   */
  room?: RoomRecord;
};

/**
 * V6.3 (D-547): what a short is made of. `sourceKey` is its source's identity
 * (V6.4's sources store; in V6.3 the source clip's id); `partFiles` the files
 * its media is read from.
 */
export type ShortRecord = {
  sourceKey: string;
  /** V6.3: the source clip, whose transcript is the master a restart reads (P234; V6.4's sources store replaces it). */
  // V6.4 (D-583, the founder's N2 Q3): absent on a short of a long source, whose master is the source's.
  sourceClip?: ClipId;
  sourceInfo: SourceInfo;
  assembly: Assembly;
  partFiles: PartFile[];
};

export type TranscriptRecord = { transcript: Transcript; prosody: Prosody };

export type EditsRecord = { editState: EditState };

export type RenderCacheRecord = {
  clipId: ClipId;
  exportId: ExportId;
  opfsPath: string;
  bytes: Bytes;
  createdAt: number;
  /** What was changed: a hit does not reach the worker, so the row keeps it (v5implementation D-226). */
  summary: ChangeSummary;
};

export type EntitlementRecord = { token: string; storedAt: number };

/** The plan it was exported under and whose it is: `effective()` and `flushOutbox` read them (v6implementation D-267). */
export type ReceiptOutboxRecord = { exportId: ExportId; enqueuedAt: number; attempts: number; plan: Plan; sub: UserId };

/** One entry per store: its key and its value. Keys are given on every write, not read from the value. */
export interface OffcutDb extends DBSchema {
  clips: { key: ClipId; value: Versioned<ClipRecord> };
  transcripts: { key: ClipId; value: Versioned<TranscriptRecord> };
  events: { key: ClipId; value: Versioned<DetectedEvent[]> };
  edits: { key: ClipId; value: Versioned<EditsRecord> };
  /** The key is the cache key, in hex. */
  renderCache: { key: string; value: Versioned<RenderCacheRecord> };
  /** The only key is "current". */
  entitlement: { key: "current"; value: Versioned<EntitlementRecord> };
  receiptOutbox: { key: ExportId; value: Versioned<ReceiptOutboxRecord> };
  /** The keys are those of `META_KEYS`. */
  meta: { key: string; value: Versioned<unknown> };
}

// --- V6.1: the long path (v6.1implementation §9.1, D-414) --------------------

/**
 * The database's structure version (what `openDB` is given), apart from
 * `DB_VERSION`, which is the records' `schemaVersion` and stays 1 so every
 * stored record reads as before. Version 2 adds the three source stores; only
 * `sources-repo.ts` opens it, so a build with `long_video` off never upgrades
 * anyone's database (D-414, §12.4).
 */
export const DB_STRUCTURE_VERSION = 2;

/** The stores of structure version 2. Kept apart from `STORES`, which upgrade 1 creates. */
export const SOURCE_STORES = {
  sources: "sources",
  sourceTranscripts: "sourceTranscripts",
  masterTranscripts: "masterTranscripts",
} as const;

/** A long source's id (a UUID); `workers/protocol.ts` declares the same brand. */
export type SourceId = string & { readonly __unit: "SourceId" };

/** Where a source's work stands; `transcribed` is V6.1's end (D-417). */
// V6.4 (D-582, DECLARED CHANGE, additive): the Director's three, each written when its stage ends.
export type SourceStage = "extracting_audio" | "transcribing" | "transcribed" | "directed" | "parts_copied" | "shorts_ready";

/** No file name and no path: the source is known by its id, its size and its hash prefix. */
export type SourceRecord = {
  sourceId: SourceId;
  createdAt: number;
  lastOpenedAt: number;
  sourceInfo: SourceInfo;
  sourceBytes: Bytes;
  /** SHA-256, in hex, over the first 4 MiB of the file plus its length (D-81, D-419). */
  sourceHashPrefix: string;
  stage: SourceStage;
  /** Whole seconds of `pcm16.f32` written and flushed (D-403). */
  pcm16Seconds: number;
  /** The source-wide 95th-percentile level in dBFS, once the sound is written (D-404). */
  levelP95: number | null;
  windowsDone: number;
  windowsTotal: number;
  /**
   * V6.4 (D-600; the founder's B5 Q3): the job was started at the gate with `director` on, or by
   * "Make shorts from it": after `transcribed` it directs, also after a reload. Absent on a V6.1-era
   * source, which waits for the button. Optional, so records stay at `schemaVersion` 1.
   */
  direct?: true;
  /**
   * V6.7 (P354a, CP 1 Q9, D-763): the source's bed, read once with `music`
   * on (`source-bed.ts`) and given to every short made from it; left out
   * while unknown. Optional, so records stay at `schemaVersion` 1.
   */
  soundBed?: SoundBed;
};

/** One cloud window's words, relative to the window, not yet merged (D-406). */
export type SourceWindowRecord = { words: RawWordRecord[]; lengthMs: number; modelVersion: string };

/** A word as the recognizer gave it (`load-core.ts`' `RawWord`). */
export type RawWordRecord = { text: string; startMs: number; endMs: number; confidence: number };

export type MasterTranscriptRecord = { transcript: Transcript };

/** The three stores of structure version 2, with their keys. */
export interface OffcutSourcesDb extends OffcutDb {
  sources: { key: SourceId; value: Versioned<SourceRecord> };
  /** The key is `[sourceId, windowIndex]`. */
  sourceTranscripts: { key: [SourceId, number]; value: Versioned<SourceWindowRecord> };
  masterTranscripts: { key: SourceId; value: Versioned<MasterTranscriptRecord> };
}

// --- V6.2: the AI plan (v6.2implementation §8, D-469) -------------------------

/**
 * Structure version 3 adds the `plans` store. Only `plans-repo.ts` opens it,
 * so a build with `ai_plan` off never upgrades anyone's database (D-469). The
 * long path still opens version 2 (`DB_STRUCTURE_VERSION`), and the clip path 1.
 */
export const PLANS_STRUCTURE_VERSION = 3;

/** The store of structure version 3. Kept apart from `STORES` and `SOURCE_STORES`. */
export const PLAN_STORES = { plans: "plans" } as const;

/**
 * A clip's plan as it was chosen when its request was made (D-469): the model's
 * plan, or the rules plan the clip fell back to. Restore reads it and never
 * requests again.
 */
export type PlanRecord = {
  plan: EditPlan;
  /** Whose plan it is: `"model"` when the AI plan was used, `"rules"` when the clip fell back. */
  source: "model" | "rules";
  /** When the request was made, in milliseconds since the Unix epoch. */
  requestedAt: number;
  /** The `CATALOG_VERSION` the request was made with. */
  catalog: number;
  /** V6.7 (P349, D-751): the AI's music answer, when the request carried `music` and it gave one. An older build ignores it. */
  music?: MusicAnswer;
};

/** Structure version 3: every store of version 2, and `plans`, keyed by the clip. */
export interface OffcutPlansDb extends OffcutSourcesDb {
  plans: { key: ClipId; value: Versioned<PlanRecord> };
}

// --- V6.4: the Director's shorts (v6.4implementation §11.2, D-582) -------------

/**
 * Structure version 4 adds the `shorts` store. Only `shorts-repo.ts` opens it,
 * and only where shorts exist or `director` is on, so a build with the flag off
 * never upgrades anyone's database (D-582). The clip path still opens version
 * 1, the long path 2 and the plan path 3.
 */
export const SHORTS_STRUCTURE_VERSION = 4;

/** The store of structure version 4. Kept apart from the stores of 1, 2 and 3. */
export const SHORT_STORES = { shorts: "shorts" } as const;

/** Where a short of the list stands (§11.1): chosen, its parts copied, being prepared, ready, or failed. */
export type ShortRowState = "queued" | "copied" | "preparing" | "ready" | "failed";

/**
 * One short of a source's list (§6), under `[sourceId, shortId]`. `clipId` is
 * the clip it opens as; `kept` and `deleted` are the person's marks on its card.
 */
export type ShortRow = {
  sourceId: SourceId;
  shortId: ShortId;
  spec: ShortSpec;
  clipId: ClipId;
  state: ShortRowState;
  kept: boolean;
  deleted: boolean;
  /** The poster's OPFS path, once the short is prepared. */
  posterPath?: string;
  /** Why the short failed: an `E_*` code. */
  failure?: string;
  /**
   * V6.5 (v6.5implementation D-641, D-644): the short's path came after its
   * poster was drawn, so the poster is not framed by it. An optional member
   * of the row: no structure version.
   */
  posterStale?: boolean;
  /**
   * V6.10 (v6.10implementation D-1128): the brand the poster was drawn with,
   * as `posterKey` gives it (its colours and font, never the logo). Absent
   * reads as "", none. An optional member: no structure version.
   */
  posterBrand?: string;
  /**
   * V6.9 (v6.9implementation D-934): the later batch that made the row ("Ask
   * for more", the rules' batch, a pick), by an id made on this device. A row
   * of the first list has none. An optional member: no structure version.
   */
  ask?: string;
  /** V6.9 (D-932, D-934): picked by hand in the transcript. An optional member: no structure version. */
  picked?: boolean;
};

/** Structure version 4: every store of version 3, and `shorts`, keyed by the source and the short. */
export interface OffcutShortsDb extends OffcutPlansDb {
  shorts: { key: [SourceId, ShortId]; value: Versioned<ShortRow> };
}

// --- V6.7: your own music (v6.7implementation D-761, D-762) -------------------

/**
 * Structure version 5 adds the `musicTracks` store. Only `music-tracks-repo.ts`
 * opens it, and only on a build with `music`, when a person imports their own
 * music file or a clip plays one, so a build without the flag never upgrades
 * anyone's database (D-762). The clip path still opens version 1, the long
 * path 2, the plan path 3 and the shorts 4.
 */
export const MUSIC_STRUCTURE_VERSION = 5;

/** The store of structure version 5. Kept apart from the stores of 1 to 4. */
export const MUSIC_STORES = { musicTracks: "musicTracks" } as const;

/**
 * One own music file, under its id: the first 16 hex digits of the SHA-256
 * of its kept PCM (`music/<id>/pcm48s.f32`). **Never its file name** (PS §17).
 */
export type MusicTrackRow = {
  id: string;
  /** The decoded file's length, the list's "Your track 1 (2:31)". */
  durationMs: number;
  /** Its body loudness, on two channels after the music EQ, over the kept PCM (`TRACK_BODY`, D-761). */
  bodyLufs: number;
  /** When it was imported (ms since the epoch), the list's order. */
  addedAt: number;
};

/** Structure version 5: every store of version 4, and `musicTracks`, keyed by the track's id. */
export interface OffcutMusicDb extends OffcutShortsDb {
  musicTracks: { key: string; value: Versioned<MusicTrackRow> };
}

// --- V6.8: the person's own clips and pictures (v6.8implementation D-859, DC-50) ---

/**
 * Structure version 6 adds the `assets` store. Only `assets-repo.ts` opens it,
 * and only on a build with `layers`, so a build without the flag never
 * upgrades anyone's database (DC-50). The clip path still opens version 1, the
 * long path 2, the plan path 3, the shorts 4 and your own music 5.
 */
export const ASSETS_STRUCTURE_VERSION = 6;

/** The store of structure version 6. Kept apart from the stores of 1 to 5. */
export const ASSET_STORES = { assets: "assets" } as const;

/**
 * One item of the box, under its id, 16 hex digits: what an `AssetRef` says of
 * its file, without a start. The file is `assets/<id>/source`. **Never its
 * file name** (PS §17, D-859).
 */
export type AssetRow = Omit<AssetRef, "start"> & {
  /** The length of the stored file, for the box's limit. */
  bytes: number;
  /** What the person calls it (D-860); empty until they say. */
  label: string;
  /** Its first picture, a small JPEG (D-858). */
  thumb: Blob;
  /** When it was taken in (ms since the epoch), the box's order. */
  addedAt: number;
  /** Where a stock clip is from (D-864, D-865); absent on the person's own. */
  origin?: "pixabay";
};

/** Structure version 6: every store of version 5, and `assets`, keyed by the item's id. */
export interface OffcutAssetsDb extends OffcutMusicDb {
  assets: { key: string; value: Versioned<AssetRow> };
}
