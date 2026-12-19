//! The analytics allowlist: the only events the client may send and the only
//! properties each may carry. Every property is an enum, a `bool` or a `u32`;
//! no event can carry free text. The integer caps are enforced by the server.

use std::collections::BTreeMap;

use offcut_types::{
    AnonId, DropReason, ErrorCode, EventKind, FailureStage, Orientation, PipelineStage,
    RejectReason, StyleId, UnsupportedReason,
};
// V6.4 (D-592): `director_result` counts drops by the Director's reasons, and
// `long_source_accepted` names the video's codec; `short_action` the short's
// style (TS §50.2: creator memory counts by `ShortStyle`).
use offcut_types::{DropShortReason, ShortStyle, VideoCodec};
use serde::{Deserialize, Serialize};
use ts_rs::TS;

pub const MAX_EVENTS_PER_BATCH: usize = 50; // TS §22.1
pub const MAX_DURATION_MS: u32 = 3_600_000; // TS §22.6
pub const MAX_COUNT: u32 = 10_000; // TS §22.6
/// V6.2 (v6.2implementation D-490): a count of `plan_result`'s `dropped_by_reason`.
pub const MAX_DROPPED: u32 = 99;

/// Declares the prop enums: each is a closed set of values, serialized as
/// `snake_case` strings. One line per enum, as in the table of v1implementation §7.2.
macro_rules! prop_enums {
    ($($name:ident: $($value:ident),+;)+) => {$(
        #[derive(Clone, Copy, Debug, PartialEq, Eq, Hash, Serialize, Deserialize, TS)]
        #[serde(rename_all = "snake_case")]
        pub enum $name {
            $($value),+
        }
    )+};
}

// One line per enum: `lib.rs`'s tests read this table line by line, so no
// comment goes inside it. `ReviewActionKind` is REOPENED in V4
// (v4implementation §13): its last five members are V4's review controls.
prop_enums! {
    HeroVariant: Outcome, Privacy;
    CheckResult: Pass, Fail;
    GpuVendor: Intel, Amd, Nvidia, Apple, Qualcomm, Other, Unknown;
    MemoryBucket: Lt4, Gb4, Gb8plus, Unknown;
    Platform: Windows, Macos, Linux, Chromeos, Android, Other, Unknown;
    DurationBucket: Lt30, Lt60, Lte90;
    ClipSource: User, Sample;
    DownloadOutcome: Ok, Failed, HashMismatch;
    AsrBackend: Webgpu, Wasm, Cloud;
    ReviewActionKind: WordEdit, EventToggle, Style, CropOffset, CaptionPosition, HighlightNumbers, ReplaceAll, Undo, Redo;
    ExportedAs: Free, Creator;
    PostExportAnswer: Yes, SmallEdits, No;
    PromptPlacement: AfterExport, LimitReached;
    PromptAction: Shown, Clicked, Dismissed;
    SigninStep: LinkRequested, Completed;
    CheckoutStep: Started, ReturnedSuccess, ReturnedCancel;
    CloudOutcome: Ok, Unavailable, Limited, Timeout, Offline, Unsupported, Failed;
    PlanResultSource: Rules, Model;
    PlanOutcome: Ok, Off, SignedOut, Offline, Quota, Unavailable, Invalid, Timeout, Catalog;
    LatencyBucket: Lt2, Lt5, Lt10, Lt20, Gte20;
    EnhanceRow: Voice, Motion;
    LongDurationBucket: Lt5m, Lt15m, Lt30m, Lte45m;
    ResolutionBucket: Lt720, P720, P1080, P1440, P2160;
    SourceTimingStage: Directing, CopyingParts, PreparingShorts;
    MsBucket: Lt5s, Lt15s, Lt30s, Lt60s, Lt120s, Gte120s;
    DirectorOutcome: Ok, Off, SignedOut, Offline, Quota, Unavailable, Invalid, Timeout, TooLarge;
    ShortActionKind: Opened, Kept, Deleted, PartDeleted, Exported;
    PartsBucket: One, Two, Three, FourPlus;
    LinkImportOutcome: Handed, Cancelled, Failed;
    LinkImportCode: BadRequest, LinkNotSupported, Playlist, NotFound, ProbeExpired, Private, AgeRestricted, MembersOnly, Unavailable, GeoBlocked, Drm, Live, Upcoming, TooLongPickPart, NoSupportedFormat, CaptionsUnavailable, StillsUnavailable, NotSupported, HelperBusy, NoNetwork, BotCheck, RateLimited, ExtractFailed, NeedsUpdate, HelperOutdated, ToolBlocked, MergeFailed, DiskFull, Cancelled, Internal, Permission, Absent, Protocol, Storage;
    LinkCaptionsVerdict: Used, None, NotEnglish, LineTimed, Sparse, ShortCover, NoPunctuation, GuardDropped, Unknown;
    LinkSize: P1080, P720;
    LinkDurationBucket: Lt5m, Lt15m, Lt30m, Lte45m, Lte90m, Gt90m;
}

