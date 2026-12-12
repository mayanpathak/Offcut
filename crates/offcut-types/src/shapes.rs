//! The closed sets catalog 4's kinds name (V6.6b; v6.6bimplementation D-661,
//! §6): the form of a `NumberMoment`, the shape of a `ShapeFrame` and the
//! wipe of a `Transition`. A model writes a name; the scene draws the member
//! of that name, so a name nothing draws can never be written.
//!
//! Snake-case strings on the wire, in code order, never renamed or reordered;
//! a later release appends. Each set has `ALL`, `NAMES` and `name`, as the
//! image sets of `assets.rs` have, for the catalog's `Enum` params.

use serde::{Deserialize, Serialize};
use ts_rs::TS;

/// How a `NumberMoment` shows its number: counting up to it, or as a bar
/// that fills to it.
#[derive(Clone, Copy, Debug, PartialEq, Eq, PartialOrd, Ord, Hash, Serialize, Deserialize, TS)]
#[serde(rename_all = "snake_case")]
pub enum NumberForm {
    Count,
    Bar,
}

impl NumberForm {
    /// Every member, in code order.
    pub const ALL: [NumberForm; 2] = [NumberForm::Count, NumberForm::Bar];

    /// Every name, in code order.
    pub const NAMES: [&'static str; 2] = ["count", "bar"];

    /// The name on the wire and in the catalog's `Enum` param.
    pub const fn name(self) -> &'static str {
        match self {
            NumberForm::Count => "count",
            NumberForm::Bar => "bar",
        }
    }
}

/// The shape a `ShapeFrame` shows the speaker in (D-684).
#[derive(Clone, Copy, Debug, PartialEq, Eq, PartialOrd, Ord, Hash, Serialize, Deserialize, TS)]
#[serde(rename_all = "snake_case")]
pub enum ShapeId {
    Circle,
    Rounded,
}

impl ShapeId {
    /// Every member, in code order.
    pub const ALL: [ShapeId; 2] = [ShapeId::Circle, ShapeId::Rounded];

    /// Every name, in code order.
    pub const NAMES: [&'static str; 2] = ["circle", "rounded"];

    /// The name on the wire and in the catalog's `Enum` param.
    pub const fn name(self) -> &'static str {
        match self {
            ShapeId::Circle => "circle",
            ShapeId::Rounded => "rounded",
        }
    }
}

/// The shape that sweeps across at a `Transition` (D-684).
#[derive(Clone, Copy, Debug, PartialEq, Eq, PartialOrd, Ord, Hash, Serialize, Deserialize, TS)]
#[serde(rename_all = "snake_case")]
pub enum TransitionId {
    CircleWipe,
    DiagonalWipe,
    /// QT3 (the founder: "add more transitions"): the colour rises from the
    /// bottom edge and leaves by the top.
    SlideWipe,
    /// QT3: bars close like a blind, then open the same way.
    BlindsWipe,
    /// QT3: two halves close from the sides, then part up and down.
    ShutterWipe,
}

impl TransitionId {
    /// Every member, in code order.
    pub const ALL: [TransitionId; 5] = [
        TransitionId::CircleWipe,
        TransitionId::DiagonalWipe,
        TransitionId::SlideWipe,
        TransitionId::BlindsWipe,
        TransitionId::ShutterWipe,
    ];

    /// Every name, in code order.
    pub const NAMES: [&'static str; 5] = [
        "circle_wipe",
        "diagonal_wipe",
        "slide_wipe",
        "blinds_wipe",
        "shutter_wipe",
    ];

    /// The name on the wire and in the catalog's `Enum` param.
    pub const fn name(self) -> &'static str {
        match self {
            TransitionId::CircleWipe => "circle_wipe",
            TransitionId::DiagonalWipe => "diagonal_wipe",
            TransitionId::SlideWipe => "slide_wipe",
            TransitionId::BlindsWipe => "blinds_wipe",
            TransitionId::ShutterWipe => "shutter_wipe",
        }
    }
}

