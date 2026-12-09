//! Detected visual events (PS §12.5).

use serde::{Deserialize, Serialize};
use ts_rs::TS;

use crate::assets::{EmojiId, IconId};
use crate::ids::{EventId, WordIdx, WordRange};
use crate::params::{EmojiPlace, EmphasisSize, Treatment, ZoomMotion, ZoomScale};
use crate::shapes::{NumberForm, ShapeId, TransitionId};
use crate::transcript::Quantity;
use crate::units::{Confidence, Span, TimeMs};

/// The kind of a detected event, and from V4 the kind of a plan item
/// (`PlanItem.kind`, v4implementation D-118): there is no second kind enum.
/// The four variants have the codes 0-3 of the event-id hash (D-47), fixed
/// forever. A release that draws a new kind appends a variant with the next
/// code; none is moved or removed. The order is the code order (a key of the
/// plan crate's per-kind limits).
#[derive(Clone, Copy, Debug, PartialEq, Eq, PartialOrd, Ord, Hash, Serialize, Deserialize, TS)]
#[serde(rename_all = "snake_case")]
pub enum EventKind {
    NumberReveal,
    ListReveal,
    FromTo,
    KeywordPop,
    // V6.2 (v6.2implementation D-446): codes 4-8, written by a model only.
    Emphasis,
    IconPop,
    PunchIn,
    Emoji,
    HookTitle,
    // V6.6b (v6.6bimplementation D-661): codes 9-19, the kinds of catalog 4,
    // written by a model only. A kind is drawn from its own prompt on; until
    // then it has no catalog row and nothing draws it (D-662).
    ListBuilder,
    NumberMoment,
    QuoteCard,
    Versus,
    DefinitionCard,
    StepTracker,
    Timeline,
    Checklist,
    ShapeFrame,
    Transition,
    EndCard,
    // V6.6b (v6.6bimplementation D-710, P321c): code 20, the text moment (batch K2),
    // written by a model only, catalog 4 only.
    KineticMoment,
}

/// `at` is the time at which the item was spoken.
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize, TS)]
pub struct ListItem {
    pub ordinal: u8,
    pub text: String,
    pub at: TimeMs,
}

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize, TS)]
#[serde(tag = "kind", rename_all = "snake_case")]
pub enum EventParams {
    NumberReveal {
        value: Quantity,
        label: Option<String>,
    },
    ListReveal {
        count: u8,
        header: String,
        items: Vec<ListItem>,
    },
    FromTo {
        from: Quantity,
        to: Quantity,
        label: Option<String>,
    },
    KeywordPop {
        word: WordIdx,
    },
    // V6.2 (D-446): the resolved forms of a model's items; the detector never
    // makes these. `HookTitle.text` is the plan's `extras.hook`, and `accent`
    // the index of a word of that text (D-453).
    Emphasis {
        word: WordIdx,
        treatment: Treatment,
        size: EmphasisSize,
    },
    IconPop {
        word: WordIdx,
        icon: IconId,
    },
    PunchIn {
        scale: ZoomScale,
        motion: ZoomMotion,
    },
    Emoji {
        word: WordIdx,
        emoji: EmojiId,
        place: EmojiPlace,
    },
    HookTitle {
        text: String,
        accent: u8,
    },
    // V6.6b (D-661, plan §6): the resolved forms of catalog 4's kinds: what
    // `validate` makes of a model's pointers, so that the scene parses
    // nothing. A label is its text; a pointed number is the `Quantity` read
    // from its words; a pointed word is the time it starts. `Versus` has both
    // values or neither. `Transition`'s member is `wipe`: `kind` is this
    // enum's tag.
    ListBuilder {
        header: String,
        items: Vec<ListItem>,
    },
    NumberMoment {
        value: Quantity,
        form: NumberForm,
        label: Option<String>,
    },
    QuoteCard {
        text: String,
    },
    Versus {
        left: String,
        right: String,
        left_value: Option<Quantity>,
        right_value: Option<Quantity>,
    },
    DefinitionCard {
        term: String,
        gloss: String,
    },
    StepTracker {
        steps: Vec<ListItem>,
    },
    Timeline {
        points: Vec<ListItem>,
    },
    Checklist {
        items: Vec<ListItem>,
    },
    ShapeFrame {
        shape: ShapeId,
    },
    Transition {
        at: TimeMs,
        wipe: TransitionId,
    },
    EndCard {
        cta: String,
    },
    // V6.6b (D-710, P321c): the shown words of the moment, lower case as the validator reads
    // them, a hidden word left out; `keys` their places in `words` (at most two). The
    // item's marks are the words' starts, one a word.
    KineticMoment {
        words: Vec<String>,
        keys: Vec<u8>,
    },
}

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize, TS)]
pub struct DetectedEvent {
    pub id: EventId,
    pub kind: EventKind,
    pub span: Span,
    pub anchors: WordRange,
    pub params: EventParams,
    /// Always at least the kind's threshold; lower ones are never constructed.
    pub confidence: Confidence,
    pub enabled: bool,
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::transcript::Unit;

