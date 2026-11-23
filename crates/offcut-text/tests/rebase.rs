#![allow(
    clippy::unwrap_used,
    clippy::expect_used,
    clippy::panic,
    clippy::indexing_slicing
)]
//! `rebase_transcript` (TS §44.4, v6.3implementation §11.1, P225): `whole`
//! is the master byte for byte; parts out of source order are read in play
//! order on the short's clock; a number split by a join stays two numbers; a
//! word belongs to the part that holds its middle and is clamped to it
//! (founder B4-Q13); one part is what `normalize_transcript` gives its words;
//! and every invariant of a `Transcript` holds, for any parts (proptest).

use offcut_text::{RawWord, normalize_transcript, rebase_transcript};
use offcut_types::{
    Assembly, DurMs, Part, PartRole, SourceMs, SourceSpan, TimeMs, Transcript, WordIdx,
};
use proptest::prelude::*;

/// Every invariant a `Transcript` has (TS §10, §17.2): each word non-empty,
/// with `start ≤ end`, words in order of time; every word in exactly one
/// sentence, in order, each sentence non-empty and timed by its first and
/// last word; every number non-empty, inside one sentence, in order, never
/// two on one word.
fn holds_every_invariant(t: &Transcript) {
    for w in &t.words {
        assert!(!w.text.trim().is_empty() && w.start_ms <= w.end_ms, "{w:?}");
    }
    for pair in t.words.windows(2) {
        assert!(pair[0].start_ms <= pair[1].start_ms, "{pair:?}");
    }
    let mut next = 0u32;
    for s in &t.sentences {
        assert_eq!(s.words.start.get(), next, "a word is missing or repeated");
        assert!(s.words.end > s.words.start);
        let first = &t.words[s.words.start.get() as usize];
        let last = &t.words[s.words.end.get() as usize - 1];
        assert_eq!((s.start_ms, s.end_ms), (first.start_ms, last.end_ms));
        next = s.words.end.get();
    }
    assert_eq!(next as usize, t.words.len());
    let mut after = WordIdx::new(0);
    for n in &t.numbers {
        assert!(
            n.words.start < n.words.end && n.words.start >= after,
            "{n:?}"
        );
        let inside = t
            .sentences
            .iter()
            .any(|s| s.words.start <= n.words.start && n.words.end <= s.words.end);
        assert!(inside, "a number crosses a sentence: {n:?}");
        after = n.words.end;
    }
}

/// Words of `texts`, each 300 ms long with 100 ms between, from 500 ms; a
/// sentence ends with a stop.
fn master(texts: &str) -> Transcript {
    let raw = texts
        .split_whitespace()
        .zip(0u32..)
        .map(|(text, i)| RawWord {
            text: text.to_owned(),
            start_ms: 500 + 400 * i,
            end_ms: 800 + 400 * i,
            confidence: 0.75,
        })
        .collect();
    normalize_transcript(raw, "test-model")
}

const SCRIPT: &str = "We grew to 3,000 users. It made two hundred fifty dollars last month. \
Then the rough cut went from ninety minutes to ten minutes. Thanks for watching.";

fn part(start: u32, end: u32) -> Part {
    Part {
        src: SourceSpan {
            start: SourceMs::new(start),
            end: SourceMs::new(end),
        },
        role: PartRole::Body,
    }
}

fn assembly(parts: &[(u32, u32)], duration: u32) -> Assembly {
    let parts = parts.iter().map(|&(s, e)| part(s, e)).collect();
    Assembly::from_parts(parts, DurMs::new(duration)).unwrap()
}

fn texts(t: &Transcript) -> Vec<&str> {
    t.words.iter().map(|w| w.text.as_str()).collect()
}

/// The source time just before word `i` starts (in the 100 ms before it).
fn before(i: u32) -> u32 {
    450 + 400 * i
}

#[test]
fn whole_is_the_master_byte_for_byte() {
    let m = master(SCRIPT);
    let length = 500 + 400 * m.words.len() as u32;
    let whole = rebase_transcript(&m, &Assembly::whole(DurMs::new(length)));
    assert_eq!(whole, m);
    // Every field, text and float alike (`f32` confidence by its bits).
    assert_eq!(format!("{whole:?}"), format!("{m:?}"));
    let bits = |t: &Transcript| {
        t.words
            .iter()
            .map(|w| w.confidence.get().to_bits())
            .collect::<Vec<_>>()
    };
    assert_eq!(bits(&whole), bits(&m));
}

#[test]
fn parts_out_of_order_are_read_in_play_order_on_the_shorts_clock() {
    let m = master(SCRIPT);
    // Sentence 3 ("Then … minutes.", words 13..24), then sentence 1 (0..5).
    let short = rebase_transcript(
        &m,
        &assembly(&[(before(13), before(24)), (0, before(5))], 12_000),
    );
    holds_every_invariant(&short);
    let mut want: Vec<&str> = texts(&m)[13..24].to_vec();
    want.extend(&texts(&m)[0..5]);
    assert_eq!(texts(&short), want);
    // The first part starts at 0 on the short's clock: "Then" at 50 ms.
    assert_eq!(short.words[0].start_ms, TimeMs::new(50));
    // The second part starts where the first ends (4,400 ms long).
    let we = &short.words[11];
    assert_eq!(
        (we.text.as_str(), we.start_ms),
        ("We", TimeMs::new(4_400 + 500))
    );
    // Text and confidence kept; the master's model; the short's own indices.
    assert!(
        short
            .words
            .iter()
            .all(|w| w.confidence == m.words[0].confidence)
    );
    assert_eq!(short.model_version, "test-model");
    assert_eq!(short.sentences.len(), 2);
    assert_eq!(short.sentences[1].words.start, WordIdx::new(11));
    // Each part's numbers, as values: "from ninety minutes to ten minutes", "3,000".
    let numbers: Vec<&str> = short
        .numbers
        .iter()
        .map(|n| n.quantity.display.as_str())
        .collect();
    let in_master: Vec<&str> = m
        .numbers
        .iter()
        .map(|n| n.quantity.display.as_str())
        .collect();
    assert_eq!(numbers.len(), 3, "{numbers:?} of {in_master:?}");
    assert_eq!(numbers[2], in_master[0]);
}

