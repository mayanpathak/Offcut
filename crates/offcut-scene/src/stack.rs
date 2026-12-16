//! Stack pages (V6.6b, v6.6bimplementation D-702, D-703): the chunks of a
//! style whose `StyleSpec.paging` is `Paging::Stack { max }`. A page is a
//! stack of at most `max` lines, one word a line, each line a little larger
//! than the one above it, the last at the style's size.
//!
//! - **Which words make a page:** a page ends where a word page ends
//!   (`paging`: a sentence's end, a punctuation mark, a pause of
//!   `PAGE_PAUSE_MS`, a join, around a punch word), after `max` words, and
//!   **after a key word**, so a key word is always the last line of its
//!   page. A run longer than `max` is shared evenly, as `paging` shares it.
//! - **The key word:** in the face `StyleSpec.keyword_font` names, when the
//!   style names one, with a capital first letter and the rest in lower
//!   case, `SILK_KEY_SCALE` times its line's size. A key word with a
//!   character that face lacks is set as every other line is.
//! - **Where:** the stack's bottom edge is the caption block's bottom less
//!   the style's decoration, for every page, and the last line's baseline is
//!   above it by the deepest descent a line of the style can have (a key
//!   word's, when the style has a keyword face): the last line of a page
//!   with a key word and of one without stand at one height. Each line is
//!   centred across the block. A page taller than the block is drawn
//!   smaller, down to `STACK_MIN_SCALE`, then split in two; a word wider than
//!   the block is drawn smaller alone. A line's height is its word's box
//!   (`hit::word_box`: the face's ascent and descent at the line's scale),
//!   as the taps, the pill and the face zones measure a word: so a page's
//!   boxes, with the decoration, are inside the block, and the event zone
//!   above the block keeps its place (`face_zones::zone_move`; P311hb).
//! - **When:** a page is shown as a word page is. Inside it a line is drawn
//!   from its own word's start, and until the lines after it have landed it
//!   stands lower than its resting place (`drop_at`): the newest line is
//!   always on the last line's baseline, and the lines above it move up by
//!   one line over `SILK_SHIFT_MS` when it lands.
//!
//! A page is an ordinary `Chunk`: one `Line` a word, its `scale` the line's
//! size, its `baseline` and `x` where it rests. No style of before comes
//! here: `build_scene` calls this for `Paging::Stack` only.

use offcut_types::{OutMs, OutSpan, Sentence, WordIdx};

use super::super::{
    CHUNK_LEAD_MS, CHUNK_TAIL_MS, CaptionWord, Chunk, Line, LineWord, Placed, punch_line,
};
use super::{PAGE_PAUSE_MS, ends_a_page, pages_of};
use crate::SceneError;
use crate::display_list::{FontKey, Rect};
use crate::easing::{Easing, ease};
use crate::fonts::FontSet;
use crate::layout::{ShapedRun, shape};
use crate::safe_area::CANVAS_HEIGHT;
use crate::styles::{Case, Paging, StyleSpec};
use crate::theme::Theme;

