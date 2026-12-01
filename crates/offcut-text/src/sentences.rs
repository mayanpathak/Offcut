//! Where one sentence ends and the next begins (TS §17.2).

use offcut_types::{DurMs, Sentence, Word, WordIdx, WordRange};

/// A silence this long between two words starts a new sentence.
pub const SENTENCE_GAP: DurMs = DurMs::new(700);
/// A sentence with more words than this is split in two (TS §17.2).
pub const SENTENCE_MAX_WORDS: usize = 40;
/// V6.4 (D-604): a gap this long inside a long sentence is where it splits,
/// before a comma or the middle.
pub const SPLIT_GAP: DurMs = DurMs::new(250);
/// V6.4 (D-604): no piece of a split sentence is shorter than this.
pub const SPLIT_MIN_WORDS: usize = 8;

/// The sentences of `words`: every word is in exactly one, in order. A
/// sentence ends after a word that ends in `.`, `?` or `!`, and before a word
/// that starts at least [`SENTENCE_GAP`] after the one before it ended. A
/// sentence of more than [`SENTENCE_MAX_WORDS`] words is then split in two
/// (see [`split_point`]), and each half again, until none is longer.
pub fn segment_sentences(words: &[Word]) -> Vec<Sentence> {
    by_stops_and_pauses(words)
        .into_iter()
        .flat_map(|s| split_long(words, s))
        .collect()
}

/// V2's rule: a full stop, a question mark, an exclamation mark, or a pause.
fn by_stops_and_pauses(words: &[Word]) -> Vec<Sentence> {
    let mut sentences = Vec::new();
    let mut first: Option<(u32, &Word)> = None;
    let mut following = words.iter().skip(1);
    for (index, word) in (0u32..).zip(words) {
        let (start, opened) = *first.get_or_insert((index, word));
        let next = following.next();
        let stops = word.text.ends_with(['.', '?', '!']);
        let pause = next.is_some_and(|next| {
            next.start_ms
                .duration_since(word.end_ms)
                .is_some_and(|gap| gap >= SENTENCE_GAP)
        });
        if stops || pause || next.is_none() {
            sentences.push(Sentence {
                words: WordRange {
                    start: WordIdx::new(start),
                    end: WordIdx::new(index.saturating_add(1)),
                },
                start_ms: opened.start_ms,
                end_ms: word.end_ms,
            });
            first = None;
        }
    }
    sentences
}

/// `sentence` as pieces of at most [`SENTENCE_MAX_WORDS`] words, in order: a
/// longer piece is split at its [`split_point`], and each half is checked
/// again.
fn split_long(words: &[Word], sentence: Sentence) -> Vec<Sentence> {
    let mut done = Vec::new();
    // Pieces still to check, the next one last.
    let mut pending = vec![(sentence.words.start.get(), sentence.words.end.get())];
    while let Some((start, end)) = pending.pop() {
        let Some(piece) = words.get(start as usize..end as usize) else {
            continue;
        };
        if piece.len() <= SENTENCE_MAX_WORDS {
            if let (Some(first), Some(last)) = (piece.first(), piece.last()) {
                done.push(Sentence {
                    words: WordRange {
                        start: WordIdx::new(start),
                        end: WordIdx::new(end),
                    },
                    start_ms: first.start_ms,
                    end_ms: last.end_ms,
                });
            }
            continue;
        }
        let cut = start.saturating_add(split_point(piece) as u32);
        pending.push((cut, end));
        pending.push((start, cut));
    }
    done
}

