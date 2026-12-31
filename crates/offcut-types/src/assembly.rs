//! [ONLY] The Assembly: a short is a virtual clip made of parts of its source,
//! in play order (TS §44; v6.3 plan D-532, D-536, D-537, D-538).
//!
//! The virtual clip has its own continuous `TimeMs` from 0. Only an
//! `Assembly` turns that time into a `SourceMs`, a position in the long file,
//! and back. For a dropped clip it is `Assembly::whole(duration)` and the two
//! numbers are equal.
//!
//! **Order is free; overlap is not.** Parts may play in any order relative to
//! the source, so a hook can move to the front, but no instant of the source
//! belongs to two parts, so `to_recording` stays single-valued. Two parts that
//! touch (one ends where the other starts) do not overlap. Every check runs in
//! `from_parts`, and deserialization goes through it (D-536).

use std::fmt;

use serde::de::Error as _;
use serde::{Deserialize, Deserializer, Serialize, Serializer};
use ts_rs::TS;

use crate::limits::{MAX_PARTS_PER_SHORT, MAX_SHORT_DURATION};
use crate::one_video::ONE_VIDEO_MAX;
use crate::units::{DurMs, SourceMs, TimeMs};

/// A stretch of the source, `start` inclusive, `end` exclusive. An
/// `Assembly` holds only non-empty spans (`from_parts` refuses an empty one).
#[derive(Clone, Copy, Debug, PartialEq, Eq, Hash, Serialize, Deserialize, TS)]
#[serde(deny_unknown_fields)]
pub struct SourceSpan {
    pub start: SourceMs,
    pub end: SourceMs,
}

/// One part of a short: a stretch of the source and why it is there.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Hash, Serialize, Deserialize, TS)]
#[serde(deny_unknown_fields)]
pub struct Part {
    pub src: SourceSpan,
    pub role: PartRole,
}

/// What a part does in the short: for the review list and the model's
/// reasons. `Whole` is the one part of `Assembly::whole`.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Hash, Serialize, Deserialize, TS)]
#[serde(rename_all = "snake_case")]
pub enum PartRole {
    Whole,
    Hook,
    Setup,
    Body,
    Payoff,
    Cta,
}

/// The parts of a short in play order, and the duration of the source they
/// come from (D-536). Both fields are private: `whole` and `from_parts` are
/// the constructors, and deserialization runs `from_parts`.
#[derive(Clone, Debug, PartialEq, Eq, Serialize, TS)]
pub struct Assembly {
    source_duration: DurMs,
    parts: Vec<Part>,
}

/// Where a recording time of the virtual clip is in the source: the source
/// time and the index of the part that plays it (D-537; TS §44.2 called it
/// `SourcePos`).
#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize, TS)]
#[serde(deny_unknown_fields)]
pub struct AssemblyPos {
    pub at: SourceMs,
    pub part: u32,
}

/// Why a list of parts, or a path, or a set of part files, is refused. Each
/// `part` is an index into the list as given.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum AssemblyError {
    /// The list is empty.
    NoParts,
    /// A part's span is empty or reversed.
    EmptyPart { part: u32 },
    /// A part ends after the source does.
    OutsideSource { part: u32 },
    /// Two parts share an instant of the source (`a < b`).
    Overlap { a: u32, b: u32 },
    /// More than `MAX_PARTS_PER_SHORT` parts.
    TooManyParts,
    /// The parts together last longer than `MAX_SHORT_DURATION`.
    TooLong,
    /// An `OpfsPath` is not a plain relative path (D-538).
    BadPath,
    /// A set of part files does not cover the assembly (`SourceMedia`).
    BadFiles,
}

impl fmt::Display for AssemblyError {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            AssemblyError::NoParts => write!(f, "an assembly must have at least one part"),
            AssemblyError::EmptyPart { part } => write!(f, "part {part} is empty"),
            AssemblyError::OutsideSource { part } => {
                write!(f, "part {part} ends after the source")
            }
            AssemblyError::Overlap { a, b } => write!(f, "parts {a} and {b} overlap"),
            AssemblyError::TooManyParts => write!(
                f,
                "an assembly may have at most {MAX_PARTS_PER_SHORT} parts"
            ),
            AssemblyError::TooLong => write!(
                f,
                "an assembly may last at most {} ms",
                MAX_SHORT_DURATION.get()
            ),
            AssemblyError::BadPath => write!(f, "not a relative path of plain segments"),
            AssemblyError::BadFiles => write!(f, "the part files do not cover the assembly"),
        }
    }
}

