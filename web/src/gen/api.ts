// Generated from crates/offcut-api-types by `sh scripts/gen-types.sh`. Do not edit.
// To change anything here, change the Rust source and run the script again.

import type {
  AnonId,
  DropReason,
  DropShortReason,
  DurMs,
  EditPlan,
  ErrorCode,
  EventKind,
  ExportId,
  FailureStage,
  MusicAnswer,
  Orientation,
  PipelineStage,
  Plan,
  RejectReason,
  ShortStyle,
  ShortsPlan,
  StyleId,
  TimeMs,
  UnixSecs,
  UnsupportedReason,
  VideoCodec,
  WordIdx,
  WordRange,
} from "./domain";

export type MagicLinkRequest = { email: string, };

export type VerifyRequest = { token: string, };

export type SessionResponse = { access_token: string, access_expires_at: UnixSecs, entitlement_token: string, };

export type MeResponse = { email: string, plan: Plan, subscription: SubscriptionSummary | null, entitlement_token: string, };

/**
 * What a waitlist signup is waiting for.
 */
export type Wanted = "launch" | "safari" | "firefox" | "mobile" | "linux";

export type NotifyMeRequest = { email: string, wanted: Wanted, };

export type AccountExport = { user: ExportedUser, sessions: Array<ExportedSession>, subscription: SubscriptionSummary | null, usage_receipts: Array<ExportedReceipt>, };

export type ExportedUser = { email: string, created_at: UnixSecs, };

/**
 * Session metadata only: no token hashes (TS §22.7).
 */
export type ExportedSession = { created_at: UnixSecs, last_used_at: UnixSecs, expires_at: UnixSecs, };

export type ExportedReceipt = { export_id: ExportId, created_at: UnixSecs, plan_at_export: Plan, };

export type SubscriptionSummary = { status: SubscriptionStatus, interval: BillingInterval, current_period_end: UnixSecs, cancel_at_period_end: boolean, };

export type SubscriptionStatus = "active" | "past_due" | "canceled";

export type BillingInterval = "monthly" | "annual";

/**
 * What can be bought (PS §11). The founding offer is the E-5 presale.
 */
export type Offer = "creator_monthly" | "creator_annual" | "creator_annual_founding";

export type CheckoutRequest = { offer: Offer, };

export type UrlResponse = { url: string, };

export type UsageReceiptRequest = { export_id: ExportId, };

export type EntitlementResponse = { entitlement_token: string, };

/**
 * One word as the provider heard it, with its written form ("year,", "3000").
 * Times are milliseconds from the start of the audio sent.
 */
export type CloudWord = { text: string, start_ms: number, end_ms: number, };

/**
 * The answer of `POST /transcribe`. The server keeps none of it.
 */
export type TranscribeResponse = { words: Array<CloudWord>,
/**
 * The duration of the audio the provider heard, in milliseconds.
 */
duration_ms: number,
/**
 * The provider and model, such as "groq:whisper-large-v3-turbo". It
 * becomes the transcript's `model_version`.
 */
model: string, };

/**
 * The body of `GET /healthz`.
 */
export type HealthResponse = { ok: boolean, version: string,
/**
 * Whether `POST /transcribe` will try. Absent from a server older than
 * the cloud transcription release, which reads as `false`.
 */
cloud_transcribe: boolean,
/**
 * Link release (docs/link D-812, DC-44): whether sources of up to 90
 * minutes are taken (`LINK_SOURCE_ENABLED`). Left out of the body while
 * `false`, so the body is then the one of before, byte for byte.
 */
link_source?: boolean,
/**
 * V6.9 (D-911, DC-65): whether the month's limits are the meter's
 * (`AI_METER_ENABLED`). Left out of the body while `false`.
 */
ai_meter?: boolean, };

/**
 * One word of the transcript, with how it was said.
 */
export type PlanWord = { text: string, start: TimeMs, end: TimeMs,
/**
 * How much louder than the speaker's average, in standard deviations.
 */
energy_z: number,
/**
 * How much higher than the speaker's average, in standard deviations.
 */
pitch_z: number, };

/**
 * The body of `POST /plan`: one clip's transcript.
 */
