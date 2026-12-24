//! [ONLY constructor of `ShortSpec`] (V6.4) The Director's validation: which
//! drafted shorts of a long source become `ShortSpec`s, and why the others are
//! dropped (TS §45.5, v6.4implementation §8.3, D-575, D-578, D-597). Rules
//! S-1 to S-10 and S-6b, in D-578's order. Deterministic: the same plan,
//! transcript, profile and config give the same shorts and the same drops in
//! the same order.

use std::collections::{BTreeMap, BTreeSet};

use offcut_detect::config::FILLERS;
use offcut_text::tokenize;
use offcut_types::{
    Assembly, DropShortReason, DroppedShort, DurMs, Label, MAX_DIRECTOR_PARTS, MAX_SHORT_DURATION,
    MAX_SHORTS_PER_SOURCE, MIN_SHORT_DURATION, MIN_SHORTS_PER_SOURCE, MIN_WORDS_PER_SHORT, Part,
    PlanSource, SHORT_SHARE_MAX_PERMILLE, SHORT_WORDS_JACCARD_MAX_PERMILLE, SHORTS_FORMAT,
    SentenceIdx, SentenceRange, ShortDraft, ShortId, ShortSpec, ShortsPlan, SilenceProfile,
    SourceMs, SourceSpan, Transcript, Word,
};
use thiserror::Error;

use crate::part_edges::{last_part_span, part_span, start_after_first_word};
use crate::resolve::label_digits_ok;

/// S-7: a short's title holds at most this many characters (§8.2, §8.3).
pub const SHORT_TITLE_MAX_CHARS: usize = 60;

/// D-608 (a): a short whose last sentence leaves its thought open is
/// lengthened by whole sentences up to this long in all, no further.
pub const FINISH_MAX: DurMs = DurMs::new(75_000);

/// D-608 (a): a sentence ending on one of these words leaves its thought open.
const OPEN_ENDINGS: [&str; 5] = ["and", "but", "so", "because", "or"];

/// D-609: a short whose first sentence opens on one of these words starts
/// after it, where the sound gives a clean edge (`start_after_first_word`).
pub const LEADING_CONNECTIVES: [&str; 5] = ["and", "but", "so", "because", "also"];

/// The Director's limits for one source. `ShortsConfig::new` gives the
/// product's (`offcut-types`' shorts limits); tests narrow them.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct ShortsConfig {
    /// S-10: fewer kept shorts than this are topped up from the rules.
    pub min_shorts: u32,
    /// S-9: at most this many shorts, in the plan's order.
    pub max_shorts: u32,
    /// S-4: a short's part spans last at least this long in all.
    pub min_duration: DurMs,
    /// S-4: and at most this long.
    pub max_duration: DurMs,
    /// S-4: at most this many parts.
    pub max_parts: u32,
    /// S-8: at least this many words.
    pub min_words: u32,
    /// S-6: two shorts share at most this much (per mille) of the shorter one's time.
    pub share_max_permille: u32,
    /// S-6b: a later short at least this similar (Jaccard of words, per mille)
    /// to a kept one is a `Duplicate`.
    pub words_jaccard_max_permille: u32,
    /// The source's real duration: part spans end here at the latest.
    pub source_duration: DurMs,
}

impl ShortsConfig {
    /// The product's limits for a source of `source_duration`.
    pub fn new(source_duration: DurMs) -> ShortsConfig {
        ShortsConfig {
            min_shorts: MIN_SHORTS_PER_SOURCE,
            max_shorts: MAX_SHORTS_PER_SOURCE,
            min_duration: MIN_SHORT_DURATION,
            max_duration: MAX_SHORT_DURATION,
            max_parts: MAX_DIRECTOR_PARTS,
            min_words: MIN_WORDS_PER_SHORT,
            share_max_permille: SHORT_SHARE_MAX_PERMILLE,
            words_jaccard_max_permille: SHORT_WORDS_JACCARD_MAX_PERMILLE,
            source_duration,
        }
    }
}