impl std::error::Error for AssemblyError {}

impl SourceSpan {
    /// How long it is; zero when it is empty or reversed.
    pub fn len(&self) -> DurMs {
        DurMs::new(self.end.get().saturating_sub(self.start.get()))
    }

    /// True when it holds no instant.
    pub fn is_empty(&self) -> bool {
        self.start >= self.end
    }

    /// True when the two share an instant. Touching is not overlapping.
    pub fn overlaps(&self, other: &SourceSpan) -> bool {
        self.start < other.end && other.start < self.end
    }
}

impl Assembly {
    /// A dropped clip: one `Whole` part from 0 to `duration`, in a source of
    /// that duration. Source time and recording time are then equal (INV-26).
    /// A clip's duration is at most `MAX_CLIP_DURATION`, so a whole assembly
    /// also passes `from_parts` when it is read back.
    pub fn whole(duration: DurMs) -> Assembly {
        let src = SourceSpan {
            start: SourceMs::new(0),
            end: SourceMs::new(duration.get()),
        };
        Assembly {
            source_duration: duration,
            parts: vec![Part {
                src,
                role: PartRole::Whole,
            }],
        }
    }

    /// Checks `parts` against a source of `source_duration`, in this order:
    /// at least one part; at most `MAX_PARTS_PER_SHORT`; each part non-empty
    /// and inside the source; no two parts sharing an instant, in any order;
    /// at most `MAX_SHORT_DURATION` in all.
    pub fn from_parts(parts: Vec<Part>, source_duration: DurMs) -> Result<Assembly, AssemblyError> {
        if parts.is_empty() {
            return Err(AssemblyError::NoParts);
        }
        if parts.len() > MAX_PARTS_PER_SHORT as usize {
            return Err(AssemblyError::TooManyParts);
        }
        for (i, part) in (0u32..).zip(&parts) {
            if part.src.is_empty() {
                return Err(AssemblyError::EmptyPart { part: i });
            }
            if part.src.end.get() > source_duration.get() {
                return Err(AssemblyError::OutsideSource { part: i });
            }
        }
        for (a, first) in (0u32..).zip(&parts) {
            for (b, second) in (0u32..).zip(&parts).skip(a as usize + 1) {
                if first.src.overlaps(&second.src) {
                    return Err(AssemblyError::Overlap { a, b });
                }
            }
        }
        let total = parts
            .iter()
            .try_fold(0u32, |sum, part| sum.checked_add(part.src.len().get()));
        match total {
            Some(total) if total <= MAX_SHORT_DURATION.get() => Ok(Assembly {
                source_duration,
                parts,
            }),
            _ => Err(AssemblyError::TooLong),
        }
    }

    /// (App, docs/app D-1017) `from_parts` with the longest total as a value: the
    /// same checks in the same order. One video is made and read with
    /// `ONE_VIDEO_MAX`; a test holds the two bodies equal at `MAX_SHORT_DURATION`.
    pub fn with_limit(
        parts: Vec<Part>,
        source_duration: DurMs,
        limit: DurMs,
    ) -> Result<Assembly, AssemblyError> {
        if parts.is_empty() {
            return Err(AssemblyError::NoParts);
        }
        if parts.len() > MAX_PARTS_PER_SHORT as usize {
            return Err(AssemblyError::TooManyParts);
        }
        for (i, part) in (0u32..).zip(&parts) {
            if part.src.is_empty() {
                return Err(AssemblyError::EmptyPart { part: i });
            }
            if part.src.end.get() > source_duration.get() {
                return Err(AssemblyError::OutsideSource { part: i });
            }
        }
        for (a, first) in (0u32..).zip(&parts) {
            for (b, second) in (0u32..).zip(&parts).skip(a as usize + 1) {
                if first.src.overlaps(&second.src) {
                    return Err(AssemblyError::Overlap { a, b });
                }
            }
        }
        let total = parts
            .iter()
            .try_fold(0u32, |sum, part| sum.checked_add(part.src.len().get()));
        match total {
            Some(total) if total <= limit.get() => Ok(Assembly {
                source_duration,
                parts,
            }),
            _ => Err(AssemblyError::TooLong),
        }
    }