export type PlanRequest = {
/**
 * The client's `CATALOG_VERSION`; another than the server's is refused (409).
 */
catalog: number, duration: DurMs, words: Array<PlanWord>,
/**
 * Each sentence's words, in order.
 */
sentences: Array<WordRange>,
/**
 * V6.3 (D-530, F-8): `true` asks for prompt v3, with cuts; `false`, the
 * default, is v2. Left out of the body while `false`, so a V6.2 client's
 * body is unchanged; `deny_unknown_fields` still refuses any other field.
 */
cuts?: boolean,
/**
 * V6.7 (D-748, DC-34): the music ask, sent only with `music` on and
 * catalog 4. Left out of the body while `None`, so every body of before
 * V6.7 is unchanged byte for byte; `deny_unknown_fields` still refuses
 * any other field (and an API without V6.7 refuses this one, D-751).
 */
music?: MusicAsk,
/**
 * V6.8 (D-868, DC-48): the B-roll ask, sent only with `layers` on and a
 * labelled clip, or `stock_broll` on. Left out while `None`, so every
 * body of before V6.8 is unchanged byte for byte.
 */
broll?: BrollAsk, };

/**
 * The answer of `POST /plan`: the model's plan as the server read it, not
 * yet validated (the client validates it, INV-21).
 */
export type PlanResponse = { plan: EditPlan,
/**
 * The plans left this month on a quota that blocks (Free); `None` on Creator.
 */
plans_remaining: number | null,
/**
 * V6.7 (D-750, DC-34): the model's music answer, only to a request that
 * carried `music`; left out when `None`, so the answer to any other
 * request is unchanged byte for byte.
 */
music?: MusicAnswer,
/**
 * V6.8 (D-870, DC-48): the B-roll rows the server kept, only to a
 * request that carried `broll` (an empty list when none was right); left
 * out when `None`, so the answer to any other request is unchanged.
 */
broll?: Array<BrollPick>, };

/**
 * V6.7 (D-748): what the client adds to a plan request with `music` on: the
 * library it holds and the one number the server cannot compute from the
 * words, the voice's loudness range (D-746). No frame, sound or file name.
 */
export type MusicAsk = {
/**
 * The client's `MUSIC_LIBRARY`; another than the server's is refused (409).
 */
library: number,
/**
 * The voice's loudness range in LU; left out when not measured (under 3 s).
 */
loudness_range_lu?: number, };

/**
 * V6.8 (D-868, D-871): the person's labelled clips, each under an alias made
 * for this one request, and whether a stock search may be suggested. No id,
 * file name, picture or sound: a label only (plan §15.4).
 */
export type BrollAsk = {
/**
 * At most 50 (`BROLL_CLIPS_MOST` on the server), else 400.
 */
clips: Array<BrollClip>, stock: boolean, };

/**
 * V6.8 (D-871): one labelled clip as the model reads it.
 */
export type BrollClip = {
/**
 * `a1`, `a2` …: made for this request; the page alone knows the clip.
 */
alias: string, kind: BrollClipKind,
/**
 * The person's label, at most 40 characters, else 400.
 */
label: string, };

/**
 * V6.8: what a labelled clip is.
 */
export type BrollClipKind = "video" | "picture";

/**
 * V6.8 (D-871, DC-48): one row of the model's B-roll answer, as the server
 * kept it: the words (half-open, as every range of words) and **either** a
 * clip's alias **or** a stock search.
 */
export type BrollPick = {
/**
 * `[start, end]`: `start` is the first word, `end` one past the last.
 */
words: [WordIdx, WordIdx], clip?: string, search?: string, };

export type HeroVariant = "outcome" | "privacy";

export type CheckResult = "pass" | "fail";

export type GpuVendor = "intel" | "amd" | "nvidia" | "apple" | "qualcomm" | "other" | "unknown";

export type MemoryBucket = "lt4" | "gb4" | "gb8plus" | "unknown";

export type Platform = "windows" | "macos" | "linux" | "chromeos" | "android" | "other" | "unknown";

export type DurationBucket = "lt30" | "lt60" | "lte90";

export type ClipSource = "user" | "sample";

export type DownloadOutcome = "ok" | "failed" | "hash_mismatch";

export type AsrBackend = "webgpu" | "wasm" | "cloud";

