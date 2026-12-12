//! V6.6b (v6.6bimplementation D-663, DC-28): catalog 4, beside catalog 2.
//! `catalog()`, `spec()` and `CATALOG_VERSION` in `catalog.rs` are not
//! touched: every prompt, schema, snapshot and limit of catalog 2 stays as it
//! is. Catalog 4 is catalog 2's rows, read from `catalog()` itself (so a
//! change to catalog 2 cannot hide), followed by the rows of `LOOK_ROWS`.
//! The number 3 is skipped: prompt 3 is catalog 2's kinds with cuts (D-519).
//!
//! A kind gets its row in the prompt that makes it drawable, so the model is
//! never offered a kind this build cannot draw (D-662): `list_builder` from
//! P298, `versus` from P301, `end_card` from P316. The limits of each row are D-666's
//! (assumptions, TE-44).
//!
//! One row of catalog 2 is read differently at catalog 4 (D-679, P310):
//! `emoji`, whose `place` also offers `big`. Catalog 2's own row is not
//! touched; catalog 4 holds a copy of it with `EMOJI_PARAMS` and its own
//! sentence, and every other value of the row as catalog 2 has it.

use std::sync::OnceLock;

use offcut_types::{EmojiId, EventKind};

use crate::catalog::{
    AnchorRule, CATALOG_VERSION, EVENT_ZONE, ItemSpec, ParamSpec, ParamTy, Producers, VIDEO_ZONE,
    catalog, spec,
};
use crate::validate_moment::{MOMENT_MAX_WORDS, MOMENT_MIN_WORDS};

/// The catalog of the finished look (the flag `finished_look`).
pub const CATALOG_LOOK: u32 = 4;

/// V6.6b (P316, D-685): the end card's zone: the held frame after the last
/// word, which no other kind takes (V-6 compares zones by name).
pub const END_ZONE: &str = "end";

/// V6.6b (P324, D-684): the transition's zone, which no other row names: a wipe is over
/// the whole frame for a moment and takes nothing from another item (V-6 compares zones
/// by name); its own rule beside the cards is `validate_look::wipes_kept`.
pub const WIPE_ZONE: &str = "wipe";

/// V6.6b (P321e, D-710): the text moment's zone, which no other row names: V-6 never
/// drops another item because of a moment (its own rule is `validate_moment`).
pub const MOMENT_ZONE: &str = "moment";