    /// One part covering the whole source: source time equals recording time.
    /// The role does not matter; only the mapping does.
    pub fn is_whole(&self) -> bool {
        matches!(
            self.parts.as_slice(),
            [part] if part.src.start.get() == 0 && part.src.end.get() == self.source_duration.get()
        )
    }

    /// The length of the virtual clip: the sum of the parts.
    pub fn duration(&self) -> DurMs {
        let total = self
            .parts
            .iter()
            .fold(0u32, |sum, part| sum.saturating_add(part.src.len().get()));
        DurMs::new(total)
    }

    /// The duration of the source the parts come from (D-536).
    pub fn source_duration(&self) -> DurMs {
        self.source_duration
    }

    /// The parts, in play order.
    pub fn parts(&self) -> &[Part] {
        &self.parts
    }

    /// Where recording time `t` is in the source. A part plays from its start
    /// up to, not including, its end, so the instant of a join belongs to the
    /// part after it. At or past the end of the clip, the last part's end.
    pub fn to_source(&self, t: TimeMs) -> AssemblyPos {
        let mut offset = 0u32;
        for (i, part) in (0u32..).zip(&self.parts) {
            let len = part.src.len().get();
            let into = t.get().saturating_sub(offset);
            if t.get() >= offset && into < len {
                return AssemblyPos {
                    at: SourceMs::new(part.src.start.get().saturating_add(into)),
                    part: i,
                };
            }
            offset = offset.saturating_add(len);
        }
        let last = self.parts.len().saturating_sub(1);
        let end = self
            .parts
            .last()
            .map_or(SourceMs::new(0), |part| part.src.end);
        AssemblyPos {
            at: end,
            part: u32::try_from(last).unwrap_or(u32::MAX),
        }
    }

    /// The recording time at which source time `s` plays; `None` outside
    /// every part. A part holds `s` from its start up to its end; only when
    /// no part holds `s` that way does a part's end match, mapping to the end
    /// of its stretch of the clip (so the clip's end maps back). Parts never
    /// share an instant, so the answer is unique.
    pub fn to_recording(&self, s: SourceMs) -> Option<TimeMs> {
        let inside = |src: &SourceSpan| (src.start <= s && s < src.end).then_some(s);
        let at_end = |src: &SourceSpan| (s == src.end).then_some(s);
        self.recording_where(inside)
            .or_else(|| self.recording_where(at_end))
    }

    /// The recording time of `s` in the first part, in play order, whose span
    /// `matches`: the part's offset in the clip plus how far `s` is into it.
    fn recording_where(&self, matches: impl Fn(&SourceSpan) -> Option<SourceMs>) -> Option<TimeMs> {
        let mut offset = 0u32;
        for part in &self.parts {
            if let Some(s) = matches(&part.src) {
                let into = s.get().saturating_sub(part.src.start.get());
                return Some(TimeMs::new(offset.saturating_add(into)));
            }
            offset = offset.saturating_add(part.src.len().get());
        }
        None
    }

    /// The recording time of each boundary between two parts, ascending. No
    /// boundary at 0 or at the end.
    pub fn joins(&self) -> Vec<TimeMs> {
        let mut offset = 0u32;
        let mut joins = Vec::new();
        for (i, part) in self.parts.iter().enumerate() {
            if i > 0 {
                joins.push(TimeMs::new(offset));
            }
            offset = offset.saturating_add(part.src.len().get());
        }
        joins
    }
}

/// What deserialization reads before `from_parts` checks it (D-536).
#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct UncheckedAssembly {
    source_duration: DurMs,
    parts: Vec<Part>,
}

