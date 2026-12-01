//! [ONLY constructor of `ValidCut`] V-7: which of a plan's cuts may be
//! applied to a clip of a known duration, and why the others are dropped
//! (TS §40.4, v6.3 plan §7.1-§7.2, D-517, D-543, D-544). Deterministic: the
//! same plan, transcript and duration give the same cuts and the same drops
//! in the same order. `validate` (no duration) never reaches this module and
//! still drops every cut as `NotInThisBuild`.

use std::collections::{BTreeMap, BTreeSet};

use offcut_types::{
    CUT_XFADE, Cut, CutKey, DropReason, Dropped, DurMs, EditPlan, EventKind, PlanSource, Span,
    TimeMs, Transcript, WordIdx, WordRange,
};

use crate::config::PlanConfig;
use crate::validate::{PlanRejected, ValidItem, ValidPlan, validate};

/// A cut V-7 kept: its key, the cut as the plan gave it, and what it removes
/// in recording time, before snapping (§7.1). `KeepGap` is never one.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct ValidCut {
    pub key: CutKey,
    pub cut: Cut,
    pub removes: Span,
}

/// `validate` with the clip's duration (D-544): V-1 to V-6 and V-9 exactly as
/// `validate` runs them, then V-7 on `plan.cuts` (§7.2). The kept cuts are
/// `ValidPlan::cuts()`, ascending by `removes.start`.
pub fn validate_clip(
    mut plan: EditPlan,
    t: &Transcript,
    edits: &BTreeMap<WordIdx, String>,
    cfg: &PlanConfig,
    duration: DurMs,
) -> Result<(ValidPlan, Vec<Dropped>), PlanRejected> {
    let cuts = std::mem::take(&mut plan.cuts);
    let from_rules = matches!(plan.source, PlanSource::Rules);
    let (valid, mut dropped) = validate(plan, t, edits, cfg)?;
    let clip = Clip {
        t,
        cfg,
        duration,
        from_rules,
    };
    let kept = clip.v7(cuts, valid.items(), &mut dropped);
    Ok((valid.with_cuts(kept), dropped))
}

/// What V-7 reads besides the cuts.
struct Clip<'a> {
    t: &'a Transcript,
    cfg: &'a PlanConfig,
    duration: DurMs,
    from_rules: bool,
}

fn drop_cut(dropped: &mut Vec<Dropped>, reason: DropReason) {
    dropped.push(Dropped { kind: None, reason });
}

/// Two half-open word ranges share a word.
fn ranges_overlap(a: WordRange, b: WordRange) -> bool {
    a.start < b.end && b.start < a.end
}

/// The kept material between two removed spans; 0 when they touch or overlap.
fn distance(a: Span, b: Span) -> u32 {
    if a.end <= b.start {
        b.start.get() - a.end.get()
    } else if b.end <= a.start {
        a.start.get() - b.end.get()
    } else {
        0
    }
}

fn span_len(s: Span) -> u64 {
    u64::from(s.end.get().saturating_sub(s.start.get()))
}

fn is_words(cut: &Cut) -> bool {
    matches!(cut, Cut::Words { .. })
}

/// Ascending by what they remove, then by key: the order V-7 reads them in.
fn sort_ascending(cuts: &mut [ValidCut]) {
    cuts.sort_by(|a, b| (a.removes.start, &a.key).cmp(&(b.removes.start, &b.key)));
}

/// D-518's producer side (§7.3): of `cuts` (`Lead`, `Trail`, `Gap`; others
/// are ignored), the ones V-7's steps 2 and 5 keep; then, in ascending order,
/// each one that keeps the total within `MAX_CUT_SHARE` (step 6 as a greedy
/// cap, later ones still tried), so a rules plan never carries a cut that
/// `validate_clip` would drop. Ascending by what they remove.
pub(crate) fn producer_cuts(
    cuts: Vec<Cut>,
    t: &Transcript,
    cfg: &PlanConfig,
    duration: DurMs,
) -> Vec<Cut> {
    let clip = Clip {
        t,
        cfg,
        duration,
        from_rules: true,
    };
    let mut candidates: Vec<ValidCut> = cuts
        .into_iter()
        .filter(|cut| matches!(cut, Cut::Lead { .. } | Cut::Trail { .. } | Cut::Gap { .. }))
        .filter_map(|cut| {
            let removes = clip.removes(&cut)?;
            let key = CutKey::of(&cut)?;
            Some(ValidCut { key, cut, removes })
        })
        .collect();
    sort_ascending(&mut candidates);
    let mut unrecorded = Vec::new();
    let mut total: u64 = 0;
    let mut out = Vec::new();
    for c in clip.gap_density(candidates, &mut unrecorded) {
        let after = total + span_len(c.removes);
        if after * 1_000 <= clip.share_limit() {
            total = after;
            out.push(c.cut);
        }
    }
    out
}

