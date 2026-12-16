//! [ONLY] Validated cuts become a `TimeMap` (TS §40.1, v6.3 plan §8, D-510,
//! D-511): each removed span's edges snapped to the 30 fps program grid at
//! the quietest allowed point, never in or near a kept word; restores and the
//! filler switch honoured; no cut → the identity, as in V5. V6.3 (P236a):
//! every join also lies where the voice is quiet over the whole fade. V6.3
//! (P239a): a `Words` cut's edges may reach into the pauses beside it. The only caller
//! of `TimeMap::from_segments`.

use std::collections::BTreeSet;

use offcut_types::{
    CUT_XFADE, Cut, CutKey, DurMs, FrameIdx, Segment, SilenceProfile, Span, TimeMap, TimeMs,
    Transcript, WordRange,
};
use serde::{Deserialize, Serialize};

use crate::config::PlanConfig;
use crate::heard::{is_quiet, quiet_db};
use crate::validate_cuts::ValidCut;

// V6.4 (D-587): a short's removed parts, in a child module so `build` stays untouched.
mod removals;
pub use removals::{RemovedPart, build_with_removals, removed_parts};

/// How far an edge may move to reach a grid point at a quiet place (D-511;
/// assumption, read at CP 1).
pub const CUT_SNAP: DurMs = DurMs::new(40);

/// What `build` reads.
pub struct BuildInput<'a> {
    /// `ValidPlan::cuts()`: ascending by `removes.start`.
    pub cuts: &'a [ValidCut],
    /// `EditState.cut_restores`: these keys are not applied.
    pub restores: &'a BTreeSet<CutKey>,
    /// `EditState.filler_cuts`: `Words` cuts apply only when on.
    pub fillers: bool,
    pub transcript: &'a Transcript,
    pub silence: &'a SilenceProfile,
    pub duration: DurMs,
}

/// The kind of an applied cut (`KeepGap` removes nothing, so it is none).
/// Read back by `set_scene` (P223), as the page sends what `build` gave.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum CutKind {
    Lead,
    Trail,
    Gap,
    Words,
    /// V6.4 (D-587, the founder's B6 Q9): a short's removed part, reported by
    /// `build_with_removals` with the key `part:<index>`.
    Part,
}

/// A cut as applied: what it removed after snapping, in recording time.
/// Read back by `set_scene` (P223), as the page sends what `build` gave.
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
pub struct AppliedCut {
    pub key: CutKey,
    pub kind: CutKind,
    pub removed: Span,
}

/// Why a valid cut was not applied. It removed nothing, so the cuts list does
/// not show it (§8.5).
#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize)]
#[serde(rename_all = "snake_case")]
pub enum Unplaced {
    /// An edge with no allowed grid point within `CUT_SNAP`.
    NoQuietJoin,
    /// What it would remove after snapping is shorter than `CUT_XFADE`.
    TooShort,
}

#[derive(Clone, Debug, PartialEq)]
pub struct BuiltMap {
    pub map: TimeMap,
    /// Ascending by `removed.start`. Merged spans keep each key.
    pub applied: Vec<AppliedCut>,
    pub unplaced: Vec<(CutKey, Unplaced)>,
}

fn kind_of(cut: &Cut) -> Option<CutKind> {
    match cut {
        Cut::Lead { .. } => Some(CutKind::Lead),
        Cut::Trail { .. } => Some(CutKind::Trail),
        Cut::Gap { .. } => Some(CutKind::Gap),
        Cut::Words { .. } => Some(CutKind::Words),
        Cut::KeepGap { .. } => None,
    }
}

/// The program grid points within `CUT_SNAP` of `at − removed_before`,
/// as recording times (`grid + removed_before`), ascending.
fn candidates(at: u32, removed_before: u32, duration: u32) -> Vec<u32> {
    let snap = CUT_SNAP.get();
    let Some(out) = at.checked_sub(removed_before) else {
        return Vec::new();
    };
    let lo = u64::from(out.saturating_sub(snap)) * 30 / 1_000;
    let hi = u64::from(out.saturating_add(snap)) * 30 / 1_000 + 1;
    (lo..=hi)
        .filter_map(|k| u32::try_from(k).ok())
        .map(|k| FrameIdx::new(k).to_out_ms().get())
        .filter(|g| g.abs_diff(out) <= snap)
        .filter_map(|g| g.checked_add(removed_before))
        .filter(|x| *x <= duration)
        .collect()
}

