//! Word pages (V6.6b, v6.6bimplementation D-675): the chunks of a style
//! whose `StyleSpec.paging` is `Paging::Words { max }`. A page is one line of
//! at most `max` words. Pages break where speech does: at a sentence's end,
//! after a punctuation mark, at a pause of `PAGE_PAUSE_MS`, at every join of
//! the program, and around a punch word, which is a page alone.
//!
//! A style of `Paging::Lines` never comes here: `build_scene` calls
//! `captions::chunk_at_joins` for it, as before V6.6b. This is a child of
//! `captions`, so a page's line is laid out by the very `lines` and
//! `punch_line` a chunk of lines is, and is shown by the same rule.

use offcut_types::{OutMs, OutSpan, Sentence, WordIdx};

use super::{CHUNK_LEAD_MS, CHUNK_TAIL_MS, CaptionWord, Chunk, Placed, lines, punch_line};
use crate::SceneError;
use crate::display_list::Rect;
use crate::fonts::FontSet;
use crate::layout::shape;
use crate::readability::ends_a_phrase;
use crate::styles::{Case, StyleSpec};
use crate::theme::Theme;

// V6.6b (D-702): stack pages, a page of one word a line, share this file's
// breaks and its even sharing of a run.
#[path = "stack.rs"]
pub mod stack;

/// A pause this long between two words ends a page (D-675). Shorter than
/// `CHUNK_GAP_MS`: a page is a few words, and follows speech more closely.
pub const PAGE_PAUSE_MS: u32 = 250;
/// A page too wide for the caption block is drawn smaller, down to this
/// share of the style's size; one that would need less is split in two
/// (D-675; assumption, CP 2).
pub const PAGE_MIN_SCALE: f32 = 0.70;

/// Whether a page ends after `word`: it closes a beat (`,` `;` `:` `—`) or a
/// sentence (`.` `!` `?` `…`), with or without a closing quote or bracket
/// after the mark.
pub fn ends_a_page(word: &str) -> bool {
    let bare = word.trim_end_matches(['"', '\'', ')', ']', '\u{201D}', '\u{2019}']);
    ends_a_phrase(bare) || bare.ends_with(['.', '!', '?', '\u{2026}'])
}

/// The pages of the words `from..to`, a run with no break inside it: as few
/// pages as `max` words a page allows, the words shared evenly among them,
/// the earlier pages the fuller. Four words at three a page are two and two,
/// not three and one: no word is left alone that need not be.
fn pages_of(from: usize, to: usize, max: usize) -> Vec<(usize, usize)> {
    let n = to.saturating_sub(from);
    if n == 0 {
        return Vec::new();
    }
    let count = n.div_ceil(max.max(1));
    let (base, extra) = (n / count, n % count);
    let mut pages = Vec::with_capacity(count);
    let mut start = from;
    for page in 0..count {
        let len = base + usize::from(page < extra);
        pages.push((start, start + len));
        start += len;
    }
    pages
}

/// `page`, or its halves when its line would have to be drawn smaller than
/// `PAGE_MIN_SCALE` to fit `room`. A page of one word is never split: it is
/// scaled to fit, as a line of one long word always was.
fn fitted(
    page: (usize, usize),
    widths: &[f32],
    (space, room): (f32, f32),
    out: &mut Vec<(usize, usize)>,
) {
    let (start, end) = page;
    let len = end.saturating_sub(start);
    let words: f32 = widths.get(start..end).map_or(0.0, |w| w.iter().sum());
    let width = words + space * len.saturating_sub(1) as f32;
    if len <= 1 || width * PAGE_MIN_SCALE <= room {
        out.push(page);
        return;
    }
    let mid = start + len.div_ceil(2);
    fitted((start, mid), widths, (space, room), out);
    fitted((mid, end), widths, (space, room), out);
}

