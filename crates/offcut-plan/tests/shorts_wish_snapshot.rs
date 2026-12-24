//! (V6.9, D-920; v6.9implementation §11) The Director's prompt with a wish,
//! pinned beside today's, which does not change: the one system text of
//! `@w1`, and its user message on the reference clip's request with every
//! part of a wish present. Each snapshot's name carries
//! `SHORTS_WISH_PROMPT_VERSION` (`shorts_wish_system_prompt@w1`): a change
//! fails against the old file, and a new version needs new files. The
//! answer's schema is today's (`shorts_output_schema`), pinned by
//! `shorts_prompt_snapshot.rs`.
//!
//! (P448, D-936) Beside them the summary's three: the system text, the user
//! message and the schema of `@w1s` (`SHORTS_SUMMARY_PROMPT_VERSION`).

#![cfg(feature = "prompt")]
#![allow(
    clippy::unwrap_used,
    clippy::expect_used,
    clippy::panic,
    clippy::indexing_slicing
)]

use std::path::PathBuf;

use offcut_plan::shorts_prompt_wish::{
    SHORTS_SUMMARY_PROMPT_VERSION, SHORTS_WISH_PROMPT_VERSION, shorts_summary_output_schema,
    shorts_summary_system_prompt, shorts_summary_user_message, shorts_wish_system_prompt,
    shorts_wish_user_message,
};
use offcut_plan::shorts_request_of;
use offcut_text::{RawWord, normalize_transcript};
use offcut_types::ShortsRequest;
use offcut_types::{SentenceIdx, SentenceRange, ShortsWish, SilenceProfile, WishKind, WishLength};

fn name(output: &str) -> String {
    format!("{output}@{SHORTS_WISH_PROMPT_VERSION}")
}

#[test]
fn the_shorts_wish_system_prompt() {
    insta::assert_snapshot!(
        name("shorts_wish_system_prompt"),
        shorts_wish_system_prompt()
    );
}

fn summary_name(output: &str) -> String {
    format!("{output}@{SHORTS_SUMMARY_PROMPT_VERSION}")
}

#[test]
fn the_shorts_summary_system_prompt() {
    insta::assert_snapshot!(
        summary_name("shorts_wish_system_prompt"),
        shorts_summary_system_prompt()
    );
}

#[test]
fn the_shorts_summary_output_schema() {
    insta::assert_json_snapshot!(
        summary_name("shorts_wish_output_schema"),
        shorts_summary_output_schema()
    );
}

/// The reference clip's request for one summary, with a topic typed.
#[test]
fn the_shorts_summary_user_message_on_the_reference_clip() {
    let mut r = reference_request();
    r.want = 1;
    let wish = ShortsWish {
        kind: WishKind::Summary,
        topic: Some("editing by hand".to_owned()),
        text: None,
        length: None,
        have: Vec::new(),
    };
    insta::assert_snapshot!(
        summary_name("shorts_wish_user_message"),
        shorts_summary_user_message(&r, &wish)
    );
}

/// The same request as `shorts_prompt_snapshot.rs` builds.
fn reference_request() -> ShortsRequest {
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
    shorts_request_of(&t, &SilenceProfile { rms_db_10ms: rms })
}

/// The reference clip's request, with a made-up wish.
#[test]
fn the_shorts_wish_user_message_on_the_reference_clip() {
    let mut r = reference_request();
    r.want = 3;
    let range = |start, end| SentenceRange {
        start: SentenceIdx::new(start),
        end: SentenceIdx::new(end),
    };
    let wish = ShortsWish {
        kind: WishKind::Moments,
        topic: Some("editing by hand".to_owned()),
        text: Some("the part where the \"numbers\" come up".to_owned()),
        length: Some(WishLength::Under30),
        have: vec![range(0, 2), range(5, 6)],
    };
    insta::assert_snapshot!(
        name("shorts_wish_user_message"),
        shorts_wish_user_message(&r, &wish)
    );
}