impl<'de> Deserialize<'de> for Assembly {
    /// Every refusal of `from_parts`, `OutsideSource` included, runs on read.
    /// The length is the exception (App, docs/app D-1017): one video is read up to `ONE_VIDEO_MAX`.
    fn deserialize<D: Deserializer<'de>>(deserializer: D) -> Result<Self, D::Error> {
        let UncheckedAssembly {
            source_duration,
            parts,
        } = UncheckedAssembly::deserialize(deserializer)?;
        Assembly::with_limit(parts, source_duration, ONE_VIDEO_MAX).map_err(D::Error::custom)
    }
}

/// A path inside the origin-private file system, relative to its root: `/`
/// separated segments of `[A-Za-z0-9._-]`, none empty, `.` or `..` (D-538).
/// Rust only checks the shape; the web builds the path (`opfs.ts`' `paths`).
/// Generated as `string`.
#[derive(Clone, Debug, PartialEq, Eq, PartialOrd, Ord, Hash, TS)]
#[ts(type = "string")]
pub struct OpfsPath(String);

impl OpfsPath {
    /// The path, if it has the shape above; `BadPath` otherwise.
    pub fn new(s: &str) -> Result<OpfsPath, AssemblyError> {
        let plain = |c: char| c.is_ascii_alphanumeric() || matches!(c, '.' | '_' | '-');
        let segment_ok =
            |seg: &str| !seg.is_empty() && seg != "." && seg != ".." && seg.chars().all(plain);
        if s.split('/').all(segment_ok) {
            Ok(OpfsPath(s.to_owned()))
        } else {
            Err(AssemblyError::BadPath)
        }
    }

    pub fn as_str(&self) -> &str {
        &self.0
    }
}

impl Serialize for OpfsPath {
    fn serialize<S: Serializer>(&self, serializer: S) -> Result<S::Ok, S::Error> {
        serializer.serialize_str(&self.0)
    }
}

impl<'de> Deserialize<'de> for OpfsPath {
    /// Checked on read, as `new` checks.
    fn deserialize<D: Deserializer<'de>>(deserializer: D) -> Result<Self, D::Error> {
        let raw = String::deserialize(deserializer)?;
        OpfsPath::new(&raw).map_err(D::Error::custom)
    }
}

/// One file a short reads its media from (TS §44.8): a copy of a stretch of
/// the source. `covers` is the source range the file holds; `starts_at` is
/// the source time of its first sample, at or before `covers.start`, so a
/// source time `s` is `s − starts_at` into the file.
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize, TS)]
#[serde(deny_unknown_fields)]
pub struct PartFile {
    pub covers: SourceSpan,
    pub starts_at: SourceMs,
    pub path: OpfsPath,
}

/// The files a short's media comes from, in ascending source order, never
/// empty (TS §44.8). Only a source time reaches it (INV-27): `to_source`
/// stays the one door from recording time to source time.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct SourceMedia {
    first: PartFile,
    rest: Vec<PartFile>,
}

/// The files a short's media comes from, in ascending source order, never
/// empty (TS §44.8). Read and checked into a `SourceMedia`.
#[derive(Serialize, Deserialize, TS)]
#[serde(deny_unknown_fields)]
#[ts(rename = "SourceMedia")]
pub(crate) struct SourceMediaWire {
    files: Vec<PartFile>,
}

impl PartFile {
    /// True when `s` is inside `covers`, its end included (so the clip's end
    /// has a file).
    fn holds(&self, s: SourceMs) -> bool {
        self.covers.start <= s && s <= self.covers.end
    }

    fn is_well_formed(&self) -> bool {
        !self.covers.is_empty() && self.starts_at <= self.covers.start
    }
}

impl SourceMedia {
    /// A dropped clip: its own file, from 0 to `duration`.
    pub fn whole(path: OpfsPath, duration: DurMs) -> SourceMedia {
        let covers = SourceSpan {
            start: SourceMs::new(0),
            end: SourceMs::new(duration.get()),
        };
        SourceMedia {
            first: PartFile {
                covers,
                starts_at: SourceMs::new(0),
                path,
            },
            rest: Vec::new(),
        }
    }

