//! V6.8 (P404, plan §11, D-869): prompt 4b, the B-roll ask. One paragraph
//! and one schema member, put at the very end of whatever prompt the request
//! already gets (2, 3, 4 or 4m), and only when the request carries `broll`.
//! The other prompt files are not edited and their snapshots do not move.
//! Snapshots: `@v4b` and `@v4b-cuts` (`tests/catalog_broll_snapshot.rs`).
//!
//! The count (`moments`) is outside the feature `prompt`, so that
//! `offcut-scene`, which reads this crate without it, checks in its own test
//! that it is the count of its placement rules (`layers::config::ai_most`).

#[cfg(feature = "prompt")]
use std::fmt::Write as _;

#[cfg(feature = "prompt")]
use serde_json::{Value, json};

/// The AI's count of plan §8 (W-4): one for every 12 s, rounded down.
pub const ONE_EVERY_MS: u32 = 12_000;
/// At least one from 10 s on.
pub const ONE_FROM_MS: u32 = 10_000;
/// At most four in a short.
pub const MOST: usize = 4;

/// How many moments the model may choose for a short of `duration_ms`: the
/// count of `offcut-scene`'s `layers::config::ai_most`, which places them.
pub fn moments(duration_ms: u32) -> usize {
    let at_least = usize::from(duration_ms >= ONE_FROM_MS);
    usize::try_from(duration_ms / ONE_EVERY_MS)
        .unwrap_or(MOST)
        .clamp(at_least, MOST)
}

/// The paragraph's opening (§11).
#[cfg(feature = "prompt")]
pub const BROLL_OPENING: &str =
    "B-ROLL. For a few moments the viewer can see something else instead of the speaker.";

/// The sentence of the person's clips; their list follows the paragraph.
#[cfg(feature = "prompt")]
pub const BROLL_CLIPS: &str = "Where the label of one of the person's clips names what the words are about, name that clip by its alias from the list below. A label that only shares a mood, a time of day or one word with them does not fit: never use it. Use each clip at most once.";

/// The sentence of stock, only when the request allows it.
#[cfg(feature = "prompt")]
pub const BROLL_STOCK: &str = "Where the words name a thing, a place or an action one can film, and no clip fits, give a search of 1 to 4 plain English words for a stock video.";

/// The rules of the words, and how to write a row.
#[cfg(feature = "prompt")]
pub const BROLL_WORDS: &str = "Give the words it covers: 3 to 12 words in one sentence, as `words: [start, end]`, where start is its first word and end is one past its last. Never the first sentence, where the hook is on screen, nor the last. Never words that another item of your plan uses for a card.";

/// The paragraph's last line.
#[cfg(feature = "prompt")]
pub const BROLL_EMPTY: &str = "Most talks have such moments: use the ones that fit. Return an empty list only if the words name nothing one could show.";

/// The heading of the clips' list.
#[cfg(feature = "prompt")]
pub const CLIPS_HEADING: &str = "The person's clips (alias, kind, label):";

/// One labelled clip as the prompt lists it: its alias, `video` or
/// `picture`, and its label written as a JSON string, so that no label can
/// end the line or the quotes.
#[cfg(feature = "prompt")]
#[derive(Clone, Copy, Debug)]
pub struct ClipLine<'a> {
    pub alias: &'a str,
    pub picture: bool,
    pub label: &'a str,
}

