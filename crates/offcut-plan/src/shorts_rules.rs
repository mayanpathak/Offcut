//! (V6.4) The rules producer for shorts (TS §45.6, v6.4implementation §8.4,
//! D-576): the offline list, used when `/shorts` fails, is over the cap, is
//! refused, or the AI switch is off, and as `validate_shorts`' S-10 top-up.
//! Deterministic: runs of consecutive whole sentences, ranked by what the
//! detector found in them and by their energy, distinct in time and in words.
//!
//! A part span costs a pass over the whole source's profile (`heard_words`,
//! V6.3), so the runs are listed and ranked by the recogniser's times, and
//! `part_span` is asked only for the runs that pass S-6b and a safe bound of
//! S-6 (TE-36, P250): the outcome is the exact spans' outcome.

use std::collections::BTreeMap;

use offcut_types::{
    DetectedEvent, DurMs, EventKind, Label, PART_LEAD, PART_TAIL, PartDraft, PartRole, PlanSource,
    SHORTS_FORMAT, SentenceIdx, SentenceRange, ShortDraft, ShortStyle, ShortsPlan, SilenceProfile,
    Transcript,
};

use crate::part_edges::part_span;
use crate::shorts::{ShortsConfig, first_words, normal_word, words_of};

/// A rules short's run lasts at least this long, by its part span (D-576).
pub const RULES_RUN_MIN: DurMs = DurMs::new(25_000);
/// And at most this long.
pub const RULES_RUN_MAX: DurMs = DurMs::new(75_000);
/// At most this many rules shorts (D-576).
pub const RULES_MAX_SHORTS: usize = 5;
/// Every rules short's `why` (D-576); the card says "Picked without AI".
pub const RULES_WHY: &str = "Picked without AI";

/// How far a part span's edge may lie from its estimate (the recogniser's
/// word time less `PART_LEAD`, plus `PART_TAIL`; 0 and the source's end for
/// the first and last sentences). `part_span` keeps an edge within the
/// gap next to its word, by the heard edges, which A-7 puts within 130 ms of
/// the recogniser's; 1 s is a wide margin.
const ESTIMATE_SLACK_MS: u32 = 1_000;

const LIST: u8 = 1;
const NUMBER: u8 = 2;
const FROM_TO: u8 = 4;

/// A candidate run: sentences `start..end`, its estimated span, its score.
#[derive(Clone, Copy)]
struct Run {
    start: u32,
    end: u32,
    from_ms: u32,
    to_ms: u32,
    kinds: u8,
    score: f64,
}

/// A chosen run: its exact span and its words (membership by word id).
struct Chosen {
    run: Run,
    from_ms: u32,
    to_ms: u32,
    member: Vec<bool>,
    count: u64,
}

/// The offline shorts of `t` (the master transcript, on source time):
/// single runs of consecutive whole sentences (no joins, no reorder) whose
/// part span (D-571) lasts `RULES_RUN_MIN` to `RULES_RUN_MAX`, scored +1 for
/// each of `ListReveal`, `NumberReveal` and `FromTo` that `events` hold
/// wholly inside the run, plus the run's mean `energy` (one `energy_z` per
/// sentence; a missing value is 0). Greedy by score, then earlier start, then
/// earlier end; a run sharing more than `cfg.share_max_permille` of the
/// shorter one's time with a chosen run (S-6), or at least
/// `cfg.words_jaccard_max_permille` of its words (S-6b, D-597), is skipped;
/// a run of fewer than `cfg.min_words` words is never a candidate. At most
/// `RULES_MAX_SHORTS`. Titles are the run's first words (spoken, so V-4
/// holds); `why` is `RULES_WHY`; `source = Rules`.
///
/// When no run lasts 25-75 s (a talk too short, or sentences too long), the
/// runs `validate_shorts` accepts (`cfg.min_duration` to `cfg.max_duration`)
/// are taken instead, so the list is never empty while a run of speech can
/// make a short.
pub fn shorts_from_rules(
    t: &Transcript,
    events: &[DetectedEvent],
    energy: &[f32],
    profile: &SilenceProfile,
    cfg: &ShortsConfig,
) -> ShortsPlan {
    let mut pick = Picker::new(t, profile, cfg);
    let mut chosen = pick.choose(t, events, energy, RULES_RUN_MIN, RULES_RUN_MAX);
    if chosen.is_empty() {
        chosen = pick.choose(t, events, energy, cfg.min_duration, cfg.max_duration);
    }
    ShortsPlan {
        format: SHORTS_FORMAT,
        source: PlanSource::Rules,
        shorts: chosen.iter().map(|c| draft_of(&c.run, t)).collect(),
    }
}

