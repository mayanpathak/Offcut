//! V6.7 (P347, v6.7implementation D-749, §11): prompt 4m, prompt 4 with the
//! choice of music. `system_prompt_v4m` is `system_prompt_v4` (called, never
//! copied) plus one paragraph and the library table generated from
//! `music_library.rs`; `output_schema_v4m` is prompt 4's schema with `music`
//! as an object of an energy and 1 to 3 different ids. `signals_block` is the
//! "Speech signals" block the server writes into the user message (D-746).
//! Prompt 4 and its snapshots do not move. Snapshots: `@v4m`, `@v4m-cuts`
//! and `user_message@v4m` (`tests/catalog_music_snapshot.rs`).

use std::fmt::Write as _;

use offcut_types::{MUSIC_TRACKS_MAX, MusicEnergy, SpeechSignals};
use serde_json::{Value, json};

use crate::music_library::{MUSIC_LIBRARY, library};
use crate::prompt::{output_schema_v4, system_prompt_v4};
use crate::signals::{
    emphasis_word, mood_by_rules, pace_word, pauses_word, pitch_word, range_word,
};

/// The paragraph after prompt 4's text (§11).
pub const MUSIC_PARAGRAPH: &str = "Choose the background music. Below is the music library, one track a line: its id, its energy and what it sounds like. You will also get the speech signals the app measured on the speaker's voice: how fast they speak, how much they pause, how much their loudness and pitch move, and the mood those numbers suggest by themselves. Read the transcript for the topic and the feeling, read the signals for the delivery, and pick up to three tracks that fit both, best first. A calm or sad subject wants a calm track even from a fast speaker; an energetic pitch wants an upbeat one. Write `music` as `{ \"energy\": …, \"tracks\": [ids] }`, using only ids from the library.";

/// The heading of the library table.
pub const LIBRARY_HEADING: &str = "Music library (id | energy | sound):";

/// The energies in the schema's order.
const ENERGIES: [MusicEnergy; 3] = [MusicEnergy::Calm, MusicEnergy::Steady, MusicEnergy::Upbeat];

/// An energy as the answer writes it (`MusicEnergy`'s serde name).
pub fn energy_name(energy: MusicEnergy) -> &'static str {
    match energy {
        MusicEnergy::Calm => "calm",
        MusicEnergy::Steady => "steady",
        MusicEnergy::Upbeat => "upbeat",
    }
}

/// The library this code ships, one track a line: `id | energy | about`.
fn library_table() -> String {
    let mut out = format!("{LIBRARY_HEADING}\n");
    for track in library(MUSIC_LIBRARY).unwrap_or_default() {
        let _ = writeln!(
            out,
            "{} | {} | {}",
            track.id,
            energy_name(track.energy),
            track.about
        );
    }
    out
}

/// Prompt 4m's instructions: prompt 4's (with its cuts paragraph when `cuts`),
/// then the music paragraph and the library table. Snapshots
/// `system_prompt@v4m` and `system_prompt@v4m-cuts`.
pub fn system_prompt_v4m(cuts: bool) -> String {
    let mut out = system_prompt_v4(cuts);
    if !out.ends_with('\n') {
        out.push('\n');
    }
    let _ = write!(out, "\n{MUSIC_PARAGRAPH}\n\n{}", library_table());
    out
}

/// Prompt 4m's schema: prompt 4's, with `music` an object of `energy` (one of
/// the three) and `tracks` (1 to `MUSIC_TRACKS_MAX` different ids of the
/// library). Snapshots `output_schema@v4m` and `output_schema@v4m-cuts`.
pub fn output_schema_v4m(cuts: bool) -> Value {
    let ids: Vec<&str> = library(MUSIC_LIBRARY)
        .unwrap_or_default()
        .iter()
        .map(|t| t.id)
        .collect();
    let energies: Vec<&str> = ENERGIES.iter().copied().map(energy_name).collect();
    let music = json!({
        "type": "object",
        "additionalProperties": false,
        "required": ["energy", "tracks"],
        "properties": {
            "energy": { "type": "string", "enum": energies },
            "tracks": {
                "type": "array",
                "items": { "type": "string", "enum": ids },
                "minItems": 1,
                "maxItems": MUSIC_TRACKS_MAX,
                "uniqueItems": true
            }
        }
    });
    let mut schema = output_schema_v4(cuts);
    if let Some(Value::Object(properties)) = schema.get_mut("properties") {
        properties.insert("music".to_owned(), music);
    }
    schema
}