export type ReviewActionKind = "word_edit" | "event_toggle" | "style" | "crop_offset" | "caption_position" | "highlight_numbers" | "replace_all" | "undo" | "redo";

export type ExportedAs = "free" | "creator";

export type PostExportAnswer = "yes" | "small_edits" | "no";

export type PromptPlacement = "after_export" | "limit_reached";

export type PromptAction = "shown" | "clicked" | "dismissed";

export type SigninStep = "link_requested" | "completed";

export type CheckoutStep = "started" | "returned_success" | "returned_cancel";

export type CloudOutcome = "ok" | "unavailable" | "limited" | "timeout" | "offline" | "unsupported" | "failed";

export type PlanResultSource = "rules" | "model";

export type PlanOutcome = "ok" | "off" | "signed_out" | "offline" | "quota" | "unavailable" | "invalid" | "timeout" | "catalog";

export type LatencyBucket = "lt2" | "lt5" | "lt10" | "lt20" | "gte20";

export type EnhanceRow = "voice" | "motion";

export type LongDurationBucket = "lt5m" | "lt15m" | "lt30m" | "lte45m";

export type ResolutionBucket = "lt720" | "p720" | "p1080" | "p1440" | "p2160";

export type SourceTimingStage = "directing" | "copying_parts" | "preparing_shorts";

export type MsBucket = "lt5s" | "lt15s" | "lt30s" | "lt60s" | "lt120s" | "gte120s";

export type DirectorOutcome = "ok" | "off" | "signed_out" | "offline" | "quota" | "unavailable" | "invalid" | "timeout" | "too_large";

export type ShortActionKind = "opened" | "kept" | "deleted" | "part_deleted" | "exported";

export type PartsBucket = "one" | "two" | "three" | "four_plus";

export type LinkImportOutcome = "handed" | "cancelled" | "failed";

export type LinkImportCode = "bad_request" | "link_not_supported" | "playlist" | "not_found" | "probe_expired" | "private" | "age_restricted" | "members_only" | "unavailable" | "geo_blocked" | "drm" | "live" | "upcoming" | "too_long_pick_part" | "no_supported_format" | "captions_unavailable" | "stills_unavailable" | "not_supported" | "helper_busy" | "no_network" | "bot_check" | "rate_limited" | "extract_failed" | "needs_update" | "helper_outdated" | "tool_blocked" | "merge_failed" | "disk_full" | "cancelled" | "internal" | "permission" | "absent" | "protocol" | "storage";

export type LinkCaptionsVerdict = "used" | "none" | "not_english" | "line_timed" | "sparse" | "short_cover" | "no_punctuation" | "guard_dropped" | "unknown";

export type LinkSize = "p1080" | "p720";

export type LinkDurationBucket = "lt5m" | "lt15m" | "lt30m" | "lte45m" | "lte90m" | "gt90m";

/**
 * One variant per row of TS §22.6. A variant without props serializes as
 * `{"name":"preview_played"}`, with no `props` key.
 */
