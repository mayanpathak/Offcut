//! V6.4 (D-587, F-10): a short's removed parts as forced removals beside the
//! plan's cuts. `build` and `BuildInput` are untouched (A-6); this child of
//! `timemap` reuses their private snapping. Each removal's two edges are
//! snapped inside that join's silence on the 30 fps program grid, searching
//! from the join **toward the removed part** (up to `CUT_SNAP` into its first
//! or last word, as `snap_word` reaches into a removed filler), then the kept
//! side within `CUT_SNAP`, with the kept words' clearance. Where no point is
//! quiet over the whole fade, the quietest allowed one is taken (the
//! founder's B6 Q3), so a removal never ends `NoQuietJoin`. A removal is
//! reported among the applied cuts (`CutKind::Part`, `CutKey::part`; the
//! founder's B6 Q9), so the length check and the program audio count it. A
//! plan cut overlapping a removed part is dropped: it removes nothing more.
//! No word index moves and no transcript is rebased.

use std::collections::BTreeSet;

use offcut_types::{
    Assembly, CUT_XFADE, Cut, CutKey, DurMs, Span, TimeMap, TimeMs, WordIdx, WordRange,
};

use super::{
    AppliedCut, BuildInput, BuiltMap, CUT_SNAP, CutKind, Snapper, Unplaced, build, grid_between,
    kept_map, kind_of, level,
};
use crate::config::PlanConfig;
use crate::heard::quiet_db;
use crate::validate_cuts::ValidCut;

/// A part of a short the user removed: its index in the short's assembly
/// (play order) and its span of the short's recording.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct RemovedPart {
    pub index: u32,
    pub span: Span,
}

/// The parts `indexes` of `assembly`, as spans of the recording of a clip of
/// `duration` (the assembly's joins, `Assembly::joins`). An index the
/// assembly lacks is left out.
pub fn removed_parts(
    assembly: &Assembly,
    indexes: &BTreeSet<u32>,
    duration: DurMs,
) -> Vec<RemovedPart> {
    let end = duration.get();
    let mut bounds = vec![0u32];
    bounds.extend(assembly.joins().iter().map(|j| j.get().min(end)));
    bounds.push(end);
    (0u32..)
        .zip(bounds.windows(2))
        .filter(|(i, _)| indexes.contains(i))
        .filter_map(|(index, w)| match w {
            [a, b] if a < b => {
                Span::new(TimeMs::new(*a), TimeMs::new(*b)).map(|span| RemovedPart { index, span })
            }
            _ => None,
        })
        .collect()
}

/// Removed parts that touch, as one removal: its raw edges, and the parts.
struct Group {
    start: u32,
    end: u32,
    parts: Vec<RemovedPart>,
}

fn groups(removed: &[RemovedPart], duration: u32) -> Vec<Group> {
    let mut parts: Vec<RemovedPart> = removed
        .iter()
        .filter(|p| p.span.start.get() < p.span.end.get().min(duration))
        .copied()
        .collect();
    parts.sort_by_key(|p| (p.span.start, p.index));
    parts.dedup_by_key(|p| p.index);
    let mut out: Vec<Group> = Vec::new();
    for p in parts {
        let (a, b) = (p.span.start.get(), p.span.end.get().min(duration));
        match out.last_mut() {
            Some(g) if a <= g.end => {
                g.end = g.end.max(b);
                g.parts.push(p);
            }
            _ => out.push(Group {
                start: a,
                end: b,
                parts: vec![p],
            }),
        }
    }
    out
}

/// The words lying in `[start, end)`, by their times.
fn words_in(input: &BuildInput<'_>, start: u32, end: u32) -> WordRange {
    let words = &input.transcript.words;
    let first = words
        .iter()
        .position(|w| w.start_ms.get() >= start)
        .unwrap_or(words.len());
    let after = words
        .iter()
        .position(|w| w.start_ms.get() >= end)
        .unwrap_or(words.len());
    let index = |n: usize| WordIdx::new(u32::try_from(n).unwrap_or(u32::MAX));
    WordRange {
        start: index(first),
        end: index(after.max(first)),
    }
}

