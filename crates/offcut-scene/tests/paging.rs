//! Word pages (V6.6b, v6.6bimplementation D-675; `src/paging.rs`): a style of
//! `Paging::Words { max }` shows one line of at most `max` words at a time.
//! Table-driven: what is said, how it is paged at one and at three words.
//!
//! Each text is spoken at 300 ms a word, the words one after the other, with
//! a silence before each word a row names. No style of the product has word
//! pages before P308, so a row's style is Clean's or Bold's row with its
//! `paging` set here; `Paging::Lines` is `captions::chunk_at_joins`, which
//! `line_breaks.rs` and `display_list_snapshots.rs` hold.

#![allow(
    clippy::unwrap_used,
    clippy::expect_used,
    clippy::panic,
    clippy::indexing_slicing
)]

use std::collections::BTreeMap;

use offcut_scene::captions::{CaptionWord, Chunk, PUNCH_SCALE, chunk_at_joins, words};
use offcut_scene::paging::{PAGE_MIN_SCALE, PAGE_PAUSE_MS, chunk_words};
use offcut_scene::readability::hold_for_reading;
use offcut_scene::safe_area::{ZoneId, zone};
use offcut_scene::styles::{Paging, StyleSpec, spec};
use offcut_scene::{FontSet, Rect, Theme};
use offcut_text::{RawWord, normalize_transcript};
use offcut_types::{
    CaptionPlacement, DurMs, OutMs, Sentence, StyleId, TimeMap, TimeMs, Transcript, WordIdx,
    WordRange,
};

const WORD_MS: u32 = 300;
/// `readability::MIN_CHUNK_MS` (D-168), which the crate keeps to itself.
const READING_FLOOR_MS: u32 = 700;

/// `text` as the pipeline transcribes it: each word 300 ms, with `silence`
/// milliseconds before the word at each index of `pauses`.
fn said(text: &str, pauses: &[(usize, u32)]) -> (Transcript, Vec<CaptionWord>, u32) {
    let mut at = 0u32;
    let mut raw = Vec::new();
    for (index, word) in text.split_whitespace().enumerate() {
        if let Some((_, silence)) = pauses.iter().find(|(before, _)| *before == index) {
            at += silence;
        }
        raw.push(RawWord {
            text: word.to_owned(),
            start_ms: at,
            end_ms: at + WORD_MS,
            confidence: 1.0,
        });
        at += WORD_MS;
    }
    let transcript = normalize_transcript(raw, "paging");
    let map = TimeMap::identity(DurMs::new(at + 5_000));
    let shown = words(&transcript, &BTreeMap::new(), &map);
    (transcript, shown, at)
}

fn block() -> Rect {
    zone(ZoneId::Caption, CaptionPlacement::bottom())
}

/// `id`'s row as a style of word pages.
fn paged(id: StyleId) -> StyleSpec {
    StyleSpec {
        paging: Paging::Words { max: 3 },
        ..spec(id)
    }
}

struct Said<'a> {
    text: &'a str,
    pauses: &'a [(usize, u32)],
    punches: &'a [u32],
    joins: &'a [u32],
    style: StyleId,
}