/// V6.4 (D-604): how many of `piece`'s words go into the first half, for a
/// piece longer than [`SENTENCE_MAX_WORDS`]. Neither half is shorter than
/// [`SPLIT_MIN_WORDS`]. Among those splits: the longest gap, if it is at
/// least [`SPLIT_GAP`]; else after a word that ends in `,` `;` or `:`; else
/// the middle. Ties go to the split nearest the middle, then the earlier.
/// *Was:* the longest gap, the earliest of equal gaps, which peeled off one
/// word at a time where the recogniser's word times touch (QT-1: 1,466 of
/// hk-0v1's 1,605 sentences were one word long).
fn split_point(piece: &[Word]) -> usize {
    let len = piece.len();
    let middle = len / 2;
    let gap = |k: usize| match (piece.get(k.wrapping_sub(1)), piece.get(k)) {
        (Some(a), Some(b)) => b.start_ms.get().saturating_sub(a.end_ms.get()),
        _ => 0,
    };
    let off_middle = |k: &usize| (k.abs_diff(len - k), *k);
    let splits = || SPLIT_MIN_WORDS..=len.saturating_sub(SPLIT_MIN_WORDS);
    let longest = splits().map(gap).max().unwrap_or(0);
    if longest >= SPLIT_GAP.get()
        && let Some(k) = splits()
            .filter(|&k| gap(k) == longest)
            .min_by_key(off_middle)
    {
        return k;
    }
    let after_comma = |k: &usize| {
        piece
            .get(k.wrapping_sub(1))
            .is_some_and(|w| w.text.ends_with([',', ';', ':']))
    };
    splits()
        .filter(after_comma)
        .min_by_key(off_middle)
        .unwrap_or(middle)
}

#[cfg(test)]
mod tests {
    use offcut_types::{Confidence, TimeMs};

    use super::*;

    fn word(text: &str, start: u32, end: u32) -> Word {
        Word {
            text: text.to_owned(),
            start_ms: TimeMs::new(start),
            end_ms: TimeMs::new(end),
            confidence: Confidence::new(1.0).unwrap(),
        }
    }

    #[test]
    fn a_full_stop_and_a_pause_of_700_ms_each_end_a_sentence() {
        let words = [
            word("Hi.", 0, 400),
            word("There", 500, 900),
            word("now", 1_700, 2_000),
        ];
        let sentences = segment_sentences(&words);
        let ranges: Vec<(u32, u32, u32, u32)> = sentences
            .iter()
            .map(|s| {
                (
                    s.words.start.get(),
                    s.words.end.get(),
                    s.start_ms.get(),
                    s.end_ms.get(),
                )
            })
            .collect();
        assert_eq!(
            ranges,
            [(0, 1, 0, 400), (1, 2, 500, 900), (2, 3, 1_700, 2_000)]
        );

        // 699 ms is not a pause; 700 ms is. A question mark ends a sentence too.
        let words = [
            word("so", 0, 300),
            word("then", 999, 1_200),
            word("why?", 1_900, 2_200),
            word("because", 2_300, 2_600),
        ];
        let sentences = segment_sentences(&words);
        let ends: Vec<u32> = sentences.iter().map(|s| s.words.end.get()).collect();
        assert_eq!(ends, [2, 3, 4]);
        assert_eq!(sentences[0].end_ms, TimeMs::new(1_200));
        assert!(segment_sentences(&[]).is_empty());
    }

    /// `n` words of 300 ms with gaps of 100 ms, except `gap_ms` after word `after`.
    fn spaced(n: u32, after: u32, gap_ms: u32) -> Vec<Word> {
        let mut at = 0;
        (0..n)
            .map(|i| {
                let w = word("w", at, at + 300);
                at += 300 + if i + 1 == after { gap_ms } else { 100 };
                w
            })
            .collect()
    }

    fn lengths(sentences: &[Sentence]) -> Vec<u32> {
        sentences
            .iter()
            .map(|s| s.words.end.get() - s.words.start.get())
            .collect()
    }

