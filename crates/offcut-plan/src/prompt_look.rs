//! V6.6b (v6.6bimplementation D-665, DC-28): prompt 4, the prompt and the
//! schema of catalog 4. A child module of `prompt.rs`, so it writes with that
//! file's own row writers and fixed texts and none of them is rewritten:
//! `system_prompt()`, `output_schema()` and their `_v3` forms stay byte for
//! byte, and the server sends prompt 4 only to a request that names catalog 4.
//!
//! What prompt 4 adds to "what a finished short looks like" is `look_text`:
//! each sentence is written only when its kind has a row, so the prompt never
//! names a kind this build cannot draw. With no row of catalog 4's own, prompt
//! 4 is prompt 2 (prompt 3 with cuts) and its schema says `catalog: 4`.

use std::fmt::Write as _;

use offcut_types::EventKind;
use serde_json::{Value, json};

use super::{
    PREAMBLE, RULES, TRANSCRIPT_FORMAT, cuts_text, finished_short_text, item_schema, output_schema,
    output_schema_v3, row_text, seconds,
};
use crate::catalog::{ItemSpec, ParamTy};
use crate::catalog_look::{CATALOG_LOOK, catalog_look};

/// D-665: the model is told never to put two cards within this of each other.
pub const CARD_APART_MS: u32 = 6_000;

/// The card kinds (D-666): each claims the event zone.
const CARDS: [EventKind; 8] = [
    EventKind::ListBuilder,
    EventKind::NumberMoment,
    EventKind::QuoteCard,
    EventKind::Versus,
    EventKind::DefinitionCard,
    EventKind::StepTracker,
    EventKind::Timeline,
    EventKind::Checklist,
];

/// What the speaker gives, and the card to prefer for it (D-665's order).
const CARD_FOR: [(EventKind, &str); 5] = [
    (EventKind::ListBuilder, "a list of three or more"),
    (EventKind::DefinitionCard, "a definition"),
    (EventKind::StepTracker, "steps"),
    (EventKind::Versus, "a comparison"),
    (EventKind::QuoteCard, "a quotable line"),
];

/// The name of a kind in `rows`, when it has a row there.
fn name_of(rows: &[ItemSpec], kind: EventKind) -> Option<&'static str> {
    rows.iter().find(|row| row.kind == kind).map(|row| row.name)
}

/// Whether the `emoji` row of `rows` offers the place `big`.
fn emoji_has_big(rows: &[ItemSpec]) -> bool {
    rows.iter()
        .filter(|row| row.kind == EventKind::Emoji)
        .flat_map(|row| row.params)
        .any(|param| {
            param.name == "place"
                && matches!(param.ty, ParamTy::Enum(values) if values.contains(&"big"))
        })
}

/// D-665's additions to "what a finished short looks like", for the rows of
/// a catalog: one paragraph each, and each only when its kind has a row.
fn look_text(rows: &[ItemSpec]) -> String {
    let mut out = String::new();
    if CARDS.iter().any(|&kind| name_of(rows, kind).is_some()) {
        let mut given: Vec<String> = CARD_FOR
            .iter()
            .filter_map(|&(kind, what)| name_of(rows, kind).map(|name| format!("{what} ({name})")))
            .collect();
        let mut line = String::from("Cards:");
        if let Some(last) = given.pop() {
            let list = if given.is_empty() {
                last
            } else {
                format!("{} or {last}", given.join(", "))
            };
            let _ = write!(
                line,
                " prefer a card to plain captions when the speaker gives {list}."
            );
        }
        let _ = write!(
            line,
            " Never put two cards within {} seconds of each other.",
            seconds(CARD_APART_MS)
        );
        let _ = writeln!(out, "\n{line}");
    }
    if emoji_has_big(rows) {
        let _ = writeln!(
            out,
            "\nBig emoji: give an emoji the place big, unless the caption needs it under its word."
        );
    }
    // P327b (CP 3, 2026-12-10): the one end card of 12 real shorts carried "Is
    // that right?", the speaker's question to the other person. The founder:
    // keep the card, tighten its instruction. So: who is asked, what counts,
    // what does not.
    if let Some(name) = name_of(rows, EventKind::EndCard) {
        let _ = writeln!(
            out,
            "\nThe end card: write an {name} only when the speaker tells the viewer, the person \
             watching the short, to do something: follow, subscribe, comment, share, try it, go \
             somewhere. Its cta is that request in the speaker's own words, as an instruction. \
             A question, and anything the speaker says to another person in the conversation, \
             is not a request to the viewer: then write no {name}. Most clips have none."
        );
    }
    if let Some(name) = name_of(rows, EventKind::ShapeFrame) {
        let _ = writeln!(
            out,
            "\nThe shape frame: use {name} at most once in a clip, on a line of 2 to 6 seconds \
             that the speaker says straight to the viewer: a personal aside, a confession, a \
             direct piece of advice. Most clips have one such line. A line that takes under 2 \
             seconds to say gets no {name}. Never while a card or a text moment is shown."
        );
    }
    if let Some(name) = name_of(rows, EventKind::Transition) {
        let _ = writeln!(
            out,
            "\nTransitions: use a {name} where the speaker turns to a new point: a new step, a \
             new example, a turn of direction. At most twice in a clip, never in its first 3 \
             seconds and never within 2 seconds of a card."
        );
    }
    // V6.6b (P321e, D-716): the text moment, told once. P321f (TE-49's one
    // change): the rules the validator holds it to, said plainly. P325 (TE-44's
    // second reading: 6 of 11 moments' anchors ended one word before their
    // sentence, and no plan of 12 asked for a shape frame or a transition): the
    // anchors' end said as every range's is, and the two sentences above say
    // where their kinds belong.
    if let Some(name) = name_of(rows, EventKind::KineticMoment) {
        let _ = writeln!(
            out,
            "\nThe text moment: write one {name} at most, on the single most quotable line of \
             the short: one whole sentence, or one clause of it, of 4 to 6 words that takes at \
             least a second to say. Its anchors hold that whole line: start is its first word's \
             index and end is the index after its last word; key and also are words inside \
             them. Never the hook, never in the short's first 3 \
             seconds or its last 4 seconds, never within 2 seconds of a card."
        );
    }
    out
}

