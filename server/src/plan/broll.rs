//! V6.8 (P404, plan §6.6, §11, D-868 to D-871): the B-roll ask in the same
//! `/plan` call. A request that carries `broll` gets prompt 4b, the paragraph
//! and the schema member at the very end of whatever prompt it already gets;
//! the model's `broll` is taken out of the answer before today's parse,
//! which reads the rest as it always has. The take-out is lenient: a missing
//! or malformed `broll` gives no row, and a wrong row is dropped; never a
//! retry note, a second call or `PlanInvalid` (D-870). A request without
//! `broll` never reaches anything here but `accepts`: its texts and its
//! answer are today's, byte for byte. Nothing here logs a label, a word or
//! the model's text (D-464, plan §15.4).

use std::collections::HashSet;

use offcut_api_types::{BROLL_QUERY_CHARS, BrollAsk, BrollClipKind, BrollPick};
use offcut_plan::prompt_broll::{ClipLine, moments, output_schema_v4b, system_prompt_v4b};
use offcut_types::{DurMs, WordIdx};
use serde_json::Value;

use crate::plan::music::Texts;

/// The most labelled clips a request may name (D-868), else 400.
pub const BROLL_CLIPS_MOST: usize = 50;
/// The longest label, in characters: the box's `LABEL_CHARS` (D-871), else 400.
pub const BROLL_LABEL_CHARS: usize = 40;
/// The longest alias: `a` and up to two digits.
const ALIAS_CHARS: usize = 3;
/// The most rows an answer keeps, in its order (plan §6.6).
pub const BROLL_ROWS_MOST: usize = 6;
/// The most words in a search (D-871).
pub const SEARCH_WORDS_MOST: usize = 4;

/// An alias as the page makes one: `a` then one or two digits.
fn is_alias(alias: &str) -> bool {
    let digits = alias.strip_prefix('a').unwrap_or_default();
    alias.len() <= ALIAS_CHARS && !digits.is_empty() && digits.bytes().all(|b| b.is_ascii_digit())
}

/// A label the prompt may hold: 1 to 40 characters, not only spaces, no
/// control character (a line break would end the clips' list).
fn is_label(label: &str) -> bool {
    let chars = label.chars().count();
    chars <= BROLL_LABEL_CHARS && !label.trim().is_empty() && !label.chars().any(char::is_control)
}

/// Whether the request's `broll` may be answered: none, or at most 50 clips,
/// each with a good alias of its own and a good label. Anything else is the
/// route's 400, before any call.
pub fn accepts(ask: Option<&BrollAsk>) -> bool {
    let Some(ask) = ask else {
        return true;
    };
    let mut seen = HashSet::new();
    ask.clips.len() <= BROLL_CLIPS_MOST
        && ask
            .clips
            .iter()
            .all(|c| is_alias(&c.alias) && seen.insert(c.alias.as_str()) && is_label(&c.label))
}

/// The texts of a request that carries `broll`: `before` with prompt 4b's
/// paragraph and schema member at the very end. An ask with nothing to offer
/// (no clip and no stock), or a short too short for any (`moments` is 0),
/// keeps `before` as it is.
pub fn texts_for(ask: &BrollAsk, duration: DurMs, before: Texts) -> Texts {
    let most = moments(duration.get());
    if most == 0 || (ask.clips.is_empty() && !ask.stock) {
        return before;
    }
    let lines: Vec<ClipLine<'_>> = ask
        .clips
        .iter()
        .map(|c| ClipLine {
            alias: &c.alias,
            picture: c.kind == BrollClipKind::Picture,
            label: &c.label,
        })
        .collect();
    let aliases: Vec<&str> = ask.clips.iter().map(|c| c.alias.as_str()).collect();
    let (system, schema, user) = before;
    (
        system_prompt_v4b(system, &lines, ask.stock, most),
        output_schema_v4b(schema, &aliases, ask.stock, most, BROLL_QUERY_CHARS),
        user,
    )
}