/// The rows catalog 4 adds to catalog 2's, in code order (D-661's order).
const LOOK_ROWS: [ItemSpec; 12] = [
    // P298 (plan section 8, D-666): a list on a card, a row at a time.
    ItemSpec {
        kind: EventKind::ListBuilder,
        name: "list_builder",
        purpose: "A list the speaker gives, built on a card: an optional header, then two to six \
                  items, each appearing as it is said. Point each item at the word that starts it.",
        anchor: AnchorRule::Words { min: 2, max: 400 },
        params: &[
            ParamSpec {
                name: "header",
                ty: ParamTy::Label { max_chars: 24 },
                required: false,
            },
            ParamSpec {
                name: "items",
                ty: ParamTy::ListPoints {
                    max: 6,
                    label_chars: 32,
                },
                required: true,
            },
        ],
        producers: Producers::Model,
        zone: EVENT_ZONE,
        max_per_clip: 2,
        min_gap_ms: 8_000,
    },
    // P299 (plan section 8, D-666 to D-668): a number on a card.
    ItemSpec {
        kind: EventKind::NumberMoment,
        name: "number_moment",
        purpose: "The number the short turns on, given a moment of its own on a card: it counts up \
                  (form count), or fills a bar when it is a percentage from 0 to 100 (form bar). \
                  Point value at the words that say the number, and anchor the item to those \
                  same words and no others: one number with its unit, never a range ('seven or \
                  eight hours') and never two numbers.",
        anchor: AnchorRule::Words { min: 1, max: 6 },
        params: &[
            ParamSpec {
                name: "value",
                ty: ParamTy::QuantityRef,
                required: true,
            },
            ParamSpec {
                name: "form",
                ty: ParamTy::Enum(&["count", "bar"]),
                required: true,
            },
            ParamSpec {
                name: "label",
                ty: ParamTy::Label { max_chars: 24 },
                required: false,
            },
        ],
        producers: Producers::Model,
        zone: EVENT_ZONE,
        max_per_clip: 4,
        min_gap_ms: 2_000,
    },
    // P300 (plan section 8, D-666, D-667): a line worth quoting, in the speaker's own words.
    ItemSpec {
        kind: EventKind::QuoteCard,
        name: "quote_card",
        purpose: "A line worth quoting, shown on a card in the speaker's own words: you point at \
                  the words, you never write them. Anchor it to the line, inside one sentence, and \
                  set quote to the same words as the anchors.",
        anchor: AnchorRule::Words { min: 3, max: 16 },
        params: &[ParamSpec {
            name: "quote",
            ty: ParamTy::WordRange,
            required: true,
        }],
        producers: Producers::Model,
        zone: EVENT_ZONE,
        max_per_clip: 2,
        min_gap_ms: 6_000,
    },
    // P301 (plan section 8, D-666, D-667): two sides compared, with their numbers when
    // both were spoken.
    ItemSpec {
        kind: EventKind::Versus,
        name: "versus",
        purpose: "Two things the speaker sets against each other, side by side on a card: a short \
                  label for each side. When the speaker says a number for both, point left_value \
                  and right_value at the words that say them: give both, or neither.",
        anchor: AnchorRule::Words { min: 3, max: 40 },
        params: &[
            ParamSpec {
                name: "left",
                ty: ParamTy::Label { max_chars: 36 },
                required: true,
            },
            ParamSpec {
                name: "right",
                ty: ParamTy::Label { max_chars: 36 },
                required: true,
            },
            ParamSpec {
                name: "left_value",
                ty: ParamTy::QuantityRef,
                required: false,
            },
            ParamSpec {
                name: "right_value",
                ty: ParamTy::QuantityRef,
                required: false,
            },
        ],
        producers: Producers::Model,
        zone: EVENT_ZONE,
        max_per_clip: 2,
        min_gap_ms: 6_000,
    },
    // P317 (plan section 8, D-666): a term the speaker explains, and what it means.
    ItemSpec {
        kind: EventKind::DefinitionCard,
        name: "definition_card",
        purpose: "A term the speaker explains, on a card: term is the term as said, gloss what it \
                  means in a few words, from what the speaker says.",
        anchor: AnchorRule::Words { min: 2, max: 30 },
        params: &[
            ParamSpec {
                name: "term",
                ty: ParamTy::Label { max_chars: 24 },
                required: true,
            },
            ParamSpec {
                name: "gloss",
                ty: ParamTy::Label { max_chars: 72 },
                required: true,
            },
        ],
        producers: Producers::Model,
        zone: EVENT_ZONE,
        max_per_clip: 2,
        min_gap_ms: 6_000,
    },
    // P318 (plan section 8, D-666): steps on a row of dots, one a clip.
    ItemSpec {
        kind: EventKind::StepTracker,
        name: "step_tracker",
        purpose: "Steps the speaker walks through in order, on a row of numbered dots: two to five \
                  steps, each a short label, pointed at the word that starts it.",
        anchor: AnchorRule::Words { min: 2, max: 400 },
        params: &[ParamSpec {
            name: "steps",
            ty: ParamTy::ListPoints {
                max: 5,
                label_chars: 32,
            },
            required: true,
        }],
        producers: Producers::Model,
        zone: EVENT_ZONE,
        max_per_clip: 1,
        min_gap_ms: 0,
    },
    // P319 (plan section 8, D-666): moments in time down a line, one a clip.
    ItemSpec {
        kind: EventKind::Timeline,
        name: "timeline",
        purpose: "Moments the speaker goes through in time, in order, down a line: two to \
                  five points, each a short label (a year, a stage), pointed at the word \
                  that starts it.",
        anchor: AnchorRule::Words { min: 2, max: 400 },
        params: &[ParamSpec {
            name: "points",
            ty: ParamTy::ListPoints {
                max: 5,
                label_chars: 32,
            },
            required: true,
        }],
        producers: Producers::Model,
        zone: EVENT_ZONE,
        max_per_clip: 1,
        min_gap_ms: 0,
    },
    // P320 (plan section 8, D-666): things ticked off, one a clip.
    ItemSpec {
        kind: EventKind::Checklist,
        name: "checklist",
        purpose: "Things the speaker ticks off, each done or checked as they say it: two \
                  to six items, each a short label, pointed at the word where it is ticked.",
        anchor: AnchorRule::Words { min: 2, max: 400 },
        params: &[ParamSpec {
            name: "items",
            ty: ParamTy::ListPoints {
                max: 6,
                label_chars: 32,
            },
            required: true,
        }],
        producers: Producers::Model,
        zone: EVENT_ZONE,
        max_per_clip: 1,
        min_gap_ms: 0,
    },
    // P323 (D-684, D-666): the speaker inside a shape over a soft fill, one a clip; the
    // video's zone, so never while a punch-in holds the picture.
    ItemSpec {
        kind: EventKind::ShapeFrame,
        name: "shape_frame",
        purpose: "For one stretch the speaker is shown inside a shape over a soft blurred \
                  background, as for a personal aside: shape is circle, or rounded for a \
                  rounded square.",
        anchor: AnchorRule::Words { min: 3, max: 60 },
        params: &[ParamSpec {
            name: "shape",
            ty: ParamTy::Enum(&["circle", "rounded"]),
            required: true,
        }],
        producers: Producers::Model,
        zone: VIDEO_ZONE,
        // QT1 (2026-12-11, the founder: "shape frames are also very few"): two a clip, 8 s apart.
        max_per_clip: 2,
        min_gap_ms: 8_000,
    },
    // P324 (D-684, D-666): a shape wipe at a change of topic: a point, three a clip, 8 s
    // apart, in a zone of its own.
    ItemSpec {
        kind: EventKind::Transition,
        name: "transition",
        purpose: "A shape in the accent colour sweeps across the frame where the speaker moves \
                  to a new topic: at is the first word of the new topic; kind is circle_wipe, \
                  diagonal_wipe, slide_wipe, blinds_wipe or shutter_wipe.",
        anchor: AnchorRule::Point,
        params: &[
            ParamSpec {
                name: "at",
                ty: ParamTy::WordIdx,
                required: true,
            },
            ParamSpec {
                name: "kind",
                // QT3 (the founder: "add more transitions"): three more shapes.
                ty: ParamTy::Enum(&[
                    "circle_wipe",
                    "diagonal_wipe",
                    "slide_wipe",
                    "blinds_wipe",
                    "shutter_wipe",
                ]),
                required: true,
            },
        ],
        producers: Producers::Model,
        zone: WIPE_ZONE,
        // QT1 (the founder: "add more transitions"): four a clip, 6 s apart (were 3 and 8 s).
        max_per_clip: 4,
        min_gap_ms: 6_000,
    },
    // P316 (F-1, D-685, D-688): the short ends on a card over its held last frame.
    ItemSpec {
        kind: EventKind::EndCard,
        name: "end_card",
        purpose: "The short ends on a card over its last frame, held 2.5 s, carrying what the \
                  speaker asks the viewer to do: cta is that request in the speaker's own words.",
        anchor: AnchorRule::ClipWide,
        params: &[ParamSpec {
            name: "cta",
            ty: ParamTy::Label { max_chars: 32 },
            required: true,
        }],
        producers: Producers::Model,
        zone: END_ZONE,
        max_per_clip: 1,
        min_gap_ms: 0,
    },
    // P321e (D-710, D-716; written in P321c, added with its draw, D-662): one key
    // sentence, full screen over the dimmed speaker.
    ItemSpec {
        kind: EventKind::KineticMoment,
        name: "kinetic_moment",
        purpose: "A line worth repeating, shown full screen over the dimmed speaker, each \
                  word landing as it is said: a whole sentence or clause of 4 to 6 words. key \
                  is its strongest word; also, optionally, one more.",
        anchor: AnchorRule::Words {
            min: MOMENT_MIN_WORDS,
            max: MOMENT_MAX_WORDS,
        },
        params: &[
            ParamSpec {
                name: "key",
                ty: ParamTy::WordIdx,
                required: true,
            },
            ParamSpec {
                name: "also",
                ty: ParamTy::WordIdx,
                required: false,
            },
        ],
        producers: Producers::Model,
        zone: MOMENT_ZONE,
        // QT1 (the founder: the full-screen words "also very few"): two a clip, 8 s apart.
        max_per_clip: 2,
        min_gap_ms: 8_000,
    },
];

