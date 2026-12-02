//! (V6.4) A part's edges by the sound (v6.4implementation §9, D-571). A
//! sentence range becomes a source span whose edges lie in the quiet between
//! words, even when the recogniser's word times are off (Groq's by about
//! −70 to +130 ms, the audit's A-7). V6.3's `heard_words` finds the edges of
//! the four words that matter (the part's first and last, the previous
//! sentence's last and the next sentence's first) by the sound of a
//! whole-source `SilenceProfile`; this file only chooses where in the gap
//! each edge goes.

use offcut_types::{
    CUT_XFADE, DurMs, LAST_PART_TAIL, PART_LEAD, PART_TAIL, SentenceRange, SilenceProfile,
    SourceMs, SourceSpan, TimeMs, Transcript,
};

use crate::heard::heard_words;

/// The quiet kept between an edge and its word: half the join's cross-fade,
/// so the fade never reaches the voice (§9, `CLEAR`).
const CLEAR_MS: u32 = CUT_XFADE.get() / 2;

/// How much of the transcript either side of the part `heard_words` reads.
/// A quiet stretch is the pause of a boundary within 600 ms of it
/// (`heard.rs`), so 3 s gives the part's four words the edges the whole
/// transcript gives them (`tests/part_edges.rs` holds this), and a 45-minute
/// transcript is not re-read for every part.
const HEARD_CONTEXT_MS: u32 = 3_000;

/// One window of the profile: 10 ms.
const WINDOW_MS: u32 = 10;

/// The source's duration as the profile measures it: its windows of 10 ms
/// (the last may be shorter, so this is at most 9 ms over the source's own).
fn profile_ms(profile: &SilenceProfile) -> Option<u32> {
    u32::try_from(profile.rms_db_10ms.len())
        .ok()?
        .checked_mul(WINDOW_MS)
}

/// The centre of the quietest 10 ms window whose centre lies in `[lo, hi]`;
/// on a tie, the earliest when `earliest`, else the latest. `None` when no
/// window's centre is in it.
fn quietest(profile: &SilenceProfile, lo: u32, hi: u32, earliest: bool) -> Option<u32> {
    if lo > hi {
        return None;
    }
    let first = lo.saturating_sub(WINDOW_MS / 2).div_ceil(WINDOW_MS);
    let mut best: Option<(f32, u32)> = None;
    let mut k = first;
    loop {
        let centre = k.checked_mul(WINDOW_MS)?.checked_add(WINDOW_MS / 2)?;
        if centre > hi {
            break;
        }
        let Some(db) = profile.rms_db_10ms.get(k as usize).copied() else {
            break;
        };
        if centre >= lo {
            let better = match best {
                None => true,
                Some((quiet, _)) => db < quiet || (db == quiet && !earliest),
            };
            if better {
                best = Some((db, centre));
            }
        }
        k = k.checked_add(1)?;
    }
    best.map(|(_, centre)| centre)
}

/// How far either side of a tight boundary its quiet is looked for: the
/// recogniser's largest measured error (the audit's A-7, ends −90 to +130 ms).
const TIGHT_REACH_MS: u32 = 130;

/// A word beside an edge: where its heard sound meets the gap (`edge`),
/// where the recogniser says it meets it (`said`) and where the recogniser
/// says its other end is (`far`); or the source's start or end (§9 rule 5).
#[derive(Clone, Copy)]
struct Beside {
    edge: u32,
    said: u32,
    far: u32,
    source_end: bool,
}

/// The middle of `[a, b]`, in either order.
fn halfway(a: u32, b: u32) -> u32 {
    a / 2 + b / 2 + (a % 2 + b % 2) / 2
}