/// A row's words: two whole numbers, `start` before `end`, `end` at most the
/// transcript's word count.
fn words_of(value: Option<&Value>, words: usize) -> Option<[WordIdx; 2]> {
    let pair = value?.as_array()?;
    let [start, end] = pair.as_slice() else {
        return None;
    };
    let start = u32::try_from(start.as_u64()?).ok()?;
    let end = u32::try_from(end.as_u64()?).ok()?;
    let fits = usize::try_from(end).is_ok_and(|end| end <= words);
    (start < end && fits).then_some([WordIdx::new(start), WordIdx::new(end)])
}

/// A search as D-871 allows it: 1 to 4 plain English words (letters, a
/// hyphen or an apostrophe inside), at most 40 characters, written with
/// single spaces. Anything else is `None`.
fn search_of(written: &str) -> Option<String> {
    let parts: Vec<&str> = written.split_whitespace().collect();
    let plain = |word: &&str| {
        word.chars()
            .all(|c| c.is_ascii_alphabetic() || c == '-' || c == '\'')
            && word.chars().any(|c| c.is_ascii_alphabetic())
    };
    let search = parts.join(" ");
    let ok = (1..=SEARCH_WORDS_MOST).contains(&parts.len())
        && parts.iter().all(plain)
        && search.len() <= BROLL_QUERY_CHARS;
    ok.then_some(search)
}

/// One row of the answer, or `None` when it is wrong: an unknown alias, a bad
/// range, a bad search, a search when `stock` is false, or both or neither.
fn row_of(value: &Value, ask: &BrollAsk, words: usize) -> Option<BrollPick> {
    let fields = value.as_object()?;
    let range = words_of(fields.get("words"), words)?;
    match (fields.get("clip"), fields.get("search")) {
        (Some(clip), None) => {
            let alias = clip.as_str()?;
            ask.clips
                .iter()
                .any(|c| c.alias == alias)
                .then(|| BrollPick {
                    words: range,
                    clip: Some(alias.to_owned()),
                    search: None,
                })
        }
        (None, Some(search)) if ask.stock => Some(BrollPick {
            words: range,
            clip: None,
            search: Some(search_of(search.as_str()?)?),
        }),
        _ => None,
    }
}

/// The answer's `broll`, read leniently: a list whose right rows are kept in
/// order, at most `BROLL_ROWS_MOST`. Anything else is no row.
pub fn broll_rows(value: Option<&Value>, ask: &BrollAsk, words: usize) -> Vec<BrollPick> {
    let Some(list) = value.and_then(Value::as_array) else {
        return Vec::new();
    };
    list.iter()
        .filter_map(|row| row_of(row, ask, words))
        .take(BROLL_ROWS_MOST)
        .collect()
}

/// The model's text with its `broll` taken out, and the rows read from it.
/// A request that did not ask comes back as it is with no rows (`None`): its
/// answer is today's. A request that asked always gets rows, an empty list
/// when none was right; a text that is not one JSON object comes back as it
/// is, for today's parse to read, and fail, as before.
pub fn take_broll(
    text: String,
    ask: Option<&BrollAsk>,
    words: usize,
) -> (String, Option<Vec<BrollPick>>) {
    let Some(ask) = ask else {
        return (text, None);
    };
    let Ok(Value::Object(mut fields)) = serde_json::from_str::<Value>(&text) else {
        return (text, Some(Vec::new()));
    };
    let rows = broll_rows(fields.get("broll"), ask, words);
    fields.remove("broll");
    match serde_json::to_string(&Value::Object(fields)) {
        Ok(rest) => (rest, Some(rows)),
        Err(_) => (text, Some(Vec::new())),
    }
}

#[cfg(test)]
mod tests {
    #![allow(clippy::unwrap_used, clippy::indexing_slicing)]