impl<'a> Said<'a> {
    fn plain(text: &'a str) -> Said<'a> {
        Said {
            text,
            pauses: &[],
            punches: &[],
            joins: &[],
            style: StyleId::Clean,
        }
    }

    fn chunks_with(&self, sentences: Option<&[Sentence]>, max: u8) -> Vec<Chunk> {
        let (transcript, shown, _) = said(self.text, self.pauses);
        let style = paged(self.style);
        let theme = Theme::default_for(self.style);
        let fonts = FontSet::embedded();
        let punches: Vec<WordIdx> = self.punches.iter().map(|i| WordIdx::new(*i)).collect();
        let joins: Vec<OutMs> = self.joins.iter().map(|ms| OutMs::new(*ms)).collect();
        chunk_words(
            &shown,
            sentences.unwrap_or(&transcript.sentences),
            (&style, &theme, &fonts),
            block(),
            (&punches, &joins),
            max,
        )
        .unwrap()
    }

    fn chunks(&self, max: u8) -> Vec<Chunk> {
        self.chunks_with(None, max)
    }

    fn pages(&self, max: u8) -> Vec<String> {
        texts(&self.chunks(max))
    }
}

/// Each page as the words it holds, as they were said.
fn texts(chunks: &[Chunk]) -> Vec<String> {
    chunks
        .iter()
        .map(|chunk| {
            let words: Vec<&str> = chunk.words.iter().map(|w| w.text.as_str()).collect();
            words.join(" ")
        })
        .collect()
}

/// What every list of pages keeps, whatever was said: each word once and in
/// order; one line a page, of at most `max` words, inside the block; pages
/// shown one after the other, each while its own words are spoken.
fn assert_pages(chunks: &[Chunk], shown: &[CaptionWord], max: usize, what: &str) {
    let paged: Vec<&CaptionWord> = chunks.iter().flat_map(|c| c.words.iter()).collect();
    let said: Vec<&CaptionWord> = shown.iter().collect();
    assert_eq!(paged, said, "{what}: every word once, in order");
    let block = block();
    for (index, chunk) in chunks.iter().enumerate() {
        assert!(
            !chunk.words.is_empty() && chunk.words.len() <= max,
            "{what} page {index}: {} words",
            chunk.words.len()
        );
        assert_eq!(chunk.lines.len(), 1, "{what} page {index}: one line");
        let line = &chunk.lines[0];
        assert_eq!(line.words.len(), chunk.words.len(), "{what} page {index}");
        let (left, right) = (line.x, line.x + line.width * line.scale);
        assert!(
            left >= block.x - 0.01 && right <= block.x + block.w + 0.01,
            "{what} page {index}: {left}..{right} outside {block:?}"
        );
        assert!(
            line.baseline > block.y && line.baseline < block.y + block.h,
            "{what} page {index}: baseline {}",
            line.baseline
        );
        let (first, last) = (&chunk.words[0], &chunk.words[chunk.words.len() - 1]);
        assert!(
            chunk.show.start <= first.start && chunk.show.end >= last.end,
            "{what} page {index}: shown {:?}, spoken {:?}..{:?}",
            chunk.show,
            first.start,
            last.end
        );
    }
    for pair in chunks.windows(2) {
        assert!(
            pair[0].show.end <= pair[1].show.start,
            "{what}: {:?} then {:?}",
            pair[0].show,
            pair[1].show
        );
    }
}

#[test]
fn one_word_a_page() {
    let row = Said::plain("Today we shipped the new app.");
    assert_eq!(
        row.pages(1),
        ["Today", "we", "shipped", "the", "new", "app."]
    );
    let (_, shown, _) = said(row.text, row.pauses);
    assert_pages(&row.chunks(1), &shown, 1, "one word");
    // Words said one after the other: each page is swapped for the next at
    // once, with no frame without a caption between them.
    for pair in row.chunks(1).windows(2) {
        assert_eq!(pair[0].show.end, pair[1].show.start);
    }
}

#[test]
fn three_words_a_page() {
    let six = Said::plain("Today we shipped the new app.");
    assert_eq!(six.pages(3), ["Today we shipped", "the new app."]);
    // A run is shared evenly: four words are two and two, not three and one;
    // five are three and two; seven are three, two and two.
    let four = Said::plain("We moved everything today.");
    assert_eq!(four.pages(3), ["We moved", "everything today."]);
    let five = Said::plain("She waited hours at Heathrow.");
    assert_eq!(five.pages(3), ["She waited hours", "at Heathrow."]);
    let seven = Said::plain("I uploaded the whole video to YouTube.");
    assert_eq!(
        seven.pages(3),
        ["I uploaded the", "whole video", "to YouTube."]
    );
    for row in [&six, &four, &five, &seven] {
        let (_, shown, _) = said(row.text, row.pauses);
        assert_pages(&row.chunks(3), &shown, 3, row.text);
    }
    // `max` is the caller's: the same words at two a page, and 0 read as 1.
    assert_eq!(six.pages(2), ["Today we", "shipped the", "new app."]);
    assert_eq!(six.pages(0), six.pages(1));
}

#[test]
fn a_page_breaks_at_a_sentence_end() {
    // With its marks: two sentences, the second shared evenly.
    let marked = Said::plain("It works. We shipped it today.");
    assert_eq!(marked.pages(3), ["It works.", "We shipped", "it today."]);
    // And by the sentence alone: the same words with no mark at all, the
    // transcript's one sentence split in two after its second word.
    let bare = Said::plain("it works we shipped it");
    let (transcript, _, _) = said(bare.text, bare.pauses);
    assert_eq!(texts(&bare.chunks(3)), ["it works we", "shipped it"]);
    let whole = &transcript.sentences[0];
    let cut = WordIdx::new(2);
    let (second_start, first_end) = (TimeMs::new(2 * WORD_MS), TimeMs::new(2 * WORD_MS));
    let two = [
        Sentence {
            words: WordRange {
                start: whole.words.start,
                end: cut,
            },
            start_ms: whole.start_ms,
            end_ms: first_end,
        },
        Sentence {
            words: WordRange {
                start: cut,
                end: whole.words.end,
            },
            start_ms: second_start,
            end_ms: whole.end_ms,
        },
    ];
    assert_eq!(
        texts(&bare.chunks_with(Some(&two), 3)),
        ["it works", "we shipped it"]
    );
}

#[test]
fn a_page_breaks_after_a_punctuation_mark() {
    let comma = Said::plain("Honestly, it just works");
    assert_eq!(comma.pages(3), ["Honestly,", "it just works"]);
    let colon = Said::plain("Here is the thing: nobody reads long captions");
    assert_eq!(
        colon.pages(3),
        ["Here is", "the thing:", "nobody reads", "long captions"]
    );
    // One word a page has a break after every word already.
    assert_eq!(comma.pages(1), ["Honestly,", "it", "just", "works"]);
}

#[test]
fn a_page_breaks_at_a_pause_of_the_page_pause_and_not_under_it() {
    assert_eq!(PAGE_PAUSE_MS, 250);
    let text = "we ship it every single week";
    let flowing = Said::plain(text);
    assert_eq!(flowing.pages(3), ["we ship it", "every single week"]);
    let paused = Said {
        pauses: &[(2, PAGE_PAUSE_MS)],
        ..Said::plain(text)
    };
    assert_eq!(paused.pages(3), ["we ship", "it every", "single week"]);
    let nearly = Said {
        pauses: &[(2, PAGE_PAUSE_MS - 1)],
        ..Said::plain(text)
    };
    assert_eq!(nearly.pages(3), flowing.pages(3));
    // Across the pause nothing is shown but what the lead and the tail keep.
    let chunks = paused.chunks(3);
    assert!(chunks[0].show.end <= chunks[1].show.start);
    assert!(chunks[0].show.end.get() <= 2 * WORD_MS + 120);
}

#[test]
fn a_page_breaks_at_a_join_and_no_page_crosses_one() {
    let text = "we ship it every single week and then we rest a little";
    // A join where the second word ends and the third starts (600 ms), and
    // one between the eighth and the ninth (2,400 ms).
    let joined = Said {
        joins: &[2 * WORD_MS, 8 * WORD_MS],
        ..Said::plain(text)
    };
    for max in [1u8, 3] {
        let chunks = joined.chunks(max);
        let (_, shown, _) = said(text, &[]);
        assert_pages(&chunks, &shown, usize::from(max), "joined");
        for chunk in &chunks {
            for join in joined.joins {
                let join = OutMs::new(*join);
                let (first, last) = (&chunk.words[0], &chunk.words[chunk.words.len() - 1]);
                assert!(
                    last.end <= join || first.start >= join,
                    "max {max}: a page's words are on both sides of {join:?}: {:?}",
                    texts(std::slice::from_ref(chunk))
                );
                // A page that starts after a join is not shown before it.
                if first.start >= join {
                    assert!(chunk.show.start >= join, "max {max}: {:?}", chunk.show);
                }
            }
        }
    }
    assert_eq!(
        joined.pages(3),
        [
            "we ship",
            "it every single",
            "week and then",
            "we rest",
            "a little"
        ]
    );
    // Without the joins the same words are paged across those two places.
    assert_eq!(
        Said::plain(text).pages(3),
        [
            "we ship it",
            "every single week",
            "and then we",
            "rest a little"
        ]
    );
}

#[test]
fn the_reading_floor_holds() {
    // One word a page, the last word of each sentence followed by silence.
    let row = Said {
        pauses: &[(3, 1_500)],
        ..Said::plain("Now it works. Ship it")
    };
    let (_, shown, length) = said(row.text, row.pauses);
    let mut chunks = row.chunks(1);
    let before = chunks.clone();
    hold_for_reading(&mut chunks, OutMs::new(length + 5_000));
    assert_pages(&chunks, &shown, 1, "held");
    for (index, (held, was)) in chunks.iter().zip(&before).enumerate() {
        // No word moves, no page starts elsewhere, no page is shortened.
        assert_eq!(held.words, was.words);
        assert_eq!(held.show.start, was.show.start);
        assert!(held.show.end >= was.show.end);
        let shown_for = held.show.end.get() - held.show.start.get();
        let next = chunks.get(index + 1).map(|next| next.show.start);
        // Up for the floor at least, unless the next page starts sooner.
        assert!(
            shown_for >= READING_FLOOR_MS || next == Some(held.show.end),
            "page {index}: {shown_for} ms, next {next:?}"
        );
    }
    // "works." has 1.5 s of silence after it, and the last page has the end
    // of the program: both stay up for the floor.
    for index in [2usize, 4] {
        let held = &chunks[index];
        assert!(
            held.show.end.get() - held.show.start.get() >= READING_FLOOR_MS,
            "page {index}: {:?}",
            held.show
        );
    }
    // A word spoken into the next keeps its 300 ms: the floor never moves
    // the page after it.
    assert_eq!(chunks[0].show.end, chunks[1].show.start);
}

#[test]
fn a_punch_word_is_a_page_alone() {
    // "shipped" is the third word (index 2).
    let row = Said {
        punches: &[2],
        ..Said::plain("Today we shipped the new app.")
    };
    assert_eq!(row.pages(3), ["Today we", "shipped", "the new app."]);
    assert_eq!(
        row.pages(1),
        ["Today", "we", "shipped", "the", "new", "app."]
    );
    for max in [1u8, 3] {
        let chunks = row.chunks(max);
        let punch = chunks
            .iter()
            .find(|chunk| chunk.words.iter().any(|w| w.word == WordIdx::new(2)))
            .unwrap();
        assert_eq!(punch.words.len(), 1);
        // Drawn as a punch word of a chunk of lines is: larger than the
        // style's size, in capitals (its glyphs are those of "SHIPPED").
        let line = &punch.lines[0];
        assert!(
            line.scale > 1.0 && line.scale <= PUNCH_SCALE,
            "{}",
            line.scale
        );
        let lines_style = spec(StyleId::Clean);
        let theme = Theme::default_for(StyleId::Clean);
        let fonts = FontSet::embedded();
        let (transcript, shown, _) = said(row.text, row.pauses);
        let by_lines = chunk_at_joins(
            &shown,
            &transcript.sentences,
            (&lines_style, &theme, &fonts),
            block(),
            (&[WordIdx::new(2)], &[]),
        )
        .unwrap();
        let same = by_lines
            .iter()
            .find(|chunk| chunk.words.iter().any(|w| w.word == WordIdx::new(2)))
            .unwrap();
        assert_eq!(punch.lines, same.lines, "max {max}");
    }
}

#[test]
fn a_page_too_wide_is_drawn_smaller_then_split() {
    let in_style = |style: StyleId, text: &'static str| {
        let row = Said {
            style,
            ..Said::plain(text)
        };
        let chunks = row.chunks(3);
        let (_, shown, _) = said(row.text, row.pauses);
        assert_pages(&chunks, &shown, 3, text);
        let scales: Vec<f32> = chunks.iter().map(|chunk| chunk.lines[0].scale).collect();
        (texts(&chunks), scales)
    };
    // Three short words fit at the style's own size.
    assert_eq!(
        in_style(StyleId::Bold, "we did it"),
        (vec!["we did it".to_owned()], vec![1.0])
    );
    // A page a little too wide stays whole and is drawn smaller: Clean's
    // three words here need about 85% of its size, above the least scale.
    let (pages, scales) = in_style(StyleId::Clean, "shipping wonderful products");
    assert_eq!(pages, ["shipping wonderful products"]);
    assert!(scales[0] > PAGE_MIN_SCALE && scales[0] < 0.9, "{scales:?}");
    // In Bold's capitals the same page would need less than the least
    // scale: it is split, the fuller half first, and that half is fitted.
    let (pages, scales) = in_style(StyleId::Bold, "shipping wonderful products");
    assert_eq!(pages, ["shipping wonderful", "products"]);
    assert!(
        scales[0] > PAGE_MIN_SCALE && scales[0] < 1.0 && scales[1] == 1.0,
        "{scales:?}"
    );
    // Halves still too wide are split again, down to a word a page; a word
    // alone is never split.
    assert_eq!(
        in_style(StyleId::Bold, "extraordinarily complicated infrastructure"),
        (
            vec![
                "extraordinarily".to_owned(),
                "complicated".to_owned(),
                "infrastructure".to_owned()
            ],
            vec![1.0, 1.0, 1.0]
        )
    );
    let (pages, scales) = in_style(StyleId::Clean, "extraordinarily complicated infrastructure");
    assert_eq!(pages, ["extraordinarily complicated", "infrastructure"]);
    assert!(scales[0] > PAGE_MIN_SCALE && scales[0] < 1.0, "{scales:?}");
}