/// The system prompt over `rows`: `system_prompt()`'s order, with
/// `look_text` after the finished-short paragraphs and, when `cuts`, prompt
/// 3's cuts paragraph before the rules (where `system_prompt_v3` puts it).
fn system_prompt_of(rows: &[ItemSpec], cuts: bool) -> String {
    let mut out = String::new();
    let _ = writeln!(
        out,
        "{PREAMBLE}\n\n{TRANSCRIPT_FORMAT}\n\nThe kinds of item:"
    );
    for row in rows {
        let _ = writeln!(out, "\n{}", row_text(row));
    }
    let _ = write!(out, "\n{}", finished_short_text());
    out.push_str(&look_text(rows));
    if cuts {
        let _ = write!(out, "\n{}", cuts_text());
    }
    out.push_str("\nRules:\n");
    for rule in RULES {
        let _ = writeln!(out, "- {rule}");
    }
    out
}

/// Prompt 4's instructions, generated from `catalog_look()`; with the cuts
/// paragraph of prompt 3 when the request asks for cuts. Snapshots
/// `system_prompt@v4` and `system_prompt@v4-cuts`.
pub fn system_prompt_v4(cuts: bool) -> String {
    system_prompt_of(catalog_look(), cuts)
}

/// Prompt 4's schema: `output_schema()` (`output_schema_v3()` when `cuts`)
/// with `catalog` held to `CATALOG_LOOK` and the items of `catalog_look()`.
/// Snapshots `output_schema@v4` and `output_schema@v4-cuts`.
pub fn output_schema_v4(cuts: bool) -> Value {
    let items: Vec<Value> = catalog_look().iter().map(item_schema).collect();
    let mut schema = if cuts {
        output_schema_v3()
    } else {
        output_schema()
    };
    if let Some(Value::Object(properties)) = schema.get_mut("properties") {
        properties.insert("catalog".to_owned(), json!({ "const": CATALOG_LOOK }));
        properties.insert(
            "items".to_owned(),
            json!({ "type": "array", "items": { "oneOf": items } }),
        );
    }
    schema
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::catalog::{AnchorRule, EVENT_ZONE, ParamSpec, Producers, catalog};
    use crate::prompt::{system_prompt, system_prompt_v3};

    /// A row of a kind, as far as the text here reads one: its kind and name.
    fn row(kind: EventKind, name: &'static str) -> ItemSpec {
        ItemSpec {
            kind,
            name,
            purpose: "A test row.",
            anchor: AnchorRule::Point,
            params: &[],
            producers: Producers::Model,
            zone: EVENT_ZONE,
            max_per_clip: 1,
            min_gap_ms: 0,
        }
    }

    const PLACES_WITH_BIG: [ParamSpec; 1] = [ParamSpec {
        name: "place",
        ty: ParamTy::Enum(&["beside", "under", "big"]),
        required: true,
    }];

    #[test]
    fn catalog_2_s_rows_get_no_addition() {
        assert_eq!(look_text(catalog()), "");
    }

    #[test]
    fn over_catalog_2_s_rows_the_prompt_is_prompt_2_and_with_cuts_prompt_3() {
        assert_eq!(system_prompt_of(catalog(), false), system_prompt());
        assert_eq!(system_prompt_of(catalog(), true), system_prompt_v3());
    }

    #[test]
    fn the_cards_paragraph_names_only_the_cards_that_have_a_row() {
        let one = look_text(&[row(EventKind::QuoteCard, "quote_card")]);
        assert_eq!(
            one,
            "\nCards: prefer a card to plain captions when the speaker gives a quotable line \
             (quote_card). Never put two cards within 6 seconds of each other.\n"
        );
        let all = look_text(&[
            row(EventKind::ListBuilder, "list_builder"),
            row(EventKind::QuoteCard, "quote_card"),
            row(EventKind::Versus, "versus"),
            row(EventKind::DefinitionCard, "definition_card"),
            row(EventKind::StepTracker, "step_tracker"),
        ]);
        assert_eq!(
            all,
            "\nCards: prefer a card to plain captions when the speaker gives a list of three or \
             more (list_builder), a definition (definition_card), steps (step_tracker), a \
             comparison (versus) or a quotable line (quote_card). Never put two cards within 6 \
             seconds of each other.\n"
        );
        // A card the "prefer" sentence does not name still brings the distance rule.
        let other = look_text(&[row(EventKind::Timeline, "timeline")]);
        assert_eq!(
            other,
            "\nCards: Never put two cards within 6 seconds of each other.\n"
        );
        for absent in ["list_builder", "definition_card", "step_tracker", "versus"] {
            assert!(!one.contains(absent), "{absent}");
        }
    }

    #[test]
    fn each_other_sentence_is_written_only_with_its_row() {
        let cases = [
            (
                EventKind::EndCard,
                "end_card",
                "The end card: write an end_card only when",
            ),
            (
                EventKind::ShapeFrame,
                "shape_frame",
                "The shape frame: use shape_frame at most once",
            ),
            (
                EventKind::Transition,
                "transition",
                "Transitions: use a transition where the speaker turns",
            ),
        ];
        for (kind, name, start) in cases {
            let text = look_text(&[row(kind, name)]);
            assert!(text.starts_with(&format!("\n{start}")), "{text}");
            assert_eq!(text.matches('\n').count(), 2, "one paragraph: {text}");
            for (_, other, _) in cases.iter().filter(|case| case.1 != name) {
                assert!(!text.contains(other), "{name} names {other}");
            }
            assert!(!text.contains("Cards:") && !text.contains("Big emoji"));
        }
    }

    #[test]
    fn the_big_emoji_sentence_needs_the_place_in_the_emoji_row() {
        let plain = row(EventKind::Emoji, "emoji");
        assert_eq!(look_text(&[plain]), "");
        let big = ItemSpec {
            params: &PLACES_WITH_BIG,
            ..plain
        };
        assert_eq!(
            look_text(&[big]),
            "\nBig emoji: give an emoji the place big, unless the caption needs it under its word.\n"
        );
        // The place on another kind's row does not count.
        let elsewhere = ItemSpec {
            params: &PLACES_WITH_BIG,
            ..row(EventKind::IconPop, "icon_pop")
        };
        assert_eq!(look_text(&[elsewhere]), "");
    }

    #[test]
    fn the_additions_sit_between_the_finished_short_and_the_cuts() {
        let mut rows = catalog().to_vec();
        rows.push(row(EventKind::EndCard, "end_card"));
        let text = system_prompt_of(&rows, true);
        let at = |needle: &str| text.find(needle).unwrap_or(usize::MAX);
        let (extras, end, cuts, rules) = (
            at("\nText extras, under extras:"),
            at("\nThe end card:"),
            at("\nCuts (\"cuts\"):"),
            at("\nRules:\n"),
        );
        assert!(extras < end && end < cuts && cuts < rules, "{text}");
        assert!(text.contains("\nend_card: A test row."));
        // Without cuts the same text has no cuts paragraph and nothing else differs.
        let without = system_prompt_of(&rows, false);
        assert!(!without.contains("Cuts (\"cuts\")"));
        assert_eq!(text.replace(&format!("\n{}", cuts_text()), ""), without);
    }

    #[test]
    fn the_schema_is_prompt_2_s_but_for_the_catalog_number_and_the_items() {
        for cuts in [false, true] {
            let mut v4 = output_schema_v4(cuts);
            assert_eq!(v4["properties"]["catalog"]["const"], json!(CATALOG_LOOK));
            let kinds = v4["properties"]["items"]["items"]["oneOf"]
                .as_array()
                .map_or(0, Vec::len);
            assert_eq!(kinds, catalog_look().len());
            let old = if cuts {
                output_schema_v3()
            } else {
                output_schema()
            };
            // Every other part of the schema is the old one's.
            for key in ["catalog", "items"] {
                v4["properties"][key] = old["properties"][key].clone();
            }
            assert_eq!(v4, old, "cuts: {cuts}");
        }
    }
}