    use offcut_api_types::BrollClip;
    use offcut_plan::prompt::{output_schema_v4, system_prompt_v4};
    use serde_json::json;

    use super::*;

    fn clip(alias: &str, label: &str) -> BrollClip {
        BrollClip {
            alias: alias.to_owned(),
            kind: BrollClipKind::Video,
            label: label.to_owned(),
        }
    }

    fn ask(stock: bool) -> BrollAsk {
        BrollAsk {
            clips: vec![clip("a1", "my office"), clip("a2", "coffee")],
            stock,
        }
    }

    fn before() -> Texts {
        (
            system_prompt_v4(true),
            output_schema_v4(true),
            "DURATION 30000\n".to_owned(),
        )
    }

    #[test]
    fn the_limits_are_50_clips_and_labels_of_40_characters() {
        assert!(accepts(None));
        assert!(accepts(Some(&ask(true))));
        assert!(accepts(Some(&BrollAsk {
            clips: vec![],
            stock: true
        })));
        let fifty: Vec<BrollClip> = (1..=50)
            .map(|i| clip(&format!("a{i}"), "क्रिकेट का मैदान"))
            .collect();
        assert!(accepts(Some(&BrollAsk {
            clips: fifty.clone(),
            stock: false
        })));
        let mut fifty_one = fifty;
        fifty_one.push(clip("a51", "one more"));
        assert!(!accepts(Some(&BrollAsk {
            clips: fifty_one,
            stock: false
        })));
        let forty = "न".repeat(BROLL_LABEL_CHARS);
        assert!(accepts(Some(&BrollAsk {
            clips: vec![clip("a1", &forty)],
            stock: false
        })));
        let forty_one = "न".repeat(BROLL_LABEL_CHARS + 1);
        for bad in [
            clip("a1", &forty_one),
            clip("a1", ""),
            clip("a1", "   "),
            clip("a1", "two\nlines"),
            clip("b1", "office"),
            clip("a", "office"),
            clip("a100", "office"),
            clip("a1x", "office"),
        ] {
            assert!(
                !accepts(Some(&BrollAsk {
                    clips: vec![bad.clone()],
                    stock: false
                })),
                "{bad:?}"
            );
        }
        let twice = BrollAsk {
            clips: vec![clip("a1", "x"), clip("a1", "y")],
            stock: false,
        };
        assert!(!accepts(Some(&twice)));
    }

    #[test]
    fn the_texts_gain_the_paragraph_and_the_member_at_the_end_and_the_user_text_is_kept() {
        let (system, schema, user) = texts_for(&ask(true), DurMs::new(30_000), before());
        assert!(system.starts_with(&system_prompt_v4(true)));
        assert!(system.contains("Choose at most 2 moments."));
        assert!(system.ends_with("a1 video \"my office\"\na2 video \"coffee\"\n"));
        assert_eq!(user, "DURATION 30000\n");
        let mut rest = schema.clone();
        assert!(
            rest["properties"]
                .as_object_mut()
                .unwrap()
                .remove("broll")
                .is_some()
        );
        assert_eq!(rest, output_schema_v4(true));
    }

    #[test]
    fn an_ask_with_nothing_to_offer_or_too_short_a_short_keeps_the_texts() {
        let nothing = BrollAsk {
            clips: vec![],
            stock: false,
        };
        assert_eq!(texts_for(&nothing, DurMs::new(30_000), before()), before());
        assert_eq!(texts_for(&ask(true), DurMs::new(9_999), before()), before());
    }