impl Clip<'_> {
    fn word_count(&self) -> u32 {
        u32::try_from(self.t.words.len()).unwrap_or(u32::MAX)
    }

    /// Step 1's index check: every word the cut names exists.
    fn in_range(&self, cut: &Cut) -> bool {
        let n = self.word_count();
        match cut {
            Cut::Lead { .. } | Cut::Trail { .. } => n > 0,
            Cut::Gap { after, .. } | Cut::KeepGap { after } => after.get().saturating_add(1) < n,
            Cut::Words { range, .. } => range.start < range.end && range.end.get() <= n,
        }
    }

    fn start(&self, i: u32) -> Option<TimeMs> {
        self.t.words.get(i as usize).map(|w| w.start_ms)
    }

    fn end(&self, i: u32) -> Option<TimeMs> {
        self.t.words.get(i as usize).map(|w| w.end_ms)
    }

    /// Step 2: what the cut removes (§7.1) when its keep obeys the minimums
    /// and the span is not empty; `None` is `CutKeep`.
    fn removes(&self, cut: &Cut) -> Option<Span> {
        let cfg = self.cfg;
        let (start, end) = match cut {
            Cut::Lead { keep } => {
                if *keep < cfg.lead_keep_min {
                    return None;
                }
                (0, self.start(0)?.get().checked_sub(keep.get())?)
            }
            Cut::Trail { keep } => {
                if *keep < cfg.trail_keep_min {
                    return None;
                }
                let last = self.word_count().checked_sub(1)?;
                (
                    self.end(last)?.get().checked_add(keep.get())?,
                    self.duration.get(),
                )
            }
            Cut::Gap { after, keep } => {
                let (word_end, next) = (self.end(after.get())?, self.start(after.get() + 1)?);
                let real = next.get().checked_sub(word_end.get())?;
                if *keep < cfg.min_keep_gap || keep.get() >= real {
                    return None;
                }
                // The kept breath is split around the middle: the first half
                // after the word, the rest (a millisecond more when odd) before
                // the next, so exactly `keep` stays.
                let half = keep.get() / 2;
                (word_end.get() + half, next.get() - (keep.get() - half))
            }
            Cut::Words { range, .. } => {
                let last = range.end.get().checked_sub(1)?;
                (self.start(range.start.get())?.get(), self.end(last)?.get())
            }
            Cut::KeepGap { .. } => return None,
        };
        if start >= end {
            return None;
        }
        Span::new(TimeMs::new(start), TimeMs::new(end))
    }

    /// Step 5 over cuts sorted ascending: a `Gap` whose kept material since
    /// the previous kept `Gap` is under `min_join_gap` is dropped `TooClose`.
    /// `Lead` and `Trail` pass and are never "previous" (they make no join).
    ///
    /// V6.4 (QT2): a `Gap` that removes less than `CUT_XFADE` (the least the
    /// time map places) is read after the others: it is never "previous", and
    /// it is kept only at least `min_join_gap` from every `Gap` kept before
    /// it. *Was:* read in order like the others, so a 30 ms removal made
    /// step 5 drop the real 190 ms pause beside it, and was then dropped
    /// itself by the time map (QT-1: us-f1N's first short exported with no
    /// cut). With no such small `Gap`, nothing changes.
    fn gap_density(&self, cuts: Vec<ValidCut>, dropped: &mut Vec<Dropped>) -> Vec<ValidCut> {
        let min_join = self.cfg.min_join_gap.get();
        let is_gap = |c: &ValidCut| matches!(c.cut, Cut::Gap { .. });
        let small = |c: &ValidCut| is_gap(c) && span_len(c.removes) < u64::from(CUT_XFADE.get());
        let mut keep = vec![true; cuts.len()];
        let mut placed: Vec<Span> = Vec::new();
        let mut previous: Option<Span> = None;
        for (c, k) in cuts.iter().zip(keep.iter_mut()) {
            if !is_gap(c) || small(c) {
                continue;
            }
            if let Some(prev) = previous
                && c.removes.start.get().saturating_sub(prev.end.get()) < min_join
            {
                *k = false;
                continue;
            }
            previous = Some(c.removes);
            placed.push(c.removes);
        }
        for (c, k) in cuts.iter().zip(keep.iter_mut()) {
            if !small(c) {
                continue;
            }
            if placed.iter().any(|s| distance(*s, c.removes) < min_join) {
                *k = false;
            } else {
                placed.push(c.removes);
            }
        }
        let mut kept = Vec::with_capacity(cuts.len());
        for (c, k) in cuts.into_iter().zip(keep) {
            if k {
                kept.push(c);
            } else {
                drop_cut(dropped, DropReason::TooClose);
            }
        }
        kept
    }

    /// The share limit of the clip, in milliseconds × 1000 (so no rounding).
    fn share_limit(&self) -> u64 {
        u64::from(self.cfg.max_cut_share_permille) * u64::from(self.duration.get())
    }

    /// V-7's eight steps, in order (§7.2). `items` are the items V-2..V-6 and
    /// V-9 kept. Returns the kept cuts ascending by `removes.start`.
    fn v7(&self, cuts: Vec<Cut>, items: &[ValidItem], dropped: &mut Vec<Dropped>) -> Vec<ValidCut> {
        // 1. Shape, per cut in plan order.
        let mut shaped: Vec<Cut> = Vec::with_capacity(cuts.len());
        let mut keys = BTreeSet::new();
        let mut words_kept: Vec<WordRange> = Vec::new();
        for cut in cuts {
            if self.from_rules && is_words(&cut) {
                drop_cut(dropped, DropReason::WrongProducer);
                continue;
            }
            if !self.in_range(&cut) {
                drop_cut(dropped, DropReason::AnchorsOutOfRange);
                continue;
            }
            let overlaps_words = if let Cut::Words { range, .. } = &cut {
                words_kept.iter().any(|r| ranges_overlap(*r, *range))
            } else {
                false
            };
            let key = CutKey::of(&cut);
            if overlaps_words || key.as_ref().is_some_and(|k| keys.contains(k)) {
                drop_cut(dropped, DropReason::CutDuplicate);
                continue;
            }
            if let Cut::Words { range, .. } = &cut {
                words_kept.push(*range);
            }
            if let Some(key) = key {
                keys.insert(key);
            }
            shaped.push(cut);
        }

        // 2. Keeps: the minimums and a non-empty removed span. `KeepGap`s pass
        // through to 3.
        let mut keep_gaps = BTreeSet::new();
        let mut kept: Vec<ValidCut> = Vec::with_capacity(shaped.len());
        for cut in shaped {
            if let Cut::KeepGap { after } = cut {
                keep_gaps.insert(after);
                continue;
            }
            match (self.removes(&cut), CutKey::of(&cut)) {
                (Some(removes), Some(key)) => kept.push(ValidCut { key, cut, removes }),
                _ => drop_cut(dropped, DropReason::CutKeep),
            }
        }

        // 3. No `Gap` where the plan keeps the pause; the `KeepGap`s end here.
        kept.retain(|c| {
            let at_keep_gap = matches!(&c.cut, Cut::Gap { after, .. } if keep_gaps.contains(after));
            if at_keep_gap {
                drop_cut(dropped, DropReason::CutAtKeepGap);
            }
            !at_keep_gap
        });

        // 4. No `Words` cut over the anchors of a kept item. A `HookTitle`
        // anchors the whole clip (D-503) and is drawn over the clip, not over
        // its words, so it never blocks a cut (founder, B3-Q2: P218a).
        kept.retain(|c| {
            let over_item = matches!(&c.cut, Cut::Words { range, .. }
                if items.iter().any(|i| i.kind != EventKind::HookTitle
                    && ranges_overlap(i.anchors, *range)));
            if over_item {
                drop_cut(dropped, DropReason::CutOverItem);
            }
            !over_item
        });

        sort_ascending(&mut kept);
        let (words, others): (Vec<ValidCut>, Vec<ValidCut>) =
            kept.into_iter().partition(|c| is_words(&c.cut));

        // 5. Density of the `Gap`s (D-517); `Lead` and `Trail` make no join.
        let min_join = self.cfg.min_join_gap.get();
        let mut others = self.gap_density(others, dropped);

        // 6. Share of `Lead`, `Trail` and `Gap`: over it, every cut goes.
        let mut total: u64 = others.iter().map(|c| span_len(c.removes)).sum();
        if total * 1_000 > self.share_limit() {
            for _ in others.iter().chain(words.iter()) {
                drop_cut(dropped, DropReason::OverLimit);
            }
            return Vec::new();
        }

        // 7. Density of the `Words` cuts, against kept `Gap` and `Words` cuts.
        let mut joins: Vec<Span> = others
            .iter()
            .filter(|c| matches!(c.cut, Cut::Gap { .. }))
            .map(|c| c.removes)
            .collect();
        let mut dense: Vec<ValidCut> = Vec::with_capacity(words.len());
        for c in words {
            if joins.iter().any(|j| distance(*j, c.removes) < min_join) {
                drop_cut(dropped, DropReason::TooClose);
            } else {
                joins.push(c.removes);
                dense.push(c);
            }
        }

        // 8. Share of the `Words` cuts, one at a time; later ones still tried.
        for c in dense {
            let after = total + span_len(c.removes);
            if after * 1_000 > self.share_limit() {
                drop_cut(dropped, DropReason::OverLimit);
            } else {
                total = after;
                others.push(c);
            }
        }

        sort_ascending(&mut others);
        others
    }
}