/// The most lines of a Silk page (D-702; assumption, the Silk page).
pub const SILK_MAX_LINES: u8 = 4;
/// Each line is the one below it divided by this (D-703; assumption).
pub const SILK_STEP: f32 = 1.14;
/// A page is drawn smaller down to this share of the style's size before it
/// is split (QT26). Silk was made one step larger (`styles::SILK_SIZE`, 96 to
/// 110 lp, the founder's Q7: "larger words"); its pages keep the smallest
/// size they had, `PAGE_MIN_SCALE` of 96 lp, so a page that was one page
/// stays one, and a page with room in the block is drawn larger. Was
/// `PAGE_MIN_SCALE`, which the pages of the other styles keep.
/// V6.7 part T (P360, F6 of 14 December; D-765, DC-39, raised in place):
/// 0.78, was `PAGE_MIN_SCALE * 96 / SILK_SIZE` (0.611). Roadmap short 5's
/// top lines ("AI", "IS", "A") were thin capitals too small to read. A page
/// drawn at 0.78 or more has every line's capitals at 28 px or more at 720p,
/// four lines included (0.78 x 110 lp / `SILK_STEP`³). In the caption block
/// a page of four lines needs 0.66, so it is split, as any page too tall
/// was; one of three lines needs 0.79 and stays one page.
pub const STACK_MIN_SCALE: f32 = 0.78;
/// From one baseline to the next: this share of the lower line's size
/// (D-703; assumption).
pub const SILK_LEADING: f32 = 0.86;
/// The most of the canvas' height a stack may take (D-703). The caption
/// block is lower than this, so the block is what bounds a stack today.
pub const SILK_MAX_HEIGHT: f32 = 0.26;
/// The lines above move up over this long when a line lands (D-702).
pub const SILK_SHIFT_MS: u32 = 120;
/// A key word in the keyword face is this many times its line's size: a
/// script face's small letters are a third of its capitals (assumption, the
/// Silk page). Its capital then reaches a little into the line above.
pub const SILK_KEY_SCALE: f32 = 1.4;

/// Kept free above a page that fills the block, in logical pixels: its top
/// box is inside the block whatever a sum of floats rounds to.
const STACK_EDGE: f32 = 1.0;

const SHIFT_EASING: Easing = Easing::EaseOutCubic;

/// A word of a page as it is set: its runs at the style's size, how far its
/// box (`hit::word_box`) reaches above and below its baseline at that size,
/// and how many times its line's size it is drawn.
struct Set {
    runs: Vec<ShapedRun>,
    width: f32,
    up: f32,
    down: f32,
    grow: f32,
}

/// What every word of a style is set with.
struct Faces<'a> {
    style: &'a StyleSpec,
    fonts: &'a FontSet,
    /// The style's face.
    own: FontKey,
    /// The face of a key word, when the style names one.
    key: Option<FontKey>,
    /// The deepest a line of the style reaches under its baseline, at the
    /// style's size: kept under the last line of every page.
    below: f32,
}

/// `text` with its first letter a capital and the rest in lower case, as a
/// script face is read: "SECRET." and "secret." are both "Secret.".
fn capitalised(text: &str) -> String {
    let mut out = String::with_capacity(text.len());
    let mut first = true;
    for ch in text.chars() {
        if first && ch.is_alphabetic() {
            out.extend(ch.to_uppercase());
            first = false;
        } else {
            out.extend(ch.to_lowercase());
        }
    }
    out
}

impl Faces<'_> {
    /// `word` in the style's face and case.
    fn plain(&self, word: &CaptionWord) -> Result<Set, SceneError> {
        let text = match self.style.case {
            Case::AsSpoken => word.text.clone(),
            Case::Upper => word.text.to_uppercase(),
        };
        let runs = shape(&text, self.own, self.style.size, self.fonts)?;
        Ok(Set {
            width: runs.iter().map(|run| run.width).sum(),
            up: runs.iter().map(|run| run.ascent).fold(0.0, f32::max),
            down: runs.iter().map(|run| run.descent).fold(0.0, f32::max),
            grow: 1.0,
            runs,
        })
    }

    /// `word` as a line of its page: a key word in the keyword face when the
    /// style has one and the face has every character of the word.
    fn set(&self, word: &CaptionWord, key: bool) -> Result<Set, SceneError> {
        let Some(face) = self.key.filter(|_| key) else {
            return self.plain(word);
        };
        let text = capitalised(&word.text);
        let runs = shape(&text, face, self.style.size, self.fonts)?;
        // A character the face lacks is set in the emoji face or left out
        // (`layout::shape`): either way the word is not this face's to set.
        let set: String = runs.iter().map(|run| run.text.as_str()).collect();
        if set != text || runs.iter().any(|run| run.font != face) {
            return self.plain(word);
        }
        Ok(Set {
            width: runs.iter().map(|run| run.width).sum(),
            up: runs.iter().map(|run| run.ascent).fold(0.0, f32::max),
            down: runs.iter().map(|run| run.descent).fold(0.0, f32::max),
            grow: SILK_KEY_SCALE,
            runs,
        })
    }
}

