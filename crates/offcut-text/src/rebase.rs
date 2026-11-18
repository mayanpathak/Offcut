//! [ONLY] A short's transcript from the master's (TS §44.4, v6.3plan §11.1).
//! The master's words of each part, in play order, on the short's own clock;
//! its sentences and numbers found again as `normalize_transcript` finds
//! them, but within one part at a time, so neither crosses a join and a
//! number spoken across one stays two numbers. Every invariant a `Transcript`
//! has holds, `WordIdx` is the short's own, and `model_version` is the
//! master's. So `detect`, `from_rules`, `/plan`, `validate` and
//! `build_scene` take it unchanged.
//!
//! As read (P225, founder B4-Q12): TS §44.4's `ranges: &[SentenceRange]` is
//! V6.4's type (TS §45.1); V6.3 takes the words by each part's span, and
//! V6.4 adds the argument. A word belongs to the part that holds its middle,
//! and its times are clamped to that part (B4-Q13), so no word crosses a join.

use std::collections::BTreeMap;

use offcut_types::{Assembly, Sentence, TimeMs, Transcript, Word, WordIdx, WordRange};

use crate::normalize::numbers_by_sentence;
use crate::sentences::segment_sentences;
use crate::tokenize::tokenize;

/// The transcript of the short `assembly` makes of `master`'s recording.
/// `Assembly::whole` gives `master` itself, byte for byte.
pub fn rebase_transcript(master: &Transcript, assembly: &Assembly) -> Transcript {
    if assembly.is_whole() {
        return master.clone();
    }
    let mut words: Vec<Word> = Vec::new();
    let mut sentences: Vec<Sentence> = Vec::new();
    // Where the part being read starts on the short's clock.
    let mut offset = 0u32;
    for part in assembly.parts() {
        let (start, end) = (part.src.start.get(), part.src.end.get());
        let shift = |t: TimeMs| {
            let inside = t.get().clamp(start, end).saturating_sub(start);
            TimeMs::new(offset.saturating_add(inside))
        };
        let own: Vec<Word> = master
            .words
            .iter()
            .filter(|w| {
                let middle = (u64::from(w.start_ms.get()) + u64::from(w.end_ms.get())) / 2;
                u64::from(start) <= middle && middle < u64::from(end)
            })
            .map(|w| Word {
                text: w.text.clone(),
                start_ms: shift(w.start_ms),
                end_ms: shift(w.end_ms),
                confidence: w.confidence,
            })
            .collect();
        let first = u32::try_from(words.len()).unwrap_or(u32::MAX);
        let moved = |i: WordIdx| WordIdx::new(first.saturating_add(i.get()));
        sentences.extend(segment_sentences(&own).into_iter().map(|s| Sentence {
            words: WordRange {
                start: moved(s.words.start),
                end: moved(s.words.end),
            },
            ..s
        }));
        words.extend(own);
        offset = offset.saturating_add(end.saturating_sub(start));
    }
    let numbers = numbers_by_sentence(&tokenize(&words, &BTreeMap::new()), &sentences);
    Transcript {
        words,
        sentences,
        numbers,
        model_version: master.model_version.clone(),
    }
}