/// V6.3 (P239a): the program grid points between recording times `lo` and
/// `hi` (both included), as recording times, ascending.
fn grid_between(lo: u32, hi: u32, removed_before: u32, duration: u32) -> Vec<u32> {
    let (Some(a), Some(b)) = (
        lo.max(removed_before).checked_sub(removed_before),
        hi.checked_sub(removed_before),
    ) else {
        return Vec::new();
    };
    let first = u64::from(a) * 30 / 1_000;
    let last = u64::from(b) * 30 / 1_000 + 1;
    (first..=last)
        .filter_map(|k| u32::try_from(k).ok())
        .map(|k| FrameIdx::new(k).to_out_ms().get())
        .filter(|g| (a..=b).contains(g))
        .filter_map(|g| g.checked_add(removed_before))
        .filter(|x| *x <= duration)
        .collect()
}

/// The level of the 10 ms window holding `at`; a point past the profile
/// reads as loud, so any measured point is preferred.
fn level(silence: &SilenceProfile, at: u32) -> f32 {
    silence
        .rms_db_10ms
        .get((at / 10) as usize)
        .copied()
        .unwrap_or(f32::INFINITY)
}

struct Snapper<'a> {
    input: &'a BuildInput<'a>,
    half_fade: u32,
    /// V6.3 (P236a): `heard::quiet_db` of the clip's profile.
    quiet: f32,
}

impl Snapper<'_> {
    /// V6.3 (P236a, the founder's CP 2b answer): a join only where the voice
    /// is quiet over the whole fade, `CUT_XFADE / 2` each side of it. Windows
    /// past the profile's end are not read: nothing plays there.
    fn quiet_around(&self, at: u32) -> bool {
        let measured = u32::try_from(self.input.silence.rms_db_10ms.len()).unwrap_or(u32::MAX);
        let first = at.saturating_sub(self.half_fade) / 10;
        let last = (at.saturating_add(self.half_fade).saturating_sub(1) / 10)
            .min(measured.saturating_sub(1));
        (first..=last).all(|w| is_quiet(self.input.silence, self.quiet, w.saturating_mul(10)))
    }

    /// D-511: inside no kept word and at least `CUT_XFADE / 2` from each; the
    /// words `removing` (a `Words` cut's own) are not kept.
    fn allowed(&self, at: u32, removing: Option<WordRange>) -> bool {
        (0u32..).zip(&self.input.transcript.words).all(|(i, w)| {
            let removed = removing.is_some_and(|r| r.start.get() <= i && i < r.end.get());
            removed
                || at.saturating_add(self.half_fade) <= w.start_ms.get()
                || at >= w.end_ms.get().saturating_add(self.half_fade)
        })
    }

    /// The quietest allowed candidate passing `extra`; ties to the earlier.
    fn snap(
        &self,
        at: u32,
        removed_before: u32,
        removing: Option<WordRange>,
        extra: impl Fn(u32) -> bool,
    ) -> Option<u32> {
        let mut best: Option<(f32, u32)> = None;
        for x in candidates(at, removed_before, self.input.duration.get()) {
            if !self.allowed(x, removing) || !self.quiet_around(x) || !extra(x) {
                continue;
            }
            let db = level(self.input.silence, x);
            if best.is_none_or(|(b, _)| db < b) {
                best = Some((db, x));
            }
        }
        best.map(|(_, x)| x)
    }

    /// V6.3 (P239a, the founder's CP 4 answer B8-Q1): a `Words` cut's edge.
    /// It may move `CUT_SNAP` into the words it removes, as before, and into
    /// the pause beside them up to that pause's middle, so a join quiet over
    /// the whole fade (P236a) is found where the 40 ms alone held none. Of
    /// the allowed quiet points passing `extra`, the one nearest the edge
    /// wins (it keeps the most of the pause); ties to the earlier. `start`:
    /// the cut's first edge (the pause before it), else its last.
    fn snap_word(
        &self,
        at: u32,
        removed_before: u32,
        removing: WordRange,
        start: bool,
        extra: impl Fn(u32) -> bool,
    ) -> Option<u32> {
        let snap = CUT_SNAP.get();
        let duration = self.input.duration.get();
        let words = &self.input.transcript.words;
        let (lo, hi) = if start {
            let before = removing
                .start
                .get()
                .checked_sub(1)
                .and_then(|i| words.get(i as usize))
                .map_or(0, |w| w.end_ms.get());
            let middle = before + at.saturating_sub(before) / 2;
            (at.saturating_sub(snap).min(middle), at.saturating_add(snap))
        } else {
            let after = words
                .get(removing.end.get() as usize)
                .map_or(duration, |w| w.start_ms.get());
            let middle = at + after.saturating_sub(at) / 2;
            (at.saturating_sub(snap), at.saturating_add(snap).max(middle))
        };
        grid_between(lo, hi, removed_before, duration)
            .into_iter()
            .filter(|&x| self.allowed(x, Some(removing)) && self.quiet_around(x) && extra(x))
            .min_by_key(|&x| (x.abs_diff(at), x))
    }
}