/// A page's lines before it is fitted: each line's size as a share of the
/// style's, and how far its baseline is above the last line's, at that size.
fn rungs(count: usize, size: f32) -> Vec<(f32, f32)> {
    let mut rungs = vec![(1.0f32, 0.0f32); count];
    let (mut share, mut above) = (1.0f32, 0.0f32);
    for rung in rungs.iter_mut().rev() {
        *rung = (share, above);
        above += SILK_LEADING * size * share;
        share /= SILK_STEP;
    }
    rungs
}

/// The lines of the page `sets`, placed; or the page given back when it
/// would have to be drawn under `STACK_MIN_SCALE` to fit `block` down, and so
/// is to be split. A page of one line is never split.
fn stacked(sets: Vec<Set>, faces: &Faces<'_>, block: Rect) -> Result<Vec<Line>, Vec<Set>> {
    let style = faces.style;
    let rungs = rungs(sets.len(), style.size);
    let lines = || sets.iter().zip(&rungs);
    // Above and below the last line's baseline, at the style's size.
    let top = lines()
        .map(|(set, (share, above))| above + set.up * share * set.grow)
        .fold(0.0, f32::max);
    let bottom = lines()
        .map(|(set, (share, above))| set.down * share * set.grow - above)
        .fold(faces.below, f32::max);
    let decoration = style.decoration_height();
    let room = (block.h - 2.0 * decoration - STACK_EDGE).min(SILK_MAX_HEIGHT * CANVAS_HEIGHT);
    let height = top + bottom;
    let fit = if height > room && height > 0.0 {
        room.max(0.0) / height
    } else {
        1.0
    };
    if fit < STACK_MIN_SCALE && sets.len() > 1 {
        return Err(sets);
    }
    // The bottom edge is the block's, less the decoration, for every page.
    let base = block.y + block.h - decoration - bottom * fit;
    let across = block.w - style.decoration_width();
    let placed: Vec<(f32, f32)> = rungs
        .iter()
        .map(|(share, above)| (share * fit, base - above * fit))
        .collect();
    Ok(sets
        .into_iter()
        .zip(placed)
        .enumerate()
        .map(|(index, (set, (size, baseline)))| {
            let scale = size * set.grow;
            // A word wider than the block is drawn smaller, alone.
            let scale = if set.width * scale > across && set.width > 0.0 {
                across.max(0.0) / set.width
            } else {
                scale
            };
            Line {
                x: block.x + (block.w - set.width * scale) / 2.0,
                baseline,
                width: set.width,
                scale,
                words: vec![LineWord {
                    word: index,
                    x: 0.0,
                    runs: set.runs,
                }],
            }
        })
        .collect())
}

/// The page `start..end` as one page, or as its halves (the first the
/// fuller, as `paging` halves a page) when it is too tall for the block.
fn fitted(
    (start, end): (usize, usize),
    words: &[CaptionWord],
    key: &dyn Fn(&CaptionWord) -> bool,
    faces: &Faces<'_>,
    block: Rect,
    out: &mut Vec<((usize, usize), Vec<Line>)>,
) -> Result<(), SceneError> {
    let mut sets = Vec::with_capacity(end.saturating_sub(start));
    for word in words.get(start..end).unwrap_or_default() {
        sets.push(faces.set(word, key(word))?);
    }
    if sets.is_empty() {
        return Ok(());
    }
    match stacked(sets, faces, block) {
        Ok(lines) => out.push(((start, end), lines)),
        Err(sets) => {
            let mid = start + sets.len().div_ceil(2);
            fitted((start, mid), words, key, faces, block, out)?;
            fitted((mid, end), words, key, faces, block, out)?;
        }
    }
    Ok(())
}