/// Prompt 4b's text: `before`, then the paragraph, with the clips' sentence
/// when there are clips, the stock sentence when `stock`, and the clips'
/// list. `most` is `moments` of the short's duration.
#[cfg(feature = "prompt")]
pub fn system_prompt_v4b(
    before: String,
    clips: &[ClipLine<'_>],
    stock: bool,
    most: usize,
) -> String {
    let mut out = before;
    if !out.ends_with('\n') {
        out.push('\n');
    }
    let _ = write!(out, "\n{BROLL_OPENING} Choose at most {most} moments.");
    if !clips.is_empty() {
        let _ = write!(out, " {BROLL_CLIPS}");
    }
    if stock {
        let _ = write!(out, " {BROLL_STOCK}");
    }
    let _ = write!(out, " {BROLL_WORDS}\n{BROLL_EMPTY}\n");
    if !clips.is_empty() {
        let _ = write!(out, "\n{CLIPS_HEADING}\n");
        for clip in clips {
            let kind = if clip.picture { "picture" } else { "video" };
            let label = serde_json::to_string(clip.label).unwrap_or_default();
            let _ = writeln!(out, "{} {kind} {label}", clip.alias);
        }
    }
    out
}

/// Prompt 4b's schema: `before` with one member more, `broll`, a list of at
/// most `most` rows, each the words and either a clip's alias (one of
/// `aliases`) or, with `stock`, a search of at most `search_chars`.
#[cfg(feature = "prompt")]
pub fn output_schema_v4b(
    before: Value,
    aliases: &[&str],
    stock: bool,
    most: usize,
    search_chars: usize,
) -> Value {
    let words = json!({
        "type": "array",
        "items": { "type": "integer", "minimum": 0 },
        "minItems": 2,
        "maxItems": 2
    });
    let mut kinds: Vec<Value> = Vec::new();
    if !aliases.is_empty() {
        kinds.push(json!({
            "type": "object",
            "additionalProperties": false,
            "required": ["words", "clip"],
            "properties": { "words": words.clone(), "clip": { "type": "string", "enum": aliases } }
        }));
    }
    if stock {
        kinds.push(json!({
            "type": "object",
            "additionalProperties": false,
            "required": ["words", "search"],
            "properties": {
                "words": words,
                "search": { "type": "string", "minLength": 1, "maxLength": search_chars }
            }
        }));
    }
    let broll = json!({ "type": "array", "maxItems": most, "items": { "anyOf": kinds } });
    let mut schema = before;
    if let Some(Value::Object(properties)) = schema.get_mut("properties") {
        properties.insert("broll".to_owned(), broll);
    }
    schema
}

#[cfg(test)]
mod tests {
    #![allow(clippy::unwrap_used, clippy::indexing_slicing)]

    use super::*;

    #[test]
    fn the_count_is_one_for_every_12_s_at_least_1_from_10_s_and_at_most_4() {
        assert_eq!(moments(9_999), 0);
        assert_eq!(moments(10_000), 1);
        assert_eq!(moments(23_999), 1);
        assert_eq!(moments(24_000), 2);
        assert_eq!(moments(47_999), 3);
        assert_eq!(moments(48_000), 4);
        assert_eq!(moments(u32::MAX), 4);
    }

    #[cfg(feature = "prompt")]
    #[test]
    fn prompt_4b_is_the_prompt_before_then_the_paragraph_at_the_very_end() {
        let clips = [ClipLine {
            alias: "a1",
            picture: false,
            label: "my \"office\"\nnew line",
        }];
        let text = system_prompt_v4b("Prompt before.".to_owned(), &clips, true, 3);
        assert!(text.starts_with("Prompt before.\n\nB-ROLL. "));
        assert!(text.contains("Choose at most 3 moments."));
        assert!(text.contains(BROLL_CLIPS) && text.contains(BROLL_STOCK));
        assert!(
            text.ends_with("a1 video \"my \\\"office\\\"\\nnew line\"\n"),
            "{text}"
        );
        assert_eq!(text.lines().filter(|l| l.starts_with("a1 ")).count(), 1);

        let stock_only = system_prompt_v4b("P\n".to_owned(), &[], true, 2);
        assert!(!stock_only.contains(BROLL_CLIPS) && !stock_only.contains(CLIPS_HEADING));
        assert!(stock_only.ends_with(&format!("{BROLL_EMPTY}\n")));
        let clips_only = system_prompt_v4b("P\n".to_owned(), &clips, false, 2);
        assert!(!clips_only.contains(BROLL_STOCK));
    }

    #[cfg(feature = "prompt")]
    #[test]
    fn the_schema_is_the_one_before_with_broll_added() {
        let before = json!({ "type": "object", "properties": { "items": { "type": "array" } } });
        let schema = output_schema_v4b(before.clone(), &["a1", "a2"], true, 4, 40);
        let broll = &schema["properties"]["broll"];
        assert_eq!(broll["maxItems"], json!(4));
        assert_eq!(broll["items"]["anyOf"].as_array().unwrap().len(), 2);
        assert_eq!(
            broll["items"]["anyOf"][0]["properties"]["clip"]["enum"],
            json!(["a1", "a2"])
        );
        assert_eq!(
            broll["items"]["anyOf"][1]["properties"]["search"]["maxLength"],
            json!(40)
        );
        let mut rest = schema.clone();
        rest["properties"].as_object_mut().unwrap().remove("broll");
        assert_eq!(rest, before);
        let stock_only = output_schema_v4b(before, &[], true, 1, 40);
        assert_eq!(
            stock_only["properties"]["broll"]["items"]["anyOf"]
                .as_array()
                .unwrap()
                .len(),
            1
        );
    }
}