/// Why a whole plan is refused (S-1). The caller then uses the rules producer.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Error)]
pub enum ShortsRejected {
    #[error("shorts plan format {found} is not {SHORTS_FORMAT}")]
    Format { found: u16 },
}

/// A drafted short that passed S-2 to S-8, its assembly, S-6 and S-6b.
pub(crate) struct Candidate {
    /// Its index in the plan as drafted; `None` for a top-up short.
    index: Option<u32>,
    draft: ShortDraft,
    ranges: Vec<SentenceRange>,
    assembly: Assembly,
    spans: Vec<SourceSpan>,
    words: BTreeSet<String>,
    total: u32,
    /// D-609: the first part starts after its leading connective.
    trimmed: bool,
}

/// The shorts of `plan` that pass S-1 to S-10 and S-6b (TS §45.5, D-578's
/// order), as `ShortSpec`s with ids `0..`, and the drafted shorts dropped,
/// each with its index in `plan.shorts` and its reason, by index. `t` is the
/// master transcript (source time) and `profile` the whole source's; part
/// spans are `part_span`'s (D-571), ended at `cfg.source_duration` at the
/// latest.
///
/// S-10: when fewer than `cfg.min_shorts` survive, `top_up` is called once
/// (`shorts_from_rules`, P250) and its shorts, in its order, are tried with
/// the same rules against the kept ones until `cfg.min_shorts` are kept; each
/// one kept is `source = Rules`. A top-up short that fails is not a drop of
/// this plan and is not listed.
pub fn validate_shorts(
    plan: ShortsPlan,
    t: &Transcript,
    profile: &SilenceProfile,
    cfg: &ShortsConfig,
    top_up: impl FnOnce() -> ShortsPlan,
) -> Result<(Vec<ShortSpec>, Vec<DroppedShort>), ShortsRejected> {
    // S-1: the whole plan.
    if plan.format != SHORTS_FORMAT {
        return Err(ShortsRejected::Format { found: plan.format });
    }
    let mut kept: Vec<(Candidate, PlanSource)> = Vec::new();
    let mut dropped = Vec::new();
    for (index, draft) in (0u32..).zip(plan.shorts) {
        match admit(Some(index), draft, t, profile, cfg, &kept) {
            Ok(candidate) => kept.push((candidate, plan.source.clone())),
            Err(reason) => dropped.push(DroppedShort { index, reason }),
        }
    }
    // S-9: at most `max_shorts`, in the plan's order.
    let max = cfg.max_shorts as usize;
    if kept.len() > max {
        for (candidate, _) in kept.split_off(max) {
            if let Some(index) = candidate.index {
                dropped.push(DroppedShort {
                    index,
                    reason: DropShortReason::OverLimit,
                });
            }
        }
        dropped.sort_by_key(|d| d.index);
    }
    // S-10: the rules top the list up, marked as theirs.
    let wanted = cfg.min_shorts.min(cfg.max_shorts) as usize;
    if kept.len() < wanted {
        for draft in top_up().shorts {
            if kept.len() >= wanted {
                break;
            }
            if let Ok(candidate) = admit(None, draft, t, profile, cfg, &kept) {
                kept.push((candidate, PlanSource::Rules));
            }
        }
    }
    finish_thoughts(&mut kept, t, profile, cfg);
    let specs = (0u32..)
        .zip(kept)
        .map(|(id, (candidate, source))| spec_of(id, candidate, source, t))
        .collect();
    Ok((specs, dropped))
}

/// S-2 to S-8, the assembly, S-6 and S-6b for one drafted short, in D-578's
/// order, against the shorts already kept.
fn admit(
    index: Option<u32>,
    draft: ShortDraft,
    t: &Transcript,
    profile: &SilenceProfile,
    cfg: &ShortsConfig,
    kept: &[(Candidate, PlanSource)],
) -> Result<Candidate, DropShortReason> {
    let candidate = build(index, draft, t, profile, cfg)?;
    // S-6 (time), then S-6b (words), against the kept shorts.
    for (other, _) in kept {
        if shared_too_much(&candidate, other, cfg.share_max_permille) {
            return Err(DropShortReason::SharedTooMuch);
        }
    }
    let duplicate = kept.iter().any(|(other, _)| {
        jaccard_permille_at_least(
            &candidate.words,
            &other.words,
            cfg.words_jaccard_max_permille,
        )
    });
    if duplicate {
        return Err(DropShortReason::Duplicate);
    }
    Ok(candidate)
}

