//! V6.6b (QT11; the founder, 2026-12-11): a coloured Emphasis under the
//! finished look. With any switch of the look on, the word is in its colour
//! from the moment its line is shown; from the moment it is said, every
//! frame is the frame of before. A highlight and an underline are not
//! touched, and with `Look::none()` (every build without `finished_look`)
//! nothing is: `tests/emphasis.rs` stays as it was written.

#![allow(
    clippy::unwrap_used,
    clippy::expect_used,
    clippy::panic,
    clippy::indexing_slicing
)]

#[path = "common/model.rs"]
mod model;
#[path = "common/scenes.rs"]
mod scenes;

use std::collections::BTreeMap;

use offcut_scene::{DisplayList, Scene};
use offcut_types::{
    EmphasisSize, EventId, EventKind, ItemParams, Look, OutMs, PlanItem, StyleId, Treatment,
    WordIdx, WordRange,
};

const STYLES: [StyleId; 4] = [StyleId::Clean, StyleId::Bold, StyleId::Tech, StyleId::Glow];

/// "brutal" is word 4 of the first sentence: said after its line is shown,
/// in every style. "week" is said twice, in two chunks.
const SENTENCES: [&str; 2] = [
    "The first week felt brutal for everyone.",
    "Thanks for watching, and see you next week.",
];
const WEEK: u32 = 2;
const BRUTAL: u32 = 4;
const LAST_WEEK: u32 = 14;

/// A look with one switch on, which draws nothing in a scene with no card.
const LOOK: Look = Look {
    progress_bar: false,
    reveal: false,
    glass: true,
};

fn emphasis(word: u32, treatment: Treatment) -> PlanItem {
    PlanItem {
        id: EventId::new(9_300),
        kind: EventKind::Emphasis,
        anchors: WordRange {
            start: WordIdx::new(word),
            end: WordIdx::new(word + 1),
        },
        params: ItemParams::Emphasis {
            word: WordIdx::new(word),
            treatment,
            size: EmphasisSize::Normal,
        },
        confidence: None,
    }
}

/// The sentences in `style` with a model's plan of `items`, validated.
fn case(style: StyleId, items: Vec<PlanItem>) -> scenes::Case {
    let case = scenes::written("look-emphasis", &SENTENCES, BTreeMap::new(), |edit, _| {
        edit.style = style;
    });
    let count = items.len();
    let case = model::with_model_items(case, items);
    assert_eq!(case.plan.items().len(), count, "{}", case.name);
    case
}

/// Every frame time of the case at 30 fps.
fn frames(case: &scenes::Case) -> impl Iterator<Item = u32> {
    (0..case.length * 30 / 1000).map(|n| n * 1000 / 30)
}

fn at(scene: &Scene, t: u32) -> DisplayList {
    scene.frame_at(OutMs::new(t))
}

/// The colour `word` is drawn in at `t`, when its chunk is shown.
fn fill(scene: &Scene, t: u32, text: &str) -> Option<offcut_scene::Rgba> {
    scene
        .caption_words(OutMs::new(t))
        .into_iter()
        .find(|(shown, _)| shown.trim_end_matches('.').eq_ignore_ascii_case(text))
        .map(|(_, colour)| colour)
}

#[test]
fn under_a_look_a_coloured_word_is_in_the_accent_from_the_moment_its_line_is_shown() {
    for style in STYLES {
        for (word, text) in [(BRUTAL, "brutal"), (WEEK, "week")] {
            let with = case(style, vec![emphasis(word, Treatment::Colour)]);
            let plain = case(style, Vec::new());
            let said = with.transcript.words[word as usize].start_ms.get();
            assert_eq!(with.plan.items()[0].span.start.get(), said);
            let look = scenes::build(&with, 1080).with_look(LOOK);
            let base = scenes::build(&with, 1080);
            let none = scenes::build(&plain, 1080);
            let theme = offcut_scene::Theme::default_for(style);
            let (mut early, mut later) = (0, 0);
            for t in frames(&with) {
                let shown = look.word_box(OutMs::new(t), WordIdx::new(word)).is_some();
                if shown && t < said {
                    // Before it is said: the accent under the look, and without it the line of no emphasis.
                    assert_eq!(
                        fill(&look, t, text),
                        Some(theme.accent),
                        "{style:?} {text} at {t}"
                    );
                    assert_eq!(at(&base, t), at(&none, t), "{style:?} {text} at {t}");
                    assert_ne!(at(&look, t), at(&base, t), "{style:?} {text} at {t}");
                    early += 1;
                } else {
                    // From the moment it is said, and in every other line: the frame of before.
                    assert_eq!(at(&look, t), at(&base, t), "{style:?} {text} at {t}");
                    later += u32::from(shown);
                }
            }
            // A style of short lines shows the line only a frame or two before a word of it is said.
            assert!(early > 0 && later > 2, "{style:?} {text}: {early} {later}");
        }
    }
}

#[test]
fn the_same_word_in_another_line_is_not_coloured() {
    for style in STYLES {
        let with = case(style, vec![emphasis(WEEK, Treatment::Colour)]);
        let plain = case(style, Vec::new());
        let look = scenes::build(&with, 1080).with_look(LOOK);
        let none = scenes::build(&plain, 1080).with_look(LOOK);
        let mut seen = 0;
        for t in frames(&with) {
            if look
                .word_box(OutMs::new(t), WordIdx::new(LAST_WEEK))
                .is_some()
            {
                assert_eq!(at(&look, t), at(&none, t), "{style:?} at {t}");
                seen += 1;
            }
        }
        assert!(seen > 5, "{style:?}: {seen}");
    }
}

#[test]
fn a_highlight_and_an_underline_are_drawn_in_at_the_word_as_before() {
    for style in STYLES {
        for treatment in [Treatment::Highlight, Treatment::Underline] {
            let with = case(style, vec![emphasis(BRUTAL, treatment)]);
            let look = scenes::build(&with, 1080).with_look(LOOK);
            let base = scenes::build(&with, 1080);
            for t in frames(&with) {
                assert_eq!(at(&look, t), at(&base, t), "{style:?} {treatment:?} at {t}");
            }
        }
    }
}

#[test]
fn without_a_look_no_frame_changes() {
    for style in STYLES {
        let with = case(style, vec![emphasis(BRUTAL, Treatment::Colour)]);
        let none = scenes::build(&with, 1080).with_look(Look::none());
        let base = scenes::build(&with, 1080);
        for t in frames(&with) {
            assert_eq!(at(&none, t), at(&base, t), "{style:?} at {t}");
        }
    }
}