/// `shorts_from_rules` as `validate_shorts`' S-10 top-up: called only when
/// the plan leaves fewer than `cfg.min_shorts`.
pub fn rules_top_up<'a>(
    t: &'a Transcript,
    events: &'a [DetectedEvent],
    energy: &'a [f32],
    profile: &'a SilenceProfile,
    cfg: &'a ShortsConfig,
) -> impl FnOnce() -> ShortsPlan + 'a {
    move || shorts_from_rules(t, events, energy, profile, cfg)
}

fn range(start: u32, end: u32) -> SentenceRange {
    SentenceRange {
        start: SentenceIdx::new(start),
        end: SentenceIdx::new(end),
    }
}

/// What choosing needs, built once per call: the sentences' word ids and
/// estimated edges, and the exact edges as they are asked for.
struct Picker<'a> {
    t: &'a Transcript,
    profile: &'a SilenceProfile,
    cfg: &'a ShortsConfig,
    vocab: usize,
    ids: Vec<Vec<u32>>,
    estimate: Vec<(u32, u32)>,
    exact: Vec<Option<Option<(u32, u32)>>>,
    stamp: Vec<u32>,
    generation: u32,
}

impl<'a> Picker<'a> {
    fn new(t: &'a Transcript, profile: &'a SilenceProfile, cfg: &'a ShortsConfig) -> Self {
        let mut vocab: BTreeMap<String, u32> = BTreeMap::new();
        let mut ids = Vec::with_capacity(t.sentences.len());
        for (s, _) in (0u32..).zip(&t.sentences) {
            let mut list = Vec::new();
            for w in words_of(&[range(s, s + 1)], t) {
                if let Some(word) = normal_word(&w.text) {
                    let next = u32::try_from(vocab.len()).unwrap_or(u32::MAX);
                    list.push(*vocab.entry(word).or_insert(next));
                }
            }
            ids.push(list);
        }
        let end = cfg.source_duration.get();
        let last = t.sentences.len().saturating_sub(1);
        let estimate = t
            .sentences
            .iter()
            .enumerate()
            .map(|(i, s)| {
                let from = if i == 0 {
                    0
                } else {
                    s.start_ms.get().saturating_sub(PART_LEAD.get())
                };
                let to = if i == last {
                    end
                } else {
                    s.end_ms.get().saturating_add(PART_TAIL.get()).min(end)
                };
                (from, to)
            })
            .collect();
        let vocab = vocab.len();
        Picker {
            t,
            profile,
            cfg,
            vocab,
            ids,
            estimate,
            exact: vec![None; t.sentences.len()],
            stamp: vec![0; vocab],
            generation: 0,
        }
    }

    /// Sentence `s`'s own part span, asked once.
    fn exact(&mut self, s: u32) -> Option<(u32, u32)> {
        let slot = self.exact.get_mut(s as usize)?;
        if let Some(known) = *slot {
            return known;
        }
        let end = self.cfg.source_duration.get();
        let got = part_span(range(s, s + 1), self.t, self.profile)
            .map(|span| (span.start.get(), span.end.get().min(end)));
        *slot = Some(got);
        got
    }

