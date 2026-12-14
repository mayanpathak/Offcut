//! V6.6b (v6.6bimplementation §15.3, P296, Milestone M1): the records
//! V6.5.1 stores still read, and write back as they were.
//!
//! `fixtures/stored/v651/` holds seven records exactly as V6.5.1's own build
//! left them in a browser's database (captured through that build; see the
//! folder's README): a clip's record, edit and plan, and a short's record,
//! edit, plan and row of the list. Each is read into the types of this code
//! (an unknown member is refused) and written back.
//!
//! "As they were": the same members in the same order with the same values.
//! The files are the browser's text (`JSON.stringify`), and the browser
//! writes a whole number as `1` where Rust writes a float as `1.0`, so a
//! number is compared by its value; everything else is compared byte for
//! byte. What Rust itself writes is stable byte for byte.

#![allow(
    clippy::unwrap_used,
    clippy::expect_used,
    clippy::panic,
    clippy::indexing_slicing
)]

use std::path::PathBuf;

use offcut_types::{
    Assembly, ClipId, ClipInfo, EditPlan, EditState, Label, Look, PartFile, PlanSource,
    SentenceRange, ShortId, ShortSpec, ShortStyle, SourceInfo,
};
use serde::de::DeserializeOwned;
use serde::{Deserialize, Serialize};
// V6.7 (P331b, D-771): the sound of an edit, none in every record before V6.7.
use offcut_types::Sound;

// --- The page's records (web/src/persistence/schema.ts), in their stored order ---

/// `Versioned<T>`.
#[derive(Debug, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
struct Versioned<T> {
    #[serde(rename = "schemaVersion")]
    schema_version: u32,
    value: T,
}

/// `EditsRecord`.
#[derive(Debug, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
struct EditsRecord {
    #[serde(rename = "editState")]
    edit_state: EditState,
}

/// `PlanRecord`.
#[derive(Debug, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
struct PlanRecord {
    plan: EditPlan,
    source: String,
    #[serde(rename = "requestedAt")]
    requested_at: u64,
    catalog: u32,
}

/// `ClipRecord`.
#[derive(Debug, Serialize, Deserialize)]
#[serde(deny_unknown_fields, rename_all = "camelCase")]
struct ClipRecord {
    clip_id: ClipId,
    created_at: u64,
    last_opened_at: u64,
    clip_info: ClipInfo,
    source_bytes: u64,
    source_hash_prefix: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    short: Option<ShortRecord>,
}

/// `ShortRecord`.
#[derive(Debug, Serialize, Deserialize)]
#[serde(deny_unknown_fields, rename_all = "camelCase")]
struct ShortRecord {
    source_key: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    source_clip: Option<ClipId>,
    source_info: SourceInfo,
    assembly: Assembly,
    part_files: Vec<PartFile>,
}

/// `ShortRow`.
#[derive(Debug, Serialize, Deserialize)]
#[serde(deny_unknown_fields, rename_all = "camelCase")]
struct ShortRow {
    source_id: String,
    short_id: u32,
    spec: StoredSpec,
    clip_id: ClipId,
    state: String,
    kept: bool,
    deleted: bool,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    poster_path: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    failure: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    poster_stale: Option<bool>,
}

/// A `ShortSpec` as the row holds it. Rust never reads one back (D-569:
/// the page keeps it as data, and `validate_shorts` is its one maker), so it
/// is read here member by member, each with the product's own type.
#[derive(Debug, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
struct StoredSpec {
    id: ShortId,
    title: Label,
    style: ShortStyle,
    why: Label,
    assembly: Assembly,
    ranges: Vec<SentenceRange>,
    source: PlanSource,
}

// --- Reading and writing back ---------------------------------------------------

fn text_of(file: &str) -> String {
    let path = PathBuf::from(env!("CARGO_MANIFEST_DIR"))
        .join("../../fixtures/stored/v651")
        .join(file);
    std::fs::read_to_string(&path).unwrap_or_else(|e| panic!("{file}: {e}"))
}

/// The record as Rust writes it: two spaces a level and a last newline, the
/// shape of the files.
fn written<T: Serialize>(record: &T) -> String {
    let mut text = serde_json::to_string_pretty(record).unwrap();
    text.push('\n');
    text
}

