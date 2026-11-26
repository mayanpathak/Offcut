//! (V6.4) The Director's three texts, pinned (v6.4implementation §8.2): the
//! system prompt, the output schema, and the user message of the reference
//! clip's real Groq answer through `shorts_request_of`. Each snapshot's name
//! carries `SHORTS_PROMPT_VERSION` (`shorts_system_prompt@v1`): a change fails
//! against the old file, and a new version needs new files. A changed
//! snapshot is read before it is accepted and named in the changelog.

#![cfg(feature = "prompt")]
#![allow(
    clippy::unwrap_used,
    clippy::expect_used,
    clippy::panic,
    clippy::indexing_slicing
)]

use std::path::PathBuf;

use offcut_plan::shorts_prompt::{
    SHORTS_PROMPT_VERSION, shorts_output_schema, shorts_system_prompt, shorts_user_message,
};
use offcut_plan::shorts_request_of;
use offcut_text::{RawWord, normalize_transcript};
use offcut_types::SilenceProfile;

fn name(output: &str) -> String {
    format!("{output}@v{SHORTS_PROMPT_VERSION}")
}

#[test]
fn the_shorts_system_prompt() {
    insta::assert_snapshot!(name("shorts_system_prompt"), shorts_system_prompt());
}

#[test]
fn the_shorts_output_schema() {
    insta::assert_json_snapshot!(name("shorts_output_schema"), shorts_output_schema());
}

#[test]
fn the_shorts_user_message_on_the_reference_clip() {
    let path = PathBuf::from(env!("CARGO_MANIFEST_DIR"))
        .join("../../web/tests-e2e/fixtures/cloud/speech_60s_portrait.json");
    let answer: serde_json::Value = serde_json::from_slice(&std::fs::read(path).unwrap()).unwrap();
    let raw: Vec<RawWord> = answer["words"]
        .as_array()
        .unwrap()
        .iter()
        .map(|w| RawWord {
            text: w["text"].as_str().unwrap().to_owned(),
            start_ms: w["start_ms"].as_u64().unwrap() as u32,
            end_ms: w["end_ms"].as_u64().unwrap() as u32,
            confidence: 1.0,
        })
        .filter(|w| w.end_ms <= 60_000)
        .collect();
    let t = normalize_transcript(raw, "groq:test");
    // A profile sounding over the words, louder in every third sentence.
    let mut rms = vec![-90.0f32; 6_000];
    for (i, s) in t.sentences.iter().enumerate() {
        let level = if i % 3 == 0 { -14.0 } else { -22.0 };
        for w in &t.words[s.words.start.get() as usize..s.words.end.get() as usize] {
            for k in (w.start_ms.get() / 10)..(w.end_ms.get() / 10) {
                rms[k as usize] = level;
            }
        }
    }
    let r = shorts_request_of(&t, &SilenceProfile { rms_db_10ms: rms });
    insta::assert_snapshot!(name("shorts_user_message"), shorts_user_message(&r));
}