    fn quantity(value: f64, display: &str) -> Quantity {
        Quantity {
            value,
            unit: Unit::Milliseconds,
            display: display.to_owned(),
        }
    }

    #[test]
    fn event_kind_serializes_as_snake_case() {
        let cases = [
            (EventKind::NumberReveal, "number_reveal"),
            (EventKind::ListReveal, "list_reveal"),
            (EventKind::FromTo, "from_to"),
            (EventKind::KeywordPop, "keyword_pop"),
        ];
        for (kind, name) in cases {
            let json = serde_json::to_string(&kind).unwrap();
            assert_eq!(json, format!("\"{name}\""));
            assert_eq!(serde_json::from_str::<EventKind>(&json).unwrap(), kind);
        }
    }

    #[test]
    fn event_params_are_tagged_with_kind() {
        let cases = [
            (
                EventParams::NumberReveal {
                    value: quantity(800.0, "800 ms"),
                    label: None,
                },
                serde_json::json!({
                    "kind": "number_reveal",
                    "value": { "value": 800.0, "unit": "milliseconds", "display": "800 ms" },
                    "label": null,
                }),
            ),
            (
                EventParams::ListReveal {
                    count: 2,
                    header: "2 REASONS".to_owned(),
                    items: vec![
                        ListItem {
                            ordinal: 1,
                            text: "it is fast".to_owned(),
                            at: TimeMs::new(1_000),
                        },
                        ListItem {
                            ordinal: 2,
                            text: "it is private".to_owned(),
                            at: TimeMs::new(2_500),
                        },
                    ],
                },
                serde_json::json!({
                    "kind": "list_reveal",
                    "count": 2,
                    "header": "2 REASONS",
                    "items": [
                        { "ordinal": 1, "text": "it is fast", "at": 1_000 },
                        { "ordinal": 2, "text": "it is private", "at": 2_500 },
                    ],
                }),
            ),
            (
                EventParams::FromTo {
                    from: quantity(800.0, "800 ms"),
                    to: quantity(120.0, "120 ms"),
                    label: Some("latency".to_owned()),
                },
                serde_json::json!({
                    "kind": "from_to",
                    "from": { "value": 800.0, "unit": "milliseconds", "display": "800 ms" },
                    "to": { "value": 120.0, "unit": "milliseconds", "display": "120 ms" },
                    "label": "latency",
                }),
            ),
            (
                EventParams::KeywordPop {
                    word: WordIdx::new(7),
                },
                serde_json::json!({ "kind": "keyword_pop", "word": 7 }),
            ),
        ];
        for (params, expected) in cases {
            let value = serde_json::to_value(&params).unwrap();
            assert_eq!(value, expected);
            assert_eq!(
                serde_json::from_value::<EventParams>(value).unwrap(),
                params
            );
        }
    }

    #[test]
    fn event_params_reject_an_unknown_or_missing_kind() {
        assert!(serde_json::from_str::<EventParams>(r#"{"kind":"warning","word":7}"#).is_err());
        assert!(serde_json::from_str::<EventParams>(r#"{"kind":"KeywordPop","word":7}"#).is_err());
        assert!(serde_json::from_str::<EventParams>(r#"{"word":7}"#).is_err());
    }

    #[test]
    fn event_params_typescript_is_a_union_tagged_with_kind() {
        let ts = EventParams::inline(&ts_rs::Config::default());
        for kind in ["number_reveal", "list_reveal", "from_to", "keyword_pop"] {
            assert!(
                ts.contains(&format!(r#""kind": "{kind}""#)),
                "{kind} is missing from {ts}"
            );
        }
        // V6.2 (D-446): the five resolved arms join the union; the four of V4 stay.
        for kind in ["emphasis", "icon_pop", "punch_in", "emoji", "hook_title"] {
            assert!(
                ts.contains(&format!(r#""kind": "{kind}""#)),
                "{kind} is missing from {ts}"
            );
        }
        assert_eq!(ts.matches(r#""kind": "#).count(), 21, "{ts}");
        assert!(ts.contains("label: string | null"), "{ts}");
        assert!(ts.contains("word: WordIdx"), "{ts}");
    }

    #[test]
    fn detected_event_keeps_rust_field_names() {
        let event = DetectedEvent {
            id: EventId::new(42),
            kind: EventKind::KeywordPop,
            span: Span::new(TimeMs::new(1_000), TimeMs::new(1_400)).unwrap(),
            anchors: WordRange {
                start: WordIdx::new(7),
                end: WordIdx::new(8),
            },
            params: EventParams::KeywordPop {
                word: WordIdx::new(7),
            },
            confidence: Confidence::new(1.0).unwrap(),
            enabled: true,
        };
        let value = serde_json::to_value(&event).unwrap();
        assert_eq!(
            value,
            serde_json::json!({
                "id": "42",
                "kind": "keyword_pop",
                "span": { "start": 1_000, "end": 1_400 },
                "anchors": { "start": 7, "end": 8 },
                "params": { "kind": "keyword_pop", "word": 7 },
                "confidence": 1.0,
                "enabled": true,
            })
        );
        assert_eq!(
            serde_json::from_value::<DetectedEvent>(value).unwrap(),
            event
        );
    }
}