export type AnalyticsEvent = { "name": "landing_view", "props": { hero_variant: HeroVariant, } } | { "name": "capability_check", "props": { result: CheckResult, unsupported_reason?: UnsupportedReason | null, gpu_vendor: GpuVendor, memory_bucket: MemoryBucket, platform: Platform, } } | { "name": "clip_accepted", "props": { duration_bucket: DurationBucket, orientation: Orientation, source: ClipSource, } } | { "name": "clip_rejected", "props": { reject_reason: RejectReason, } } | { "name": "model_download", "props": { outcome: DownloadOutcome, duration_ms: number, resumed: boolean, } } | { "name": "stage_timing", "props": { stage: PipelineStage, duration_ms: number, asr_backend?: AsrBackend | null, } } | { "name": "pipeline_done", "props": { total_ms: number, n_number: number, n_list: number, n_from_to: number, n_keyword: number, } } | { "name": "preview_played" } | { "name": "review_action", "props": { action: ReviewActionKind, event_kind?: EventKind | null, enabled?: boolean | null, } } | { "name": "export_started", "props": { profile: ExportedAs, } } | { "name": "export_done", "props": { total_ms: number, profile: ExportedAs, word_edits: number, events_kept: number, events_disabled: number, style: StyleId, crop_adjusted: boolean, from_cache: boolean,
/**
 * V6.2 (v6.2implementation D-490): the plan's items the clip shows
 * and those switched off, sent with `ai_plan` on; absent from a
 * page without it, which sends `export_done` as V6.1 did.
 */
items_kept?: number | null, items_disabled?: number | null,
/**
 * V6.2 (D-490): the Enhance rows switched off, sent with `motion`
 * on; each at most once.
 */
enhance_off?: Array<EnhanceRow> | null,
/**
 * V6.4 (D-589, D-592): `true` for a short exported from the shorts
 * page; absent from any other export, which is sent as before.
 */
from_short?: boolean | null, } } | { "name": "export_failed", "props": { error_code: ErrorCode, stage: FailureStage, } } | { "name": "job_cancelled", "props": { stage: FailureStage, } } | { "name": "post_export_answer", "props": { answer: PostExportAnswer, } } | { "name": "upgrade_prompt", "props": { placement: PromptPlacement, action: PromptAction, } } | { "name": "signin_step", "props": { step: SigninStep, } } | { "name": "checkout_step", "props": { step: CheckoutStep, } } | { "name": "client_error", "props": { error_code: ErrorCode, stage: FailureStage, } } | { "name": "local_data_cleared" } | { "name": "asr_cloud", "props": { outcome: CloudOutcome, duration_ms: number, } } | { "name": "plan_result", "props": { source: PlanResultSource, outcome: PlanOutcome, latency_bucket?: LatencyBucket | null, items: number, dropped_by_reason: { [key in DropReason]?: number }, } } | { "name": "long_source_accepted", "props": { duration_bucket: LongDurationBucket, resolution_bucket: ResolutionBucket, codec: VideoCodec, } } | { "name": "source_stage_timing", "props": { stage: SourceTimingStage, ms_bucket: MsBucket, resumed: boolean, } } | { "name": "director_result", "props": { source: PlanResultSource, outcome: DirectorOutcome, shorts: number, dropped_by_reason: { [key in DropShortReason]?: number }, joined_shorts: number, } } | { "name": "short_action", "props": { action: ShortActionKind, style: ShortStyle, parts_bucket: PartsBucket, } } | { "name": "link_import", "props": { outcome: LinkImportOutcome, code?: LinkImportCode | null, captions: LinkCaptionsVerdict, height?: LinkSize | null, duration_bucket?: LinkDurationBucket | null, trimmed: boolean, } };

export type EventsBatch = { anon_id: AnonId, events: Array<AnalyticsEvent>, };

export type ApiError = { code: ApiErrorCode, retry_after_secs: number | null, };

/**
 * V1 produces `bad_request`, `not_found`, `unsupported_media_type`,
 * `payload_too_large`, `rate_limited` and `internal`. The other seven are
 * defined now so V6 adds handlers, not enum members (D-3).
 */
export type ApiErrorCode = "bad_request" | "unauthorized" | "forbidden" | "not_found" | "unsupported_media_type" | "payload_too_large" | "rate_limited" | "link_invalid" | "link_expired" | "session_expired" | "email_unavailable" | "billing_unavailable" | "transcribe_unavailable" | "plan_quota" | "plan_catalog" | "plan_unavailable" | "plan_invalid" | "shorts_quota" | "audio_quota" | "internal";

/**
 * The answer of `POST /shorts`: the model's shorts as the server read them,
 * not yet validated (the client runs `validate_shorts`, INV-25).
 */
export type ShortsResponse = { plan: ShortsPlan,
/**
 * Long videos left this month on a quota that blocks (Free); `None` on Creator.
 */
long_videos_remaining: number | null, };

/**
 * The body of `POST /shorts/allowance`: the client's SHA-256 of the source's
 * `sourceHashPrefix`, 64 lower-case hex characters, and the source's
 * duration. The server keys its grant by `SHA-256(user_id ‖ prefix_hash ‖
 * duration_ms)` (D-599), so the allowance needs the duration to find the
 * same key (P252, as read: D-580's struct had the hash alone), and never
 * stores the hash as it is.
 */
export type ShortsAllowanceRequest = { prefix_hash: string, duration: DurMs, };