/// The pages of `words`, each one shaped and placed: `paging::chunk_words`
/// for a style of stack pages. `max` is the most lines of a page (0 is read
/// as 1). `punches` and `joins` are `chunk_at_joins`'s; `keys` are the
/// transcript words the plan marks as key words (`pair::keywords`).
pub fn chunk_stack(
    words: &[CaptionWord],
    sentences: &[Sentence],
    (style, theme, fonts): (&StyleSpec, &Theme, &FontSet),
    block: Rect,
    (punches, joins): (&[WordIdx], &[OutMs]),
    keys: &[WordIdx],
    max: u8,
) -> Result<Vec<Chunk>, SceneError> {
    let max = usize::from(max.max(1));
    let joined = |prev: &CaptionWord, next: &CaptionWord| {
        joins
            .iter()
            .any(|join| prev.end <= *join && *join <= next.start)
    };
    let punch = |word: &CaptionWord| punches.contains(&word.word);
    // A punch word is a page alone, in the style's own face (`pair.rs`).
    let key = |word: &CaptionWord| keys.contains(&word.word) && !punch(word);
    let sentence_of = |word: &CaptionWord| sentences.partition_point(|s| s.words.end <= word.word);

    let font = theme.font(style.font);
    let key_face = style.keyword_font.map(|role| theme.font(role));
    let descent = |face: FontKey| -> Result<f32, SceneError> {
        let runs = shape("x", face, style.size, fonts)?;
        Ok(runs.iter().map(|run| run.descent).fold(0.0, f32::max))
    };
    let mut below = descent(font)?;
    if let Some(face) = key_face {
        below = below.max(descent(face)? * SILK_KEY_SCALE);
    }
    let faces = Faces {
        style,
        fonts,
        own: font,
        key: key_face,
        below,
    };

    let mut pages: Vec<((usize, usize), Vec<Line>)> = Vec::new();
    let mut from = 0;
    for to in 1..=words.len() {
        let hard = match (words.get(to - 1), words.get(to)) {
            (Some(prev), Some(next)) => {
                sentence_of(prev) != sentence_of(next)
                    || ends_a_page(&prev.text)
                    || next.start.get().saturating_sub(prev.end.get()) >= PAGE_PAUSE_MS
                    || punch(prev)
                    || punch(next)
                    || joined(prev, next)
                    || key(prev)
            }
            _ => true,
        };
        if !hard {
            continue;
        }
        for page in pages_of(from, to, max) {
            let alone = words.get(page.0).filter(|word| punch(word));
            if let Some(word) = alone {
                let text = word.text.to_uppercase();
                let placed = Placed {
                    word,
                    text,
                    line: 0,
                };
                let line = punch_line(&placed, style, block, (font, fonts))?;
                pages.push((page, vec![line]));
            } else {
                fitted(page, words, &key, &faces, block, &mut pages)?;
            }
        }
        from = to;
    }

    let mut chunks: Vec<Chunk> = Vec::with_capacity(pages.len());
    for ((start, end), lines) in pages {
        let group = words.get(start..end).unwrap_or_default();
        let (Some(first), Some(last)) = (group.first(), group.last()) else {
            continue;
        };
        // Shown as a word page is (`paging::chunk_words`): from a little
        // before its first word, never before the join before that word and
        // never while the page before is still shown; the page before stays
        // until its own last word has ended, and is then swapped for this one.
        let mut show_from = first.start.get().saturating_sub(CHUNK_LEAD_MS);
        let join_before = joins.iter().filter(|join| **join <= first.start).max();
        if let Some(join) = join_before {
            show_from = show_from.max(join.get());
        }
        if let Some(before) = chunks.last_mut() {
            let last_word_end = before.words.last().map_or(0, |word| word.end.get());
            let hand_over = show_from.max(last_word_end).min(before.show.end.get());
            before.show.end = OutMs::new(hand_over.max(before.show.start.get()));
            show_from = show_from.max(before.show.end.get());
        }
        let show_until = last.end.get().saturating_add(CHUNK_TAIL_MS);
        chunks.push(Chunk {
            words: group.to_vec(),
            show: OutSpan {
                start: OutMs::new(show_from),
                end: OutMs::new(show_until.max(show_from)),
            },
            lines,
        });
    }
    Ok(chunks)
}

