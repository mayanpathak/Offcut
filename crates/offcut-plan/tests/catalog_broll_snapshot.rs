//! V6.8 (plan §11, D-869, P404): prompt 4b, pinned. Four snapshots:
//! `system_prompt@v4b`, `output_schema@v4b` and their `-cuts` forms, each
//! over prompt 4m (what a page with `layers` and `music` gets), with two
//! labelled clips and stock. Prompts 2, 3, 4 and 4m keep their own snapshots,
//! untouched: a change to prompt 4b fails here only. A changed snapshot is
//! read before it is accepted, and named in the changelog.

#![cfg(feature = "prompt")]
#![allow(
    clippy::unwrap_used,
    clippy::expect_used,
    clippy::panic,
    clippy::indexing_slicing
)]

use offcut_plan::prompt_broll::{ClipLine, moments, output_schema_v4b, system_prompt_v4b};
use offcut_plan::prompt_music::{output_schema_v4m, system_prompt_v4m};

/// The longest search, `BROLL_QUERY_CHARS` of the API types.
const SEARCH_CHARS: usize = 40;

const CLIPS: [ClipLine<'static>; 2] = [
    ClipLine {
        alias: "a1",
        picture: false,
        label: "city at night",
    },
    ClipLine {
        alias: "a2",
        picture: true,
        label: "मेरा ऑफिस",
    },
];

fn name(output: &str, cuts: bool) -> String {
    let cuts = if cuts { "-cuts" } else { "" };
    format!("{output}@v4b{cuts}")
}

fn system(cuts: bool) -> String {
    system_prompt_v4b(system_prompt_v4m(cuts), &CLIPS, true, moments(45_000))
}

fn schema(cuts: bool) -> serde_json::Value {
    output_schema_v4b(
        output_schema_v4m(cuts),
        &["a1", "a2"],
        true,
        moments(45_000),
        SEARCH_CHARS,
    )
}

#[test]
fn the_system_prompt() {
    insta::assert_snapshot!(name("system_prompt", false), system(false));
}

#[test]
fn the_system_prompt_with_cuts() {
    insta::assert_snapshot!(name("system_prompt", true), system(true));
}

#[test]
fn the_output_schema() {
    insta::assert_json_snapshot!(name("output_schema", false), schema(false));
}

#[test]
fn the_output_schema_with_cuts() {
    insta::assert_json_snapshot!(name("output_schema", true), schema(true));
}

/// Prompt 4m's text is the start of prompt 4b's, unchanged.
#[test]
fn prompt_4b_starts_with_prompt_4m() {
    for cuts in [false, true] {
        assert!(system(cuts).starts_with(&system_prompt_v4m(cuts)));
    }
}