/// The pages of `words`, each one shaped and placed: `captions::chunk_at_joins`
/// for a style of word pages. `max` is the most words on a page (0 is read
/// as 1). `punches` and `joins` are `chunk_at_joins`'s.
pub fn chunk_words(
    words: &[CaptionWord],
    sentences: &[Sentence],
    (style, theme, fonts): (&StyleSpec, &Theme, &FontSet),
    block: Rect,
    (punches, joins): (&[WordIdx], &[OutMs]),
    max: u8,
) -> Result<Vec<Chunk>, SceneError> {
    let max = usize::from(max.max(1));
    let joined = |prev: &CaptionWord, next: &CaptionWord| {
        joins
            .iter()
            .any(|join| prev.end <= *join && *join <= next.start)
    };
    let punch = |word: &CaptionWord| punches.contains(&word.word);
    let sentence_of = |word: &CaptionWord| sentences.partition_point(|s| s.words.end <= word.word);

    let font = theme.font(style.font);
    let width_of = |text: &str| -> Result<f32, SceneError> {
        Ok(shape(text, font, style.size, fonts)?
            .iter()
            .map(|run| run.width)
            .sum())
    };
    let space = width_of(" ")?;
    // What is drawn around the outermost glyphs stays in the block (`lines`).
    let room = block.w - style.decoration_width();
    let mut texts: Vec<String> = Vec::with_capacity(words.len());
    let mut widths: Vec<f32> = Vec::with_capacity(words.len());
    for word in words {
        let text = match style.case {
            Case::AsSpoken if !punch(word) => word.text.clone(),
            Case::AsSpoken | Case::Upper => word.text.to_uppercase(),
        };
        widths.push(width_of(&text)?);
        texts.push(text);
    }

    let mut pages: Vec<(usize, usize)> = Vec::new();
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
            }
            _ => true,
        };
        if !hard {
            continue;
        }
        for page in pages_of(from, to, max) {
            fitted(page, &widths, (space, room), &mut pages);
        }
        from = to;
    }

    let mut chunks: Vec<Chunk> = Vec::with_capacity(pages.len());
    for (start, end) in pages {
        let group: Vec<Placed<'_>> = (start..end)
            .filter_map(|i| {
                Some(Placed {
                    word: words.get(i)?,
                    text: texts.get(i)?.clone(),
                    line: 0,
                })
            })
            .collect();
        let (Some(first), Some(last)) = (group.first(), group.last()) else {
            continue;
        };
        let page_lines = match group.as_slice() {
            [alone] if punch(alone.word) => vec![punch_line(alone, style, block, (font, fonts))?],
            _ => lines(&group, space, style, block, (font, fonts))?,
        };
        // Shown as a chunk of lines is (`chunk_at_joins`): from a little
        // before its first word, never before the join before that word and
        // never while the page before is still shown; the page before stays
        // until its own last word has ended, and is then swapped for this one.
        let mut show_from = first.word.start.get().saturating_sub(CHUNK_LEAD_MS);
        let join_before = joins.iter().filter(|join| **join <= first.word.start).max();
        if let Some(join) = join_before {
            show_from = show_from.max(join.get());
        }
        if let Some(before) = chunks.last_mut() {
            let last_word_end = before.words.last().map_or(0, |word| word.end.get());
            let hand_over = show_from.max(last_word_end).min(before.show.end.get());
            before.show.end = OutMs::new(hand_over.max(before.show.start.get()));
            show_from = show_from.max(before.show.end.get());
        }
        let show_until = last.word.end.get().saturating_add(CHUNK_TAIL_MS);
        chunks.push(Chunk {
            words: group.iter().map(|placed| placed.word.clone()).collect(),
            show: OutSpan {
                start: OutMs::new(show_from),
                end: OutMs::new(show_until.max(show_from)),
            },
            lines: page_lines,
        });
    }
    Ok(chunks)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_run_is_shared_evenly_among_as_few_pages_as_fit() {
        assert_eq!(pages_of(0, 0, 3), []);
        assert_eq!(pages_of(0, 1, 3), [(0, 1)]);
        assert_eq!(pages_of(0, 3, 3), [(0, 3)]);
        // Four are two and two, five are three and two, seven are 3, 2, 2.
        assert_eq!(pages_of(0, 4, 3), [(0, 2), (2, 4)]);
        assert_eq!(pages_of(0, 5, 3), [(0, 3), (3, 5)]);
        assert_eq!(pages_of(2, 9, 3), [(2, 5), (5, 7), (7, 9)]);
        // One word a page; and a `max` of 0 is read as 1.
        assert_eq!(pages_of(4, 7, 1), [(4, 5), (5, 6), (6, 7)]);
        assert_eq!(pages_of(4, 6, 0), [(4, 5), (5, 6)]);
    }

    #[test]
    fn a_page_is_split_only_when_it_would_be_drawn_under_the_least_scale() {
        let fit = |widths: &[f32], room: f32| {
            let mut out = Vec::new();
            fitted((0, widths.len()), widths, (10.0, room), &mut out);
            out
        };
        // 100 + 10 + 100 + 10 + 100 = 320 wide.
        let three = [100.0, 100.0, 100.0];
        // It fits; and at 70% (224) it still fits a room of 224.
        assert_eq!(fit(&three, 320.0), [(0, 3)]);
        assert_eq!(fit(&three, 224.0), [(0, 3)]);
        // One pixel less: split, the first half the fuller.
        assert_eq!(fit(&three, 223.0), [(0, 2), (2, 3)]);
        // Halves that are still too wide are split again.
        assert_eq!(fit(&three, 100.0), [(0, 1), (1, 2), (2, 3)]);
        // A page of one word is kept whatever its width.
        assert_eq!(fit(&[900.0], 100.0), [(0, 1)]);
    }

    #[test]
    fn a_page_ends_after_a_mark_with_or_without_a_closing_quote() {
        for word in [
            "Honestly,",
            "rains;",
            "this:",
            "then\u{2014}",
            "done.",
            "why?",
            "go!",
            "so\u{2026}",
            "said.\"",
            "right?)",
            "it,\u{201D}",
        ] {
            assert!(ends_a_page(word), "{word}");
        }
        for word in ["coffee", "U.S.A", "3.5", "don't", "\"Quoted", "well-known"] {
            assert!(!ends_a_page(word), "{word}");
        }
    }
}