/// How far below its resting place (`Line.baseline`) line `line` of the
/// stack page `chunk` is drawn at `t`; `None` while its word has not
/// started: the line is not drawn yet.
///
/// Every line after it that has not landed keeps it down by that line's
/// whole step (the distance between the two baselines), and a line that is
/// landing by the part of its step not yet moved, eased over
/// `SILK_SHIFT_MS`. So the newest line stands on the last line's baseline,
/// the stack's bottom edge does not move, and a line never jumps.
pub fn drop_at(chunk: &Chunk, line: usize, t: OutMs) -> Option<f32> {
    let start_of = |index: usize| {
        let placed = chunk.lines.get(index)?.words.first()?;
        Some(chunk.words.get(placed.word)?.start)
    };
    if t < start_of(line)? {
        return None;
    }
    let mut down = 0.0f32;
    for later in line + 1..chunk.lines.len() {
        let (Some(start), Some(here), Some(above)) = (
            start_of(later),
            chunk.lines.get(later),
            chunk.lines.get(later - 1),
        ) else {
            continue;
        };
        let step = here.baseline - above.baseline;
        let moved = if t < start {
            0.0
        } else {
            let since = (t.get() - start.get()) as f32;
            ease(SHIFT_EASING, since / SILK_SHIFT_MS as f32)
        };
        down += step * (1.0 - moved);
    }
    Some(down)
}

/// The page `chunk` as it stands at `t`, for what finds a word by where it
/// is drawn (`hit`): the lines whose words have started, each as far down
/// as `drop_at` says. `None` for a style that is not of stack pages: its
/// chunk is read as it is.
pub fn stood_at(chunk: &Chunk, t: OutMs, paging: Paging) -> Option<Chunk> {
    if !matches!(paging, Paging::Stack { .. }) {
        return None;
    }
    let mut stood = chunk.clone();
    let mut at = 0;
    stood.lines.retain_mut(|line| {
        let down = drop_at(chunk, at, t);
        at += 1;
        down.map(|down| line.baseline += down).is_some()
    });
    Some(stood)
}

#[cfg(test)]
#[allow(clippy::unwrap_used, clippy::indexing_slicing)]
mod tests {
    use super::*;

    #[test]
    fn the_numbers_are_d_702_s_and_d_703_s() {
        assert_eq!(SILK_MAX_LINES, 4);
        assert_eq!(
            (SILK_STEP, SILK_LEADING, SILK_MAX_HEIGHT),
            (1.14, 0.86, 0.26)
        );
        assert_eq!(SILK_SHIFT_MS, 120);
        assert_eq!(SILK_KEY_SCALE, 1.4);
    }

    #[test]
    fn each_line_is_the_one_below_divided_by_the_step_and_the_leading_is_the_lower_line_s() {
        assert!(rungs(0, 96.0).is_empty());
        assert_eq!(rungs(1, 96.0), [(1.0, 0.0)]);
        let four = rungs(4, 96.0);
        // The last line at the style's size, on the baseline.
        assert_eq!(four[3], (1.0, 0.0));
        for pair in four.windows(2) {
            let ((upper, above), (lower, below)) = (pair[0], pair[1]);
            assert!((upper - lower / SILK_STEP).abs() < 1e-6);
            // From its baseline up to the next: 0.86 of the lower line's size.
            assert!((above - below - SILK_LEADING * 96.0 * lower).abs() < 1e-3);
        }
        // 82.56, then 72.42 more, then 63.53 more.
        assert!((four[2].1 - 82.56).abs() < 0.01, "{four:?}");
        assert!((four[0].1 - 218.51).abs() < 0.01, "{four:?}");
    }

    #[test]
    fn a_key_word_is_capitalised_whatever_its_case() {
        for (said, set) in [
            ("secret", "Secret"),
            ("SECRET.", "Secret."),
            ("\"money,\"", "\"Money,\""),
            ("iPhone", "Iphone"),
            ("42", "42"),
            ("été", "Été"),
            ("", ""),
        ] {
            assert_eq!(capitalised(said), set);
        }
    }
}