/// D-608 (a): each kept short whose last sentence leaves its thought open is
/// lengthened (`finished`), in the list's order, against all the others as
/// they then stand, so a lengthening never costs another short its place.
fn finish_thoughts(
    kept: &mut [(Candidate, PlanSource)],
    t: &Transcript,
    profile: &SilenceProfile,
    cfg: &ShortsConfig,
) {
    for i in 0..kept.len() {
        let longer = kept
            .get(i)
            .and_then(|(base, _)| finished(base, i, t, profile, cfg, kept));
        if let (Some(longer), Some((slot, _))) = (longer, kept.get_mut(i)) {
            *slot = longer;
        }
    }
}

/// D-608 (a): when `base`'s last part (in play order) ends on a sentence that
/// leaves its thought open, `base` with that part lengthened by the fewest
/// whole following sentences whose last finishes one; `None` when it
/// finishes already, when it ends on a question the next sentence does not
/// answer (`answers`: a speaker's own rhetorical question is its payoff,
/// QT4's blind pair), or when no such lengthening stays within `FINISH_MAX`
/// and the short's own limits (S-2 to S-8, the assembly) and adds no time
/// shared with another kept short (`kept` but its `own` place: S-6).
fn finished(
    base: &Candidate,
    own: usize,
    t: &Transcript,
    profile: &SilenceProfile,
    cfg: &ShortsConfig,
    kept: &[(Candidate, PlanSource)],
) -> Option<Candidate> {
    let last = base.draft.parts.len().checked_sub(1)?;
    let end = base.draft.parts.get(last)?.sentences.end.get();
    if finishes_thought(t, end.checked_sub(1)?) {
        return None;
    }
    if asks(t, end.checked_sub(1)?) && !answers(t, end) {
        return None;
    }
    let cap = FINISH_MAX.get().min(cfg.max_duration.get());
    let others = || {
        kept.iter()
            .enumerate()
            .filter(move |(i, _)| *i != own)
            .map(|(_, (o, _))| o)
    };
    let shared: Vec<u64> = others().map(|o| shared_ms(base, o)).collect();
    let count = u32::try_from(t.sentences.len()).ok()?;
    for next in end.checked_add(1)?..=count {
        let mut draft = base.draft.clone();
        draft.parts.get_mut(last)?.sentences.end = SentenceIdx::new(next);
        let longer = build(base.index, draft, t, profile, cfg).ok()?;
        if longer.total > cap {
            return None;
        }
        if finishes_thought(t, next.checked_sub(1)?) {
            let adds_shared = others()
                .zip(&shared)
                .any(|(o, before)| shared_ms(&longer, o) > *before);
            return (!adds_shared).then_some(longer);
        }
    }
    None
}

/// D-608 (a): sentence `i` of `t` finishes a thought: its last word ends in
/// `.` or `!` (not `?`) and is not one of `OPEN_ENDINGS`.
fn finishes_thought(t: &Transcript, i: u32) -> bool {
    let Some(text) = t
        .sentences
        .get(i as usize)
        .and_then(|s| s.words.end.get().checked_sub(1))
        .and_then(|w| t.words.get(w as usize))
        .map(|w| w.text.trim_end())
    else {
        return false;
    };
    let statement = text.ends_with('.') || text.ends_with('!');
    statement && !OPEN_ENDINGS.contains(&bare(text).as_str())
}

/// D-608 (a), QT4's second iteration: a sentence opening on one of these
/// words (or on "That's right", "That's correct", "That's true") answers
/// the question before it.
const REPLIES: [&str; 13] = [
    "yes",
    "yeah",
    "yep",
    "no",
    "nope",
    "right",
    "exactly",
    "sure",
    "absolutely",
    "definitely",
    "correct",
    "okay",
    "ok",
];