/// One variant per row of TS §22.6. A variant without props serializes as
/// `{"name":"preview_played"}`, with no `props` key.
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize, TS)]
#[serde(tag = "name", content = "props", rename_all = "snake_case")]
#[serde(deny_unknown_fields)]
pub enum AnalyticsEvent {
    LandingView {
        hero_variant: HeroVariant,
    },
    CapabilityCheck {
        result: CheckResult,
        #[serde(default, skip_serializing_if = "Option::is_none")]
        unsupported_reason: Option<UnsupportedReason>,
        gpu_vendor: GpuVendor,
        memory_bucket: MemoryBucket,
        platform: Platform,
    },
    ClipAccepted {
        duration_bucket: DurationBucket,
        orientation: Orientation,
        source: ClipSource,
    },
    ClipRejected {
        reject_reason: RejectReason,
    },
    ModelDownload {
        outcome: DownloadOutcome,
        duration_ms: u32,
        resumed: bool,
    },
    StageTiming {
        stage: PipelineStage,
        duration_ms: u32,
        #[serde(default, skip_serializing_if = "Option::is_none")]
        asr_backend: Option<AsrBackend>,
    },
    PipelineDone {
        total_ms: u32,
        n_number: u32,
        n_list: u32,
        n_from_to: u32,
        n_keyword: u32,
    },
    PreviewPlayed,
    ReviewAction {
        action: ReviewActionKind,
        #[serde(default, skip_serializing_if = "Option::is_none")]
        event_kind: Option<EventKind>,
        #[serde(default, skip_serializing_if = "Option::is_none")]
        enabled: Option<bool>,
    },
    ExportStarted {
        profile: ExportedAs,
    },
    ExportDone {
        total_ms: u32,
        profile: ExportedAs,
        word_edits: u32,
        events_kept: u32,
        events_disabled: u32,
        style: StyleId,
        crop_adjusted: bool,
        from_cache: bool,
        /// V6.2 (v6.2implementation D-490): the plan's items the clip shows
        /// and those switched off, sent with `ai_plan` on; absent from a
        /// page without it, which sends `export_done` as V6.1 did.
        #[serde(default, skip_serializing_if = "Option::is_none")]
        items_kept: Option<u32>,
        #[serde(default, skip_serializing_if = "Option::is_none")]
        items_disabled: Option<u32>,
        /// V6.2 (D-490): the Enhance rows switched off, sent with `motion`
        /// on; each at most once.
        #[serde(default, skip_serializing_if = "Option::is_none")]
        enhance_off: Option<Vec<EnhanceRow>>,
        /// V6.4 (D-589, D-592): `true` for a short exported from the shorts
        /// page; absent from any other export, which is sent as before.
        #[serde(default, skip_serializing_if = "Option::is_none")]
        from_short: Option<bool>,
    },
    ExportFailed {
        error_code: ErrorCode,
        stage: FailureStage,
    },
    JobCancelled {
        stage: FailureStage,
    },
    PostExportAnswer {
        answer: PostExportAnswer,
    },
    UpgradePrompt {
        placement: PromptPlacement,
        action: PromptAction,
    },
    SigninStep {
        step: SigninStep,
    },
    CheckoutStep {
        step: CheckoutStep,
    },
    ClientError {
        error_code: ErrorCode,
        stage: FailureStage,
    },
    LocalDataCleared,
    /// The cloud transcription release (cloudimplementation D-377): how one
    /// attempt at cloud transcription ended, and how long it took.
    AsrCloud {
        outcome: CloudOutcome,
        duration_ms: u32,
    },
    /// V6.2 (v6.2implementation D-490): which plan a clip's run used and why.
    /// `latency_bucket` only when a request was sent; `items` the items of the
    /// plan used; `dropped_by_reason` what the validation left out of a
    /// model's plan, each count at most `MAX_DROPPED` (enums and counts only, INV-18).
    PlanResult {
        source: PlanResultSource,
        outcome: PlanOutcome,
        #[serde(default, skip_serializing_if = "Option::is_none")]
        latency_bucket: Option<LatencyBucket>,
        items: u32,
        dropped_by_reason: BTreeMap<DropReason, u32>,
    },
    /// V6.4 (D-592, TS §45.9): a long video routed to the long page, at the
    /// drop (B7 Q8): its rough length, its rough size (the short side) and codec.
    LongSourceAccepted {
        duration_bucket: LongDurationBucket,
        resolution_bucket: ResolutionBucket,
        codec: VideoCodec,
    },
    /// V6.4 (D-592, D-598): how long one of the Director's stages took; the
    /// queue sends `preparing_shorts` once per short. `resumed` when the stage
    /// went on after a reload or a pause (TS §53.5).
    SourceStageTiming {
        stage: SourceTimingStage,
        ms_bucket: MsBucket,
        resumed: bool,
    },
    /// V6.4 (D-592, D-595, D-597): whose list a source got and why, its shorts,
    /// those of several parts, and what the check left out by reason, each
    /// count at most `MAX_DROPPED`.
    DirectorResult {
        source: PlanResultSource,
        outcome: DirectorOutcome,
        shorts: u32,
        dropped_by_reason: BTreeMap<DropShortReason, u32>,
        joined_shorts: u32,
    },
    /// V6.4 (D-592, TS §45.9): what was done to a short, its style and its parts.
    ShortAction {
        action: ShortActionKind,
        style: ShortStyle,
        parts_bucket: PartsBucket,
    },
    /// Link release (docs/link section 6.4, DC-45): how one pasted link ended, once
    /// per link. `code` only when it failed; `height` and `duration_bucket`
    /// once they were known. Codes and buckets only: never the link, the
    /// video's ID, its title or its channel (D-800).
    LinkImport {
        outcome: LinkImportOutcome,
        #[serde(default, skip_serializing_if = "Option::is_none")]
        code: Option<LinkImportCode>,
        captions: LinkCaptionsVerdict,
        #[serde(default, skip_serializing_if = "Option::is_none")]
        height: Option<LinkSize>,
        #[serde(default, skip_serializing_if = "Option::is_none")]
        duration_bucket: Option<LinkDurationBucket>,
        trimmed: bool,
    },
}

