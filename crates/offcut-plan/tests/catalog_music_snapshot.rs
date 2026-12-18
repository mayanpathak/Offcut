//! V6.7 (v6.7implementation D-749, P347): prompt 4m, pinned. Five snapshots:
//! `system_prompt@v4m`, `output_schema@v4m`, their `-cuts` forms, and
//! `user_message@v4m` (the "Speech signals" block for a fixed
//! `SpeechSignals`). Prompt 4's four snapshots (`catalog_look_snapshot.rs`)
//! are not touched: a change to prompt 4m fails here only. A changed snapshot
//! is read before it is accepted, and named in the changelog.

#![cfg(feature = "prompt")]
#![allow(
    clippy::unwrap_used,
    clippy::expect_used,
    clippy::panic,
    clippy::indexing_slicing
)]

use offcut_plan::prompt_music::{output_schema_v4m, signals_block, system_prompt_v4m};
use offcut_types::SpeechSignals;

fn name(output: &str, cuts: bool) -> String {
    let cuts = if cuts { "-cuts" } else { "" };
    format!("{output}@v4m{cuts}")
}

#[test]
fn the_system_prompt() {
    insta::assert_snapshot!(name("system_prompt", false), system_prompt_v4m(false));
}

#[test]
fn the_system_prompt_with_cuts() {
    insta::assert_snapshot!(name("system_prompt", true), system_prompt_v4m(true));
}

#[test]
fn the_output_schema() {
    insta::assert_json_snapshot!(name("output_schema", false), output_schema_v4m(false));
}

#[test]
fn the_output_schema_with_cuts() {
    insta::assert_json_snapshot!(name("output_schema", true), output_schema_v4m(true));
}

#[test]
fn the_user_message_s_signals_block() {
    let signals = SpeechSignals {
        pace_wpm: 168.0,
        pause_share: 0.09,
        loudness_range_lu: Some(6.2),
        emphasis_share: 0.11,
        pitch_share: 0.14,
    };
    insta::assert_snapshot!("user_message@v4m", signals_block(&signals));
}