    #[test]
    fn a_wrong_row_is_dropped_and_the_right_ones_kept_in_order() {
        let list = json!([
            { "words": [3, 7], "clip": "a1" },
            { "words": [8, 12], "search": "  city   at night " },
            { "words": [5, 9], "clip": "a9" },
            { "words": [9, 5], "clip": "a2" },
            { "words": [5, 5], "clip": "a2" },
            { "words": [5, 41], "clip": "a2" },
            { "words": [-1, 5], "clip": "a2" },
            { "words": [1.5, 5], "clip": "a2" },
            { "words": [5], "clip": "a2" },
            { "words": [1, 2, 3], "clip": "a2" },
            { "words": "5-9", "clip": "a2" },
            { "clip": "a2" },
            { "words": [5, 9] },
            { "words": [5, 9], "clip": "a2", "search": "office" },
            { "words": [5, 9], "clip": 2 },
            { "words": [5, 9], "search": "café latte" },
            { "words": [5, 9], "search": "one two three four five" },
            { "words": [5, 9], "search": "a".repeat(41) },
            { "words": [5, 9], "search": "" },
            { "words": [5, 9], "search": "<b>x</b>" },
            { "words": [5, 9], "search": "--" },
            "a2",
            null,
            { "words": [20, 25], "clip": "a2" }
        ]);
        let rows = broll_rows(Some(&list), &ask(true), 40);
        assert_eq!(
            rows,
            vec![
                BrollPick {
                    words: [WordIdx::new(3), WordIdx::new(7)],
                    clip: Some("a1".to_owned()),
                    search: None
                },
                BrollPick {
                    words: [WordIdx::new(8), WordIdx::new(12)],
                    clip: None,
                    search: Some("city at night".to_owned())
                },
                BrollPick {
                    words: [WordIdx::new(20), WordIdx::new(25)],
                    clip: Some("a2".to_owned()),
                    search: None
                },
            ]
        );
        // Without stock, a search is wrong.
        let rows = broll_rows(Some(&list), &ask(false), 40);
        assert_eq!(rows.len(), 2);
        assert!(rows.iter().all(|r| r.search.is_none()));
    }

    #[test]
    fn at_most_six_rows_are_kept() {
        let list: Vec<Value> = (0..9)
            .map(|i| json!({ "words": [i * 4, i * 4 + 3], "search": "sea" }))
            .collect();
        let rows = broll_rows(Some(&Value::Array(list)), &ask(true), 100);
        assert_eq!(rows.len(), BROLL_ROWS_MOST);
        assert_eq!(rows[5].words, [WordIdx::new(20), WordIdx::new(23)]);
    }

    #[test]
    fn a_broll_that_is_not_a_list_gives_no_row() {
        for garbage in [
            json!("city"),
            json!({ "words": [1, 4], "clip": "a1" }),
            json!(7),
            Value::Null,
        ] {
            assert!(
                broll_rows(Some(&garbage), &ask(true), 40).is_empty(),
                "{garbage}"
            );
        }
        assert!(broll_rows(None, &ask(true), 40).is_empty());
    }

    #[test]
    fn the_take_out_leaves_today_s_text_to_a_request_that_did_not_ask() {
        let text = r#"{"items":[],  "broll":[{"words":[1,4],"clip":"a1"}]}"#.to_owned();
        assert_eq!(take_broll(text.clone(), None, 10), (text, None));
    }

    #[test]
    fn the_take_out_removes_broll_and_reads_its_rows() {
        let text = r#"{"items":[1],"broll":[{"words":[1,4],"clip":"a1"}],"music":null}"#.to_owned();
        let (rest, rows) = take_broll(text, Some(&ask(false)), 10);
        let rest: Value = serde_json::from_str(&rest).unwrap();
        assert_eq!(rest, json!({ "items": [1], "music": null }));
        assert_eq!(rows.unwrap().len(), 1);
        let (rest, rows) = take_broll(r#"{"items":[]}"#.to_owned(), Some(&ask(false)), 10);
        assert_eq!(
            serde_json::from_str::<Value>(&rest).unwrap(),
            json!({ "items": [] })
        );
        assert_eq!(rows, Some(Vec::new()));
        let broken = "not json {".to_owned();
        assert_eq!(
            take_broll(broken.clone(), Some(&ask(true)), 10),
            (broken, Some(Vec::new()))
        );
    }
}