/// The value of `place` that only catalog 4 offers: a big emoji in the event
/// zone, for its sentence (D-679).
pub const PLACE_BIG: &str = "big";

/// The params of catalog 4's `emoji` row: catalog 2's, with `big` among the
/// places.
const EMOJI_PARAMS: [ParamSpec; 3] = [
    ParamSpec {
        name: "word",
        ty: ParamTy::WordIdx,
        required: true,
    },
    ParamSpec {
        name: "emoji",
        ty: ParamTy::Enum(&EmojiId::NAMES),
        required: true,
    },
    ParamSpec {
        name: "place",
        ty: ParamTy::Enum(&["beside", "under", PLACE_BIG]),
        required: true,
    },
];

/// The sentence catalog 4 gives the model for an emoji.
const EMOJI_PURPOSE: &str = "A word an emoji says better: show it big on screen while the sentence \
                             lasts (place big), or put it under the word, or beside it.";

/// A row of catalog 2 as catalog 4 holds it: the `emoji` row with
/// `EMOJI_PARAMS` and `EMOJI_PURPOSE`, every other row as it is.
fn as_look(row: &ItemSpec) -> ItemSpec {
    if row.kind == EventKind::Emoji {
        ItemSpec {
            purpose: EMOJI_PURPOSE,
            params: &EMOJI_PARAMS,
            ..*row
        }
    } else {
        *row
    }
}