#[test]
fn a_number_split_by_a_join_stays_two_numbers() {
    let m = master(SCRIPT);
    // "two hundred fifty dollars" (words 7..11) is one number in the master.
    let spoken: Vec<&str> = texts(&m)[7..11].to_vec();
    assert_eq!(spoken, ["two", "hundred", "fifty", "dollars"]);
    let in_master = m
        .numbers
        .iter()
        .find(|n| n.words.start == WordIdx::new(7))
        .unwrap();
    assert_eq!(in_master.words.end, WordIdx::new(11));
    // The same words in source order, joined between "hundred" and "fifty".
    let split = assembly(&[(before(5), before(9)), (before(9), before(14))], 12_000);
    let short = rebase_transcript(&m, &split);
    holds_every_invariant(&short);
    assert_eq!(texts(&short), texts(&m)[5..14].to_vec());
    let numbers: Vec<(u32, u32)> = short
        .numbers
        .iter()
        .map(|n| (n.words.start.get(), n.words.end.get()))
        .collect();
    // "two hundred" (2..4) and "fifty dollars" (4..6), never one across the join.
    assert_eq!(&numbers[..2], [(2, 4), (4, 6)]);
    assert!(
        short
            .numbers
            .iter()
            .all(|n| n.words.start >= WordIdx::new(4) || n.words.end <= WordIdx::new(4))
    );
}

#[test]
fn a_word_is_in_the_part_that_holds_its_middle_clamped_to_it() {
    let m = master(SCRIPT);
    // A join inside "grew" (900-1,200 ms, middle 1,050): at 1,000 it goes
    // with the second part, clamped to start there; at 1,100, with the first.
    let late = rebase_transcript(&m, &assembly(&[(0, 1_000), (1_000, before(5))], 12_000));
    assert_eq!(texts(&late), texts(&m)[0..5].to_vec());
    assert_eq!(late.words[1].start_ms, TimeMs::new(1_000));
    assert_eq!(late.sentences.len(), 2, "the join ends a sentence");
    let early = rebase_transcript(&m, &assembly(&[(0, 1_100), (1_100, before(5))], 12_000));
    assert_eq!(early.words[1].end_ms, TimeMs::new(1_100));
    holds_every_invariant(&late);
    holds_every_invariant(&early);
    // Words outside every part are not in the short.
    let middle = rebase_transcript(&m, &assembly(&[(before(5), before(12))], 12_000));
    assert_eq!(texts(&middle), texts(&m)[5..12].to_vec());
}

#[test]
fn one_part_is_what_normalize_gives_its_words() {
    let m = master(SCRIPT);
    let short = rebase_transcript(&m, &assembly(&[(before(5), before(23))], 12_000));
    let shift = before(5);
    let raw = m.words[5..23]
        .iter()
        .map(|w| RawWord {
            text: w.text.clone(),
            start_ms: w.start_ms.get() - shift,
            end_ms: w.end_ms.get() - shift,
            confidence: w.confidence.get(),
        })
        .collect();
    assert_eq!(short, normalize_transcript(raw, "test-model"));
}

proptest! {
    #![proptest_config(ProptestConfig::with_cases(64))]

    /// Any set of disjoint parts, in any play order, cut anywhere (inside
    /// words too): every invariant holds and every word kept is the master's.
    #[test]
    fn every_invariant_holds_for_any_parts(
        cuts in proptest::collection::btree_set(1u32..15_000, 2..12),
        order in any::<proptest::sample::Index>(),
        keep in proptest::collection::vec(any::<bool>(), 12),
    ) {
        let m = master(SCRIPT);
        let bounds: Vec<u32> = cuts.into_iter().collect();
        let mut parts: Vec<(u32, u32)> = bounds
            .windows(2)
            .zip(&keep)
            .filter(|(_, k)| **k)
            .map(|(w, _)| (w[0], w[1]))
            .collect();
        prop_assume!(!parts.is_empty());
        // A short has at most MAX_PARTS_PER_SHORT parts; up to 10 can come out
        // of the bounds above (CI run 44938087881, quality drills, the founder's OK).
        prop_assume!(parts.len() <= offcut_types::limits::MAX_PARTS_PER_SHORT as usize);
        let len = parts.len();
        parts.rotate_left(order.index(len));
        let short = rebase_transcript(&m, &assembly(&parts, 15_000));
        holds_every_invariant(&short);
        let length: u32 = parts.iter().map(|(s, e)| e - s).sum();
        prop_assert!(short.words.iter().all(|w| w.end_ms.get() <= length));
        prop_assert!(short.words.iter().all(|w| texts(&m).contains(&w.text.as_str())));
    }
}