/**
 * The answer of `POST /shorts/allowance` (D-580), asked before any work: no AI.
 */
export type ShortsAllowanceResponse = {
/**
 * Long videos left this month (Free); `None` on Creator.
 */
long_videos_remaining: number | null,
/**
 * This source already has its grant this month, so it costs none.
 */
this_source_granted: boolean, };

export type BrollSearchRequest = {
/**
 * Letters, digits, spaces, `-` and `'`; at most 40 characters.
 */
query: string, };

export type BrollSearchResponse = { results: Array<StockClip>, };

/**
 * One line of a month: what is used of it.
 */
export type AiLine = { used: number, limit: number, };

export type AiUsageResponse = {
/**
 * Requests for shorts.
 */
requests: AiLine,
/**
 * Stylings beyond the shorts the requests brought.
 */
styling: AiLine,
/**
 * Whether the money stop is on for this person (D-951).
 */
stopped: boolean, };

/**
 * One clip: the file the server chose for it, as Pixabay describes it.
 */
export type StockClip = { id: number, duration_ms: number, width: number, height: number,
/**
 * Approximate: the page counts what it receives.
 */
bytes: number,
/**
 * Shown only while the results are (D-864).
 */
thumb_url: string, video_url: string, };

export const ANALYTICS_EVENT_DOCS = [
  { name: "landing_view", description: "That the landing page was opened, and which of our headlines it showed." },
  { name: "capability_check", description: "Whether this browser can run Offcut and, if not, why, with the maker of the graphics chip, a rough memory size and the operating system family." },
  { name: "clip_accepted", description: "That a clip was accepted, with its rough length, its orientation and whether it was your own clip or the sample." },
  { name: "clip_rejected", description: "That a clip could not be used, and which rule it broke." },
  { name: "model_download", description: "Whether the speech model downloaded, how long that took and whether the download was resumed." },
  { name: "stage_timing", description: "How long each processing stage took." },
  { name: "pipeline_done", description: "How long processing took in total, and how many numbers, lists, comparisons and keywords were found." },
  { name: "preview_played", description: "That the preview was played." },
  { name: "review_action", description: "That you changed something while reviewing, and what kind of change it was, never the words themselves." },
  { name: "export_started", description: "That an export started, and whether it was a free or a Creator export." },
  { name: "export_done", description: "That an export finished, with how long it took, how many words you edited, how many visual moments you kept or turned off, the caption style, whether you moved the crop, which Enhance switches you turned off, and whether it was a short made from a long video." },
  { name: "export_failed", description: "That an export failed, with the error code and the stage it failed in." },
  { name: "job_cancelled", description: "That you cancelled a job, and at which stage." },
  { name: "post_export_answer", description: "Your answer to the one question we ask after an export." },
  { name: "upgrade_prompt", description: "That an upgrade prompt was shown, clicked or dismissed, and where it appeared." },
  { name: "signin_step", description: "That a sign-in link was requested or that sign-in was completed, never the email address." },
  { name: "checkout_step", description: "That checkout was started, completed or cancelled." },
  { name: "client_error", description: "That something went wrong, with the error code and the stage it happened in." },
  { name: "local_data_cleared", description: "That you cleared the data Offcut keeps in this browser." },
  { name: "asr_cloud", description: "Whether cloud transcription of a clip worked or why it fell back to this device, and how long it took, never the words." },
  { name: "plan_result", description: "Whether a clip used an AI-planned edit or the built-in rules and why, roughly how long the plan took, and how many visual moments it kept or left out by reason, never the words." },
  { name: "long_source_accepted", description: "That a long video was accepted, with its rough length, its rough size and its video format." },
  { name: "source_stage_timing", description: "Roughly how long each step of making shorts from a long video took, and whether it went on after a pause." },
  { name: "director_result", description: "Whether a long video's shorts were picked by AI or by the built-in rules and why, how many there were, how many join several parts and how many were left out by reason, never the words." },
  { name: "short_action", description: "That you opened, kept, deleted or exported a short, or removed one of its parts, with the kind of short it is and roughly how many parts it has." },
  { name: "link_import", description: "How a pasted link ended: finished, cancelled or failed, with a code, never the link or the video's name." },
] as const;

export const MAX_EVENTS_PER_BATCH = 50;