/// The words of sentence `i` of `t`.
fn sentence_words(t: &Transcript, i: u32) -> Option<&[Word]> {
    let s = t.sentences.get(i as usize)?;
    t.words
        .get(s.words.start.get() as usize..s.words.end.get() as usize)
}

/// Sentence `i` of `t` ends on a question mark.
fn asks(t: &Transcript, i: u32) -> bool {
    sentence_words(t, i)
        .and_then(<[Word]>::last)
        .is_some_and(|w| w.text.trim_end().ends_with('?'))
}

/// Sentence `i` of `t` opens as an answer (`REPLIES`).
fn answers(t: &Transcript, i: u32) -> bool {
    let Some(words) = sentence_words(t, i) else {
        return false;
    };
    let mut bare_words = words.iter().map(|w| bare(&w.text));
    let first = bare_words.next().unwrap_or_default();
    let second = bare_words.next().unwrap_or_default();
    REPLIES.contains(&first.as_str())
        || (first == "thats" && ["right", "correct", "true"].contains(&second.as_str()))
}

/// S-2 to S-8 and the assembly for one drafted short, its part spans by
/// D-571 (the last part's end by D-608 (c)).
fn build(
    index: Option<u32>,
    draft: ShortDraft,
    t: &Transcript,
    profile: &SilenceProfile,
    cfg: &ShortsConfig,
) -> Result<Candidate, DropShortReason> {
    // S-2: every range non-empty and inside the transcript. S-3 is the
    // type: a `SentenceRange` names whole sentences.
    if draft.parts.is_empty() {
        return Err(DropShortReason::Empty);
    }
    let count = t.sentences.len();
    let ranges: Vec<SentenceRange> = draft.parts.iter().map(|p| p.sentences).collect();
    for r in &ranges {
        if r.start >= r.end {
            return Err(DropShortReason::Empty);
        }
        if r.end.get() as usize > count {
            return Err(DropShortReason::OutsideTranscript);
        }
    }
    // S-5 on the ranges: no sentence in two parts. Touching is not overlapping.
    for (a, first) in ranges.iter().enumerate() {
        for second in ranges.iter().skip(a + 1) {
            if first.start < second.end && second.start < first.end {
                return Err(DropShortReason::Overlap);
            }
        }
    }
    // D-571's spans, ended at the source's real end; D-609's trim.
    let mut spans = spans_of(&ranges, t, profile, cfg.source_duration)?;
    let trimmed = trim_connective(&ranges, &mut spans, t, profile);
    // S-5 on the spans (a part touching the next sentence's part meets it).
    for (a, first) in spans.iter().enumerate() {
        for second in spans.iter().skip(a + 1) {
            if first.overlaps(second) {
                return Err(DropShortReason::Overlap);
            }
        }
    }
    // S-4: parts, then the total of the part spans.
    if ranges.len() > cfg.max_parts as usize {
        return Err(DropShortReason::TooManyParts);
    }
    let total = spans
        .iter()
        .fold(0u32, |sum, s| sum.saturating_add(s.len().get()));
    if total < cfg.min_duration.get() {
        return Err(DropShortReason::TooShort);
    }
    if total > cfg.max_duration.get() {
        return Err(DropShortReason::TooLong);
    }
    // S-8: words.
    let said = words_of(&ranges, t);
    if (said.len() as u64) < u64::from(cfg.min_words) {
        return Err(DropShortReason::TooFewWords);
    }
    // The assembly, over the spans with the draft's roles.
    let parts = spans
        .iter()
        .zip(&draft.parts)
        .map(|(src, p)| Part {
            src: *src,
            role: p.role,
        })
        .collect();
    let assembly =
        Assembly::from_parts(parts, cfg.source_duration).map_err(|_| DropShortReason::Assembly)?;
    let words = normalised(&said);
    Ok(Candidate {
        index,
        draft,
        ranges,
        assembly,
        spans,
        words,
        total,
        trimmed,
    })
}