/// A share as a whole percentage.
fn percent(share: f32) -> String {
    format!("{:.0}%", share * 100.0)
}

/// The user message's "Speech signals" block (§11): the five signals, each
/// with its band word, and the mood the rules alone would choose. A missing
/// loudness range reads "loudness range: not measured".
pub fn signals_block(s: &SpeechSignals) -> String {
    let range = match s.loudness_range_lu {
        Some(lra) => format!("loudness range {lra:.1} LU ({})", range_word(lra)),
        None => "loudness range: not measured".to_owned(),
    };
    format!(
        "Speech signals: {:.0} words a minute ({}); pauses {} of the time ({}); {range}; emphasis on {} of words ({}); pitch moves on {} of words ({}). The rules alone would choose: {}.\n",
        s.pace_wpm,
        pace_word(s.pace_wpm),
        percent(s.pause_share),
        pauses_word(s.pause_share),
        percent(s.emphasis_share),
        emphasis_word(s.emphasis_share),
        percent(s.pitch_share),
        pitch_word(s.pitch_share),
        energy_name(mood_by_rules(s)),
    )
}

#[cfg(test)]
mod tests {
    #![allow(clippy::unwrap_used, clippy::indexing_slicing)]

    use super::*;

    fn signals(lra: Option<f32>) -> SpeechSignals {
        SpeechSignals {
            pace_wpm: 228.4,
            pause_share: 0.091,
            loudness_range_lu: lra,
            emphasis_share: 0.11,
            pitch_share: 0.14,
        }
    }

    #[test]
    fn prompt_4m_is_prompt_4_then_the_paragraph_and_the_table() {
        for cuts in [false, true] {
            let v4 = system_prompt_v4(cuts);
            let v4m = system_prompt_v4m(cuts);
            assert!(v4m.starts_with(&v4));
            let added = &v4m[v4.len()..];
            assert!(added.contains(MUSIC_PARAGRAPH));
            let tracks = library(MUSIC_LIBRARY).unwrap();
            for t in tracks {
                let line = format!("{} | {} | {}", t.id, energy_name(t.energy), t.about);
                assert_eq!(added.lines().filter(|l| *l == line).count(), 1, "{line}");
            }
        }
    }

    #[test]
    fn the_schema_is_prompt_4_s_but_for_music() {
        for cuts in [false, true] {
            let mut v4m = output_schema_v4m(cuts);
            let music = v4m["properties"]["music"].clone();
            assert_eq!(
                music["properties"]["tracks"]["items"]["enum"]
                    .as_array()
                    .unwrap()
                    .len(),
                11
            );
            assert_eq!(music["properties"]["tracks"]["maxItems"], json!(3));
            assert_eq!(
                music["properties"]["energy"]["enum"],
                json!(["calm", "steady", "upbeat"])
            );
            v4m["properties"]["music"] = json!({ "type": "null" });
            assert_eq!(v4m, output_schema_v4(cuts));
        }
    }

    #[test]
    fn the_energy_names_are_the_serde_names() {
        for e in ENERGIES {
            assert_eq!(serde_json::to_value(e).unwrap(), json!(energy_name(e)));
        }
    }

    #[test]
    fn the_block_reads_each_signal_and_the_rules_mood() {
        assert_eq!(
            signals_block(&signals(Some(6.24))),
            "Speech signals: 228 words a minute (fast); pauses 9% of the time (few); loudness range 6.2 LU (steady); emphasis on 11% of words (lively); pitch moves on 14% of words (expressive). The rules alone would choose: upbeat.\n"
        );
        assert!(signals_block(&signals(None)).contains("; loudness range: not measured;"));
    }
}
