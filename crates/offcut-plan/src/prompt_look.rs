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
use crate::catalog::{AnchorRule, ItemSpec, ParamTy};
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

/// QT1: whether `rows` hold a kind of catalog 4's own (a card, a shape
/// frame, a transition, a text moment or the end card): false for catalog 2.
fn has_look_row(rows: &[ItemSpec]) -> bool {
    const OWN: [EventKind; 4] = [
        EventKind::ShapeFrame,
        EventKind::Transition,
        EventKind::KineticMoment,
        EventKind::EndCard,
    ];
    rows.iter()
        .any(|row| CARDS.contains(&row.kind) || OWN.contains(&row.kind))
}

/// QT1: a kind's name in `rows`, the most of it a clip holds and the seconds
/// two of it keep apart, from its row; `None` without a row.
fn limits_of(rows: &[ItemSpec], kind: EventKind) -> Option<(&'static str, u8, f64)> {
    rows.iter()
        .find(|row| row.kind == kind)
        .map(|row| (row.name, row.max_per_clip, seconds(row.min_gap_ms)))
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
    // QT1 (2026-12-11, the founder: "the number thing that you do is very few"): 12 real
    // plans kept 0.25 number moments a short, and 3 of the 7 asked for pointed at a range
    // ("70 to 80%"), a date ("February, 2027,") or no number ("employee number").
    if let Some(name) = name_of(rows, EventKind::NumberMoment) {
        let _ = writeln!(
            out,
            "\nNumbers: give every number the point turns on (money, a percentage, a count, a \
             length of time) a {name}. Its value is one number, with the one unit word right \
             after it when there is one: never a range (\"70 to 80%\"), a date, a year or \
             words that say no number. value points at the words that say the number and \
             nothing before them: \"1%\", not \"top 1%\"; \"54\", not \"employee number 54\"."
        );
    }
    // QT1 (the founder: "caption emphasis is not drawn", "not a lot of emojis"): the same
    // plans asked for 1.25 emphasised words and 0.17 emojis a short (V6.5.1's: 2.8, 0.65).
    if has_look_row(rows)
        && let Some(name) = name_of(rows, EventKind::Emphasis)
    {
        let _ = writeln!(
            out,
            "\nEmphasis in a finished short: mark the word that carries the sentence with an \
             {name} in about every second sentence; a clip of 30 seconds has six or more."
        );
    }
    if emoji_has_big(rows) {
        let _ = writeln!(
            out,
            "\nBig emoji: give an emoji to each concrete thing, feeling or action an emoji \
             shows well, about one every 10 seconds of the clip, and give it the place big, \
             unless the caption needs it under its word."
        );
    }
    // P327b (CP 3, 2026-12-10): the one end card of 12 real shorts carried "Is
    // that right?", the speaker's question to the other person. The founder:
    // keep the card, tighten its instruction. So: who is asked, what counts,
    // what does not.
    let end_card = name_of(rows, EventKind::EndCard);
    if let Some(name) = end_card {
        let _ = writeln!(
            out,
            "\nThe end card: write an {name} only when the speaker tells the viewer, the person \
             watching the short, to do something: follow, subscribe, comment, share, try it, go \
             somewhere. Its cta is that request in the speaker's own words, as an instruction. \
             A question, and anything the speaker says to another person in the conversation, \
             is not a request to the viewer: then write no {name}. Most clips have none."
        );
    }
    // QT1 (the founder: "shape frames are also very few"; 3 asked in 12 real plans): up to
    // the row's own count, and said as something most clips have. QT10 (the founder:
    // "steadier shape frames"; two readings of the same 12 shorts asked 10 then 6, never
    // two in a short but once, and 2 of each reading's were dropped as under 2 seconds):
    // said as what a clip of a given length gets, as the transitions' sentence is, and
    // the line's length is to be read from the words' own times.
    if let Some((name, most, apart)) = limits_of(rows, EventKind::ShapeFrame) {
        let _ = writeln!(
            out,
            "\nThe shape frame: every clip of 20 seconds or more gets one {name}, and a clip \
             of 45 seconds or more gets a second: up to {most} in a clip, at least {apart} \
             seconds apart. Put it on the line the speaker says most directly to the viewer: a \
             personal aside, a confession, a direct piece of advice, a question to the viewer; \
             where the clip has no such line, on the sentence that states its main point. The \
             line takes 3 to 6 seconds to say: read that from the words' own times, the start \
             of its first word to the end of its last. A line that takes under 2 seconds to \
             say gets no {name}: choose a longer line. Never while a card or a text moment is \
             shown."
        );
    }
    // QT1 (the founder: "add more transitions"; 2 asked in 12 real plans).
    if let Some((name, most, apart)) = limits_of(rows, EventKind::Transition) {
        let _ = writeln!(
            out,
            "\nTransitions: use a {name} wherever the speaker turns to a new point: a new step, \
             a new example, a turn of direction (\"but\", \"now\", \"the second thing\"). A clip \
             of 30 seconds or more has at least two such turns: mark each, up to {most} in a \
             clip, at least {apart} seconds apart, never in its first 3 seconds and never \
             within 3 seconds of a card. Give each {name} of a clip a different kind."
        );
    }
    // V6.6b (P321e, D-716): the text moment, told once. P321f (TE-49's one
    // change): the rules the validator holds it to, said plainly. P325 (TE-44's
    // second reading: 6 of 11 moments' anchors ended one word before their
    // sentence, and no plan of 12 asked for a shape frame or a transition): the
    // anchors' end said as every range's is, and the two sentences above say
    // where their kinds belong. QT1 (the founder: the full-screen words "also
    // very few"; 2 kept of 8 asked in 12 real plans): up to the row's own count;
    // a line said fast is held, not dropped (`MOMENT_FLOOR_MS`), so "takes at
    // least a second to say" is gone; the last 4 seconds are the end card's
    // only; and what a moment may not stand on is named.
    if let Some((name, most, apart)) = limits_of(rows, EventKind::KineticMoment) {
        let tail = if end_card.is_some() {
            ", never in its last 4 seconds when the plan has an end card"
        } else {
            ""
        };
        // QT1, second reading (12 real plans: 0 moments kept of 12; 5 were lines of 7 to 9
        // words once their end was mended, 4 met a transition): the row's most said as the
        // most, a shorter line asked for, the count spelled out; and a transition named
        // as what a moment may stand beside (`validate_moment::swept`). Third reading (11
        // moments kept of 15, but 5 of the 11 stopped mid-thought, "one of the last"): the
        // words must be a finished thought read alone, with examples of both.
        let most_words = rows
            .iter()
            .find(|row| row.kind == EventKind::KineticMoment)
            .map_or(0, |row| match row.anchor {
                AnchorRule::Words { max, .. } => max,
                AnchorRule::Point | AnchorRule::ClipWide => 0,
            });
        let over = most_words.saturating_add(1);
        let beside = name_of(rows, EventKind::Transition).map_or_else(String::new, |wipe| {
            format!(" A {wipe} may come right before one or right after it.")
        });
        let _ = writeln!(
            out,
            "\nThe text moment: write a {name} on each line a viewer would repeat: a punchline, \
             a claim, the sentence the clip turns on. Nearly every clip has one, and a clip of \
             40 seconds or more usually has two: up to {most} in a clip, at least {apart} \
             seconds apart. Each is one whole sentence, or one clause of it, and short: 4 or 5 \
             words is best and {most_words} is the most. Read those words alone, without the \
             rest of the sentence: they must be a finished thought (\"It is the game.\", \"it \
             cleans our brain\"), never the start of one (\"one of the last\", \"That would \
             require a\", \"if you don't want to miss\"). A sentence with no such words gets \
             no {name}. Count the words before you write it: \
             a line of {over} words or more is never a {name}. Its anchors hold that whole \
             line: start is its first word's index and end is the index after its last word, \
             so end minus start is the number of words; key and also are indexes from start \
             to end minus 1.{beside} Never the hook, \
             never in the short's first 3 seconds{tail}, and never on the words of a card, a \
             number, an icon, an emoji or a shape frame, or within 2 seconds after one."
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
    use crate::catalog::{EVENT_ZONE, ParamSpec, Producers, catalog};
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
                "The shape frame: every clip of 20 seconds or more gets one shape_frame",
            ),
            (
                EventKind::Transition,
                "transition",
                "Transitions: use a transition wherever the speaker turns",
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
            "\nBig emoji: give an emoji to each concrete thing, feeling or action an emoji shows \
             well, about one every 10 seconds of the clip, and give it the place big, unless the \
             caption needs it under its word.\n"
        );
        // The place on another kind's row does not count.
        let elsewhere = ItemSpec {
            params: &PLACES_WITH_BIG,
            ..row(EventKind::IconPop, "icon_pop")
        };
        assert_eq!(look_text(&[elsewhere]), "");
    }

    /// QT1: the numbers' sentence comes with the number moment's row, and the
    /// emphasis' only beside a row of catalog 4's own.
    #[test]
    fn the_numbers_and_the_emphasis_sentences_need_their_rows() {
        let number = look_text(&[row(EventKind::NumberMoment, "number_moment")]);
        assert!(
            number.contains(
                "
Numbers: give every number the point turns on"
            ),
            "{number}"
        );
        assert!(
            number.contains("a number_moment. Its value is one number"),
            "{number}"
        );
        let emphasis = row(EventKind::Emphasis, "emphasis");
        assert_eq!(look_text(&[emphasis]), "");
        let with = look_text(&[emphasis, row(EventKind::EndCard, "end_card")]);
        let start = "
Emphasis in a finished short: mark the word that carries the sentence";
        assert!(with.starts_with(start), "{with}");
        assert!(
            with.contains("with an emphasis in about every second sentence"),
            "{with}"
        );
    }

    /// QT1: each count and distance the text says is its row's own.
    #[test]
    fn the_counts_and_the_distances_are_the_rows_own() {
        let two = ItemSpec {
            max_per_clip: 2,
            min_gap_ms: 8_000,
            ..row(EventKind::KineticMoment, "kinetic_moment")
        };
        let text = look_text(&[two]);
        assert!(
            text.contains("up to 2 in a clip, at least 8 seconds apart"),
            "{text}"
        );
        assert!(!text.contains("end card"), "{text}");
        // The transition is named beside the moment only with its row.
        assert!(!text.contains("may come right before one"), "{text}");
        let five = ItemSpec {
            max_per_clip: 5,
            min_gap_ms: 6_500,
            ..row(EventKind::Transition, "transition")
        };
        assert!(look_text(&[five]).contains("up to 5 in a clip, at least 6.5 seconds apart"));
        // The last 4 seconds are named only with the end card's row.
        let both = look_text(&[two, row(EventKind::EndCard, "end_card")]);
        assert!(
            both.contains("never in its last 4 seconds when the plan has an end card"),
            "{both}"
        );
        // Catalog 4's own text says what its rows hold.
        let look = look_text(catalog_look());
        for said in [
            "gets a second: up to 2 in a clip, at least 8 seconds apart",
            "The line takes 3 to 6 seconds to say: read that from the words' own times",
            "mark each, up to 4 in a clip, at least 6 seconds apart",
            "write a kinetic_moment on each line a viewer would repeat",
            "usually has two: up to 2 in a clip, at least 8 seconds apart",
            "4 or 5 words is best and 6 is the most",
            "a line of 7 words or more is never a kinetic_moment",
            "they must be a finished thought",
            "A sentence with no such words gets no kinetic_moment.",
            "A transition may come right before one or right after it.",
            "\"1%\", not \"top 1%\"",
            "an emphasis in about every second sentence",
            "about one every 10 seconds of the clip",
        ] {
            assert!(look.contains(said), "{said}: {look}");
        }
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