    /// v3implementation §8.7: the 40-word split and V2's gap rule.
    #[test]
    fn a_sentence_over_40_words_is_split_at_its_longest_gap() {
        // A gap of 900 ms: V2's rule splits there before the 40-word rule is reached.
        assert_eq!(lengths(&segment_sentences(&spaced(45, 30, 900))), [30, 15]);
        // 650 ms is no pause, but it is the longest gap of a 45-word sentence.
        let split = segment_sentences(&spaced(45, 30, 650));
        assert_eq!(lengths(&split), [30, 15]);
        assert_eq!(
            (split[1].words.start.get(), split[1].start_ms.get()),
            (30, 30 * 400 + (650 - 100))
        );
        // V6.4 (D-604): equal gaps under 250 ms and no comma: the middle, each half again.
        let equal = segment_sentences(&spaced(90, 0, 100));
        assert_eq!(lengths(&equal), [22, 23, 22, 23]);
        let covered: Vec<u32> = equal
            .iter()
            .flat_map(|s| s.words.start.get()..s.words.end.get())
            .collect();
        assert_eq!(covered, (0..90).collect::<Vec<_>>());
    }

    /// `n` words of 300 ms that touch (no gap at all), as Groq's often do.
    fn touching(n: u32) -> Vec<Word> {
        (0..n).map(|i| word("w", i * 300, i * 300 + 300)).collect()
    }

    /// V6.4 (D-604, QT-1): touching word times never peel off one word at a time.
    #[test]
    fn touching_words_split_near_the_middle_never_into_single_words() {
        let split = segment_sentences(&touching(95));
        assert_eq!(lengths(&split), [23, 24, 24, 24]);
        assert!(
            split
                .iter()
                .all(|s| s.words.end.get() - s.words.start.get() >= 8)
        );
        let covered: Vec<u32> = split
            .iter()
            .flat_map(|s| s.words.start.get()..s.words.end.get())
            .collect();
        assert_eq!(covered, (0..95).collect::<Vec<_>>());
    }

    /// V6.4 (D-604): with no gap of 250 ms, the comma nearest the middle; a
    /// gap of 250 ms beats any comma.
    #[test]
    fn a_comma_near_the_middle_is_where_a_long_sentence_splits() {
        let mut words = touching(50);
        words[12].text = "w,".to_owned();
        words[30].text = "w;".to_owned();
        words[20].text = "w:".to_owned();
        // After word 21 (the colon, 4 from the middle of 50) rather than 13 or 31.
        assert_eq!(lengths(&segment_sentences(&words)), [21, 29]);
        // A 260 ms gap after word 35 wins over every comma.
        for w in &mut words[35..] {
            w.start_ms = TimeMs::new(w.start_ms.get() + 260);
            w.end_ms = TimeMs::new(w.end_ms.get() + 260);
        }
        assert_eq!(lengths(&segment_sentences(&words)), [35, 15]);
        // 249 ms is no such gap: the colon again.
        for w in &mut words[35..] {
            w.start_ms = TimeMs::new(w.start_ms.get() - 11);
            w.end_ms = TimeMs::new(w.end_ms.get() - 11);
        }
        assert_eq!(lengths(&segment_sentences(&words)), [21, 29]);
    }

    /// V6.4 (D-604): no piece under 8 words, even beside the longest gap or a comma.
    #[test]
    fn no_piece_of_a_split_is_shorter_than_8_words() {
        // A 600 ms gap after word 3 and a comma on word 46 of 48: both too near an end.
        let mut words = touching(48);
        for w in &mut words[3..] {
            w.start_ms = TimeMs::new(w.start_ms.get() + 600);
            w.end_ms = TimeMs::new(w.end_ms.get() + 600);
        }
        words[45].text = "w,".to_owned();
        assert_eq!(lengths(&segment_sentences(&words)), [24, 24]);
        // At exactly 8 words from the start, the gap is allowed.
        let mut words = touching(48);
        for w in &mut words[8..] {
            w.start_ms = TimeMs::new(w.start_ms.get() + 600);
            w.end_ms = TimeMs::new(w.end_ms.get() + 600);
        }
        assert_eq!(lengths(&segment_sentences(&words)), [8, 40]);
    }
}