/// The edge between `before` (a heard word that ends) and `after` (one that
/// starts), for a part that `starts` there or ends there (§9):
/// - a gap of at least `2 × CLEAR_MS`: the quietest window of `W`, at most
///   `PART_LEAD` before `after` and `CLEAR_MS` clear of it for a start, at
///   most `PART_TAIL` after `before` and `CLEAR_MS` clear of it for an end;
///   ties go to the window farther from the part's word;
/// - a tight gap (§9's one rule: under 60 ms, or touching): the quietest
///   window around the boundary, `TIGHT_REACH_MS` either side but never past
///   either word's middle, so both parts meeting there cut at the same point.
///   *As read (P248):* where the recogniser's words overlap (the reference
///   clip's "result." and "If", by 200 ms), the heard words touch at the
///   recogniser's boundary although the voice dips 40 ms away; the centred
///   look finds the dip. With nothing to choose, the boundary itself.
fn edge(profile: &SilenceProfile, before: Beside, after: Beside, starts: bool) -> u32 {
    let gap = (before.edge.min(after.edge), after.edge);
    let tight = |a: u32, b: u32| b.saturating_sub(a) < 2 * CLEAR_MS;
    if tight(before.edge, after.edge) || tight(before.said, after.said) {
        // A sentence at the source's very start or end clamps to it.
        if before.source_end {
            return before.edge;
        }
        if after.source_end {
            return after.edge;
        }
        let boundary = halfway(before.said, after.said);
        let lo = before.far.max(boundary.saturating_sub(TIGHT_REACH_MS));
        let hi = after.far.min(boundary.saturating_add(TIGHT_REACH_MS));
        // A window only when it is quieter than the boundary's own: touching
        // words over even sound keep their boundary.
        let level = |at: u32| profile.rms_db_10ms.get((at / WINDOW_MS) as usize).copied();
        return quietest(profile, lo, hi, starts)
            .filter(|c| level(*c) < level(boundary))
            .unwrap_or(boundary);
    }
    let wanted = if starts {
        (
            gap.0.max(after.edge.saturating_sub(PART_LEAD.get())),
            after.edge.saturating_sub(CLEAR_MS),
        )
    } else {
        (
            before.edge.saturating_add(CLEAR_MS),
            gap.1.min(before.edge.saturating_add(PART_TAIL.get())),
        )
    };
    quietest(profile, wanted.0, wanted.1, starts)
        .or_else(|| quietest(profile, gap.0, gap.1, starts))
        .unwrap_or_else(|| halfway(gap.0, gap.1))
}

/// The source span of the sentences `range` of `t` (the master transcript,
/// on source time), its edges placed by the sound of `profile` (the whole
/// source's): the start in the quiet before the first word, at most
/// `PART_LEAD` before it and never before the previous sentence's last word;
/// the end in the quiet after the last word, at most `PART_TAIL` after it
/// and never past the next sentence's first word; each at least `CLEAR_MS`
/// from its word where the gap allows. The source's first and last
/// sentences clamp to 0 and to the profile's length. `None` for a range
/// outside the transcript or holding no word.
pub fn part_span(
    range: SentenceRange,
    t: &Transcript,
    profile: &SilenceProfile,
) -> Option<SourceSpan> {
    span_with(range, t, profile, HEARD_CONTEXT_MS)
}

/// `part_span` for a short's last part (D-608 (c)): its end lies
/// `LAST_PART_TAIL` after the last heard word, but at least `CLEAR_MS`
/// before the next word's sound and never past the source's end, and never
/// earlier than `part_span`'s own end. The start is `part_span`'s.
pub fn last_part_span(
    range: SentenceRange,
    t: &Transcript,
    profile: &SilenceProfile,
) -> Option<SourceSpan> {
    span_of(range, t, profile, HEARD_CONTEXT_MS, true)
}

/// The end of a last part: `edge`'s end, moved later to `LAST_PART_TAIL`
/// after `before` where the quiet before `after` allows.
fn tail_end(profile: &SilenceProfile, before: Beside, after: Beside) -> u32 {
    let own = edge(profile, before, after, false);
    let room = if after.source_end {
        after.edge
    } else {
        after.edge.saturating_sub(CLEAR_MS)
    };
    own.max(before.edge.saturating_add(LAST_PART_TAIL.get()).min(room))
}