/// D-609: when the first part's first sentence opens on one of
/// `LEADING_CONNECTIVES`, its span starts after that word where
/// `start_after_first_word` finds a clean edge inside the span. True when
/// it does.
fn trim_connective(
    ranges: &[SentenceRange],
    spans: &mut [SourceSpan],
    t: &Transcript,
    profile: &SilenceProfile,
) -> bool {
    let (Some(range), Some(span)) = (ranges.first(), spans.first_mut()) else {
        return false;
    };
    let opener = t
        .sentences
        .get(range.start.get() as usize)
        .and_then(|s| t.words.get(s.words.start.get() as usize))
        .map(|w| bare(&w.text));
    if !opener.is_some_and(|w| LEADING_CONNECTIVES.contains(&w.as_str())) {
        return false;
    }
    match start_after_first_word(*range, t, profile) {
        Some(start) if start > span.start && start < span.end => {
            span.start = start;
            true
        }
        _ => false,
    }
}

/// A word in lower case, letters and digits only.
fn bare(text: &str) -> String {
    text.chars()
        .filter(|c| c.is_alphanumeric())
        .flat_map(char::to_lowercase)
        .collect()
}

/// Each range's `part_span` (the last range's `last_part_span`, D-608 (c)),
/// its end at `source_duration` at the latest
/// (P248: a last sentence's span may end a few ms past the real end). A
/// part whose range starts where an earlier-listed or later-listed part's
/// range ends starts where that span ends, so two touching parts meet.
fn spans_of(
    ranges: &[SentenceRange],
    t: &Transcript,
    profile: &SilenceProfile,
    source_duration: DurMs,
) -> Result<Vec<SourceSpan>, DropShortReason> {
    let mut spans = Vec::with_capacity(ranges.len());
    for (i, r) in ranges.iter().enumerate() {
        let span = if i + 1 == ranges.len() {
            last_part_span(*r, t, profile)
        } else {
            part_span(*r, t, profile)
        };
        let mut span = span.ok_or(DropShortReason::OutsideTranscript)?;
        span.end = SourceMs::new(span.end.get().min(source_duration.get()));
        spans.push(span);
    }
    for (a, ra) in ranges.iter().enumerate() {
        for (b, rb) in ranges.iter().enumerate() {
            if ra.end != rb.start {
                continue;
            }
            let (Some(end), Some(start)) =
                (spans.get(a).map(|s| s.end), spans.get(b).map(|s| s.start))
            else {
                continue;
            };
            if end > start
                && let Some(later) = spans.get_mut(b)
            {
                later.start = end;
            }
        }
    }
    if spans.iter().any(SourceSpan::is_empty) {
        return Err(DropShortReason::Empty);
    }
    Ok(spans)
}

/// The words of `ranges`, in play order.
pub(crate) fn words_of<'t>(ranges: &[SentenceRange], t: &'t Transcript) -> Vec<&'t Word> {
    let mut out = Vec::new();
    for r in ranges {
        let (Some(first), Some(last)) = (
            t.sentences.get(r.start.get() as usize),
            r.end
                .get()
                .checked_sub(1)
                .and_then(|i| t.sentences.get(i as usize)),
        ) else {
            continue;
        };
        let (a, b) = (
            first.words.start.get() as usize,
            last.words.end.get() as usize,
        );
        if let Some(words) = t.words.get(a..b) {
            out.extend(words);
        }
    }
    out
}

/// S-6b's words: lower case, letters and digits only, fillers left out (D-597).
pub(crate) fn normalised(words: &[&Word]) -> BTreeSet<String> {
    words.iter().filter_map(|w| normal_word(&w.text)).collect()
}

/// One word as S-6b compares it; `None` for a filler or a word of no letter
/// or digit.
pub(crate) fn normal_word(text: &str) -> Option<String> {
    let word: String = text
        .chars()
        .filter(|c| c.is_alphanumeric())
        .flat_map(char::to_lowercase)
        .collect();
    (!word.is_empty() && !FILLERS.contains(&word.as_str())).then_some(word)
}