    /// The distinct word ids of sentences `start..end`.
    fn words(&mut self, start: u32, end: u32) -> Vec<u32> {
        self.generation = self.generation.wrapping_add(1);
        if self.generation == 0 {
            self.stamp.iter_mut().for_each(|v| *v = 0);
            self.generation = 1;
        }
        let mut out = Vec::new();
        for list in self
            .ids
            .get(start as usize..end as usize)
            .into_iter()
            .flatten()
        {
            for id in list {
                if let Some(seen) = self.stamp.get_mut(*id as usize)
                    && *seen != self.generation
                {
                    *seen = self.generation;
                    out.push(*id);
                }
            }
        }
        out
    }

    /// The greedy choice among the runs lasting `min..=max`.
    fn choose(
        &mut self,
        t: &Transcript,
        events: &[DetectedEvent],
        energy: &[f32],
        min: DurMs,
        max: DurMs,
    ) -> Vec<Chosen> {
        let mut runs = self.runs(t, events, energy, min, max);
        runs.sort_by(|a, b| {
            b.score
                .total_cmp(&a.score)
                .then(a.start.cmp(&b.start))
                .then(a.end.cmp(&b.end))
        });
        let permille = u64::from(self.cfg.share_max_permille);
        let jaccard = u64::from(self.cfg.words_jaccard_max_permille);
        let mut chosen: Vec<Chosen> = Vec::new();
        for run in runs {
            if chosen.len() >= RULES_MAX_SHORTS {
                break;
            }
            // S-6, surely over on the estimate whatever the exact edges.
            let slack = 2 * u64::from(ESTIMATE_SLACK_MS);
            if chosen.iter().any(|c| {
                let shared = u64::from(overlap((run.from_ms, run.to_ms), (c.from_ms, c.to_ms)));
                let shorter =
                    u64::from(span_len(run.from_ms, run.to_ms).min(span_len(c.from_ms, c.to_ms)));
                shared.saturating_sub(slack) * 1000 > permille * (shorter + slack)
            }) {
                continue;
            }
            // S-6b.
            let words = self.words(run.start, run.end);
            let size = words.len() as u64;
            if chosen.iter().any(|c| {
                let both = words
                    .iter()
                    .filter(|id| c.member.get(**id as usize).copied().unwrap_or(false))
                    .count() as u64;
                let either = size + c.count - both;
                either > 0 && both * 1000 >= jaccard * either
            }) {
                continue;
            }
            // The exact span: its duration, then S-6.
            let (Some((from_ms, _)), Some((_, to_ms))) = (
                self.exact(run.start),
                run.end.checked_sub(1).and_then(|e| self.exact(e)),
            ) else {
                continue;
            };
            let dur = span_len(from_ms, to_ms);
            if dur < min.get() || dur > max.get() {
                continue;
            }
            if chosen.iter().any(|c| {
                let shared = u64::from(overlap((from_ms, to_ms), (c.from_ms, c.to_ms)));
                let shorter = u64::from(dur.min(span_len(c.from_ms, c.to_ms)));
                shared * 1000 > permille * shorter
            }) {
                continue;
            }
            let mut member = vec![false; self.vocab];
            for id in &words {
                if let Some(m) = member.get_mut(*id as usize) {
                    *m = true;
                }
            }
            chosen.push(Chosen {
                run,
                from_ms,
                to_ms,
                member,
                count: size,
            });
        }
        chosen
    }