/// §8: the cuts not restored (`Words` only with `fillers`), snapped in
/// ascending order, merged where they touch, and the map of what is kept.
pub fn build(input: &BuildInput<'_>) -> BuiltMap {
    let snapper = Snapper {
        input,
        half_fade: CUT_XFADE.get() / 2,
        quiet: quiet_db(input.silence),
    };
    let duration = input.duration.get();
    let min_keep_gap = PlanConfig::default().min_keep_gap.get();
    let words = &input.transcript.words;
    let mut applied: Vec<AppliedCut> = Vec::new();
    let mut spans: Vec<(u32, u32)> = Vec::new();
    let mut unplaced = Vec::new();
    let mut removed_before = 0u32;

    for cut in input.cuts {
        if input.restores.contains(&cut.key) {
            continue;
        }
        let Some(kind) = kind_of(&cut.cut) else {
            continue;
        };
        if kind == CutKind::Words && !input.fillers {
            continue;
        }
        let removing = if let Cut::Words { range, .. } = cut.cut {
            Some(range)
        } else {
            None
        };
        // A `Gap` keeps at least `MIN_KEEP_GAP` of its pause after snapping.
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
        // The program starts and ends where it does: `Lead` keeps 0, `Trail` the end.
        let snapped_start = if kind == CutKind::Lead {
            Some(0)
        } else if let Some(range) = removing {
            // V6.3 (P239a): a `Words` cut's edges reach into the pauses beside it.
            snapper.snap_word(start, removed_before, range, true, |_| true)
        } else {
            snapper.snap(start, removed_before, removing, |x| {
                pause.is_none_or(|(word_end, next)| {
                    x.saturating_sub(word_end) + next.saturating_sub(end) >= min_keep_gap
                })
            })
        };
        let Some(s) = snapped_start else {
            unplaced.push((cut.key.clone(), Unplaced::NoQuietJoin));
            continue;
        };
        // The end edge is snapped as the program would read it without this
        // cut, so the span removed is a whole number of frames.
        let snapped_end = if kind == CutKind::Trail {
            Some(duration)
        } else if let Some(range) = removing {
            snapper.snap_word(end, removed_before, range, false, |x| x > s)
        } else {
            snapper.snap(end, removed_before, removing, |x| {
                x > s
                    && pause.is_none_or(|(word_end, next)| {
                        s.saturating_sub(word_end) + next.saturating_sub(x) >= min_keep_gap
                    })
            })
        };
        let Some(e) = snapped_end else {
            unplaced.push((cut.key.clone(), Unplaced::NoQuietJoin));
            continue;
        };
        if e.saturating_sub(s) < CUT_XFADE.get() {
            unplaced.push((cut.key.clone(), Unplaced::TooShort));
            continue;
        }
        // Merge with the span before when they touch or overlap.
        match spans.last_mut() {
            Some(last) if s <= last.1 => {
                if e > last.1 {
                    removed_before += e - last.1;
                    last.1 = e;
                }
            }
            _ => {
                spans.push((s, e));
                removed_before += e - s;
            }
        }
        if let Some(removed) = Span::new(TimeMs::new(s), TimeMs::new(e)) {
            applied.push(AppliedCut {
                key: cut.key.clone(),
                kind,
                removed,
            });
        }
    }

    if spans.is_empty() {
        return BuiltMap {
            map: TimeMap::identity(input.duration),
            applied,
            unplaced,
        };
    }
    {
        let mut segments = Vec::with_capacity(spans.len() + 1);
        let mut at = 0u32;
        for (s, e) in &spans {
            if *s > at {
                segments.push(Segment::Source {
                    src: Span {
                        start: TimeMs::new(at),
                        end: TimeMs::new(*s),
                    },
                });
            }
            at = *e;
        }
        if at < duration {
            segments.push(Segment::Source {
                src: Span {
                    start: TimeMs::new(at),
                    end: TimeMs::new(duration),
                },
            });
        }
        // Every span lies in [0, duration] and they ascend without touching,
        // so the checks pass; were one to fail, nothing is cut.
        match TimeMap::from_segments(segments) {
            Ok(map) => BuiltMap {
                map,
                applied,
                unplaced,
            },
            Err(_) => BuiltMap {
                map: TimeMap::identity(input.duration),
                applied: Vec::new(),
                unplaced,
            },
        }
    }
}