/// True when the Jaccard similarity of `a` and `b` is at least `permille`
/// thousandths. Two empty sets are not similar.
pub(crate) fn jaccard_permille_at_least(
    a: &BTreeSet<String>,
    b: &BTreeSet<String>,
    permille: u32,
) -> bool {
    let both = a.intersection(b).count() as u64;
    let either = a.union(b).count() as u64;
    either > 0 && both * 1000 >= u64::from(permille) * either
}

/// S-6: the source time two shorts' spans share is over `permille`
/// thousandths of the shorter one's total.
fn shared_too_much(a: &Candidate, b: &Candidate, permille: u32) -> bool {
    let shorter = u64::from(a.total.min(b.total));
    shared_ms(a, b) * 1000 > u64::from(permille) * shorter
}

/// The source time, in ms, that two shorts' spans share.
fn shared_ms(a: &Candidate, b: &Candidate) -> u64 {
    a.spans
        .iter()
        .flat_map(|x| b.spans.iter().map(move |y| (x, y)))
        .map(|(x, y)| {
            let start = x.start.get().max(y.start.get());
            let end = x.end.get().min(y.end.get());
            u64::from(end.saturating_sub(start))
        })
        .sum()
}

/// S-7 (never drops): the title, or the short's first words when the title
/// is empty, too long, or holds a digit run not spoken in the short.
fn title_of(title: Label, said: &[&Word]) -> Label {
    let owned: Vec<Word> = said.iter().map(|w| (*w).clone()).collect();
    let tokens = tokenize(&owned, &BTreeMap::new());
    let text = title.as_str();
    let fits = !text.trim().is_empty() && text.chars().count() <= SHORT_TITLE_MAX_CHARS;
    if fits && label_digits_ok(text, &tokens) {
        return title;
    }
    Label::new(first_words(said))
}

/// The short's first words, at most `SHORT_TITLE_MAX_CHARS`, cut at a word
/// (a first word longer than that is cut at the limit).
pub(crate) fn first_words(said: &[&Word]) -> String {
    let mut out = String::new();
    for word in said.iter().flat_map(|w| w.text.split_whitespace()) {
        let len = out.chars().count() + usize::from(!out.is_empty()) + word.chars().count();
        if len > SHORT_TITLE_MAX_CHARS {
            if out.is_empty() {
                out = word.chars().take(SHORT_TITLE_MAX_CHARS).collect();
            }
            break;
        }
        if !out.is_empty() {
            out.push(' ');
        }
        out.push_str(word);
    }
    out
}

/// The `ShortSpec` of a kept candidate (the one call of `from_validated`).
fn spec_of(id: u32, c: Candidate, source: PlanSource, t: &Transcript) -> ShortSpec {
    let said = words_of(&c.ranges, t);
    // D-609: a trimmed connective is not in the short, so not in its title.
    let heard = said.get(usize::from(c.trimmed)..).unwrap_or(&said);
    let title = title_of(c.draft.title, heard);
    ShortSpec::from_validated(
        ShortId::new(id),
        title,
        c.draft.style,
        c.draft.why,
        c.assembly,
        c.ranges,
        source,
    )
}

/// (V6.9, D-931, INV-25) The `ShortSpec` of a hand-picked short: the one
/// place beside `spec_of` that makes a spec. `assembly` is the checked span
/// as one `body` part; the style is the list's default, the reason empty (the
/// page writes "Picked by you"), the source `Rules`. The title is the typed
/// one, or the first words where S-7 would replace it (`title_of`).
pub(crate) fn spec_from_pick(
    id: ShortId,
    title: Option<&str>,
    said: &[&Word],
    assembly: Assembly,
    range: SentenceRange,
) -> ShortSpec {
    let title = title_of(Label::new(title.unwrap_or_default().to_owned()), said);
    ShortSpec::from_validated(
        id,
        title,
        offcut_types::ShortStyle::Story,
        Label::new(String::new()),
        assembly,
        vec![range],
        PlanSource::Rules,
    )
}