/// One edge of a removal: `at` its raw edge (the join), `inward` how far the
/// search may reach toward the removed part. Tried in order: the grid points
/// from `at` toward `inward`, then the kept side within `CUT_SNAP`; the first
/// allowed one quiet over the fade, else the quietest allowed one (ties to
/// the earlier tried), else the allowed one nearest the join anywhere in
/// the removed part (`whole`).
fn removal_edge(
    sn: &Snapper<'_>,
    at: u32,
    inward: u32,
    whole: u32,
    removed_before: u32,
    removing: WordRange,
    extra: impl Fn(u32) -> bool,
) -> Option<u32> {
    let duration = sn.input.duration.get();
    let snap = CUT_SNAP.get();
    let ok = |x: &u32| sn.allowed(*x, Some(removing)) && extra(*x);
    let tried: Vec<u32> = if inward >= at {
        let mut kept_side = grid_between(
            at.saturating_sub(snap),
            at.saturating_sub(1),
            removed_before,
            duration,
        );
        kept_side.reverse();
        grid_between(at, inward, removed_before, duration)
            .into_iter()
            .chain(kept_side)
            .filter(ok)
            .collect()
    } else {
        let mut inside = grid_between(inward, at, removed_before, duration);
        inside.reverse();
        let kept_side = grid_between(
            at.saturating_add(1),
            at.saturating_add(snap),
            removed_before,
            duration,
        );
        inside.into_iter().chain(kept_side).filter(ok).collect()
    };
    if let Some(x) = tried.iter().copied().find(|&x| sn.quiet_around(x)) {
        return Some(x);
    }
    let quietest = tried
        .iter()
        .copied()
        .fold(None, |best: Option<u32>, x| match best {
            Some(b) if level(sn.input.silence, b) <= level(sn.input.silence, x) => Some(b),
            _ => Some(x),
        });
    quietest.or_else(|| {
        let (lo, hi) = if inward >= at {
            (at, whole)
        } else {
            (whole, at)
        };
        grid_between(lo, hi, removed_before, duration)
            .into_iter()
            .filter(ok)
            .min_by_key(|&x| (x.abs_diff(at), x))
    })
}

/// A removal's snapped edges: the program's start and end stay where they
/// are (as `Lead` and `Trail` keep them).
fn place_group(sn: &Snapper<'_>, g: &Group, removed_before: u32) -> Option<(u32, u32)> {
    let duration = sn.input.duration.get();
    let snap = CUT_SNAP.get();
    let removing = words_in(sn.input, g.start, g.end);
    let words = &sn.input.transcript.words;
    let first = words
        .get(removing.start.get() as usize)
        .filter(|_| removing.start < removing.end);
    let last = removing
        .end
        .get()
        .checked_sub(1)
        .and_then(|i| words.get(i as usize))
        .filter(|_| removing.start < removing.end);
    let s = if g.start == 0 {
        0
    } else {
        let inward = first.map_or(g.end, |w| w.start_ms.get().saturating_add(snap).min(g.end));
        removal_edge(sn, g.start, inward, g.end, removed_before, removing, |_| {
            true
        })?
    };
    let e = if g.end >= duration {
        duration
    } else {
        let inward = last.map_or(g.start, |w| {
            w.end_ms.get().saturating_sub(snap).max(g.start)
        });
        removal_edge(sn, g.end, inward, g.start, removed_before, removing, |x| {
            x > s
        })?
    };
    (e.saturating_sub(s) >= CUT_XFADE.get()).then_some((s, e))
}

/// A plan cut placed as `build` places it (the same steps, in this child so
/// that `build` stays untouched): `None` when it is not applied at all,
/// `Err` when it is valid but unplaced.
fn place_cut(
    sn: &Snapper<'_>,
    cut: &ValidCut,
    removed_before: u32,
) -> Option<Result<(u32, u32, CutKind), Unplaced>> {
    let input = sn.input;
    let duration = input.duration.get();
    let min_keep_gap = PlanConfig::default().min_keep_gap.get();
    let words = &input.transcript.words;
    if input.restores.contains(&cut.key) {
        return None;
    }
    let kind = kind_of(&cut.cut)?;
    if kind == CutKind::Words && !input.fillers {
        return None;
    }
    let removing = if let Cut::Words { range, .. } = cut.cut {
        Some(range)
    } else {
        None
    };
    let pause = if let Cut::Gap { after, .. } = cut.cut {
        let i = after.get() as usize;
        match (words.get(i), words.get(i + 1)) {
            (Some(w), Some(next)) => Some((w.end_ms.get(), next.start_ms.get())),
            _ => None,
        }
    } else {
        None
    };
    let (start, end) = (cut.removes.start.get(), cut.removes.end.get());
    let snapped_start = if kind == CutKind::Lead {
        Some(0)
    } else if let Some(range) = removing {
        sn.snap_word(start, removed_before, range, true, |_| true)
    } else {
        sn.snap(start, removed_before, removing, |x| {
            pause.is_none_or(|(word_end, next)| {
                x.saturating_sub(word_end) + next.saturating_sub(end) >= min_keep_gap
            })
        })
    };
    let Some(s) = snapped_start else {
        return Some(Err(Unplaced::NoQuietJoin));
    };
    let snapped_end = if kind == CutKind::Trail {
        Some(duration)
    } else if let Some(range) = removing {
        sn.snap_word(end, removed_before, range, false, |x| x > s)
    } else {
        sn.snap(end, removed_before, removing, |x| {
            x > s
                && pause.is_none_or(|(word_end, next)| {
                    s.saturating_sub(word_end) + next.saturating_sub(x) >= min_keep_gap
                })
        })
    };
    let Some(e) = snapped_end else {
        return Some(Err(Unplaced::NoQuietJoin));
    };
    if e.saturating_sub(s) < CUT_XFADE.get() {
        return Some(Err(Unplaced::TooShort));
    }
    Some(Ok((s, e, kind)))
}

