//! A style's keyword face (V6.6b, v6.6bimplementation D-678): Editorial's
//! mixed pair. A caption word that a shown `KeywordPop` or `Emphasis` names
//! is shaped again in the face `StyleSpec.keyword_font` names, at the
//! style's size; the words after it on its line move by the difference, and
//! the line is centred and fitted as `captions::lines` does it. Its baseline
//! and its chunk do not change: which words are shown together, and when, is
//! decided before this and never read here.
//!
//! A punch word, alone on its larger line, stays in the style's own face. A
//! style with no keyword face (every style but Editorial) is not touched:
//! `set_keywords` returns before it reads a chunk.

use offcut_plan::ValidItem;
use offcut_types::{EmphasisSize, EventId, EventParams, WordIdx};

use crate::SceneError;
use crate::captions::Chunk;
use crate::display_list::Rect;
use crate::fonts::FontSet;
use crate::layout::shape;
use crate::styles::{Paging, StyleSpec};
use crate::theme::Theme;

/// The transcript words set in the keyword face: the word of each shown
/// `KeywordPop`, and of each shown `Emphasis` that is not a punch. A word a
/// shown punch names is never one, whatever else names it.
pub(crate) fn keywords<F: Fn(&EventId) -> bool>(items: &[ValidItem], shown: &F) -> Vec<WordIdx> {
    let mut named = Vec::new();
    let mut punched = Vec::new();
    for item in items.iter().filter(|item| shown(&item.id)) {
        if let EventParams::KeywordPop { word } = item.params {
            named.push(word);
        } else if let EventParams::Emphasis { word, size, .. } = item.params {
            if size == EmphasisSize::Punch {
                punched.push(word);
            } else {
                named.push(word);
            }
        }
    }
    named.retain(|word| !punched.contains(word));
    named
}

/// Sets each keyword of `chunks` in the style's keyword face. `items` and
/// `shown` are the plan's items and the user's choice for each, as
/// `build_scene` reads them; `block` is the caption block the lines were
/// laid out in.
pub fn set_keywords<F: Fn(&EventId) -> bool>(
    chunks: &mut [Chunk],
    (items, shown): (&[ValidItem], &F),
    (style, theme, fonts): (&StyleSpec, &Theme, &FontSet),
    block: Rect,
) -> Result<(), SceneError> {
    let Some(role) = style.keyword_font else {
        return Ok(());
    };
    // V6.6b (D-702): a stack page sets its own key word, alone on its line
    // and at its own size (`stack.rs`): nothing is read or moved here.
    if matches!(style.paging, Paging::Stack { .. }) {
        return Ok(());
    }
    let keywords = keywords(items, shown);
    if keywords.is_empty() {
        return Ok(());
    }
    let font = theme.font(role);
    // What is drawn around the outermost glyphs stays in the block (`lines`).
    let room = block.w - style.decoration_width();
    for chunk in chunks.iter_mut() {
        let Chunk { words, lines, .. } = chunk;
        for line in lines.iter_mut() {
            let mut shift = 0.0f32;
            let mut changed = false;
            for placed in &mut line.words {
                placed.x += shift;
                let keyword = words
                    .get(placed.word)
                    .is_some_and(|word| keywords.contains(&word.word));
                if !keyword {
                    continue;
                }
                // The word as it is drawn: in the style's case.
                let text: String = placed.runs.iter().map(|run| run.text.as_str()).collect();
                let before: f32 = placed.runs.iter().map(|run| run.width).sum();
                let runs = shape(&text, font, style.size, fonts)?;
                let after: f32 = runs.iter().map(|run| run.width).sum();
                placed.runs = runs;
                shift += after - before;
                changed = true;
            }
            if changed {
                line.width += shift;
                line.scale = if line.width > room {
                    room / line.width
                } else {
                    1.0
                };
                line.x = block.x + (block.w - line.width * line.scale) / 2.0;
            }
        }
    }
    Ok(())
}
