//! V6.8 (v6.8implementation §15.3, P387, DC-46): the records V6.7 stores still
//! read, and write back as they were.
//!
//! `fixtures/stored/v67/` holds six records exactly as V6.7's own build left
//! them in a browser's database (the folder's README): a clip's record, two
//! edits and a plan, a short's record and a long source's. Each reads into the
//! types of this code (an unknown member is refused) and writes back with the
//! same members, in the same order, with the same values; a number is compared
//! by its value, as in `stored_compat.rs`, whose comparison this is. None
//! gains a member of V6.8's.

#![allow(
    clippy::unwrap_used,
    clippy::expect_used,
    clippy::panic,
    clippy::indexing_slicing
)]

use std::path::PathBuf;

use offcut_types::{
    Assembly, AssetRef, Broll, BrollAt, BrollFit, BrollIdea, ClipId, ClipInfo, DurMs, EditPlan,
    EditState, MusicAnswer, PartFile, PlacedBy, Px, Rotation, SoundBed, SourceInfo, SpeechSignals,
    WordIdx,
};
use serde::de::DeserializeOwned;
use serde::{Deserialize, Serialize};

// --- The page's records (web/src/persistence/schema.ts), in their stored order ---

#[derive(Debug, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
struct Versioned<T> {
    #[serde(rename = "schemaVersion")]
    schema_version: u32,
    value: T,
}

#[derive(Debug, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
struct EditsRecord {
    #[serde(rename = "editState")]
    edit_state: EditState,
}

#[derive(Debug, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
struct PlanRecord {
    plan: EditPlan,
    source: String,
    #[serde(rename = "requestedAt")]
    requested_at: u64,
    catalog: u32,
    music: MusicAnswer,
}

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
    speech_signals: SpeechSignals,
    sound_bed: SoundBed,
}

#[derive(Debug, Serialize, Deserialize)]
#[serde(deny_unknown_fields, rename_all = "camelCase")]
struct ShortRecord {
    source_key: String,
    source_info: SourceInfo,
    assembly: Assembly,
    part_files: Vec<PartFile>,
}

#[derive(Debug, Serialize, Deserialize)]
#[serde(deny_unknown_fields, rename_all = "camelCase")]
struct SourceRecord {
    source_id: String,
    created_at: u64,
    last_opened_at: u64,
    source_info: SourceInfo,
    source_bytes: u64,
    source_hash_prefix: String,
    stage: String,
    pcm16_seconds: u64,
    #[serde(rename = "levelP95")]
    level_p95: f64,
    windows_done: u32,
    windows_total: u32,
    direct: bool,
    sound_bed: SoundBed,
}

// --- Reading and writing back ---------------------------------------------------

fn text_of(file: &str) -> String {
    let path = PathBuf::from(env!("CARGO_MANIFEST_DIR"))
        .join("../../fixtures/stored/v67")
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

/// `json` with every number written one way, so `1` and `1.0`, and an `f32`'s
/// two spellings, are the same text. A string is copied as it is.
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
            // The page stores an `f32` with all the digits its value has as an
            // `f64`; Rust writes the shortest that read back as it.
            let short = value as f32;
            if f64::from(short) == value {
                out.push_str(&format!("<{short}>"));
            } else {
                out.push_str(&format!("<{value}>"));
            }
        } else {
            out.push(c);
        }
    }
    out
}

/// Reads `file` into `T` and writes it back: the same text but for how a
/// number is written, Rust's own text stable byte for byte, and no member of
/// V6.8's in either.
fn round_trip<T: Serialize + DeserializeOwned>(file: &str) -> T {
    let stored = text_of(file);
    assert!(!stored.contains('\r'), "{file}: the file's lines end in LF");
    let record: T = serde_json::from_str(&stored).unwrap_or_else(|e| panic!("{file}: {e}"));
    let back = written(&record);
    assert_eq!(numbers_by_value(&back), numbers_by_value(&stored), "{file}");
    let again: T = serde_json::from_str(&back).unwrap_or_else(|e| panic!("{file}, again: {e}"));
    assert_eq!(written(&again), back, "{file}: Rust's own text");
    for member in ["broll", "broll_ideas", "join_zoom"] {
        assert!(!back.contains(member), "{file} gained {member}");
    }
    record
}

#[test]
fn both_edits_read_and_write_back_with_no_broll() {
    for file in ["clip-edit-untouched.json", "clip-edit.json"] {
        let record: Versioned<EditsRecord> = round_trip(file);
        assert_eq!(record.schema_version, 1);
        let edit = record.value.edit_state;
        assert!(edit.broll.is_empty() && edit.broll_ideas.is_empty() && !edit.join_zoom);
        assert!(!edit.look.is_none() && !edit.sound.is_none(), "{file}");
    }
}

#[test]
fn the_plan_reads_and_writes_back_beside_its_music_answer() {
    let record: Versioned<PlanRecord> = round_trip("clip-plan.json");
    assert_eq!(record.value.plan.catalog, 4);
    assert_eq!(record.value.catalog, 2);
    assert_eq!(record.value.music.tracks.len(), 2);
}

#[test]
fn the_clip_s_the_short_s_and_the_source_s_records_read_and_write_back() {
    let clip: Versioned<ClipRecord> = round_trip("clip-record.json");
    assert!(clip.value.short.is_none());
    let short: Versioned<ClipRecord> = round_trip("short-record.json");
    let parts = short.value.short.expect("a short's record");
    assert_eq!(parts.assembly.parts().len(), 2);
    let _: Versioned<SourceRecord> = round_trip("source-record.json");
}

#[test]
fn an_edit_with_all_three_members_reads_back_equal_and_appends_them() {
    let before: Versioned<EditsRecord> = round_trip("clip-edit.json");
    let before = before.value.edit_state;
    let at = |start, end| BrollAt::Words {
        start: WordIdx::new(start),
        end: WordIdx::new(end),
    };
    let edit = EditState {
        broll: vec![Broll {
            id: "00ff00ff00ff00ff".to_owned(),
            at: at(4, 9),
            asset: AssetRef {
                id: "0123456789abcdef".to_owned(),
                picture: false,
                width: Px::new(1080),
                height: Px::new(1920),
                rotation: Rotation::R90,
                duration: DurMs::new(6000),
                start: DurMs::new(700),
            },
            fit: BrollFit::Whole,
            by: PlacedBy::Ai,
            off: true,
        }],
        broll_ideas: vec![BrollIdea {
            at: at(12, 15),
            search: "city at night".to_owned(),
        }],
        join_zoom: true,
        ..before.clone()
    };
    let json = serde_json::to_string(&edit).unwrap();
    assert_eq!(serde_json::from_str::<EditState>(&json).unwrap(), edit);
    // The three stand after every member of before, whose bytes did not move.
    let old = serde_json::to_string(&before).unwrap();
    let same = old.strip_suffix('}').unwrap();
    let added = json
        .strip_prefix(same)
        .expect("the members of before, unmoved");
    assert!(added.starts_with(r#","broll":[{"id":"00ff"#), "{added}");
    assert!(added.ends_with(r#","join_zoom":true}"#), "{added}");
    // Emptied again, it is the record of before, byte for byte: so is its hash and its export's key.
    let emptied = EditState {
        broll: Vec::new(),
        broll_ideas: Vec::new(),
        join_zoom: false,
        ..edit
    };
    assert_eq!(serde_json::to_string(&emptied).unwrap(), old);
}