#[cfg(test)]
mod tests {
    use serde_json::json;

    use super::*;
    use crate::events::{EventKind, EventParams, ListItem};
    use crate::ids::{WordIdx, WordRange};
    use crate::params::EmojiPlace;
    use crate::plan::{ItemParams, Label, ListPoint, QuantityRef};
    use crate::transcript::{Quantity, Unit};
    use crate::units::TimeMs;

    #[test]
    fn each_set_names_its_members_as_serde_writes_them() {
        for (member, name) in NumberForm::ALL.into_iter().zip(NumberForm::NAMES) {
            assert_eq!(member.name(), name);
            assert_eq!(serde_json::to_value(member).unwrap(), json!(name));
            assert_eq!(
                serde_json::from_value::<NumberForm>(json!(name)).unwrap(),
                member
            );
        }
        for (member, name) in ShapeId::ALL.into_iter().zip(ShapeId::NAMES) {
            assert_eq!(member.name(), name);
            assert_eq!(serde_json::to_value(member).unwrap(), json!(name));
            assert_eq!(
                serde_json::from_value::<ShapeId>(json!(name)).unwrap(),
                member
            );
        }
        for (member, name) in TransitionId::ALL.into_iter().zip(TransitionId::NAMES) {
            assert_eq!(member.name(), name);
            assert_eq!(serde_json::to_value(member).unwrap(), json!(name));
            assert_eq!(
                serde_json::from_value::<TransitionId>(json!(name)).unwrap(),
                member
            );
        }
        assert!(serde_json::from_value::<ShapeId>(json!("star")).is_err());
    }

    /// The kinds in code order: the nine of before V6.6b, then D-661's eleven.
    const KINDS: [(EventKind, &str); 21] = [
        (EventKind::NumberReveal, "number_reveal"),
        (EventKind::ListReveal, "list_reveal"),
        (EventKind::FromTo, "from_to"),
        (EventKind::KeywordPop, "keyword_pop"),
        (EventKind::Emphasis, "emphasis"),
        (EventKind::IconPop, "icon_pop"),
        (EventKind::PunchIn, "punch_in"),
        (EventKind::Emoji, "emoji"),
        (EventKind::HookTitle, "hook_title"),
        (EventKind::ListBuilder, "list_builder"),
        (EventKind::NumberMoment, "number_moment"),
        (EventKind::QuoteCard, "quote_card"),
        (EventKind::Versus, "versus"),
        (EventKind::DefinitionCard, "definition_card"),
        (EventKind::StepTracker, "step_tracker"),
        (EventKind::Timeline, "timeline"),
        (EventKind::Checklist, "checklist"),
        (EventKind::ShapeFrame, "shape_frame"),
        (EventKind::Transition, "transition"),
        (EventKind::EndCard, "end_card"),
        // V6.6b (D-710, P321c): the text moment, code 20.
        (EventKind::KineticMoment, "kinetic_moment"),
    ];

    #[test]
    fn the_codes_0_to_8_did_not_move_and_the_eleven_follow_in_order() {
        for (code, (kind, name)) in KINDS.into_iter().enumerate() {
            assert_eq!(kind as usize, code, "{name}");
            assert_eq!(serde_json::to_value(kind).unwrap(), json!(name));
            assert_eq!(
                serde_json::from_value::<EventKind>(json!(name)).unwrap(),
                kind
            );
        }
        // The order is the code order (a key of the plan crate's limits).
        assert!(KINDS.windows(2).all(|pair| pair[0].0 < pair[1].0));
        assert_eq!(EventKind::HookTitle as u8, 8);
        assert_eq!(EventKind::ListBuilder as u8, 9);
        assert_eq!(EventKind::EndCard as u8, 19);
        assert_eq!(EventKind::KineticMoment as u8, 20);
    }

