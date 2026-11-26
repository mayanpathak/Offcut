//! (V6.4) The model's text to a `ShortsPlan` (v6.4implementation §10.1,
//! A-39), one short at a time, as V6.2's plan is read one item at a time: a
//! short that does not read (an unknown style, a part with no sentence) is
//! left out and counted, and the rest stand. No short read is a failure, and
//! the route takes its one retry.
//!
//! The server sets `format` and `source` itself and never reads them from the
//! model. `validate_shorts` stays the gate (INV-25): nothing here checks a
//! short against the transcript.

use offcut_types::{
    Label, PartDraft, PartRole, PlanSource, SHORTS_FORMAT, SentenceIdx, SentenceRange, ShortDraft,
    ShortStyle, ShortsPlan,
};
use serde::Deserialize;
use serde_json::Value;

pub use crate::plan::parse::ParseFailureKind;

/// A plan of shorts read from the model, and how many shorts did not read.
#[derive(Clone, Debug, PartialEq)]
pub struct ParsedShorts {
    pub plan: ShortsPlan,
    /// Logged as a count; a count alone holds nothing of the text.
    pub shorts_skipped: u32,
}

/// Why the answer is not a list of shorts. `detail` may quote the model's
/// text, so it goes back to the model on the retry and never to a log:
/// `Debug` shows the kind alone.
#[derive(Clone, PartialEq, Eq)]
pub struct ShortsParseFailure {
    pub kind: ParseFailureKind,
    detail: String,
}

impl ShortsParseFailure {
    fn new(kind: ParseFailureKind, detail: impl ToString) -> ShortsParseFailure {
        ShortsParseFailure {
            kind,
            detail: detail.to_string(),
        }
    }

    /// What the one retry appends to the user message.
    pub fn retry_note(&self) -> String {
        format!(
            "\n\nYour last answer could not be read as the list of shorts: {}. Answer again with \
             one JSON object that matches the schema.",
            self.detail
        )
    }
}

impl std::fmt::Debug for ShortsParseFailure {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        f.debug_struct("ShortsParseFailure")
            .field("kind", &self.kind)
            .finish_non_exhaustive()
    }
}

/// A short as the output schema writes it. Fields the schema does not name
/// are ignored; the client's validation decides what is kept.
#[derive(Deserialize)]
struct WrittenShort {
    title: String,
    style: ShortStyle,
    why: String,
    parts: Vec<WrittenPart>,
}

#[derive(Deserialize)]
struct WrittenPart {
    start: u32,
    end: u32,
    role: PartRole,
}

/// One written short as a draft, or `None` when it does not read.
fn short_of(value: Value) -> Option<ShortDraft> {
    let written: WrittenShort = serde_json::from_value(value).ok()?;
    if written.parts.is_empty() {
        return None;
    }
    let mut parts = Vec::with_capacity(written.parts.len());
    for part in written.parts {
        if part.start >= part.end {
            return None;
        }
        parts.push(PartDraft {
            sentences: SentenceRange {
                start: SentenceIdx::new(part.start),
                end: SentenceIdx::new(part.end),
            },
            role: part.role,
        });
    }
    Some(ShortDraft {
        title: Label::new(written.title),
        style: written.style,
        parts,
        why: Label::new(written.why),
    })
}

