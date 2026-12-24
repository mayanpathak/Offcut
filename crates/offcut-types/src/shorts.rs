//! (V6.4) The Director's types: a long source's shorts as the model or the
//! rules draft them, and as `validate_shorts` (offcut-plan) returns them
//! (TS §45.1, v6.4implementation D-569). The V6.4 limits live here too,
//! generated as `SHORTS_LIMITS`, so `limits.rs` and its pinned count stay as
//! they are (D-569).

use serde::{Deserialize, Deserializer, Serialize};
use ts_rs::TS;

use crate::assembly::{Assembly, PartRole};
use crate::ids::SentenceIdx;
use crate::plan::{Label, PlanSource};
use crate::units::{Bytes, DurMs, Px, SourceMs};

/// The shorts plan's wire format (TS §45.1).
pub const SHORTS_FORMAT: u16 = 1;

// The Director's limits (v6.4implementation §6; TS §43.2, PS §12.9).
pub const MIN_SHORTS_PER_SOURCE: u32 = 3;
pub const MAX_SHORTS_PER_SOURCE: u32 = 10;
pub const MIN_SHORT_DURATION: DurMs = DurMs::new(15_000);
/// The Director's rule (S-4, D-570); the `Assembly`'s own limit is `MAX_PARTS_PER_SHORT`.
pub const MAX_DIRECTOR_PARTS: u32 = 4;
pub const MIN_WORDS_PER_SHORT: u32 = 25;
/// S-6: at most this share (per mille) of a short's words in another kept short.
pub const SHORT_SHARE_MAX_PERMILLE: u32 = 200;
/// S-6b (D-597, AQ-5): a later short this similar (Jaccard, per mille) to a kept one is a `Duplicate`.
pub const SHORT_WORDS_JACCARD_MAX_PERMILLE: u32 = 600;
/// A part's start at most this far before its first heard word (D-571).
pub const PART_LEAD: DurMs = DurMs::new(120);
/// A part's end at most this far after its last heard word (D-571).
pub const PART_TAIL: DurMs = DurMs::new(200);
/// A short's last part ends this far after its last heard word, never into
/// the next word's sound (D-608 (c)); the other parts keep `PART_TAIL`.
pub const LAST_PART_TAIL: DurMs = DurMs::new(250);
pub const FREE_LONG_VIDEOS_PER_MONTH: u32 = 1;
/// `POST /shorts`' body limit (AQ-4).
pub const SHORTS_BODY_LIMIT: Bytes = Bytes::new(262_144);
pub const POSTER_WIDTH: Px = Px::new(360);

/// A short's place in the validated list. Generated as a plain `number`
/// (no brand), so the brands' count stays as it is (D-569).
#[derive(Clone, Copy, Debug, PartialEq, Eq, PartialOrd, Ord, Hash, Serialize, Deserialize, TS)]
#[serde(transparent)]
pub struct ShortId(u32);

impl ShortId {
    pub const fn new(v: u32) -> Self {
        Self(v)
    }

    pub const fn get(self) -> u32 {
        self.0
    }
}

/// Sentences `start..end`: half-open and never empty. Reading refuses an
/// empty or reversed range.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Hash, Serialize, TS)]
pub struct SentenceRange {
    pub start: SentenceIdx,
    pub end: SentenceIdx,
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct SentenceRangeWire {
    start: SentenceIdx,
    end: SentenceIdx,
}

impl<'de> Deserialize<'de> for SentenceRange {
    fn deserialize<D: Deserializer<'de>>(deserializer: D) -> Result<Self, D::Error> {
        let wire = SentenceRangeWire::deserialize(deserializer)?;
        if wire.start >= wire.end {
            return Err(serde::de::Error::custom(
                "a sentence range must hold at least one sentence (start < end)",
            ));
        }
        Ok(SentenceRange {
            start: wire.start,
            end: wire.end,
        })
    }
}

#[derive(Clone, Copy, Debug, PartialEq, Eq, Hash, Serialize, Deserialize, TS)]
#[serde(rename_all = "snake_case")]
pub enum ShortStyle {
    Hook,
    Story,
    Listicle,
    Explainer,
    Quote,
    Reaction,
    Trivia,
}

/// One part of a drafted short: whole sentences and what they do.
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize, TS)]
#[serde(deny_unknown_fields)]
pub struct PartDraft {
    pub sentences: SentenceRange,
    pub role: PartRole,
}

/// A short as the model or the rules draft it; nothing reads one before `validate_shorts`.
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize, TS)]
#[serde(deny_unknown_fields)]
pub struct ShortDraft {
    pub title: Label,
    pub style: ShortStyle,
    pub parts: Vec<PartDraft>,
    pub why: Label,
}