/// D-609: where a first part starts once its first word is left out (a
/// leading connective): in the quiet between that word and the next, at most
/// `PART_LEAD` before the next word and `CLEAR_MS` clear of both, by
/// `quietest` (ties to the earliest). Only where the edge is clean: the two
/// words' heard sounds lie at least `2 × CLEAR_MS` apart (D-571's tight
/// gap is not one), and the start lies after the first word's middle and at
/// or before the next word's middle by the recogniser's times, so the
/// short's transcript (`rebase_transcript` keeps a word by its middle)
/// starts at the next word. `None` otherwise, or when the range's first
/// sentence has one word.
pub fn start_after_first_word(
    range: SentenceRange,
    t: &Transcript,
    profile: &SilenceProfile,
) -> Option<SourceMs> {
    let sentence = t.sentences.get(range.start.get() as usize)?;
    let first = sentence.words.start.get();
    let second = first
        .checked_add(1)
        .filter(|i| *i < sentence.words.end.get())?;
    let duration = profile_ms(profile)?;
    let word = |i: u32| t.words.get(i as usize);
    let (one, two) = (word(first)?, word(second)?);
    let from_ms = one.start_ms.get().saturating_sub(HEARD_CONTEXT_MS);
    let to_ms = two.end_ms.get().saturating_add(HEARD_CONTEXT_MS);
    let a = t
        .words
        .iter()
        .position(|w| w.end_ms.get() >= from_ms)
        .and_then(|i| u32::try_from(i).ok())?
        .min(first);
    let b = t
        .words
        .iter()
        .rposition(|w| w.start_ms.get() <= to_ms)
        .and_then(|i| u32::try_from(i).ok())?
        .max(second);
    let slice = Transcript {
        words: t.words.get(a as usize..=b as usize)?.to_vec(),
        sentences: Vec::new(),
        numbers: Vec::new(),
        model_version: t.model_version.clone(),
    };
    let heard = heard_words(&slice, profile, DurMs::new(duration));
    let at = |i: u32| heard.words.get(i.checked_sub(a)? as usize);
    let (ends, starts) = (
        at(first)?.end_ms.get().min(duration),
        at(second)?.start_ms.get().min(duration),
    );
    if starts.saturating_sub(ends) < 2 * CLEAR_MS {
        return None;
    }
    let middle = |w: &offcut_types::Word| halfway(w.start_ms.get(), w.end_ms.get());
    let lo = ends
        .saturating_add(CLEAR_MS)
        .max(starts.saturating_sub(PART_LEAD.get()));
    let hi = starts.saturating_sub(CLEAR_MS);
    let at_ms = quietest(profile, lo, hi, true).unwrap_or(halfway(lo, hi));
    let at_ms = at_ms.max(middle(one).saturating_add(1));
    (at_ms <= hi && at_ms <= middle(two)).then(|| SourceMs::new(at_ms))
}

/// `part_span` with `heard_words` reading `context_ms` of the transcript either side.
fn span_with(
    range: SentenceRange,
    t: &Transcript,
    profile: &SilenceProfile,
    context_ms: u32,
) -> Option<SourceSpan> {
    span_of(range, t, profile, context_ms, false)
}