/// V6.4 (D-587): the map of what `spans` (ascending, not touching, inside
/// `[0, duration]`) leave, made as `build` makes its own, for
/// `build_with_removals`; so this file stays the only caller of the map's
/// constructor. `None` where a check fails (nothing is then cut).
fn kept_map(spans: &[(u32, u32)], duration: DurMs) -> Option<TimeMap> {
    let end = duration.get();
    let mut segments = Vec::with_capacity(spans.len() + 1);
    let mut at = 0u32;
    for (s, e) in spans {
        if *s > at {
            segments.push(Segment::Source {
                src: Span {
                    start: TimeMs::new(at),
                    end: TimeMs::new(*s),
                },
            });
        }
        at = *e;
    }
    if at < end {
        segments.push(Segment::Source {
            src: Span {
                start: TimeMs::new(at),
                end: TimeMs::new(end),
            },
        });
    }
    TimeMap::from_segments(segments).ok()
}

/// V6.6b (D-685, D-686, DC-31): `map` followed by a hold of `dur` on the last
/// millisecond its last `Source` segment plays (0 when it has none), through
/// the map's checked constructor; a `dur` of 0 is its `EmptyHold`. Applied
/// after `build` or `build_with_removals`, which are not changed: every map
/// without an end card stays as they make it. The program sound of the held
/// map is `offcut-dsp::program::assemble_held`.
pub fn with_end_hold(map: &TimeMap, dur: DurMs) -> Result<TimeMap, offcut_types::TimeMapError> {
    let at = map
        .segments()
        .iter()
        .rev()
        .find_map(|segment| match segment {
            Segment::Source { src } => Some(src.end.get().saturating_sub(1)),
            Segment::Hold { .. } => None,
        })
        .unwrap_or(0);
    let mut segments = map.segments().to_vec();
    segments.push(Segment::Hold {
        at: TimeMs::new(at),
        dur,
    });
    TimeMap::from_segments(segments)
}

/// V6.7 part T (P358, F8a of 14 December; v6.7implementation §13, D-765, DC-39): the most a
/// short with the look plays before its first word. The live short `0030` spoke 1.24 s in: its
/// first part starts `PART_LEAD` before the first word's sound as `heard_words` finds it, and the
/// speaker's laugh before the word was that sound. The Director's part edges are not changed.
pub const OPEN_LEAD_MAX: DurMs = DurMs::new(150);