static ROWS: OnceLock<Vec<ItemSpec>> = OnceLock::new();

/// Catalog 4: every row of `catalog()` (`as_look`'s reading of it), then
/// `LOOK_ROWS`.
pub fn catalog_look() -> &'static [ItemSpec] {
    ROWS.get_or_init(|| catalog().iter().map(as_look).chain(LOOK_ROWS).collect())
}

/// The number a catalog is read as: `CATALOG_LOOK` is itself, and every
/// other number is catalog 2, which is what a build without the look reads.
pub fn known_catalog(catalog: u32) -> u32 {
    if catalog == CATALOG_LOOK {
        CATALOG_LOOK
    } else {
        CATALOG_VERSION
    }
}

/// The rows of a catalog (`known_catalog`'s reading of its number).
pub fn rows_at(catalog: u32) -> &'static [ItemSpec] {
    if known_catalog(catalog) == CATALOG_LOOK {
        catalog_look()
    } else {
        self::catalog()
    }
}

/// The row of a kind in a catalog; `None` when that catalog does not hold it.
/// At catalog 2 this is `spec(kind)`, the same lookup as before V6.6b.
pub fn spec_at(catalog: u32, kind: EventKind) -> Option<&'static ItemSpec> {
    if known_catalog(catalog) == CATALOG_LOOK {
        catalog_look().iter().find(|row| row.kind == kind)
    } else {
        spec(kind)
    }
}

#[cfg(test)]
mod tests {
    use std::collections::BTreeSet;

    use super::*;

    /// Every kind the types hold: catalog 2's nine, then V6.6b's twelve.
    const KINDS: [EventKind; 21] = [
        EventKind::NumberReveal,
        EventKind::ListReveal,
        EventKind::FromTo,
        EventKind::KeywordPop,
        EventKind::Emphasis,
        EventKind::PunchIn,
        EventKind::IconPop,
        EventKind::Emoji,
        EventKind::HookTitle,
        EventKind::ListBuilder,
        EventKind::NumberMoment,
        EventKind::QuoteCard,
        EventKind::Versus,
        EventKind::DefinitionCard,
        EventKind::StepTracker,
        EventKind::Timeline,
        EventKind::Checklist,
        EventKind::ShapeFrame,
        EventKind::Transition,
        EventKind::EndCard,
        EventKind::KineticMoment,
    ];

    #[test]
    fn the_numbers_are_2_and_4() {
        assert_eq!((CATALOG_VERSION, CATALOG_LOOK), (2, 4));
    }

