//! V6.7 part T (P357, F5 of 14 December; v6.7implementation §13, D-765):
//! no highlight pill on a word that is not shown. The roadmap's Hinglish has
//! words in Devanagari, which the captions' fonts have no glyph for: such a
//! word is shaped to nothing and, while it was said, Clean's pill was drawn
//! on its box, a lone yellow dash, and the next word's pill slid in from it.
//! Under a look the word is not on its line (`look.rs`, `leave_out_undrawn`):
//! no pill while it is said, the next word's pill grows on its own box, and
//! every other frame is the frame of before. With `Look::none()` (every build
//! without `finished_look`) the scene is the one of before, frame for frame.

#![allow(
    clippy::unwrap_used,
    clippy::expect_used,
    clippy::panic,
    clippy::indexing_slicing
)]

#[path = "common/scenes.rs"]
mod scenes;

use std::collections::BTreeMap;

use offcut_scene::display_list::{DrawCmd, Rect};
use offcut_scene::{DisplayList, Scene, Theme};
use offcut_types::{Look, OutMs, StyleId};

/// "करता" alone; "हूँ," of which only the comma has a glyph.
const HINGLISH: [&str; 2] = ["Check the SANS करता training now.", "So हूँ, it works fine."];
/// The same words with none the fonts cannot draw, a number with its sign included.
const LATIN: [&str; 2] = [
    "Check the SANS course training now.",
    "So yes, it costs ₹4,000 fine.",
];

/// A look with one switch on, which draws nothing in a scene with no card.
const LOOK: Look = Look {
    progress_bar: false,
    reveal: false,
    glass: true,
};

/// The time after a word in which the next word's pill slides in (D-170's 90 ms, with room).
const SLIDE_MS: u32 = 200;

fn case(sentences: &[&str]) -> scenes::Case {
    scenes::written("look-words", sentences, BTreeMap::new(), |edit, _| {
        edit.style = StyleId::Clean;
    })
}

/// Every frame time of the case at 30 fps.
fn frames(case: &scenes::Case) -> impl Iterator<Item = u32> {
    (0..case.length * 30 / 1000).map(|n| n * 1000 / 30)
}

fn at(scene: &Scene, t: u32) -> DisplayList {
    scene.frame_at(OutMs::new(t))
}

/// The rectangles in Clean's accent: the pill, and nothing else in these scenes.
fn pills(list: &DisplayList) -> Vec<Rect> {
    let accent = Theme::default_for(StyleId::Clean).accent;
    list.cmds
        .iter()
        .filter_map(|cmd| {
            if let DrawCmd::FillRect { rect, color, .. } = cmd
                && *color == accent
            {
                Some(*rect)
            } else {
                None
            }
        })
        .collect()
}

fn devanagari(text: &str) -> bool {
    text.chars().any(|c| ('\u{0900}'..='\u{097F}').contains(&c))
}

/// The spans, in ms, of the words in Devanagari.
fn undrawn(case: &scenes::Case) -> Vec<(u32, u32)> {
    case.transcript
        .words
        .iter()
        .filter(|word| devanagari(&word.text))
        .map(|word| (word.start_ms.get(), word.end_ms.get()))
        .collect()
}

#[test]
fn under_a_look_no_pill_is_drawn_while_a_word_the_fonts_cannot_draw_is_said() {
    let hinglish = case(&HINGLISH);
    let spans = undrawn(&hinglish);
    assert_eq!(spans.len(), 2, "both words are in the transcript");
    let look = scenes::build(&hinglish, 1080).with_look(LOOK);
    let base = scenes::build(&hinglish, 1080);
    let (mut said, mut dashes) = (0, 0);
    for t in frames(&hinglish) {
        if !spans.iter().any(|&(start, end)| start <= t && t < end) {
            continue;
        }
        // Before: a pill on the word, sliding onto a box of no width, then a dash (the finding).
        let before = pills(&at(&base, t));
        assert_eq!(before.len(), 1, "{} at {t}", hinglish.name);
        dashes += usize::from(before[0].w < 60.0);
        // Under the look: no pill.
        assert!(pills(&at(&look, t)).is_empty(), "at {t}");
        said += 1;
    }
    assert!(said >= 6, "{said} frames");
    assert!(dashes >= 2, "{dashes} dashes before");
}

#[test]
fn the_next_word_s_pill_grows_on_its_own_box_and_every_other_frame_is_as_before() {
    let hinglish = case(&HINGLISH);
    let spans = undrawn(&hinglish);
    let look = scenes::build(&hinglish, 1080).with_look(LOOK);
    let base = scenes::build(&hinglish, 1080);
    let (mut grown, mut marks_gone) = (0, 0);
    for t in frames(&hinglish) {
        let during = spans.iter().any(|&(start, end)| start <= t && t < end);
        let after = spans
            .iter()
            .find(|&&(_, end)| end <= t && t < end + SLIDE_MS);
        if during {
            continue;
        }
        if let Some(&(_, end)) = after {
            // The next word's pill, at rest a moment later, holds it whole from its first frame.
            let rest = pills(&at(&look, end + SLIDE_MS));
            let now = pills(&at(&look, t));
            if let (Some(rest), Some(now)) = (rest.first(), now.first()) {
                assert!(now.x >= rest.x - 0.5, "at {t}: {now:?} left of {rest:?}");
                assert!(now.x + now.w <= rest.x + rest.w + 0.5, "at {t}");
                grown += 1;
            }
            continue;
        }
        let (now, before) = (at(&look, t), at(&base, t));
        if now != before {
            // A line that holds "हूँ,": its stray marks and comma are not drawn, nothing else moves.
            assert!(only_glyphs_left_out(&now, &before), "at {t}");
            marks_gone += 1;
        }
    }
    assert!(grown >= 2, "{grown} frames");
    assert!(marks_gone >= 2, "{marks_gone} frames");
}

/// Whether `now` is `before` with only the word's glyph runs left out, with the layer its shadow
/// is drawn in, every other command in its place.
fn only_glyphs_left_out(now: &DisplayList, before: &DisplayList) -> bool {
    let mut kept = now.cmds.iter().peekable();
    for cmd in &before.cmds {
        if kept.peek() == Some(&cmd) {
            kept.next();
        } else if !matches!(
            cmd,
            DrawCmd::GlyphRun { .. } | DrawCmd::PushLayer { .. } | DrawCmd::PopLayer
        ) {
            return false;
        }
    }
    kept.next().is_none() && now.cmds.len() < before.cmds.len()
}

#[test]
fn words_the_fonts_draw_and_a_scene_with_no_look_are_as_before_frame_for_frame() {
    // Every word drawn, the rupee sign included: the look changes no frame of the captions.
    let latin = case(&LATIN);
    let look = scenes::build(&latin, 1080).with_look(LOOK);
    let base = scenes::build(&latin, 1080);
    for t in frames(&latin) {
        assert_eq!(at(&look, t), at(&base, t), "at {t}");
    }
    // `Look::none()`: the dash of before, kept (every build without `finished_look`).
    let hinglish = case(&HINGLISH);
    let none = scenes::build(&hinglish, 1080).with_look(Look::none());
    let base = scenes::build(&hinglish, 1080);
    for t in frames(&hinglish) {
        assert_eq!(at(&none, t), at(&base, t), "at {t}");
    }
}