    /// The part files of `assembly`, checked: at least one; each covering a
    /// non-empty range with its first sample at or before it; and every
    /// part's range widened by `handle` (clamped to the source, as
    /// `plan_part_files` widens it) inside one file. `BadFiles` otherwise.
    pub fn from_files(
        files: Vec<PartFile>,
        assembly: &Assembly,
        handle: DurMs,
    ) -> Result<SourceMedia, AssemblyError> {
        let media = SourceMedia::from_list(files).ok_or(AssemblyError::BadFiles)?;
        let covered = assembly.parts().iter().all(|part| {
            let need = widened(part.src, handle, assembly.source_duration());
            media
                .files()
                .any(|file| file.covers.start <= need.start && need.end <= file.covers.end)
        });
        if covered {
            Ok(media)
        } else {
            Err(AssemblyError::BadFiles)
        }
    }

    /// The files, in ascending source order.
    pub fn files(&self) -> impl Iterator<Item = &PartFile> {
        std::iter::once(&self.first).chain(&self.rest)
    }

    /// The file that holds source time `s`, and how far into it `s` is. The
    /// first file in source order whose `covers` holds `s` (end included).
    /// A time no file holds (a caller's error: `from_files` checked every
    /// part) gets the last file starting at or before it, or the first file.
    pub fn file_at(&self, s: SourceMs) -> (&PartFile, DurMs) {
        let file = self
            .files()
            .find(|file| file.holds(s))
            .or_else(|| self.files().filter(|file| file.covers.start <= s).last())
            .unwrap_or(&self.first);
        let into = s.get().saturating_sub(file.starts_at.get());
        (file, DurMs::new(into))
    }

    /// Sorted by `covers.start`, then checked; `None` when the list is empty
    /// or a file is not well formed.
    fn from_list(mut files: Vec<PartFile>) -> Option<SourceMedia> {
        if !files.iter().all(PartFile::is_well_formed) {
            return None;
        }
        files.sort_by_key(|file| (file.covers.start, file.covers.end));
        let mut files = files.into_iter();
        let first = files.next()?;
        Some(SourceMedia {
            first,
            rest: files.collect(),
        })
    }
}

impl Serialize for SourceMedia {
    /// As `{ "files": [...] }`.
    fn serialize<S: Serializer>(&self, serializer: S) -> Result<S::Ok, S::Error> {
        let wire = SourceMediaWire {
            files: self.files().cloned().collect(),
        };
        wire.serialize(serializer)
    }
}

impl<'de> Deserialize<'de> for SourceMedia {
    /// The checks that need no `Assembly`: at least one file, each well
    /// formed. `from_files` is where the parts are checked.
    fn deserialize<D: Deserializer<'de>>(deserializer: D) -> Result<Self, D::Error> {
        let SourceMediaWire { files } = SourceMediaWire::deserialize(deserializer)?;
        SourceMedia::from_list(files).ok_or_else(|| D::Error::custom(AssemblyError::BadFiles))
    }
}

/// `src` widened by `handle` on each side, clamped to `[0, source]`.
fn widened(src: SourceSpan, handle: DurMs, source: DurMs) -> SourceSpan {
    let start = src.start.get().saturating_sub(handle.get());
    let end = src.end.get().saturating_add(handle.get()).min(source.get());
    SourceSpan {
        start: SourceMs::new(start),
        end: SourceMs::new(end.max(start)),
    }
}

/// The source ranges to copy for a short (plan §11.3): each part widened by
/// `handle` and clamped to the source; widened spans that overlap or touch
/// merge into one; one file per merged span, in ascending source order. So
/// two parts close in the source share a file, and parts far apart do not.
pub fn plan_part_files(assembly: &Assembly, handle: DurMs) -> Vec<SourceSpan> {
    let mut spans: Vec<SourceSpan> = assembly
        .parts()
        .iter()
        .map(|part| widened(part.src, handle, assembly.source_duration()))
        .collect();
    spans.sort_by_key(|span| (span.start, span.end));
    let mut merged: Vec<SourceSpan> = Vec::with_capacity(spans.len());
    for span in spans {
        match merged.last_mut() {
            Some(last) if span.start <= last.end => last.end = last.end.max(span.end),
            _ => merged.push(span),
        }
    }
    merged
}
