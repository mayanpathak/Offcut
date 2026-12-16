//! V6.6b (v6.6bimplementation D-673, D-669, D-681; Prompt 303): what the
//! edit's look does to a scene that is built. `build_scene` is not changed:
//! the look is given to the scene it made, as the cuts, the joins and the
//! frame path are (`with_applied_cuts`, `with_join_points`,
//! `with_frame_path`).
//!
//! Three things. Glass and the grown card are of the cards only, and the bar
//! is drawn only when asked for, so with `Look::none()` a scene with no card
//! is the scene it was, value for value:
//!
//! - `glass`: every card is drawn on the frosted picture (`card::draw_frame`)
//!   in a frame whose shot is Single; a frame on a stage keeps the solid
//!   panel (`staged::Place::Solid`).
//! - `progress_bar` (P313): the scene draws the progress bar
//!   (`progress_bar.rs`); without it, none.
//! - a card that grew past the event zone's top (`card::CARD_GROW`) while the
//!   captions are above the zone (a placement above the canvas's middle,
//!   `placement::event_zone`) would stand on the captions: it is drawn fitted
//!   into the zone instead, at one scale, as a tall card near a face is
//!   (`face_zones`).
//!
//! And one of the captions (QT11): with any switch of the look on, a word an
//! Emphasis colours is in its colour from the moment its line is shown.

use offcut_types::{Look, Treatment};

use crate::captions::{CaptionWord, Chunk, LineWord};
use crate::display_list::Rect;
use crate::{Scene, placement, progress_bar};

/// Whether `zone` is the free side under the caption block `block`.
fn under(zone: Rect, block: Rect) -> bool {
    zone.y >= block.y + block.h
}

impl Scene {
    /// The scene with the edit's look (`EditState.look`). `Look::none()`
    /// asks for no glass and moves no mark; whatever the look, a grown card
    /// is kept off captions that are above it.
    #[must_use]
    pub fn with_look(mut self, look: Look) -> Scene {
        let zone = placement::event_zone(self.caption_block);
        let captions_above = under(zone, self.caption_block);
        let mut moved = false;
        for track in &mut self.tracks {
            let Some(card) = track.card_mut() else {
                continue;
            };
            card.set_glass(look.glass);
            let keep = captions_above && card.grew_above(zone);
            moved |= card.fit_into(keep.then_some(zone));
        }
        // V6.6b (QT25; the founder's Q3, 2026-12-12): under a look, captions under the lips
        // stay under the mouth (`mouth_first`); without one (`Look::none()`) they are placed
        // as V6.5 places them.
        let mouth_first = !look.is_none();
        let rule_changed = mouth_first != self.mouth_first && self.face.is_some();
        self.mouth_first = mouth_first;
        if moved || rule_changed {
            // The stretches' texts were placed by the cards' old rectangles, or by the other rule.
            self.place_texts();
        }
        // V6.6b (QT11; the founder, 2026-12-11): under a look, a word an Emphasis colours is in
        // its colour from the moment its line is shown, not from the moment it is said (a
        // word that changes colour in a line already on screen reads as a flicker). Its
        // highlight and its underline are drawn in at the word, as before; without a look
        // (`Look::none()`, every build without `finished_look`) no mark is touched.
        if !look.is_none() {
            for mark in &mut self.marks {
                let shown = |chunk: &&crate::captions::Chunk| {
                    chunk.words.iter().any(|word| word.word == mark.word)
                };
                if mark.treatment == Treatment::Colour
                    && let Some(chunk) = self.chunks.iter().find(shown)
                {
                    mark.start = mark.start.min(chunk.show.start);
                }
            }
        }
        // V6.7 part T (P357, F5; v6.7implementation §13): under a look, a word the fonts draw
        // nothing of is not on its line, so the pill is never drawn on it (`leave_out_undrawn`).
        if !look.is_none() {
            leave_out_undrawn(&mut self.chunks);
        }
        // V6.6b (F-2, D-673, P313): the progress bar, only when the look asks.
        self.progress_bar = look
            .progress_bar
            .then(|| progress_bar::layout(&self.theme, &self.time_map));
        self
    }

    /// Whether a frame of the scene can hold a `Frost`: it has a card on
    /// glass. What the renderer's blur is made ready for.
    pub fn frosted(&self) -> bool {
        self.tracks
            .iter()
            .any(|track| track.card().is_some_and(crate::card::Frame::glass))
    }
}

/// V6.7 part T (P357, F5 of 14 December; v6.7implementation §13, D-765): Clean's pill, a lone
/// yellow dash in the caption row. A word the captions' fonts have no glyph for (the roadmap's
/// Hinglish: its words in Devanagari) is shaped to nothing, its clusters left out (`layout.rs`),
/// and is still a word of its line: while it is said the pill is drawn on its box, which has no
/// width, and the next word's pill slides in from there. Under a look such a word is left out of
/// its line: it is never the spoken word, so the pill is drawn only on a word that is shown, and
/// the next word's pill grows on its own box, as a chunk's first word's does. So is a word of
/// which only marks are drawn ("हूँ,": its vowel signs and its comma, with no letter under
/// them). `chunk.words` keeps every word, so no index moves. A word drawn whole stays (an emoji,
/// a number with its sign), and so does one not drawn whole that still shows a Latin letter or a
/// digit (a number whose sign has no glyph).
pub(crate) fn leave_out_undrawn(chunks: &mut [Chunk]) {
    for chunk in chunks {
        let words = &chunk.words;
        for line in &mut chunk.lines {
            line.words
                .retain(|placed| drawn(placed, words.get(placed.word)));
        }
    }
}

/// Whether `placed` shows its word: a glyph of it is drawn, and either every character of it
/// or a Latin letter or a digit.
fn drawn(placed: &LineWord, word: Option<&CaptionWord>) -> bool {
    let shown: String = placed.runs.iter().map(|run| run.text.as_str()).collect();
    let any = placed.runs.iter().any(|run| !run.glyphs.is_empty());
    let whole = word.is_none_or(|word| shown.chars().count() >= word.text.chars().count());
    any && (whole || shown.chars().any(|c| c.is_ascii_alphanumeric()))
}

#[cfg(test)]
mod tests {
    use offcut_types::{CaptionPlacement, StyleId};

    use super::*;
    use crate::styles::spec;

    #[test]
    fn the_zone_is_under_the_captions_only_above_the_canvas_s_middle() {
        let at = |p: f32| {
            let placement = CaptionPlacement::new(p).unwrap();
            let block = placement::caption_block(placement, &spec(StyleId::Clean));
            under(placement::event_zone(block), block)
        };
        assert!(!at(1.0), "the default: the zone is above the captions");
        assert!(!at(0.7));
        // The middle snap is a little above the canvas's middle already.
        assert!(at(0.55), "captions at the middle: the zone is under them");
        assert!(at(0.15), "captions at the top: the zone is under them");
    }
}