    /// Every run whose estimated span lasts `min + PART_LEAD + PART_TAIL` to
    /// `max`, with at least `min_words` words, scored. The estimate's edges
    /// are the farthest `part_span` places from the recogniser's words, so an
    /// exact span is at most `PART_LEAD + PART_TAIL` shorter and almost never
    /// longer: a run is listed by its estimate and kept by its exact span
    /// (`choose`). Listing from `min + 320 ms` leaves out the runs whose
    /// exact span would fall under `min` (TE-36: each costs a whole-profile
    /// `heard_words`).
    fn runs(
        &self,
        t: &Transcript,
        events: &[DetectedEvent],
        energy: &[f32],
        min: DurMs,
        max: DurMs,
    ) -> Vec<Run> {
        let n = t.sentences.len();
        let lo = min
            .get()
            .saturating_add(PART_LEAD.get())
            .saturating_add(PART_TAIL.get());
        let hi = max.get();
        // The scored events by their last sentence: (first sentence, kind bit).
        let mut ending: Vec<Vec<(u32, u8)>> = vec![Vec::new(); n];
        for e in events {
            let bit = kind_bit(e.kind);
            let Some(last_word) = e.anchors.end.get().checked_sub(1) else {
                continue;
            };
            let (first, last) = (
                sentence_of(t, e.anchors.start.get()),
                sentence_of(t, last_word),
            );
            if bit != 0
                && let Some(list) = ending.get_mut(last as usize)
            {
                list.push((first, bit));
            }
        }
        let mut prefix = Vec::with_capacity(n + 1);
        prefix.push(0.0f64);
        let mut words_before = Vec::with_capacity(n + 1);
        words_before.push(0u32);
        for (i, sentence) in t.sentences.iter().enumerate() {
            let z = f64::from(energy.get(i).copied().unwrap_or(0.0));
            let z = if z.is_finite() { z } else { 0.0 };
            prefix.push(prefix.last().copied().unwrap_or(0.0) + z);
            let count = sentence
                .words
                .end
                .get()
                .saturating_sub(sentence.words.start.get());
            words_before.push(words_before.last().copied().unwrap_or(0) + count);
        }
        let mut runs = Vec::new();
        for s in 0..n {
            let Some((from_ms, _)) = self.estimate.get(s).copied() else {
                continue;
            };
            let mut kinds = 0u8;
            for e in (s + 1)..=n {
                let Some((_, to_ms)) = self.estimate.get(e - 1).copied() else {
                    break;
                };
                for (first, bit) in ending.get(e - 1).into_iter().flatten() {
                    if *first as usize >= s {
                        kinds |= bit;
                    }
                }
                let dur = span_len(from_ms, to_ms);
                if dur > hi {
                    break;
                }
                let words = words_before
                    .get(e)
                    .zip(words_before.get(s))
                    .map_or(0, |(b, a)| b.saturating_sub(*a));
                if dur < lo || words < self.cfg.min_words {
                    continue;
                }
                let mean = match (prefix.get(e), prefix.get(s)) {
                    (Some(b), Some(a)) => (b - a) / (e - s) as f64,
                    _ => 0.0,
                };
                runs.push(Run {
                    start: u32::try_from(s).unwrap_or(u32::MAX),
                    end: u32::try_from(e).unwrap_or(u32::MAX),
                    from_ms,
                    to_ms,
                    kinds,
                    score: f64::from(kinds.count_ones()) + mean,
                });
            }
        }
        runs
    }
}

fn span_len(from: u32, to: u32) -> u32 {
    to.saturating_sub(from)
}

fn overlap(a: (u32, u32), b: (u32, u32)) -> u32 {
    a.1.min(b.1).saturating_sub(a.0.max(b.0))
}

/// The sentence holding word `w`.
fn sentence_of(t: &Transcript, w: u32) -> u32 {
    let i = t.sentences.partition_point(|s| s.words.end.get() <= w);
    u32::try_from(i).unwrap_or(u32::MAX)
}

fn kind_bit(kind: EventKind) -> u8 {
    match kind {
        EventKind::ListReveal => LIST,
        EventKind::NumberReveal => NUMBER,
        EventKind::FromTo => FROM_TO,
        EventKind::KeywordPop
        | EventKind::Emphasis
        | EventKind::IconPop
        | EventKind::PunchIn
        | EventKind::Emoji
        | EventKind::HookTitle => 0,
    }
}

fn draft_of(run: &Run, t: &Transcript) -> ShortDraft {
    let sentences = range(run.start, run.end);
    let style = if run.kinds & LIST != 0 {
        ShortStyle::Listicle
    } else if run.kinds & (NUMBER | FROM_TO) != 0 {
        ShortStyle::Explainer
    } else {
        ShortStyle::Story
    };
    ShortDraft {
        title: Label::new(first_words(&words_of(&[sentences], t))),
        style,
        parts: vec![PartDraft {
            sentences,
            role: PartRole::Body,
        }],
        why: Label::new(RULES_WHY.to_owned()),
    }
}