    #[test]
    fn emoji_place_gains_big_after_the_two() {
        assert_eq!(
            serde_json::to_value(EmojiPlace::Beside).unwrap(),
            json!("beside")
        );
        assert_eq!(
            serde_json::to_value(EmojiPlace::Under).unwrap(),
            json!("under")
        );
        assert_eq!(serde_json::to_value(EmojiPlace::Big).unwrap(), json!("big"));
        assert_eq!(
            serde_json::from_value::<EmojiPlace>(json!("big")).unwrap(),
            EmojiPlace::Big
        );
    }

    fn label(text: &str) -> Label {
        Label::new(text.to_owned())
    }

    fn words(start: u32, end: u32) -> WordRange {
        WordRange {
            start: WordIdx::new(start),
            end: WordIdx::new(end),
        }
    }

    fn point(at: u32, text: &str) -> ListPoint {
        ListPoint {
            at: WordIdx::new(at),
            label: label(text),
        }
    }

    #[test]
    fn each_new_wire_arm_reads_and_writes_its_snake_case_json() {
        let value = QuantityRef { words: words(4, 6) };
        let cases = [
            (
                ItemParams::ListBuilder {
                    header: Some(label("3 habits")),
                    items: vec![point(2, "sleep"), point(5, "walk")],
                },
                json!({ "kind": "list_builder", "params": { "header": "3 habits", "items": [
                    { "at": 2, "label": "sleep" }, { "at": 5, "label": "walk" }] } }),
            ),
            (
                ItemParams::NumberMoment {
                    value,
                    form: NumberForm::Bar,
                    label: None,
                },
                json!({ "kind": "number_moment", "params": {
                    "value": { "words": { "start": 4, "end": 6 } }, "form": "bar", "label": null } }),
            ),
            (
                ItemParams::QuoteCard { quote: words(1, 9) },
                json!({ "kind": "quote_card", "params": { "quote": { "start": 1, "end": 9 } } }),
            ),
            (
                ItemParams::Versus {
                    left: label("renting"),
                    right: label("buying"),
                    left_value: Some(value),
                    right_value: None,
                },
                json!({ "kind": "versus", "params": { "left": "renting", "right": "buying",
                    "left_value": { "words": { "start": 4, "end": 6 } }, "right_value": null } }),
            ),
            (
                ItemParams::DefinitionCard {
                    term: label("compounding"),
                    gloss: label("growth on growth"),
                },
                json!({ "kind": "definition_card", "params": { "term": "compounding", "gloss": "growth on growth" } }),
            ),
            (
                ItemParams::StepTracker {
                    steps: vec![point(0, "plan"), point(3, "ship")],
                },
                json!({ "kind": "step_tracker", "params": { "steps": [
                    { "at": 0, "label": "plan" }, { "at": 3, "label": "ship" }] } }),
            ),
            (
                ItemParams::Timeline {
                    points: vec![point(1, "2019"), point(7, "2024")],
                },
                json!({ "kind": "timeline", "params": { "points": [
                    { "at": 1, "label": "2019" }, { "at": 7, "label": "2024" }] } }),
            ),
            (
                ItemParams::Checklist {
                    items: vec![point(2, "passport"), point(4, "tickets")],
                },
                json!({ "kind": "checklist", "params": { "items": [
                    { "at": 2, "label": "passport" }, { "at": 4, "label": "tickets" }] } }),
            ),
            (
                ItemParams::ShapeFrame {
                    shape: ShapeId::Circle,
                },
                json!({ "kind": "shape_frame", "params": { "shape": "circle" } }),
            ),
            (
                ItemParams::Transition {
                    at: WordIdx::new(12),
                    kind: TransitionId::DiagonalWipe,
                },
                json!({ "kind": "transition", "params": { "at": 12, "kind": "diagonal_wipe" } }),
            ),
            (
                ItemParams::EndCard {
                    cta: label("Follow for more"),
                },
                json!({ "kind": "end_card", "params": { "cta": "Follow for more" } }),
            ),
            (
                ItemParams::KineticMoment {
                    key: WordIdx::new(14),
                    also: None,
                },
                json!({ "kind": "kinetic_moment", "params": { "key": 14, "also": null } }),
            ),
        ];
        assert_eq!(cases.len(), 12);
        for (params, wire) in cases {
            assert_eq!(serde_json::to_value(&params).unwrap(), wire);
            assert_eq!(serde_json::from_value::<ItemParams>(wire).unwrap(), params);
        }
        // A member a build does not know is refused, as before.
        let unknown =
            json!({ "kind": "shape_frame", "params": { "shape": "circle", "glow": true } });
        assert!(serde_json::from_value::<ItemParams>(unknown).is_err());
    }