/// `json` with every number written one way (its value as an `f64`), so `1`
/// and `1.0` are the same text. A string is copied as it is, digits and all.
fn numbers_by_value(json: &str) -> String {
    let mut out = String::with_capacity(json.len());
    let mut chars = json.chars().peekable();
    while let Some(c) = chars.next() {
        if c == '"' {
            out.push(c);
            while let Some(s) = chars.next() {
                out.push(s);
                if s == '\\' {
                    out.extend(chars.next());
                } else if s == '"' {
                    break;
                }
            }
        } else if c == '-' || c.is_ascii_digit() {
            let mut number = String::from(c);
            while let Some(&n) = chars.peek() {
                if n.is_ascii_digit() || matches!(n, '.' | 'e' | 'E' | '+' | '-') {
                    number.push(n);
                    chars.next();
                } else {
                    break;
                }
            }
            let value: f64 = number.parse().unwrap_or_else(|e| panic!("{number}: {e}"));
            out.push_str(&format!("<{value}>"));
        } else {
            out.push(c);
        }
    }
    out
}

/// Reads `file` into `T` and writes it back: the same text but for how a
/// number is written, and Rust's own text stable byte for byte.
fn round_trip<T: Serialize + DeserializeOwned>(file: &str) -> T {
    let stored = text_of(file);
    assert!(!stored.contains('\r'), "{file}: the file's lines end in LF");
    let record: T = serde_json::from_str(&stored).unwrap_or_else(|e| panic!("{file}: {e}"));
    let back = written(&record);
    assert_eq!(numbers_by_value(&back), numbers_by_value(&stored), "{file}");
    let again: T = serde_json::from_str(&back).unwrap_or_else(|e| panic!("{file}, again: {e}"));
    assert_eq!(written(&again), back, "{file}: Rust's own text");
    record
}

#[test]
fn the_comparison_is_by_bytes_but_for_how_a_number_is_written() {
    assert_eq!(
        numbers_by_value("{\"a\": 1, \"b\": 0.5}"),
        numbers_by_value("{\"a\": 1.0, \"b\": 0.50}")
    );
    // A different value, a different order, a different name or a missing member is a difference.
    let base = numbers_by_value("{\"a\": 1, \"b\": 2}");
    for other in [
        "{\"a\": 1, \"b\": 3}",
        "{\"b\": 2, \"a\": 1}",
        "{\"a\": 1, \"c\": 2}",
        "{\"a\": 1}",
        "{\"a\": 1, \"b\": 2, \"look\": null}",
    ] {
        assert_ne!(numbers_by_value(other), base, "{other}");
    }
    // Digits inside a string are text: an id is never read as a number.
    assert_ne!(
        numbers_by_value("{\"id\": \"1\"}"),
        numbers_by_value("{\"id\": \"1.0\"}")
    );
    assert_eq!(
        numbers_by_value("{\"t\": \"a \\\" 7\"}"),
        "{\"t\": \"a \\\" 7\"}"
    );
}

#[test]
fn the_clip_s_edit_reads_and_writes_back_and_its_look_is_none() {
    let record: Versioned<EditsRecord> = round_trip("clip-edit.json");
    assert_eq!(record.schema_version, 1);
    let edit = record.value.edit_state;
    assert!(edit.look.is_none());
    assert_eq!(edit.look, Look::none());
    // A look that is none is left out, as before V6.6b: the file never names it.
    assert!(!text_of("clip-edit.json").contains("look"));
    assert!(!written(&edit).contains("look"));
    // The clip was made with the recommended Enhance, which the record holds.
    assert!(text_of("clip-edit.json").contains("\"enhance\""));
}

#[test]
fn the_short_s_edit_reads_and_writes_back_and_its_look_is_none() {
    let record: Versioned<EditsRecord> = round_trip("short-edit.json");
    let edit = record.value.edit_state;
    assert!(edit.look.is_none());
    assert!(!text_of("short-edit.json").contains("look"));
    assert!(!written(&edit).contains("look"));
}

#[test]
fn the_clip_s_plan_reads_and_writes_back_and_is_catalog_2() {
    let record: Versioned<PlanRecord> = round_trip("clip-plan.json");
    let stored = record.value;
    assert_eq!(stored.catalog, 2);
    assert_eq!(stored.plan.catalog, 2);
    assert_eq!(stored.source, "model");
    assert!(matches!(stored.plan.source, PlanSource::Model { .. }));
    assert!(!stored.plan.items.is_empty());
}

#[test]
fn the_short_s_plan_reads_and_writes_back_and_is_catalog_2() {
    let record: Versioned<PlanRecord> = round_trip("short-plan.json");
    let stored = record.value;
    assert_eq!(stored.catalog, 2);
    assert_eq!(stored.plan.catalog, 2);
    assert_eq!(stored.source, "rules");
    assert!(matches!(stored.plan.source, PlanSource::Rules));
    assert!(!stored.plan.items.is_empty());
}

#[test]
fn the_clip_s_record_reads_and_writes_back() {
    let record: Versioned<ClipRecord> = round_trip("clip-record.json");
    assert!(record.value.short.is_none());
    assert_eq!(record.value.created_at, record.value.last_opened_at);
}