/// The shorts in `text`, with `source` and this build's format.
pub fn parse_shorts(text: &str, source: PlanSource) -> Result<ParsedShorts, ShortsParseFailure> {
    if text.trim().is_empty() {
        return Err(ShortsParseFailure::new(
            ParseFailureKind::Blank,
            "the answer was empty",
        ));
    }
    let value: Value = serde_json::from_str(text)
        .map_err(|error| ShortsParseFailure::new(ParseFailureKind::NotJson, error))?;
    let Value::Object(mut fields) = value else {
        return Err(ShortsParseFailure::new(
            ParseFailureKind::NotAnObject,
            "the answer is not one JSON object",
        ));
    };
    let Some(Value::Array(written)) = fields.remove("shorts") else {
        return Err(ShortsParseFailure::new(
            ParseFailureKind::NotAPlan,
            "shorts is not a list",
        ));
    };
    let count = written.len();
    let shorts: Vec<ShortDraft> = written.into_iter().filter_map(short_of).collect();
    if shorts.is_empty() {
        return Err(ShortsParseFailure::new(
            ParseFailureKind::NotAPlan,
            "no short in the list could be read: each needs a title, a style of the list, a why, \
             and parts with start < end and a role of the list",
        ));
    }
    let shorts_skipped = u32::try_from(count.saturating_sub(shorts.len())).unwrap_or(u32::MAX);
    Ok(ParsedShorts {
        plan: ShortsPlan {
            format: SHORTS_FORMAT,
            source,
            shorts,
        },
        shorts_skipped,
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    fn model() -> PlanSource {
        PlanSource::Model {
            provider: "fake".to_owned(),
            model: "m".to_owned(),
        }
    }

    const GOOD: &str = r#"{"shorts": [
        {"title": "The claim", "style": "story", "why": "One point.",
         "parts": [{"start": 3, "end": 6, "role": "hook"}, {"start": 40, "end": 44, "role": "payoff"}]},
        {"title": "Bad style", "style": "meme", "why": "x", "parts": [{"start": 1, "end": 2, "role": "body"}]},
        {"title": "Empty part", "style": "quote", "why": "x", "parts": [{"start": 5, "end": 5, "role": "body"}]},
        {"title": "No parts", "style": "quote", "why": "x", "parts": []},
        {"title": "Extra field", "style": "trivia", "why": "Odd fact.", "score": 9,
         "parts": [{"start": 10, "end": 12, "role": "body", "note": "x"}]}
    ], "format": 99, "source": {"kind": "rules"}}"#;

    #[test]
    fn each_short_is_read_alone_and_the_server_sets_format_and_source() {
        let parsed = parse_shorts(GOOD, model()).unwrap();
        assert_eq!(parsed.shorts_skipped, 3);
        assert_eq!(parsed.plan.format, SHORTS_FORMAT);
        assert_eq!(parsed.plan.source, model());
        let titles: Vec<&str> = parsed
            .plan
            .shorts
            .iter()
            .map(|s| s.title.as_str())
            .collect();
        assert_eq!(titles, ["The claim", "Extra field"]);
        let first = &parsed.plan.shorts[0];
        assert_eq!(first.parts.len(), 2);
        assert_eq!(first.parts[1].sentences.start, SentenceIdx::new(40));
        assert_eq!(first.parts[1].role, PartRole::Payoff);
    }

    #[test]
    fn an_answer_with_no_readable_short_fails_by_its_kind() {
        let kinds = [
            ("  ", ParseFailureKind::Blank),
            ("not json", ParseFailureKind::NotJson),
            ("[1]", ParseFailureKind::NotAnObject),
            ("{\"items\": []}", ParseFailureKind::NotAPlan),
            ("{\"shorts\": {}}", ParseFailureKind::NotAPlan),
            ("{\"shorts\": []}", ParseFailureKind::NotAPlan),
            (
                r#"{"shorts": [{"title": "t", "style": "meme", "why": "w", "parts": []}]}"#,
                ParseFailureKind::NotAPlan,
            ),
        ];
        for (text, kind) in kinds {
            assert_eq!(
                parse_shorts(text, model()).unwrap_err().kind,
                kind,
                "{text}"
            );
        }
    }

    #[test]
    fn a_failure_shows_its_kind_alone_and_quotes_only_in_the_retry_note() {
        let failure = parse_shorts("{\"markermodeltext\": [", model()).unwrap_err();
        let shown = format!("{failure:?}");
        assert!(!shown.contains("markermodeltext"), "{shown}");
        assert!(failure.retry_note().contains("list of shorts"));
    }
}
