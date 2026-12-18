//! Stack pages (V6.6b, v6.6bimplementation D-702, D-703; `src/stack.rs`): a
//! style of `Paging::Stack { max }` shows a stack of at most `max` lines, one
//! word a line, each line larger than the one above it, built up as the
//! words are spoken.
//!
//! Each text is spoken at 300 ms a word, the words one after the other, with
//! a silence before each word a row names. No style of the product has stack
//! pages before P311h, so a row's style is Bold's row with its `paging` set
//! here, and its `keyword_font` where a row asks for the script face.

#![allow(
    clippy::unwrap_used,
    clippy::expect_used,
    clippy::panic,
    clippy::indexing_slicing,
    clippy::needless_range_loop
)]

use std::collections::BTreeMap;

use offcut_scene::captions::{CaptionWord, Chunk, words};
use offcut_scene::face_zones::{Band, Bands, zone_move};
use offcut_scene::hit::word_boxes;
use offcut_scene::layout::shape;
use offcut_scene::paging::PAGE_PAUSE_MS;
use offcut_scene::paging::stack::STACK_MIN_SCALE;
use offcut_scene::paging::stack::{
    SILK_KEY_SCALE, SILK_LEADING, SILK_MAX_LINES, SILK_SHIFT_MS, SILK_STEP, chunk_stack, drop_at,
    stood_at,
};
use offcut_scene::placement::event_zone;
use offcut_scene::safe_area::{ZoneId, zone};
use offcut_scene::styles::{Paging, StyleSpec, spec};
use offcut_scene::theme::FontRole;
use offcut_scene::{FontSet, Rect, Theme};
use offcut_text::{RawWord, normalize_transcript};
use offcut_types::{
    CaptionPlacement, DurMs, OutMs, Segment, Span, StyleId, TimeMap, TimeMs, Transcript, WordIdx,
};

const WORD_MS: u32 = 300;
const MAX: u8 = SILK_MAX_LINES;

fn block() -> Rect {
    zone(ZoneId::Caption, CaptionPlacement::bottom())
}

/// Bold's row as a style of stack pages; with `script`, its key words are in
/// the script face.
fn stacked(script: bool) -> StyleSpec {
    StyleSpec {
        paging: Paging::Stack { max: MAX },
        keyword_font: script.then_some(FontRole::Script),
        ..spec(StyleId::Bold)
    }
}

fn theme() -> Theme {
    Theme::default_for(StyleId::Bold)
}

/// `text` as the pipeline transcribes it: each word 300 ms, with `silence`
/// milliseconds before the word at each index of `pauses`.
fn transcribed(text: &str, pauses: &[(usize, u32)]) -> (Transcript, u32) {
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
    (normalize_transcript(raw, "stack"), at)
}

#[derive(Clone, Copy)]
struct Said<'a> {
    text: &'a str,
    pauses: &'a [(usize, u32)],
    punches: &'a [u32],
    joins: &'a [u32],
    keys: &'a [u32],
    script: bool,
}

impl<'a> Said<'a> {
    fn plain(text: &'a str) -> Said<'a> {
        Said {
            text,
            pauses: &[],
            punches: &[],
            joins: &[],
            keys: &[],
            script: false,
        }
    }

    fn keyed(text: &'a str, keys: &'a [u32]) -> Said<'a> {
        Said {
            keys,
            ..Said::plain(text)
        }
    }