    #[test]
    fn each_new_resolved_arm_reads_and_writes_its_snake_case_json() {
        let quantity = Quantity {
            value: 40.0,
            unit: Unit::Percent,
            display: "40%".to_owned(),
        };
        let item = |ordinal: u8, text: &str, at: u32| ListItem {
            ordinal,
            text: text.to_owned(),
            at: TimeMs::new(at),
        };
        let cases = [
            (
                EventParams::ListBuilder {
                    header: "3 habits".to_owned(),
                    items: vec![item(1, "sleep", 900)],
                },
                json!({ "kind": "list_builder", "header": "3 habits",
                    "items": [{ "ordinal": 1, "text": "sleep", "at": 900 }] }),
            ),
            (
                EventParams::NumberMoment {
                    value: quantity.clone(),
                    form: NumberForm::Count,
                    label: Some("of the market".to_owned()),
                },
                json!({ "kind": "number_moment", "value": { "value": 40.0, "unit": "percent", "display": "40%" },
                    "form": "count", "label": "of the market" }),
            ),
            (
                EventParams::QuoteCard {
                    text: "nobody tells you this".to_owned(),
                },
                json!({ "kind": "quote_card", "text": "nobody tells you this" }),
            ),
            (
                EventParams::Versus {
                    left: "renting".to_owned(),
                    right: "buying".to_owned(),
                    left_value: None,
                    right_value: None,
                },
                json!({ "kind": "versus", "left": "renting", "right": "buying", "left_value": null, "right_value": null }),
            ),
            (
                EventParams::DefinitionCard {
                    term: "compounding".to_owned(),
                    gloss: "growth on growth".to_owned(),
                },
                json!({ "kind": "definition_card", "term": "compounding", "gloss": "growth on growth" }),
            ),
            (
                EventParams::StepTracker {
                    steps: vec![item(1, "plan", 0)],
                },
                json!({ "kind": "step_tracker", "steps": [{ "ordinal": 1, "text": "plan", "at": 0 }] }),
            ),
            (
                EventParams::Timeline {
                    points: vec![item(1, "2019", 400)],
                },
                json!({ "kind": "timeline", "points": [{ "ordinal": 1, "text": "2019", "at": 400 }] }),
            ),
            (
                EventParams::Checklist {
                    items: vec![item(1, "passport", 700)],
                },
                json!({ "kind": "checklist", "items": [{ "ordinal": 1, "text": "passport", "at": 700 }] }),
            ),
            (
                EventParams::ShapeFrame {
                    shape: ShapeId::Rounded,
                },
                json!({ "kind": "shape_frame", "shape": "rounded" }),
            ),
            (
                EventParams::Transition {
                    at: TimeMs::new(5_200),
                    wipe: TransitionId::CircleWipe,
                },
                json!({ "kind": "transition", "at": 5200, "wipe": "circle_wipe" }),
            ),
            (
                EventParams::EndCard {
                    cta: "Follow for more".to_owned(),
                },
                json!({ "kind": "end_card", "cta": "Follow for more" }),
            ),
            (
                EventParams::KineticMoment {
                    words: vec!["edit".to_owned(), "less".to_owned()],
                    keys: vec![1],
                },
                json!({ "kind": "kinetic_moment", "words": ["edit", "less"], "keys": [1] }),
            ),
        ];
        assert_eq!(cases.len(), 12);
        for (params, wire) in cases {
            assert_eq!(serde_json::to_value(&params).unwrap(), wire);
            assert_eq!(serde_json::from_value::<EventParams>(wire).unwrap(), params);
        }
    }
}