impl AnalyticsEvent {
    /// The event's name on the wire and in the `analytics_events` table.
    pub fn name(&self) -> &'static str {
        match self {
            Self::LandingView { .. } => "landing_view",
            Self::CapabilityCheck { .. } => "capability_check",
            Self::ClipAccepted { .. } => "clip_accepted",
            Self::ClipRejected { .. } => "clip_rejected",
            Self::ModelDownload { .. } => "model_download",
            Self::StageTiming { .. } => "stage_timing",
            Self::PipelineDone { .. } => "pipeline_done",
            Self::PreviewPlayed => "preview_played",
            Self::ReviewAction { .. } => "review_action",
            Self::ExportStarted { .. } => "export_started",
            Self::ExportDone { .. } => "export_done",
            Self::ExportFailed { .. } => "export_failed",
            Self::JobCancelled { .. } => "job_cancelled",
            Self::PostExportAnswer { .. } => "post_export_answer",
            Self::UpgradePrompt { .. } => "upgrade_prompt",
            Self::SigninStep { .. } => "signin_step",
            Self::CheckoutStep { .. } => "checkout_step",
            Self::ClientError { .. } => "client_error",
            Self::LocalDataCleared => "local_data_cleared",
            Self::AsrCloud { .. } => "asr_cloud",
            Self::PlanResult { .. } => "plan_result",
            Self::LongSourceAccepted { .. } => "long_source_accepted",
            Self::SourceStageTiming { .. } => "source_stage_timing",
            Self::DirectorResult { .. } => "director_result",
            Self::ShortAction { .. } => "short_action",
            Self::LinkImport { .. } => "link_import",
        }
    }
}

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize, TS)]
#[serde(deny_unknown_fields)]
pub struct EventsBatch {
    pub anon_id: AnonId,
    pub events: Vec<AnalyticsEvent>,
}

/// One row of the "what leaves your device" table on the settings page.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct EventDoc {
    pub name: &'static str,
    pub description: &'static str,
}

const fn doc(name: &'static str, description: &'static str) -> EventDoc {
    EventDoc { name, description }
}