/// The drafted shorts of one source. `source` is set by the server or the
/// rules producer, never by the model, as for `EditPlan`.
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize, TS)]
#[serde(deny_unknown_fields)]
pub struct ShortsPlan {
    pub format: u16,
    pub source: PlanSource,
    pub shorts: Vec<ShortDraft>,
}

/// A validated short (INV-25). `Serialize` only: Rust never reads one back
/// (the shorts row stores it as data; D-569). Its fields are private, and
/// `offcut-plan`'s `validate_shorts` is its one constructor.
#[derive(Clone, Debug, PartialEq, Eq, Serialize, TS)]
pub struct ShortSpec {
    id: ShortId,
    title: Label,
    style: ShortStyle,
    why: Label,
    assembly: Assembly,
    ranges: Vec<SentenceRange>,
    source: PlanSource,
}

impl ShortSpec {
    /// For `offcut_plan::shorts::validate_shorts` only (INV-25): a test
    /// (`tests/shorts_types.rs`) fails when any other product source calls it.
    #[doc(hidden)]
    pub fn from_validated(
        id: ShortId,
        title: Label,
        style: ShortStyle,
        why: Label,
        assembly: Assembly,
        ranges: Vec<SentenceRange>,
        source: PlanSource,
    ) -> ShortSpec {
        ShortSpec {
            id,
            title,
            style,
            why,
            assembly,
            ranges,
            source,
        }
    }

    /// (V6.9, D-928) This short under another id: a new short's id is the
    /// one after the highest stored row's, known only when it is added to a
    /// list. Nothing else of a validated short can be changed.
    #[must_use]
    pub fn with_id(self, id: ShortId) -> ShortSpec {
        ShortSpec { id, ..self }
    }

    pub fn id(&self) -> ShortId {
        self.id
    }

    pub fn title(&self) -> &Label {
        &self.title
    }

    pub fn style(&self) -> ShortStyle {
        self.style
    }

    pub fn why(&self) -> &Label {
        &self.why
    }

    pub fn assembly(&self) -> &Assembly {
        &self.assembly
    }

    pub fn ranges(&self) -> &[SentenceRange] {
        &self.ranges
    }

    pub fn source(&self) -> &PlanSource {
        &self.source
    }
}

/// Why `validate_shorts` (or `shorts_from_rules`) dropped a drafted short.
/// Ordered (V6.4 P266) so that `director_result` counts drops in a map.
#[derive(Clone, Copy, Debug, PartialEq, Eq, PartialOrd, Ord, Hash, Serialize, Deserialize, TS)]
#[serde(rename_all = "snake_case")]
pub enum DropShortReason {
    OutsideTranscript,
    Empty,
    TooShort,
    TooLong,
    TooManyParts,
    Overlap,
    SharedTooMuch,
    Duplicate,
    TooFewWords,
    OverLimit,
    Assembly,
}

/// A dropped short: its index in the plan as drafted, and why.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize, TS)]
#[serde(deny_unknown_fields)]
pub struct DroppedShort {
    pub index: u32,
    pub reason: DropShortReason,
}

// ── The request of `POST /shorts` (D-573, D-602) ────────────────────────────
// Built by `offcut-plan::shorts_request_of` and re-exported by
// `offcut-api-types::shorts`: `offcut-plan` may not depend on the API crate
// (TS §7), so the request is defined here (P251, as read).

/// How many shorts the request asks for (D-573; the prompt asks for 5-10).
pub const SHORTS_WANT: u8 = 8;
/// The route's most sentences (D-579, §10.1): 45 minutes of short sentences.
pub const SHORTS_MAX_SENTENCES: usize = 2_000;

/// One sentence of the master transcript, with how it was said (D-572).
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize, TS)]
#[serde(deny_unknown_fields)]
pub struct ShortsSentence {
    /// Its words' text as transcribed, joined with single spaces.
    pub text: String,
    /// Its first word's start, in source time.
    pub start: SourceMs,
    /// Its last word's end, in source time.
    pub end: SourceMs,
    /// Its mean level against the source's sentences, in standard deviations, to 2 decimals.
    pub energy_z: f32,
    /// The silence since the previous sentence's last word (0 for the first).
    pub pause_before: DurMs,
}

/// The body of `POST /shorts`: one long source's sentences, in order; a
/// sentence's index is its place in `sentences`.
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize, TS)]
#[serde(deny_unknown_fields)]
pub struct ShortsRequest {
    pub duration: DurMs,
    pub sentences: Vec<ShortsSentence>,
    pub want: u8,
    /// V6.9 (D-920): the wish, left out of the body when absent, so a request
    /// without one is today's bytes; `deny_unknown_fields` still refuses any
    /// other member.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub wish: Option<crate::wish::ShortsWish>,
}