/// The step of the open: 100 ms is three frames at 30 fps, so every later join of the map stays
/// on the program grid (`to_out_ms(k) - 100 m = to_out_ms(k - 3 m)`).
pub const OPEN_STEP_MS: u32 = 100;

/// V6.7 part T (P358, F8a): `map` started nearer its first word. When the first word of
/// `transcript` (the short's recording) is said more than `OPEN_LEAD_MAX` after the start of the
/// map's first segment, and inside it, that segment starts `OPEN_STEP_MS` steps later, as few as
/// put the word within `OPEN_LEAD_MAX` of the program's start (so more than 50 ms after it): what
/// played before the word (a laugh, a silent title card, black) is not in the program. `None`
/// otherwise: a word within `OPEN_LEAD_MAX`, a map that opens on a hold, a first segment with no
/// word, or a map the checked constructor refuses; the caller then keeps `map`. Applied after
/// `build` or `build_with_removals`, which are not changed, and before `with_end_hold`; only for a
/// short with the look (the page asks, `openAtSpeech`). The removed time is not a cut: no applied
/// cut, no key; the program sound follows the map, as for any cut (DC-39).
pub fn with_open_at_speech(map: &TimeMap, transcript: &Transcript) -> Option<TimeMap> {
    let mut segments = map.segments().to_vec();
    let Some(&Segment::Source { src }) = segments.first() else {
        return None;
    };
    let first = transcript
        .words
        .iter()
        .map(|word| word.start_ms.get())
        .find(|start| *start >= src.start.get())?;
    if first >= src.end.get() {
        return None;
    }
    let lead = first - src.start.get();
    let over = lead
        .checked_sub(OPEN_LEAD_MAX.get())
        .filter(|over| *over > 0)?;
    let moved = over.div_ceil(OPEN_STEP_MS) * OPEN_STEP_MS;
    if let Some(Segment::Source { src }) = segments.first_mut() {
        src.start = TimeMs::new(src.start.get() + moved);
    }
    TimeMap::from_segments(segments).ok()
}

/// V6.7 part T (P358, F8a): `built` opened on its first word by
/// [`with_open_at_speech`], with what the open removed reported as the lead
/// cut, so the scene's length check and the program's sound agree: the lead's
/// applied span grows when it ends where the map started, else a new `lead`
/// entry; the lead is then no longer unplaced. A restored lead (the cuts list's
/// "keep") or a map the open leaves as built: `built` unchanged.
pub fn opened_at_speech(
    built: BuiltMap,
    transcript: &Transcript,
    restores: &BTreeSet<CutKey>,
) -> BuiltMap {
    let lead = CutKey::of(&Cut::Lead {
        keep: OPEN_LEAD_MAX,
    });
    if lead.as_ref().is_some_and(|key| restores.contains(key)) {
        return built;
    }
    let (Some(lead), Some(map)) = (lead, with_open_at_speech(&built.map, transcript)) else {
        return built;
    };
    let (Some(Segment::Source { src: was }), Some(Segment::Source { src: now })) =
        (built.map.segments().first(), map.segments().first())
    else {
        return built;
    };
    let (from, to) = (was.start, now.start);
    let mut applied = built.applied;
    let grown = applied
        .iter_mut()
        .find(|cut| cut.kind == CutKind::Lead && cut.removed.end == from);
    match grown {
        Some(cut) => cut.removed.end = to,
        None => {
            let Some(removed) = Span::new(from, to) else {
                return BuiltMap { applied, ..built };
            };
            applied.push(AppliedCut {
                key: lead.clone(),
                kind: CutKind::Lead,
                removed,
            });
            applied.sort_by_key(|cut| cut.removed.start);
        }
    }
    let unplaced = built
        .unplaced
        .into_iter()
        .filter(|(key, _)| *key != lead)
        .collect();
    BuiltMap {
        map,
        applied,
        unplaced,
    }
}