#[test]
fn the_short_s_record_reads_and_writes_back() {
    let record: Versioned<ClipRecord> = round_trip("short-record.json");
    let clip = record.value;
    let short = clip.short.expect("a short's record");
    assert!(short.source_clip.is_none());
    assert!(!short.part_files.is_empty());
    assert!(!short.assembly.parts().is_empty());
    // The short's row of the list names the same clip and the same assembly.
    let row: Versioned<ShortRow> = round_trip("short-row.json");
    assert_eq!(row.value.clip_id, clip.clip_id);
    assert_eq!(row.value.source_id, short.source_key);
    assert_eq!(row.value.spec.assembly, short.assembly);
    assert_eq!(row.value.state, "ready");
    // The product's own `ShortSpec`, made of those members, is written as the row holds it.
    let stored = row.value.spec;
    let as_stored = serde_json::to_string(&stored).unwrap();
    let spec = ShortSpec::from_validated(
        stored.id,
        stored.title,
        stored.style,
        stored.why,
        stored.assembly,
        stored.ranges,
        stored.source,
    );
    assert_eq!(serde_json::to_string(&spec).unwrap(), as_stored);
}

// --- V6.7 (P331b, D-771, §15.3): the records V6.6b stores ------------------------
//
// `fixtures/stored/v66b/` holds four records exactly as V6.6b's own look build
// left them (see the folder's README): a clip's record, edit and plan (a
// catalog-4 plan, a look), and a short's record. Each reads into the types of
// this code and writes back as it was, by the same comparison as V6.5.1's.

fn text_of_v66b(file: &str) -> String {
    let path = PathBuf::from(env!("CARGO_MANIFEST_DIR"))
        .join("../../fixtures/stored/v66b")
        .join(file);
    std::fs::read_to_string(&path).unwrap_or_else(|e| panic!("{file}: {e}"))
}

fn round_trip_v66b<T: Serialize + DeserializeOwned>(file: &str) -> T {
    let stored = text_of_v66b(file);
    assert!(!stored.contains('\r'), "{file}: the file's lines end in LF");
    let record: T = serde_json::from_str(&stored).unwrap_or_else(|e| panic!("{file}: {e}"));
    let back = written(&record);
    assert_eq!(numbers_by_value(&back), numbers_by_value(&stored), "{file}");
    let again: T = serde_json::from_str(&back).unwrap_or_else(|e| panic!("{file}, again: {e}"));
    assert_eq!(written(&again), back, "{file}: Rust's own text");
    record
}

#[test]
fn v66b_the_clip_s_edit_reads_and_writes_back_with_its_look_and_no_sound() {
    let record: Versioned<EditsRecord> = round_trip_v66b("clip-edit.json");
    assert_eq!(record.schema_version, 1);
    let edit = record.value.edit_state;
    // V6.6b's look is kept as it was stored.
    assert!(!edit.look.is_none());
    assert!(text_of_v66b("clip-edit.json").contains("\"look\""));
    // V6.7's sound: none when absent, and never written at none (DC-35).
    assert_eq!(edit.sound, Sound::none());
    assert!(!text_of_v66b("clip-edit.json").contains("sound"));
    assert!(!written(&edit).contains("sound"));
}

#[test]
fn v66b_the_clip_s_plan_reads_and_writes_back_and_is_catalog_4() {
    let record: Versioned<PlanRecord> = round_trip_v66b("clip-plan.json");
    let stored = record.value;
    // The plan is stamped 4; the record keeps the build's catalog version, 2, as V6.6b wrote it.
    assert_eq!(stored.plan.catalog, 4);
    assert_eq!(stored.catalog, 2);
    assert_eq!(stored.source, "model");
    assert!(matches!(stored.plan.source, PlanSource::Model { .. }));
    assert!(!stored.plan.items.is_empty());
    // The plan's own older `music` member is null, and the record has no V6.7 `music` member.
    assert!(stored.plan.music.is_none());
    assert!(text_of_v66b("clip-plan.json").contains("\"music\": null\n    },\n    \"source\""));
}

#[test]
fn v66b_the_clip_s_record_reads_and_writes_back() {
    let record: Versioned<ClipRecord> = round_trip_v66b("clip-record.json");
    assert!(record.value.short.is_none());
    assert_eq!(record.value.created_at, record.value.last_opened_at);
}

#[test]
fn v66b_the_short_s_record_reads_and_writes_back() {
    let record: Versioned<ClipRecord> = round_trip_v66b("short-record.json");
    let short = record.value.short.expect("a short's record");
    assert!(short.source_clip.is_none());
    assert!(!short.part_files.is_empty());
    assert!(!short.assembly.parts().is_empty());
}