#[test]
fn a_style_in_capitals_is_paged_and_measured_in_capitals() {
    // The same four words: Bold draws them in capitals, Clean as spoken.
    let capitals = Said {
        style: StyleId::Bold,
        ..Said::plain("Today we shipped it")
    }
    .chunks(3);
    let as_spoken = Said::plain("Today we shipped it").chunks(3);
    assert_eq!(texts(&capitals), ["Today we", "shipped it"]);
    assert_eq!(texts(&as_spoken), texts(&capitals));
    let glyphs = |chunk: &Chunk| -> Vec<u32> {
        chunk.lines[0]
            .words
            .iter()
            .flat_map(|word| word.runs.iter())
            .flat_map(|run| run.glyphs.iter().map(|glyph| glyph.id))
            .collect()
    };
    // "TODAY WE" and "Today we": seven glyphs each.
    let (upper, lower) = (glyphs(&capitals[0]), glyphs(&as_spoken[0]));
    assert_eq!((upper.len(), lower.len()), (7, 7));
    // "T" is the same glyph in both; "oday" and "ODAY" are not.
    assert_eq!(upper[0], lower[0]);
    assert_ne!(upper[1..5], lower[1..5]);
    // The line is measured as it is drawn: capitals at Bold's size are
    // wider than the small letters at Clean's.
    assert!(capitals[0].lines[0].width > as_spoken[0].lines[0].width);
}

#[test]
fn the_four_styles_of_before_are_paged_by_lines() {
    for id in [StyleId::Clean, StyleId::Bold, StyleId::Tech, StyleId::Glow] {
        assert_eq!(spec(id).paging, Paging::Lines, "{id:?}");
    }
}