    fn script(text: &'a str, keys: &'a [u32]) -> Said<'a> {
        Said {
            script: true,
            ..Said::keyed(text, keys)
        }
    }

    fn shown(&self) -> Vec<CaptionWord> {
        let (transcript, end) = transcribed(self.text, self.pauses);
        let map = TimeMap::identity(DurMs::new(end + 5_000));
        words(&transcript, &BTreeMap::new(), &map)
    }

    /// The pages of `shown`, which is `self.shown()` or a part of it.
    fn pages_of(&self, shown: &[CaptionWord], block: Rect, max: u8) -> Vec<Chunk> {
        let (transcript, _) = transcribed(self.text, self.pauses);
        let (style, theme, fonts) = (stacked(self.script), theme(), FontSet::embedded());
        let ids =
            |list: &[u32]| -> Vec<WordIdx> { list.iter().map(|i| WordIdx::new(*i)).collect() };
        let joins: Vec<OutMs> = self.joins.iter().map(|ms| OutMs::new(*ms)).collect();
        chunk_stack(
            shown,
            &transcript.sentences,
            (&style, &theme, &fonts),
            block,
            (&ids(self.punches), &joins),
            &ids(self.keys),
            max,
        )
        .unwrap()
    }

    fn chunks_in(&self, block: Rect) -> Vec<Chunk> {
        let chunks = self.pages_of(&self.shown(), block, MAX);
        assert_pages(&chunks, &self.shown(), block, self.text);
        chunks
    }

    fn chunks(&self) -> Vec<Chunk> {
        self.chunks_in(block())
    }

    fn pages(&self) -> Vec<String> {
        texts(&self.chunks())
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

/// Each line of a page as it is set: its text and its face.
fn set(chunk: &Chunk) -> Vec<(String, u16)> {
    chunk
        .lines
        .iter()
        .map(|line| {
            let runs = &line.words[0].runs;
            let text: String = runs.iter().map(|run| run.text.as_str()).collect();
            (text, runs[0].font.0)
        })
        .collect()
}

/// What every list of pages keeps, whatever was said: each word once and in
/// order; a line a word, at most `MAX` lines, the lines one under the other
/// and inside the block across; pages shown one after the other, each while
/// its own words are spoken.
fn assert_pages(chunks: &[Chunk], shown: &[CaptionWord], block: Rect, what: &str) {
    let paged: Vec<&CaptionWord> = chunks.iter().flat_map(|c| c.words.iter()).collect();
    let said: Vec<&CaptionWord> = shown.iter().collect();
    assert_eq!(paged, said, "{what}: every word once, in order");
    for (index, chunk) in chunks.iter().enumerate() {
        assert!(
            !chunk.words.is_empty() && chunk.words.len() <= usize::from(MAX),
            "{what} page {index}: {} words",
            chunk.words.len()
        );
        assert_eq!(
            chunk.lines.len(),
            chunk.words.len(),
            "{what} page {index}: a line a word"
        );
        for (at, line) in chunk.lines.iter().enumerate() {
            assert_eq!(line.words.len(), 1, "{what} page {index} line {at}");
            assert_eq!(line.words[0].word, at, "{what} page {index} line {at}");
            assert!(line.scale > 0.0 && line.scale.is_finite());
            let (left, right) = (line.x, line.x + line.width * line.scale);
            assert!(
                left >= block.x - 0.01 && right <= block.x + block.w + 0.01,
                "{what} page {index} line {at}: {left}..{right} outside {block:?}"
            );
            // Centred across the block.
            let middle = (left + right) / 2.0;
            assert!(
                (middle - (block.x + block.w / 2.0)).abs() < 0.01,
                "{what} page {index} line {at}: centred at {middle}"
            );
            assert!(
                line.baseline < block.y + block.h,
                "{what} page {index} line {at}: baseline {}",
                line.baseline
            );
        }
        for pair in chunk.lines.windows(2) {
            assert!(
                pair[0].baseline < pair[1].baseline,
                "{what} page {index}: the lines one under the other"
            );
        }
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

fn close(a: f32, b: f32) -> bool {
    (a - b).abs() < 0.01
}

#[test]
fn a_page_ends_after_a_key_word_which_is_its_last_line() {
    // The key word is the fourth word: the page ends with it.
    let row = Said::keyed("This is the secret nobody tells you today.", &[3]);
    assert_eq!(
        row.pages(),
        ["This is the secret", "nobody tells you today."]
    );
    // A key word early in a sentence still ends its page: two lines, then
    // the rest.
    let row = Said::keyed("The secret is simple now.", &[1]);
    assert_eq!(row.pages(), ["The secret", "is simple now."]);
    // The first word a key word: a page alone.
    let row = Said::keyed("Money changes how people listen.", &[0]);
    assert_eq!(row.pages(), ["Money", "changes how people listen."]);
    // Two key words one after the other: each ends a page.
    let row = Said::keyed("We doubled revenue twice already.", &[2, 3]);
    assert_eq!(row.pages(), ["We doubled revenue", "twice", "already."]);
    // Without a key word the same sentence is shared evenly.
    let row = Said::plain("We doubled revenue twice already.");
    assert_eq!(row.pages(), ["We doubled revenue", "twice already."]);
    // In every page with a key word, it is the last line.
    let row = Said::keyed("This is the secret nobody tells you today.", &[3]);
    for chunk in row.chunks() {
        for (at, word) in chunk.words.iter().enumerate() {
            if word.word == WordIdx::new(3) {
                assert_eq!(at, chunk.lines.len() - 1);
            }
        }
    }
}

#[test]
fn a_page_holds_at_most_four_words_and_a_run_is_shared_evenly() {
    assert_eq!(SILK_MAX_LINES, 4);
    let four = Said::plain("We moved everything today.");
    assert_eq!(four.pages(), ["We moved everything today."]);
    assert_eq!(four.chunks()[0].lines.len(), 4);
    // Five words are three and two, not four and one; six are three and
    // three; nine are three, three and three.
    let five = Said::plain("She waited hours at Heathrow.");
    assert_eq!(five.pages(), ["She waited hours", "at Heathrow."]);
    let six = Said::plain("Today we shipped the new app.");
    assert_eq!(six.pages(), ["Today we shipped", "the new app."]);
    let nine = Said::plain("I uploaded the whole video to YouTube last night.");
    assert_eq!(
        nine.pages(),
        ["I uploaded the", "whole video to", "YouTube last night."]
    );
    // A page of fewer lines is asked for as it is of word pages: 0 is 1.
    let shown = six.shown();
    for max in [0, 1] {
        let pages = six.pages_of(&shown, block(), max);
        assert_eq!(
            texts(&pages),
            ["Today", "we", "shipped", "the", "new", "app."]
        );
    }
    assert_eq!(
        texts(&six.pages_of(&shown, block(), 2)),
        ["Today we", "shipped the", "new app."]
    );
}

#[test]
fn a_sentence_a_mark_a_pause_a_join_and_a_punch_word_end_a_page() {
    // A sentence's end and a comma.
    let row = Said::plain("Wait, it works. Really well");
    assert_eq!(row.pages(), ["Wait,", "it works.", "Really well"]);
    // A silence of `PAGE_PAUSE_MS` before a word; a shorter one does not.
    let paused = Said {
        pauses: &[(2, PAGE_PAUSE_MS)],
        ..Said::plain("We tested it again")
    };
    assert_eq!(paused.pages(), ["We tested", "it again"]);
    let breath = Said {
        pauses: &[(2, PAGE_PAUSE_MS - 1)],
        ..Said::plain("We tested it again")
    };
    assert_eq!(breath.pages(), ["We tested it again"]);
    // A join between the second word and the third.
    let joined = Said {
        joins: &[2 * WORD_MS],
        ..Said::plain("We tested it again")
    };
    assert_eq!(joined.pages(), ["We tested", "it again"]);
    // A punch word is a page alone, of one line, in capitals, in the style's
    // own face even when the plan also marks it as a key word.
    let punched = Said {
        punches: &[2],
        ..Said::script("This is huge for us", &[2])
    };
    assert_eq!(punched.pages(), ["This is", "huge", "for us"]);
    let page = &punched.chunks()[1];
    let own = theme().font(spec(StyleId::Bold).font);
    assert_eq!(set(page), [("HUGE".to_owned(), own.0)]);
    // Pages of words said one after the other are swapped at once: no frame
    // without a caption between them.
    for pair in punched.chunks().windows(2) {
        assert_eq!(pair[0].show.end, pair[1].show.start);
    }
}

#[test]
fn each_line_is_larger_than_the_one_above_and_the_last_baseline_is_every_page_s() {
    let style = stacked(false);
    let fonts = FontSet::embedded();
    let block = block();
    let four = &Said::plain("We moved everything today.").chunks()[0];
    // Bold's four lines are a little taller than its block, as a word's box
    // is measured (P311hb): the page is drawn a little smaller, whole. Each
    // line above the last is the one below divided by the step.
    let fit = four.lines[3].scale;
    assert!((STACK_MIN_SCALE..1.0).contains(&fit), "{fit}");
    for pair in four.lines.windows(2) {
        let (upper, lower) = (&pair[0], &pair[1]);
        assert!(close(upper.scale * SILK_STEP, lower.scale), "{four:?}");
        // From a baseline to the next: 0.86 of the lower line's size.
        let step = lower.baseline - upper.baseline;
        assert!(close(step, SILK_LEADING * style.size * lower.scale));
    }
    // The box of the first line (its face's ascent) is inside the block,
    // under its top less the decoration.
    let own = theme().font(style.font);
    let ascent = shape("X", own, style.size, &fonts).unwrap()[0].ascent;
    let top = four.lines[0].baseline - ascent * four.lines[0].scale;
    assert!(top >= block.y + style.decoration_height(), "{top}");
    // The last baseline: above the block's bottom by the decoration and the
    // face's descent, for every page that is drawn at the style's size.
    let descent = shape("x", own, style.size, &fonts).unwrap()[0].descent;
    let rest = block.y + block.h - style.decoration_height() - descent;
    for text in ["Today.", "We moved.", "We moved everything."] {
        let page = &Said::plain(text).chunks()[0];
        let last = page.lines.last().unwrap();
        assert!(close(last.baseline, rest), "{text}: {}", last.baseline);
        assert_eq!(last.scale, 1.0, "{text}");
    }
    // A page drawn smaller keeps its bottom edge: its last line's descent
    // ends where a full-size page's does.
    let last = &four.lines[3];
    assert!(
        close(last.baseline + descent * fit, rest + descent),
        "{last:?}"
    );
    // The style's capitals, as the style draws them.
    assert_eq!(
        set(four),
        ["WE", "MOVED", "EVERYTHING", "TODAY."].map(|text| (text.to_owned(), own.0))
    );
}

#[test]
fn a_long_word_is_drawn_smaller_alone() {
    let style = stacked(false);
    let block = block();
    let row = Said::plain("Truly supercalifragilisticexpialidocious stuff.");
    let page = &row.chunks()[0];
    assert_eq!(page.lines.len(), 3);
    let (short, long, last) = (&page.lines[0], &page.lines[1], &page.lines[2]);
    // The long word fills the block less the decoration, and no more.
    let across = block.w - style.decoration_width();
    assert!(close(long.width * long.scale, across), "{long:?}");
    assert!(long.scale < 0.6);
    // The lines around it are at their own size, where they would be.
    assert_eq!(last.scale, 1.0);
    assert!(close(short.scale * SILK_STEP * SILK_STEP, 1.0));
    assert!(close(
        last.baseline - long.baseline,
        SILK_LEADING * style.size
    ));
}

#[test]
fn a_page_too_tall_is_drawn_smaller_then_split() {
    let row = Said::plain("We moved everything today.");
    let whole = block();
    let low = |h: f32| Rect {
        y: whole.y + whole.h - h,
        h,
        ..whole
    };
    let scales = |chunks: &[Chunk]| -> Vec<Vec<f32>> {
        chunks
            .iter()
            .map(|chunk| chunk.lines.iter().map(|line| line.scale).collect())
            .collect()
    };
    // In a block a little too low the page stays whole and every line is
    // drawn smaller by one share, above the least scale.
    let chunks = row.chunks_in(low(250.0));
    assert_eq!(texts(&chunks), ["We moved everything today."]);
    let fit = chunks[0].lines[3].scale;
    assert!(fit > STACK_MIN_SCALE && fit < 0.9, "{fit}");
    for pair in chunks[0].lines.windows(2) {
        assert!(close(pair[0].scale * SILK_STEP, pair[1].scale));
    }
    // Lower still, the page would need less than the least scale: it is
    // split in two, each half fitted.
    let chunks = row.chunks_in(low(160.0));
    assert_eq!(texts(&chunks), ["We moved", "everything today."]);
    for page in scales(&chunks) {
        assert!(page[1] > STACK_MIN_SCALE && page[1] <= 1.0, "{page:?}");
    }
    // A line alone is never split: it is drawn as small as the block asks.
    let chunks = row.chunks_in(low(60.0));
    assert_eq!(texts(&chunks), ["We", "moved", "everything", "today."]);
    for page in scales(&chunks) {
        assert!(page[0] > 0.0 && page[0] < STACK_MIN_SCALE, "{page:?}");
    }
    // Whatever the block, the bottom edge is the block's: the last baseline
    // is never under it.
    for h in [250.0, 160.0, 60.0] {
        let block = low(h);
        for chunk in row.chunks_in(block) {
            let last = chunk.lines.last().unwrap();
            assert!(last.baseline < block.y + block.h);
            let first = &chunk.lines[0];
            assert!(first.baseline > block.y, "{h}: {first:?}");
        }
    }
}

#[test]
fn the_newest_line_stands_on_the_last_baseline_and_the_lines_above_move_up() {
    let page = Said::plain("We moved everything today.").chunks().remove(0);
    let at = |line: usize, t: u32| drop_at(&page, line, OutMs::new(t));
    let rest: Vec<f32> = page.lines.iter().map(|line| line.baseline).collect();
    let last = rest[3];
    let starts: Vec<u32> = page.words.iter().map(|word| word.start.get()).collect();
    assert_eq!(starts, [0, 300, 600, 900]);

    // A line is not drawn before its word starts.
    for line in 1..4 {
        assert_eq!(at(line, starts[line] - 1), None);
        assert!(at(line, starts[line]).is_some());
    }
    // The newest line stands on the last line's baseline from its first
    // frame until the next line lands: the bottom edge does not move.
    for line in 0..4 {
        let until = starts.get(line + 1).copied().unwrap_or(starts[line] + 600);
        for t in [starts[line], starts[line] + 60, until - 1] {
            let drawn = rest[line] + at(line, t).unwrap();
            assert!(close(drawn, last), "line {line} at {t}: {drawn}");
        }
    }
    // When a line lands, the lines above move up by that line's step over
    // `SILK_SHIFT_MS`, eased, and never jump: at the landing itself they are
    // where they were.
    for landing in 1..4 {
        let step = rest[landing] - rest[landing - 1];
        let start = starts[landing];
        for above in 0..landing {
            let before = at(above, start - 1).unwrap();
            assert!(close(at(above, start).unwrap(), before));
            let half = at(above, start + SILK_SHIFT_MS / 2).unwrap();
            // Ease-out: more than half of the way at half of the time.
            assert!(
                half < before - step / 2.0 && half > before - step,
                "{above} above {landing}: {before} then {half}"
            );
            let landed = at(above, start + SILK_SHIFT_MS).unwrap();
            assert!(close(landed, before - step));
            // And it stays there until the next line lands.
            assert!(close(at(above, start + WORD_MS - 1).unwrap(), landed));
        }
    }
    // Every line has landed: each is at its resting place, for good.
    for line in 0..4 {
        assert_eq!(at(line, starts[3] + SILK_SHIFT_MS), Some(0.0));
        assert_eq!(at(line, 60_000), Some(0.0));
    }
    // A line the page does not have is not drawn.
    assert_eq!(at(4, 1_000), None);
    // A page of one line never moves.
    let alone = Said::plain("Today.").chunks().remove(0);
    assert_eq!(drop_at(&alone, 0, OutMs::new(0)), Some(0.0));
}

#[test]
fn a_word_edited_away_or_cut_is_in_no_page() {
    let row = Said::keyed("This is the secret nobody tells you today.", &[3]);
    let (transcript, end) = transcribed(row.text, row.pauses);
    let whole = TimeMap::identity(DurMs::new(end + 5_000));
    // "the" edited to nothing, "nobody" edited to another word.
    let edits: BTreeMap<WordIdx, String> = [
        (WordIdx::new(2), String::new()),
        (WordIdx::new(4), "no-one".to_owned()),
    ]
    .into();
    let shown = words(&transcript, &edits, &whole);
    let pages = row.pages_of(&shown, block(), MAX);
    // The word edited away leaves its 300 ms of silence, a pause that ends
    // the page, as it does of word pages; the key word then ends its own.
    assert_eq!(
        texts(&pages),
        ["This is", "secret", "no-one tells you today."]
    );
    assert_pages(&pages, &shown, block(), "edited");

    // "is the" cut out of the recording: neither word is in a page, and the
    // words after it are where the programme has them.
    let span = |start: u32, end: u32| Span {
        start: TimeMs::new(start),
        end: TimeMs::new(end),
    };
    let cut = TimeMap::from_segments(vec![
        Segment::Source {
            src: span(0, WORD_MS),
        },
        Segment::Source {
            src: span(3 * WORD_MS, end + 5_000),
        },
    ])
    .unwrap();
    let shown = words(&transcript, &BTreeMap::new(), &cut);
    let pages = row.pages_of(&shown, block(), MAX);
    assert_eq!(texts(&pages)[0], "This secret");
    assert_pages(&pages, &shown, block(), "cut");

    // The key word itself cut, with the word before it: no page ends for
    // it, and nothing fails.
    let cut = TimeMap::from_segments(vec![
        Segment::Source {
            src: span(0, 2 * WORD_MS),
        },
        Segment::Source {
            src: span(4 * WORD_MS, end + 5_000),
        },
    ])
    .unwrap();
    let shown = words(&transcript, &BTreeMap::new(), &cut);
    let pages = row.pages_of(&shown, block(), MAX);
    assert_eq!(texts(&pages), ["This is nobody", "tells you today."]);
    assert_pages(&pages, &shown, block(), "key word cut");

    // Nothing said: no page.
    assert!(row.pages_of(&[], block(), MAX).is_empty());
}

#[test]
fn a_key_word_is_set_in_the_script_face_with_a_capital() {
    let style = stacked(true);
    let fonts = FontSet::embedded();
    let block = block();
    let own = theme().font(style.font);
    let script = theme().font(FontRole::Script);
    assert_ne!(own, script);

    let row = Said::script("This is the SECRET nobody tells you.", &[3]);
    let chunks = row.chunks();
    assert_eq!(texts(&chunks), ["This is the SECRET", "nobody tells you."]);
    // The lines before it in the style's capitals and face; the key word
    // with a capital and small letters, in the script face.
    assert_eq!(
        set(&chunks[0]),
        [
            ("THIS".to_owned(), own.0),
            ("IS".to_owned(), own.0),
            ("THE".to_owned(), own.0),
            ("Secret".to_owned(), script.0),
        ]
    );
    // It is the last line, drawn `SILK_KEY_SCALE` times that line's size;
    // the lines above keep their sizes.
    let fit = chunks[0].lines[2].scale * SILK_STEP;
    assert!(fit > STACK_MIN_SCALE && fit <= 1.0, "{fit}");
    assert!(close(chunks[0].lines[3].scale, SILK_KEY_SCALE * fit));
    assert!(close(
        chunks[0].lines[1].scale * SILK_STEP,
        chunks[0].lines[2].scale
    ));

    // The last baseline is one for a page with a key word and a page
    // without: room for the script face's descent is kept under both.
    let descent = shape("x", script, style.size, &fonts).unwrap()[0].descent * SILK_KEY_SCALE;
    let rest = block.y + block.h - style.decoration_height() - descent;
    let three = Said::script("We moved everything.", &[]).chunks().remove(0);
    let keyed = Said::script("We moved everything.", &[2])
        .chunks()
        .remove(0);
    assert_eq!(set(&keyed)[2], ("Everything.".to_owned(), script.0));
    assert!(close(three.lines[2].baseline, rest), "{three:?}");
    assert!(close(keyed.lines[2].baseline, rest), "{keyed:?}");

    // A key word the script face cannot set whole is set as every other
    // line is: in the style's face and capitals, at its line's size.
    for (said, drawn) in [("привет", "ПРИВЕТ"), ("win\u{1F600}", "WIN\u{1F600}")] {
        let text = format!("We say {said}");
        let page = Said::script(&text, &[2]).chunks().remove(0);
        let line = &page.lines[2];
        let set: String = line.words[0]
            .runs
            .iter()
            .map(|run| run.text.as_str())
            .collect();
        assert_eq!(set, drawn);
        assert_eq!(line.words[0].runs[0].font, own);
        assert_eq!(line.scale, 1.0, "{said}");
    }

    // A style of stack pages with no keyword face: the key word still ends
    // its page, in the style's own face.
    let plain = Said::keyed("This is the SECRET nobody tells you.", &[3]).chunks();
    assert_eq!(texts(&plain), ["This is the SECRET", "nobody tells you."]);
    assert_eq!(set(&plain[0])[3], ("SECRET".to_owned(), own.0));
    // Not grown as a key word in a keyword face is: the step from the line
    // above is every line's.
    let (above, last) = (&plain[0].lines[2], &plain[0].lines[3]);
    assert!(close(above.scale * SILK_STEP, last.scale), "{plain:?}");
}

/// P311hb: a page is measured as a word's box is (`hit::word_box`), so with
/// the style's decoration its boxes are inside the caption block, and the
/// event zone above the block keeps its place on a clip whose face is clear
/// of it. Fitted by the capitals' height, Silk's full pages reached 12 lp
/// above the block as `face_zones` reads them, and the zone (a big emoji, a
/// card) went to the top of the safe area, over the face.
#[test]
fn a_page_s_boxes_are_inside_the_block_so_the_event_zone_keeps_its_place() {
    let (style, theme, fonts) = (
        spec(StyleId::Silk),
        Theme::default_for(StyleId::Silk),
        FontSet::embedded(),
    );
    let block = block();
    let around = style.decoration_height();
    let today = event_zone(block);
    // A face well above the zone: its eyes and its mouth are clear of it.
    let bands = Bands {
        eyes: Band {
            top: 300.0,
            bottom: 340.0,
        },
        mouth: Band {
            top: 420.0,
            bottom: 460.0,
        },
    };
    assert!(today.y > bands.mouth.bottom && today.y + today.h < block.y);
    let rows: [(&str, &[u32], usize); 5] = [
        ("We moved everything today.", &[], 4),
        ("This is the secret", &[3], 4),
        ("We moved everything.", &[], 3),
        ("So brutal", &[1], 2),
        ("Today.", &[], 1),
    ];
    for (text, keys, lines) in rows {
        let (transcript, end) = transcribed(text, &[]);
        let map = TimeMap::identity(DurMs::new(end + 5_000));
        let shown = words(&transcript, &BTreeMap::new(), &map);
        let keys: Vec<WordIdx> = keys.iter().map(|i| WordIdx::new(*i)).collect();
        let pages = chunk_stack(
            &shown,
            &transcript.sentences,
            (&style, &theme, &fonts),
            block,
            (&[], &[]),
            &keys,
            MAX,
        )
        .unwrap();
        // Silk's own row: every word on a page, each page drawn no smaller than the least
        // scale. V6.7 part T (P360, F6, DC-39): at 0.78 a full page of four lines is split
        // in the caption block (was one page, drawn smaller); three lines and fewer stay one.
        assert_eq!(
            pages.iter().map(|page| page.lines.len()).sum::<usize>(),
            lines,
            "{text}"
        );
        assert_eq!(pages.len(), if lines == 4 { 2 } else { 1 }, "{text}");
        for page in &pages {
            let fit = page.lines[page.lines.len() - 1].scale;
            assert!(fit >= STACK_MIN_SCALE, "{text}: {fit}");
            let boxes = word_boxes(page);
            let top = boxes.iter().map(|(_, r)| r.y).fold(f32::MAX, f32::min) - around;
            let bottom = boxes.iter().map(|(_, r)| r.y + r.h).fold(0.0, f32::max) + around;
            assert!(top >= block.y, "{text}: top {top}, block {block:?}");
            // The bottom edge is the block's own (a sum of floats may round past it).
            assert!(
                bottom <= block.y + block.h + 0.01,
                "{text}: bottom {bottom}"
            );
            // `face_zones::placed_texts` reads the captions' lines so, and asks
            // `zone_move` where the zone goes: where it is today, clear.
            let lines = Band { top, bottom };
            assert_eq!(
                zone_move(block, Some(lines), bands),
                (today, true),
                "{text}"
            );
        }
    }
}

#[test]
fn a_page_as_it_stands_has_the_lines_that_are_drawn_where_they_are_drawn() {
    // What finds a word by its place (a tap on the preview) reads the page
    // as it stands at the time, not as it rests.
    let page = Said::plain("We moved everything today.").chunks().remove(0);
    let stack = Paging::Stack { max: MAX };
    let last = page.lines[3].baseline;
    // Before the first word: no line. Then one more a word.
    let before = stood_at(&page, page.show.start, stack).unwrap();
    assert!(page.show.start < page.words[0].start || before.lines.len() == 1);
    for (spoken, lines) in [(150, 1), (450, 2), (750, 3), (1_050, 4)] {
        let stood = stood_at(&page, OutMs::new(spoken), stack).unwrap();
        assert_eq!(stood.lines.len(), lines, "{spoken}");
        // The words are the page's, and each line still names its own.
        assert_eq!(stood.words, page.words);
        for (at, line) in stood.lines.iter().enumerate() {
            assert_eq!(line.words[0].word, at);
            assert_eq!(line.x, page.lines[at].x);
        }
        // The newest line stands on the last line's baseline, and each
        // line as far under its place as `drop_at` says.
        assert!(close(stood.lines[lines - 1].baseline, last), "{spoken}");
        for (at, line) in stood.lines.iter().enumerate() {
            let down = drop_at(&page, at, OutMs::new(spoken)).unwrap();
            assert!(close(line.baseline, page.lines[at].baseline + down));
        }
    }
    // Every line landed: the page as it rests.
    assert_eq!(
        stood_at(&page, OutMs::new(5_000), stack),
        Some(page.clone())
    );
    // A page of lines or of words is read as it is.
    assert_eq!(stood_at(&page, OutMs::new(450), Paging::Lines), None);
    assert_eq!(
        stood_at(&page, OutMs::new(450), Paging::Words { max: 3 }),
        None
    );
}