/// One entry per event, in the order of the enum. Each description is one
/// plain-language sentence, shown to the user as written.
#[rustfmt::skip]
pub const ANALYTICS_EVENT_DOCS: &[EventDoc] = &[
    doc("landing_view", "That the landing page was opened, and which of our headlines it showed."),
    doc("capability_check", "Whether this browser can run Offcut and, if not, why, with the maker of the graphics chip, a rough memory size and the operating system family."),
    doc("clip_accepted", "That a clip was accepted, with its rough length, its orientation and whether it was your own clip or the sample."),
    doc("clip_rejected", "That a clip could not be used, and which rule it broke."),
    doc("model_download", "Whether the speech model downloaded, how long that took and whether the download was resumed."),
    doc("stage_timing", "How long each processing stage took."),
    doc("pipeline_done", "How long processing took in total, and how many numbers, lists, comparisons and keywords were found."),
    doc("preview_played", "That the preview was played."),
    doc("review_action", "That you changed something while reviewing, and what kind of change it was, never the words themselves."),
    doc("export_started", "That an export started, and whether it was a free or a Creator export."),
    doc("export_done", "That an export finished, with how long it took, how many words you edited, how many visual moments you kept or turned off, the caption style, whether you moved the crop, which Enhance switches you turned off, and whether it was a short made from a long video."),
    doc("export_failed", "That an export failed, with the error code and the stage it failed in."),
    doc("job_cancelled", "That you cancelled a job, and at which stage."),
    doc("post_export_answer", "Your answer to the one question we ask after an export."),
    doc("upgrade_prompt", "That an upgrade prompt was shown, clicked or dismissed, and where it appeared."),
    doc("signin_step", "That a sign-in link was requested or that sign-in was completed, never the email address."),
    doc("checkout_step", "That checkout was started, completed or cancelled."),
    doc("client_error", "That something went wrong, with the error code and the stage it happened in."),
    doc("local_data_cleared", "That you cleared the data Offcut keeps in this browser."),
    doc("asr_cloud", "Whether cloud transcription of a clip worked or why it fell back to this device, and how long it took, never the words."),
    doc("plan_result", "Whether a clip used an AI-planned edit or the built-in rules and why, roughly how long the plan took, and how many visual moments it kept or left out by reason, never the words."),
    doc("long_source_accepted", "That a long video was accepted, with its rough length, its rough size and its video format."),
    doc("source_stage_timing", "Roughly how long each step of making shorts from a long video took, and whether it went on after a pause."),
    doc("director_result", "Whether a long video's shorts were picked by AI or by the built-in rules and why, how many there were, how many join several parts and how many were left out by reason, never the words."),
    doc("short_action", "That you opened, kept, deleted or exported a short, or removed one of its parts, with the kind of short it is and roughly how many parts it has."),
    doc("link_import", "How a pasted link ended: finished, cancelled or failed, with a code, never the link or the video's name."),
];

#[cfg(test)]
mod tests {
    use super::*;

    /// One sample per variant, in enum order, exactly as the client sends it.
    const SAMPLES: [&str; 26] = [
        r#"{"name":"landing_view","props":{"hero_variant":"outcome"}}"#,
        r#"{"name":"capability_check","props":{"result":"fail","unsupported_reason":"UNSUPPORTED_WEBGPU","gpu_vendor":"intel","memory_bucket":"gb8plus","platform":"windows"}}"#,
        r#"{"name":"clip_accepted","props":{"duration_bucket":"lt60","orientation":"portrait","source":"user"}}"#,
        r#"{"name":"clip_rejected","props":{"reject_reason":"REJECT_HEVC"}}"#,
        r#"{"name":"model_download","props":{"outcome":"hash_mismatch","duration_ms":41000,"resumed":true}}"#,
        r#"{"name":"stage_timing","props":{"stage":"asr","duration_ms":18000,"asr_backend":"webgpu"}}"#,
        r#"{"name":"pipeline_done","props":{"total_ms":52000,"n_number":2,"n_list":1,"n_from_to":1,"n_keyword":3}}"#,
        r#"{"name":"preview_played"}"#,
        r#"{"name":"review_action","props":{"action":"event_toggle","event_kind":"from_to","enabled":false}}"#,
        r#"{"name":"export_started","props":{"profile":"free"}}"#,
        r#"{"name":"export_done","props":{"total_ms":88000,"profile":"creator","word_edits":2,"events_kept":4,"events_disabled":1,"style":"bold","crop_adjusted":true,"from_cache":false}}"#,
        r#"{"name":"export_failed","props":{"error_code":"E_ENCODE_VIDEO","stage":"render_encode"}}"#,
        r#"{"name":"job_cancelled","props":{"stage":"model"}}"#,
        r#"{"name":"post_export_answer","props":{"answer":"small_edits"}}"#,
        r#"{"name":"upgrade_prompt","props":{"placement":"limit_reached","action":"clicked"}}"#,
        r#"{"name":"signin_step","props":{"step":"link_requested"}}"#,
        r#"{"name":"checkout_step","props":{"step":"returned_success"}}"#,
        r#"{"name":"client_error","props":{"error_code":"E_WORKER_CRASH","stage":"import"}}"#,
        r#"{"name":"local_data_cleared"}"#,
        r#"{"name":"asr_cloud","props":{"outcome":"limited","duration_ms":1200}}"#,
        // V6.2 (D-490, D-440 (5)).
        r#"{"name":"plan_result","props":{"source":"model","outcome":"ok","latency_bucket":"lt5","items":7,"dropped_by_reason":{"too_close":1,"density":2}}}"#,
        // V6.4 (D-592, F-13 as the plan's §2.8 lists it: 21 -> 25 samples).
        r#"{"name":"long_source_accepted","props":{"duration_bucket":"lt30m","resolution_bucket":"p1080","codec":"h264"}}"#,
        r#"{"name":"source_stage_timing","props":{"stage":"preparing_shorts","ms_bucket":"lt30s","resumed":false}}"#,
        r#"{"name":"director_result","props":{"source":"model","outcome":"ok","shorts":6,"dropped_by_reason":{"too_short":1,"duplicate":2},"joined_shorts":2}}"#,
        r#"{"name":"short_action","props":{"action":"part_deleted","style":"story","parts_bucket":"three"}}"#,
        // The Link release (DC-45).
        r#"{"name":"link_import","props":{"outcome":"handed","captions":"line_timed","height":"p720","duration_bucket":"lte90m","trimmed":false}}"#,
    ];