/// `span_with`, the end by `tail_end` when `last_part`.
fn span_of(
    range: SentenceRange,
    t: &Transcript,
    profile: &SilenceProfile,
    context_ms: u32,
    last_part: bool,
) -> Option<SourceSpan> {
    if range.start >= range.end {
        return None;
    }
    let first_sentence = t.sentences.get(range.start.get() as usize)?;
    let last_sentence = t.sentences.get(range.end.get().checked_sub(1)? as usize)?;
    let first = first_sentence.words.start.get();
    let last = last_sentence.words.end.get().checked_sub(1)?;
    if last < first {
        return None;
    }
    let duration = profile_ms(profile)?;
    let count = u32::try_from(t.words.len()).ok()?;
    let prev = first.checked_sub(1);
    let next = last.checked_add(1).filter(|i| *i < count);

    // The slice of the transcript heard: 3 s either side of the neighbours.
    let word = |i: u32| t.words.get(i as usize);
    let from_ms = word(prev.unwrap_or(first))?
        .start_ms
        .get()
        .saturating_sub(context_ms);
    let to_ms = word(next.unwrap_or(last))?
        .end_ms
        .get()
        .saturating_add(context_ms);
    let a = t
        .words
        .iter()
        .position(|w| w.end_ms.get() >= from_ms)
        .and_then(|i| u32::try_from(i).ok())?
        .min(prev.unwrap_or(first));
    let b = t
        .words
        .iter()
        .rposition(|w| w.start_ms.get() <= to_ms)
        .and_then(|i| u32::try_from(i).ok())?
        .max(next.unwrap_or(last));
    let slice = Transcript {
        words: t.words.get(a as usize..=b as usize)?.to_vec(),
        sentences: Vec::new(),
        numbers: Vec::new(),
        model_version: t.model_version.clone(),
    };
    let heard = heard_words(&slice, profile, DurMs::new(duration));
    let at = |i: u32| heard.words.get(i.checked_sub(a)? as usize);
    let ms = |t: TimeMs| t.get().min(duration);

    let beside = |i: u32, starts: bool| -> Option<Beside> {
        let (heard, said) = (at(i)?, word(i)?);
        let (s, e) = (ms(said.start_ms), ms(said.end_ms));
        Some(Beside {
            edge: ms(if starts { heard.start_ms } else { heard.end_ms }),
            said: if starts { s } else { e },
            far: if starts { e } else { s },
            source_end: false,
        })
    };
    // The source's ends stand in for the missing neighbours (§9 rule 5).
    let source_start = Beside {
        edge: 0,
        said: 0,
        far: 0,
        source_end: true,
    };
    let source_end = Beside {
        edge: duration,
        said: duration,
        far: duration,
        source_end: true,
    };
    let start = edge(
        profile,
        match prev {
            Some(i) => beside(i, false)?,
            None => source_start,
        },
        beside(first, true)?,
        true,
    );
    let (before, after) = (
        beside(last, false)?,
        match next {
            Some(i) => beside(i, true)?,
            None => source_end,
        },
    );
    let end = if last_part {
        tail_end(profile, before, after)
    } else {
        edge(profile, before, after, false)
    };
    (start < end).then(|| SourceSpan {
        start: SourceMs::new(start),
        end: SourceMs::new(end),
    })
}

#[cfg(test)]
mod tests {
    use offcut_text::{RawWord, normalize_transcript};
    use offcut_types::SentenceIdx;

    use super::*;

    /// 400 words of 300 ms in sentences of five; the gaps after them cycle
    /// through tight, short and long pauses. The voice (the profile) is where
    /// the words are; the recogniser's times (the transcript) are off by up
    /// to ±120 ms, word by word, so `heard_words` has edges to move.
    fn long_source() -> (Transcript, SilenceProfile) {
        let gaps = [40u32, 200, 60, 500, 20, 900, 150, 0];
        let mut at = 500u32;
        let mut voice = Vec::new();
        let mut raw = Vec::new();
        for i in 0..400u32 {
            let (start, end) = (at, at + 300);
            voice.push((start, end));
            let off = |k: u32| (k.wrapping_mul(2_654_435_761) >> 24) % 241;
            let said_start = (start + off(i)).saturating_sub(120);
            let said_end = (end + off(i + 7)).saturating_sub(120).max(said_start + 50);
            raw.push(RawWord {
                text: if i % 5 == 4 {
                    "end.".to_owned()
                } else {
                    "word".to_owned()
                },
                start_ms: said_start,
                end_ms: said_end,
                confidence: 1.0,
            });
            at = end + gaps.get(i as usize % gaps.len()).copied().unwrap_or(100);
        }
        let windows = (at + 1_000) / 10;
        let rms_db_10ms = (0..windows)
            .map(|k| {
                let ms = k * 10;
                let speaking = voice.iter().any(|(s, e)| ms >= *s && ms < *e);
                let wobble = (k.wrapping_mul(40_503) % 7) as f32;
                if speaking {
                    -20.0 - wobble
                } else {
                    -80.0 - wobble
                }
            })
            .collect();
        (
            normalize_transcript(raw, "test"),
            SilenceProfile { rms_db_10ms },
        )
    }

    #[test]
    fn three_seconds_of_transcript_give_the_whole_transcripts_edges() {
        let (t, profile) = long_source();
        let n = u32::try_from(t.sentences.len()).unwrap();
        assert!(n > 60, "{n} sentences");
        for len in [1, 2, 4] {
            for start in 0..n.saturating_sub(len) {
                let range = SentenceRange {
                    start: SentenceIdx::new(start),
                    end: SentenceIdx::new(start + len),
                };
                assert_eq!(
                    span_with(range, &t, &profile, HEARD_CONTEXT_MS),
                    span_with(range, &t, &profile, u32::MAX),
                    "{range:?}"
                );
            }
        }
    }
}