/// What the loop has removed so far.
#[derive(Default)]
struct Removed {
    spans: Vec<(u32, u32)>,
    before: u32,
}

impl Removed {
    /// Merge `(s, e)` with the span before when they touch or overlap.
    fn add(&mut self, s: u32, e: u32) {
        match self.spans.last_mut() {
            Some(last) if s <= last.1 => {
                if e > last.1 {
                    self.before += e - last.1;
                    last.1 = e;
                }
            }
            _ => {
                self.spans.push((s, e));
                self.before += e - s;
            }
        }
    }
}

/// D-587: `build` with the parts `removed` taken out as forced removals.
/// With none (or none inside the clip) it is `build`'s answer exactly; a
/// removal of every part is not applied (a short keeps at least one part).
pub fn build_with_removals(input: &BuildInput<'_>, removed: &[RemovedPart]) -> BuiltMap {
    let duration = input.duration.get();
    let groups = groups(removed, duration);
    let everything = matches!(groups.as_slice(), [g] if g.start == 0 && g.end >= duration);
    if groups.is_empty() || everything {
        return build(input);
    }
    let sn = Snapper {
        input,
        half_fade: CUT_XFADE.get() / 2,
        quiet: quiet_db(input.silence),
    };
    let overlaps = |c: &ValidCut| {
        let (cs, ce) = (c.removes.start.get(), c.removes.end.get());
        groups.iter().any(|g| cs < g.end && ce > g.start)
    };
    let mut cuts = input.cuts.iter().filter(|c| !overlaps(c)).peekable();
    let mut pending = groups.iter().peekable();
    let mut applied = Vec::new();
    let mut unplaced = Vec::new();
    let mut done = Removed::default();
    loop {
        let next_cut = cuts.peek().map(|c| c.removes.start.get());
        let next_group = pending.peek().map(|g| g.start);
        let take_group = match (next_cut, next_group) {
            (None, None) => break,
            (Some(c), Some(g)) => g <= c,
            (None, Some(_)) => true,
            (Some(_), None) => false,
        };
        if take_group {
            let Some(g) = pending.next() else { break };
            let Some((s, e)) = place_group(&sn, g, done.before) else {
                continue;
            };
            done.add(s, e);
            // Each part reports its own span, the first from the snapped
            // start and the last to the snapped end (which may lie on the kept
            // side, within `CUT_SNAP`), so together they are the whole removal
            // and the length check counts all of it.
            let last = g.parts.len().saturating_sub(1);
            for (k, p) in g.parts.iter().enumerate() {
                let a = if k == 0 { s } else { s.max(p.span.start.get()) };
                let b = if k == last {
                    e
                } else {
                    e.min(p.span.end.get())
                };
                if let Some(removed) = Span::new(TimeMs::new(a), TimeMs::new(b.max(a))) {
                    applied.push(AppliedCut {
                        key: CutKey::part(p.index),
                        kind: CutKind::Part,
                        removed,
                    });
                }
            }
            continue;
        }
        let Some(cut) = cuts.next() else { break };
        match place_cut(&sn, cut, done.before) {
            None => {}
            Some(Err(why)) => unplaced.push((cut.key.clone(), why)),
            Some(Ok((s, e, kind))) => {
                done.add(s, e);
                if let Some(removed) = Span::new(TimeMs::new(s), TimeMs::new(e)) {
                    applied.push(AppliedCut {
                        key: cut.key.clone(),
                        kind,
                        removed,
                    });
                }
            }
        }
    }
    map_of(&done.spans, input.duration, applied, unplaced)
}

/// The map of what `spans` leave, as `build` makes it; were a check to
/// fail, nothing is cut.
fn map_of(
    spans: &[(u32, u32)],
    duration: DurMs,
    applied: Vec<AppliedCut>,
    unplaced: Vec<(CutKey, Unplaced)>,
) -> BuiltMap {
    if spans.is_empty() {
        return BuiltMap {
            map: TimeMap::identity(duration),
            applied,
            unplaced,
        };
    }
    // `timemap.rs` stays the only caller of the map's constructor.
    match kept_map(spans, duration) {
        Some(map) => BuiltMap {
            map,
            applied,
            unplaced,
        },
        None => BuiltMap {
            map: TimeMap::identity(duration),
            applied: Vec::new(),
            unplaced,
        },
    }
}