    fn parse(json: &str) -> serde_json::Result<AnalyticsEvent> {
        serde_json::from_str(json)
    }

    #[test]
    fn each_variant_round_trips_in_the_name_props_shape() {
        for (sample, doc) in SAMPLES.iter().zip(ANALYTICS_EVENT_DOCS) {
            let event = parse(sample).unwrap();
            assert_eq!(event.name(), doc.name);
            let written = serde_json::to_string(&event).unwrap();
            assert_eq!(written, *sample);
            assert_eq!(parse(&written).unwrap(), event);

            let value: serde_json::Value = serde_json::from_str(sample).unwrap();
            let keys: Vec<&str> = value
                .as_object()
                .unwrap()
                .keys()
                .map(|k| k.as_str())
                .collect();
            assert!(keys == ["name", "props"] || keys == ["name"], "{sample}");
            assert_eq!(value["name"], doc.name);
        }
    }

    #[test]
    fn names_match_the_docs_in_order_without_duplicates() {
        assert_eq!(ANALYTICS_EVENT_DOCS.len(), SAMPLES.len());
        let union = AnalyticsEvent::inline(&ts_rs::Config::default());
        assert_eq!(
            union.matches(r#""name": "#).count(),
            ANALYTICS_EVENT_DOCS.len(),
            "{union}"
        );

        let mut seen = std::collections::BTreeSet::new();
        let mut last = 0;
        for doc in ANALYTICS_EVENT_DOCS {
            assert!(seen.insert(doc.name), "{} appears twice", doc.name);
            let at = union.find(&format!(r#""name": "{}""#, doc.name)).unwrap();
            assert!(at >= last, "{} is out of enum order", doc.name);
            last = at;

            let text = doc.description;
            let one_sentence = text.ends_with('.') && text.matches('.').count() == 1;
            assert!(one_sentence && !text.contains('\n'), "{text}");
        }
    }

    #[test]
    fn optional_props_may_be_left_out() {
        for json in [
            r#"{"name":"capability_check","props":{"result":"pass","gpu_vendor":"unknown","memory_bucket":"lt4","platform":"other"}}"#,
            r#"{"name":"stage_timing","props":{"stage":"mux","duration_ms":900}}"#,
            r#"{"name":"review_action","props":{"action":"style"}}"#,
        ] {
            assert_eq!(serde_json::to_string(&parse(json).unwrap()).unwrap(), json);
        }
    }

    #[test]
    fn anything_off_the_allowlist_is_rejected() {
        for json in [
            // An unknown prop, an unknown event name, an unknown key beside name and props.
            r#"{"name":"landing_view","props":{"hero_variant":"outcome","extra":1}}"#,
            r#"{"name":"page_scrolled","props":{}}"#,
            r#"{"name":"landing_view","props":{"hero_variant":"outcome"},"ts":1700000000}"#,
            // Free text or a number where an enum is expected.
            r#"{"name":"landing_view","props":{"hero_variant":"my clip about taxes"}}"#,
            r#"{"name":"landing_view","props":{"hero_variant":7}}"#,
            r#"{"name":"clip_rejected","props":{"reject_reason":"hevc"}}"#,
            // Text where a number or a boolean is expected; a number that is not a u32.
            r#"{"name":"model_download","props":{"outcome":"ok","duration_ms":"fast","resumed":true}}"#,
            r#"{"name":"model_download","props":{"outcome":"ok","duration_ms":1,"resumed":"yes"}}"#,
            r#"{"name":"model_download","props":{"outcome":"ok","duration_ms":-1,"resumed":true}}"#,
            r#"{"name":"model_download","props":{"outcome":"ok","duration_ms":4294967296,"resumed":true}}"#,
            // A missing prop, missing props, a missing name.
            r#"{"name":"landing_view","props":{}}"#,
            r#"{"name":"landing_view"}"#,
            r#"{"props":{"hero_variant":"outcome"}}"#,
            // Props on an event that has none.
            r#"{"name":"preview_played","props":{"note":"hi"}}"#,
            r#"{"name":"preview_played","props":"free text"}"#,
        ] {
            assert!(parse(json).is_err(), "{json} was accepted");
        }
    }

    #[test]
    fn the_review_actions_of_v4_round_trip() {
        // v4implementation §13: one case per member V4 adds.
        for action in [
            "caption_position",
            "highlight_numbers",
            "replace_all",
            "undo",
            "redo",
        ] {
            let sample = format!(r#"{{"name":"review_action","props":{{"action":"{action}"}}}}"#);
            let event = parse(&sample).unwrap();
            assert_eq!(event.name(), "review_action");
            assert_eq!(serde_json::to_string(&event).unwrap(), sample);
        }
    }

    #[test]
    fn prop_enums_have_exactly_the_values_of_the_spec() {
        let cfg = ts_rs::Config::default();
        // v1implementation §7.2, row for row.
        #[rustfmt::skip]
        let table = [
            (HeroVariant::inline(&cfg), "outcome, privacy"),
            (CheckResult::inline(&cfg), "pass, fail"),
            (GpuVendor::inline(&cfg), "intel, amd, nvidia, apple, qualcomm, other, unknown"),
            (MemoryBucket::inline(&cfg), "lt4, gb4, gb8plus, unknown"),
            (Platform::inline(&cfg), "windows, macos, linux, chromeos, android, other, unknown"),
            (DurationBucket::inline(&cfg), "lt30, lt60, lte90"),
            (ClipSource::inline(&cfg), "user, sample"),
            (DownloadOutcome::inline(&cfg), "ok, failed, hash_mismatch"),
            (AsrBackend::inline(&cfg), "webgpu, wasm, cloud"),
            (ReviewActionKind::inline(&cfg), "word_edit, event_toggle, style, crop_offset, caption_position, highlight_numbers, replace_all, undo, redo"),
            (ExportedAs::inline(&cfg), "free, creator"),
            (PostExportAnswer::inline(&cfg), "yes, small_edits, no"),
            (PromptPlacement::inline(&cfg), "after_export, limit_reached"),
            (PromptAction::inline(&cfg), "shown, clicked, dismissed"),
            (SigninStep::inline(&cfg), "link_requested, completed"),
            (CheckoutStep::inline(&cfg), "started, returned_success, returned_cancel"),
            (CloudOutcome::inline(&cfg), "ok, unavailable, limited, timeout, offline, unsupported, failed"),
            // V6.2 (v6.2implementation D-490, D-440 (5)).
            (PlanResultSource::inline(&cfg), "rules, model"),
            (PlanOutcome::inline(&cfg), "ok, off, signed_out, offline, quota, unavailable, invalid, timeout, catalog"),
            (LatencyBucket::inline(&cfg), "lt2, lt5, lt10, lt20, gte20"),
            // V6.2 P208 (D-490, D-440 (5)): `export_done`'s `enhance_off`.
            (EnhanceRow::inline(&cfg), "voice, motion"),
            // V6.4 (D-592; the founder's B7 Q5, Q6, Q7).
            (LongDurationBucket::inline(&cfg), "lt5m, lt15m, lt30m, lte45m"),
            (ResolutionBucket::inline(&cfg), "lt720, p720, p1080, p1440, p2160"),
            (SourceTimingStage::inline(&cfg), "directing, copying_parts, preparing_shorts"),
            (MsBucket::inline(&cfg), "lt5s, lt15s, lt30s, lt60s, lt120s, gte120s"),
            (DirectorOutcome::inline(&cfg), "ok, off, signed_out, offline, quota, unavailable, invalid, timeout, too_large"),
            (ShortActionKind::inline(&cfg), "opened, kept, deleted, part_deleted, exported"),
            (PartsBucket::inline(&cfg), "one, two, three, four_plus"),
        ];
        assert_eq!(table.len(), 28);
        for (union, values) in table {
            assert_eq!(union.replace('"', "").replace(" | ", ", "), values);
        }
    }

    #[test]
    fn events_batch_round_trips_and_denies_unknown_fields() {
        let id = "0190f3a2-7b1c-7def-8a55-0123456789ab";
        let events = format!("[{},{}]", SAMPLES[0], SAMPLES[7]);
        let json = format!(r#"{{"anon_id":"{id}","events":{events}}}"#);
        let batch: EventsBatch = serde_json::from_str(&json).unwrap();
        assert_eq!(batch.events.len(), 2);
        assert_eq!(serde_json::to_string(&batch).unwrap(), json);

        for bad in [
            format!(r#"{{"anon_id":"{id}","events":{events},"user_id":"{id}"}}"#),
            format!(r#"{{"anon_id":"me","events":{events}}}"#),
            format!(r#"{{"events":{events}}}"#),
            format!(
                r#"{{"anon_id":"{id}","events":[{},{{"name":"x"}}]}}"#,
                SAMPLES[0]
            ),
        ] {
            assert!(
                serde_json::from_str::<EventsBatch>(&bad).is_err(),
                "{bad} was accepted"
            );
        }
    }

    #[test]
    fn no_event_can_carry_text() {
        // The owned-text type must not be named anywhere above the tests, and
        // no prop may be typed as text in the generated TypeScript.
        let code = include_str!("analytics.rs")
            .split("#[cfg(test)]")
            .next()
            .unwrap();
        assert!(!code.contains(concat!("Str", "ing")));
        let union = AnalyticsEvent::inline(&ts_rs::Config::default());
        assert!(
            !union.contains(": string") && !union.contains("unknown"),
            "{union}"
        );
    }

    #[test]
    fn plan_result_counts_drops_by_reason_and_carries_a_latency_only_when_asked() {
        // V6.2 (D-490): a fallback with no request has no latency and an empty map.
        let off = r#"{"name":"plan_result","props":{"source":"rules","outcome":"signed_out","items":3,"dropped_by_reason":{}}}"#;
        let event = parse(off).unwrap();
        assert_eq!(serde_json::to_string(&event).unwrap(), off);
        let AnalyticsEvent::PlanResult {
            latency_bucket,
            dropped_by_reason,
            ..
        } = &event
        else {
            panic!("not a plan_result: {event:?}");
        };
        assert_eq!(*latency_bucket, None);
        assert!(dropped_by_reason.is_empty());
        // The map's keys are drop reasons, written as they are; anything else is refused.
        for bad in [
            r#"{"name":"plan_result","props":{"source":"model","outcome":"ok","items":1,"dropped_by_reason":{"because the words":1}}}"#,
            r#"{"name":"plan_result","props":{"source":"model","outcome":"ok","items":1,"dropped_by_reason":{"density":"two"}}}"#,
            r#"{"name":"plan_result","props":{"source":"model","outcome":"ok","items":1}}"#,
            r#"{"name":"plan_result","props":{"source":"ai","outcome":"ok","items":1,"dropped_by_reason":{}}}"#,
            r#"{"name":"plan_result","props":{"source":"model","outcome":"ok","latency_bucket":"3.2s","items":1,"dropped_by_reason":{}}}"#,
        ] {
            assert!(parse(bad).is_err(), "{bad} was accepted");
        }
    }

    /// V6.2 P208 (D-490): a page without the V6.2 flags sends `export_done` as
    /// V6.1 did, and it is read and written back the same; with them, the
    /// item counts and the Enhance rows switched off ride along.
    #[test]
    fn export_done_reads_v6_1s_props_and_v6_2s_three() {
        let old = r#"{"name":"export_done","props":{"total_ms":88000,"profile":"creator","word_edits":2,"events_kept":4,"events_disabled":1,"style":"bold","crop_adjusted":true,"from_cache":false}}"#;
        let event: AnalyticsEvent = serde_json::from_str(old).unwrap();
        assert_eq!(serde_json::to_string(&event).unwrap(), old);
        let new = r#"{"name":"export_done","props":{"total_ms":88000,"profile":"free","word_edits":0,"events_kept":4,"events_disabled":1,"style":"glow","crop_adjusted":false,"from_cache":false,"items_kept":7,"items_disabled":2,"enhance_off":["voice","motion"]}}"#;
        let event: AnalyticsEvent = serde_json::from_str(new).unwrap();
        assert_eq!(serde_json::to_string(&event).unwrap(), new);
        let AnalyticsEvent::ExportDone {
            items_kept,
            items_disabled,
            enhance_off,
            ..
        } = event
        else {
            panic!("not an export_done: {event:?}");
        };
        assert_eq!((items_kept, items_disabled), (Some(7), Some(2)));
        assert_eq!(
            enhance_off,
            Some(vec![EnhanceRow::Voice, EnhanceRow::Motion])
        );
        // A row this build does not know is refused, as any unknown value is.
        let colour = new.replace(r#"["voice","motion"]"#, r#"["colour"]"#);
        assert!(serde_json::from_str::<AnalyticsEvent>(&colour).is_err());
    }

    /// V6.4 (D-592): a short's export says so; any other export is sent as
    /// before, without the key.
    #[test]
    fn export_done_carries_from_short_only_for_a_short() {
        let short = r#"{"name":"export_done","props":{"total_ms":88000,"profile":"free","word_edits":0,"events_kept":4,"events_disabled":1,"style":"glow","crop_adjusted":false,"from_cache":false,"from_short":true}}"#;
        let event = parse(short).unwrap();
        assert_eq!(serde_json::to_string(&event).unwrap(), short);
        let AnalyticsEvent::ExportDone { from_short, .. } = event else {
            panic!("not an export_done: {event:?}");
        };
        assert_eq!(from_short, Some(true));
        assert!(parse(&short.replace("true}}", r#""yes"}}"#)).is_err());
    }

    /// V6.4 (D-592, D-595, D-597): the Director's events take only their
    /// enums and counts; text, unknown values and a missing count are refused.
    #[test]
    fn the_director_events_refuse_anything_off_their_lists() {
        let off = r#"{"name":"director_result","props":{"source":"rules","outcome":"off","shorts":3,"dropped_by_reason":{},"joined_shorts":0}}"#;
        assert_eq!(serde_json::to_string(&parse(off).unwrap()).unwrap(), off);
        for bad in [
            r#"{"name":"director_result","props":{"source":"rules","outcome":"off","shorts":3,"dropped_by_reason":{"because the words":1},"joined_shorts":0}}"#,
            r#"{"name":"director_result","props":{"source":"rules","outcome":"catalog","shorts":3,"dropped_by_reason":{},"joined_shorts":0}}"#,
            r#"{"name":"director_result","props":{"source":"rules","outcome":"off","shorts":3,"dropped_by_reason":{}}}"#,
            r#"{"name":"short_action","props":{"action":"unkeep","style":"hook","parts_bucket":"one"}}"#,
            r#"{"name":"short_action","props":{"action":"opened","style":"hook","parts_bucket":5}}"#,
            r#"{"name":"short_action","props":{"action":"opened","style":"hook","parts_bucket":"one","title":"My short"}}"#,
            r#"{"name":"short_action","props":{"action":"kept","style":"bold","parts_bucket":"one"}}"#,
            r#"{"name":"source_stage_timing","props":{"stage":"transcribing","ms_bucket":"lt5s","resumed":false}}"#,
            r#"{"name":"source_stage_timing","props":{"stage":"directing","ms_bucket":4200,"resumed":false}}"#,
            r#"{"name":"long_source_accepted","props":{"duration_bucket":"lt60","resolution_bucket":"p1080","codec":"h264"}}"#,
            r#"{"name":"long_source_accepted","props":{"duration_bucket":"lt5m","resolution_bucket":"1080p","codec":"h264"}}"#,
        ] {
            assert!(parse(bad).is_err(), "{bad} was accepted");
        }
    }

    /// V6.6b (P308, D-678; the declared exception to D-692, B3-Q5): an export
    /// in one of the six presets is counted under that preset's name, the
    /// value `style` has always carried. No field is new.
    #[test]
    fn export_done_carries_a_presets_name_as_its_style() {
        for name in ["punch", "solo", "comic", "editorial", "neon", "type"] {
            let sent = format!(
                r#"{{"name":"export_done","props":{{"total_ms":88000,"profile":"free","word_edits":0,"events_kept":4,"events_disabled":1,"style":"{name}","crop_adjusted":false,"from_cache":false}}}}"#
            );
            let event = parse(&sent).unwrap();
            assert_eq!(serde_json::to_string(&event).unwrap(), sent);
        }
        let unknown = r#"{"name":"export_done","props":{"total_ms":88000,"profile":"free","word_edits":0,"events_kept":4,"events_disabled":1,"style":"sparkle","crop_adjusted":false,"from_cache":false}}"#;
        assert!(parse(unknown).is_err());
    }

    /// V6.6b (P311h, D-701; B3-Q5 covers the name): an export in Silk is
    /// counted under `silk`, the value `style` has always carried. No field
    /// is new.
    #[test]
    fn export_done_carries_silk_as_its_style() {
        let sent = r#"{"name":"export_done","props":{"total_ms":88000,"profile":"free","word_edits":0,"events_kept":4,"events_disabled":1,"style":"silk","crop_adjusted":false,"from_cache":false}}"#;
        let event = parse(sent).unwrap();
        assert_eq!(serde_json::to_string(&event).unwrap(), sent);
    }

    /// The Link release (DC-45): how a link ended, and nothing about the video
    /// but its size and rough length.
    #[test]
    fn link_import_carries_codes_and_buckets_only() {
        for json in [
            r#"{"name":"link_import","props":{"outcome":"failed","code":"bot_check","captions":"unknown","trimmed":false}}"#,
            r#"{"name":"link_import","props":{"outcome":"cancelled","captions":"unknown","height":"p1080","duration_bucket":"gt90m","trimmed":true}}"#,
        ] {
            assert_eq!(serde_json::to_string(&parse(json).unwrap()).unwrap(), json);
        }
        for bad in [
            r#"{"name":"link_import","props":{"outcome":"handed","captions":"used","trimmed":false,"title":"My video"}}"#,
            r#"{"name":"link_import","props":{"outcome":"failed","code":"https://youtu.be/abcdefghijk","captions":"unknown","trimmed":false}}"#,
            r#"{"name":"link_import","props":{"outcome":"handed","captions":"used","height":720,"trimmed":false}}"#,
        ] {
            assert!(parse(bad).is_err(), "{bad} was accepted");
        }
        let cfg = ts_rs::Config::default();
        let values = |union: &str| union.replace('"', "").replace(" | ", ", ");
        assert_eq!(
            values(&LinkImportCode::inline(&cfg)),
            "bad_request, link_not_supported, playlist, not_found, probe_expired, private, age_restricted, members_only, unavailable, geo_blocked, drm, live, upcoming, too_long_pick_part, no_supported_format, captions_unavailable, stills_unavailable, not_supported, helper_busy, no_network, bot_check, rate_limited, extract_failed, needs_update, helper_outdated, tool_blocked, merge_failed, disk_full, cancelled, internal, permission, absent, protocol, storage"
        );
        assert_eq!(
            values(&LinkCaptionsVerdict::inline(&cfg)),
            "used, none, not_english, line_timed, sparse, short_cover, no_punctuation, guard_dropped, unknown"
        );
    }
}