    #[test]
    fn catalog_4_starts_with_every_row_of_catalog_2_and_only_the_emoji_s_differs() {
        let (two, four) = (catalog(), catalog_look());
        assert!(four.len() >= two.len());
        for (old, new) in two.iter().zip(four) {
            if old.kind == EventKind::Emoji {
                // P310 (D-679): the same row but for its places and its sentence.
                assert_eq!(
                    ItemSpec {
                        purpose: old.purpose,
                        params: old.params,
                        ..*new
                    },
                    *old
                );
                assert_ne!(old, new);
            } else {
                assert_eq!(old, new, "{}", old.name);
            }
        }
        assert_eq!(four.len(), two.len() + LOOK_ROWS.len());
    }

    #[test]
    fn catalog_4_s_emoji_offers_catalog_2_s_places_and_then_big() {
        let place = |rows: &[ItemSpec]| {
            rows.iter()
                .find(|row| row.kind == EventKind::Emoji)
                .and_then(|row| row.params.iter().find(|param| param.name == "place"))
                .map(|param| param.ty)
        };
        let Some(ParamTy::Enum(old)) = place(catalog()) else {
            panic!("catalog 2's emoji has no place");
        };
        let Some(ParamTy::Enum(new)) = place(catalog_look()) else {
            panic!("catalog 4's emoji has no place");
        };
        assert_eq!(old, ["beside", "under"]);
        assert_eq!(new, ["beside", "under", PLACE_BIG]);
        // The other two params are catalog 2's, value for value.
        let params = |rows: &'static [ItemSpec]| {
            rows.iter()
                .find(|row| row.kind == EventKind::Emoji)
                .map(|row| row.params)
        };
        let (Some(old), Some(new)) = (params(catalog()), params(catalog_look())) else {
            panic!("no emoji row");
        };
        assert_eq!(old.len(), new.len());
        for (a, b) in old.iter().zip(new).take(2) {
            assert_eq!(a, b, "{}", a.name);
        }
    }

    #[test]
    fn a_row_s_kind_and_name_are_its_own_in_catalog_4() {
        let kinds: BTreeSet<EventKind> = catalog_look().iter().map(|row| row.kind).collect();
        let names: BTreeSet<&str> = catalog_look().iter().map(|row| row.name).collect();
        assert_eq!(kinds.len(), catalog_look().len());
        assert_eq!(names.len(), catalog_look().len());
    }

    #[test]
    fn at_catalog_2_a_row_is_spec_s_for_every_kind() {
        for kind in KINDS {
            assert_eq!(spec_at(CATALOG_VERSION, kind), spec(kind), "{kind:?}");
        }
        assert_eq!(rows_at(CATALOG_VERSION), catalog());
    }

    #[test]
    fn at_catalog_4_a_kind_has_a_row_only_when_catalog_4_lists_it() {
        for kind in KINDS {
            let listed = catalog_look().iter().find(|row| row.kind == kind);
            assert_eq!(spec_at(CATALOG_LOOK, kind), listed, "{kind:?}");
            // Catalog 2's kinds keep catalog 2's row until a prompt gives one its own.
            if let Some(old) = spec(kind) {
                assert_eq!(listed.map(|row| row.kind), Some(old.kind));
            }
        }
        assert_eq!(rows_at(CATALOG_LOOK), catalog_look());
    }

    /// The kinds of V6.6b that are drawable, so have a row, in code order;
    /// the rest have none. Each kind's prompt adds its name here with its row
    /// (P298 replaced P293's "none has a row yet").
    #[test]
    fn the_kinds_of_v6_6b_with_a_row() {
        let with: Vec<EventKind> = KINDS
            .into_iter()
            .filter(|&kind| spec(kind).is_none() && spec_at(CATALOG_LOOK, kind).is_some())
            .collect();
        assert_eq!(
            with,
            [
                EventKind::ListBuilder,
                EventKind::NumberMoment,
                EventKind::QuoteCard,
                EventKind::Versus,
                EventKind::DefinitionCard,
                EventKind::StepTracker,
                EventKind::Timeline,
                EventKind::Checklist,
                EventKind::ShapeFrame,
                EventKind::Transition,
                EventKind::EndCard,
                EventKind::KineticMoment
            ]
        );
        let rows: Vec<EventKind> = LOOK_ROWS.iter().map(|row| row.kind).collect();
        assert_eq!(rows, with, "the rows are in code order, once each");
        for row in &LOOK_ROWS {
            // The name on the wire is the kind's serde name; no rule writes a kind of the look.
            assert_eq!(
                serde_json::to_string(&row.kind).unwrap(),
                format!("\"{}\"", row.name)
            );
            assert_eq!(row.producers, Producers::Model, "{}", row.name);
        }
    }

    /// D-666's limits, row by row.
    #[test]
    fn the_rows_limits_are_d666_s() {
        let limits = |kind| {
            let row = spec_at(CATALOG_LOOK, kind).unwrap();
            (row.max_per_clip, row.min_gap_ms, row.zone, row.anchor)
        };
        assert_eq!(
            limits(EventKind::ListBuilder),
            (2, 8_000, EVENT_ZONE, AnchorRule::Words { min: 2, max: 400 })
        );
        assert_eq!(
            limits(EventKind::NumberMoment),
            (4, 2_000, EVENT_ZONE, AnchorRule::Words { min: 1, max: 6 })
        );
        assert_eq!(
            limits(EventKind::QuoteCard),
            (2, 6_000, EVENT_ZONE, AnchorRule::Words { min: 3, max: 16 })
        );
        assert_eq!(
            limits(EventKind::Versus),
            (2, 6_000, EVENT_ZONE, AnchorRule::Words { min: 3, max: 40 })
        );
        // P317: two a clip, 6 s apart, over 2 to 30 words.
        assert_eq!(
            limits(EventKind::DefinitionCard),
            (2, 6_000, EVENT_ZONE, AnchorRule::Words { min: 2, max: 30 })
        );
        // P318: one a clip.
        assert_eq!(
            limits(EventKind::StepTracker),
            (1, 0, EVENT_ZONE, AnchorRule::Words { min: 2, max: 400 })
        );
        // P319: one a clip.
        assert_eq!(
            limits(EventKind::Timeline),
            (1, 0, EVENT_ZONE, AnchorRule::Words { min: 2, max: 400 })
        );
        // P320: one a clip.
        assert_eq!(
            limits(EventKind::Checklist),
            (1, 0, EVENT_ZONE, AnchorRule::Words { min: 2, max: 400 })
        );
        // P323 (D-684), QT1 (the founder, 2026-12-11): two a clip, 8 s apart (was one), 3 to
        // 60 words, in the video's zone.
        assert_eq!(
            limits(EventKind::ShapeFrame),
            (2, 8_000, VIDEO_ZONE, AnchorRule::Words { min: 3, max: 60 })
        );
        // P324 (D-684), QT1: four a clip, 6 s apart (were three and 8 s), a point, in a zone
        // of its own.
        assert_eq!(
            limits(EventKind::Transition),
            (4, 6_000, WIPE_ZONE, AnchorRule::Point)
        );
        // P316 (D-685): one a clip, clip-wide, in a zone of its own.
        assert_eq!(
            limits(EventKind::EndCard),
            (1, 0, END_ZONE, AnchorRule::ClipWide)
        );
        // P321e (D-710), P327d (CP 3), QT1: two a clip, 8 s apart (was one), 4 to 6 words,
        // in a zone of its own.
        assert_eq!(
            limits(EventKind::KineticMoment),
            (2, 8_000, MOMENT_ZONE, AnchorRule::Words { min: 4, max: 6 })
        );
    }

    #[test]
    fn any_other_number_reads_as_catalog_2() {
        for other in [0, 1, 2, 3, 5, 6, u32::MAX] {
            assert_eq!(known_catalog(other), CATALOG_VERSION, "{other}");
            assert_eq!(rows_at(other), catalog(), "{other}");
            assert_eq!(
                spec_at(other, EventKind::Emoji),
                spec(EventKind::Emoji),
                "{other}"
            );
            assert_eq!(spec_at(other, EventKind::QuoteCard), None, "{other}");
        }
        assert_eq!(known_catalog(CATALOG_LOOK), CATALOG_LOOK);
    }
}
