//! V6.7 (D-743, D-744, Prompt 338): the sound cues of a scene. One cue for
//! each item the scene draws, at the instant it is drawn, by plan §9's table;
//! then thinned as CP 0's `cues.py` thinned (`thin`). The mixer gets only the
//! kept list (`Scene::sound_cues`).
//!
//! Where each kind's cue is and what decides that it is drawn, read from the
//! drawing (called, never copied):
//!
//! - The opening: the reveal's start plus `OPEN_AFTER_MS`, when the scene
//!   reveals (`Scene::reveals`: the look's reveal with Motion on).
//! - A wipe: its cover centre (`transition::Track::at`, its word's start);
//!   not drawn when it would start under the hook (`Scene::wipes`'s own test,
//!   `hooked(from())`).
//! - A text moment: where the picture starts to dim (`from()`). A moment the
//!   scene refuses has no track (`events::layout`).
//! - A card (list, number, quote, versus, definition, steps, timeline,
//!   checklist): its entry (`card::Frame::enters`); a list's rows, steps,
//!   points and ticks at their marks (`row_times`, `step_times`,
//!   `point_times`, `tick_times`). A card that does not fit has no track.
//! - A `ListReveal`, a `NumberReveal`, a `FromTo`: the first instant their own
//!   `visible_at` holds; a `ListReveal`'s rows where its own `draw` starts
//!   drawing one more line.
//! - An emoji by its word: its entry, unless the hook hides it then
//!   (`frame_at`'s `hooked`); a big emoji and an icon: their start.
//! - A keyword pop: its start, when the caption chunk shown then holds its word
//!   (`shown_chunk`, `chunk_holding`).
//! - A shape frame: the first instant it holds the frame, as `shape_frame`
//!   draws it (after the reveal, the first shape that holds the instant).
//! - The end card: the start of its hold.
//!
//! And at any instant: nothing but the end card is drawn over the end card's
//! hold (`in_end_hold`), and a visual of the event zone moved to the top of
//! the safe area is not drawn while the hook is (`face_moves`, `in_zone`).
//!
//! No sound: Emphasis, PunchIn, HookTitle, the captions, the progress bar.

use offcut_types::{Align, CueSound, OutMs, SoundCue};

use crate::display_list::DrawCmd;
use crate::events::{EventTrack, from_to, list_reveal, number_reveal};
use crate::face_zones::in_zone;
use crate::reveal::REVEAL_MS;
use crate::staged::Place;
use crate::{Scene, chunk_holding};

/// One row of plan §9's table: the sound, how it meets its time, its level
/// from the voice's loudness (dB) and its priority (higher is kept first).
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct CueRule {
    pub sound: CueSound,
    pub align: Align,
    pub rel_db: f32,
    pub priority: u8,
}

const fn rule(sound: CueSound, align: Align, rel_db: f32, priority: u8) -> CueRule {
    CueRule {
        sound,
        align,
        rel_db,
        priority,
    }
}

/// The opening, at the reveal's start plus `OPEN_AFTER_MS`.
pub const OPEN: CueRule = rule(CueSound::WhooshSoft, Align::Peak, -9.0, 6);
/// A `Transition` (a wipe).
pub const TRANSITION: CueRule = rule(CueSound::WhooshFast, Align::Peak, -7.0, 5);
/// A `KineticMoment`.
pub const KINETIC_MOMENT: CueRule = rule(CueSound::PunchHit, Align::Onset, -6.0, 6);
/// An emoji, by its word or big.
pub const EMOJI: CueRule = rule(CueSound::Pop, Align::Onset, -9.0, 4);
/// An `IconPop`, a `KeywordPop`.
pub const POP_SOFT: CueRule = rule(CueSound::PopSoft, Align::Onset, -10.0, 3);
/// A `ListBuilder`'s card.
pub const LIST_CARD: CueRule = rule(CueSound::WhooshSoft, Align::Peak, -9.0, 3);
/// A row of a list: a `ListBuilder`'s, a `ListReveal`'s.
pub const LIST_ROW: CueRule = rule(CueSound::Click, Align::Onset, -10.0, 4);
/// A `NumberMoment`, a `NumberReveal`.
pub const NUMBER: CueRule = rule(CueSound::Ding, Align::Onset, -12.0, 3);
/// A `Versus`.
pub const VERSUS: CueRule = rule(CueSound::WhooshSoft, Align::Peak, -9.0, 3);
/// A `DefinitionCard`, a `QuoteCard`.
pub const TEXT_CARD: CueRule = rule(CueSound::WhooshSoft, Align::Peak, -9.0, 2);
/// A `FromTo`, a `ShapeFrame`.
pub const SWISH: CueRule = rule(CueSound::SwishTiny, Align::Peak, -10.0, 2);
/// A `StepTracker`'s, a `Timeline`'s, a `Checklist`'s card.
pub const STEP_CARD: CueRule = rule(CueSound::WhooshSoft, Align::Peak, -9.0, 2);
/// Each of their steps, points, ticks.
pub const STEP: CueRule = rule(CueSound::Click, Align::Onset, -10.0, 4);
/// The `EndCard`.
pub const END_CARD: CueRule = rule(CueSound::WhooshSoft, Align::Peak, -9.0, 5);

/// The opening's cue after the reveal's start (CP 0's 0.15 s).
pub const OPEN_AFTER_MS: u32 = 150;
/// No two cues closer than this, but a list's own (D-744).
pub const CUE_MIN_GAP_MS: u32 = 1_200;
/// The same sound again no sooner than this (D-744).
pub const SAME_SOUND_GAP_MS: u32 = 4_000;
/// A ding again no sooner than this (D-744).
pub const DING_GAP_MS: u32 = 8_000;
/// A list's own cues (its card, its rows) no closer than this among themselves.
pub const LIST_GAP_MS: u32 = 450;

/// The step of the search for the first instant a track is drawn; the instant
/// itself is then found to the millisecond. Shorter than any item.
const SCAN_MS: u32 = 10;

/// A cue before thinning: whose list it is (the track's index), and whether it
/// is one of the list's rows (exempt from the same-sound gap; the card is not).
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Candidate {
    pub cue: SoundCue,
    pub list: Option<usize>,
    pub row: bool,
}

impl Candidate {
    /// A cue of `rule` at `at`, of no list.
    pub fn new(rule: CueRule, at: OutMs) -> Candidate {
        Candidate {
            cue: SoundCue {
                at,
                sound: rule.sound,
                align: rule.align,
                rel_db: rule.rel_db,
                priority: rule.priority,
            },
            list: None,
            row: false,
        }
    }

    /// The cue as one of the list `list`'s: its card (`row` false) or a row.
    pub fn of_list(self, list: usize, row: bool) -> Candidate {
        Candidate {
            list: Some(list),
            row,
            ..self
        }
    }
}

/// How far apart two instants are, in ms.
fn apart(a: OutMs, b: OutMs) -> u32 {
    a.get().abs_diff(b.get())
}

/// The gap `c` keeps from the kept cue `k`: `LIST_GAP_MS` between two cues of
/// one list, else `CUE_MIN_GAP_MS`.
fn min_gap(k: &Candidate, c: &Candidate) -> u32 {
    match (k.list, c.list) {
        (Some(a), Some(b)) if a == b => LIST_GAP_MS,
        _ => CUE_MIN_GAP_MS,
    }
}

/// How far apart the same sound must be.
fn same_gap(sound: CueSound) -> u32 {
    match sound {
        CueSound::Ding => DING_GAP_MS,
        CueSound::WhooshSoft
        | CueSound::WhooshFast
        | CueSound::PunchHit
        | CueSound::Pop
        | CueSound::PopSoft
        | CueSound::Click
        | CueSound::SwishTiny => SAME_SOUND_GAP_MS,
    }
}

/// D-744: by priority, then the earlier one, each cue is kept unless a kept cue
/// is within its gap (`min_gap`), or, for any cue but a list's row, a kept cue
/// of the same sound is within `same_gap`. The kept cues, in time order.
pub fn thin(mut candidates: Vec<Candidate>) -> Vec<SoundCue> {
    candidates.sort_by(|a, b| {
        b.cue
            .priority
            .cmp(&a.cue.priority)
            .then(a.cue.at.cmp(&b.cue.at))
    });
    let mut kept: Vec<Candidate> = Vec::new();
    for c in candidates {
        let clash = kept
            .iter()
            .any(|k| apart(k.cue.at, c.cue.at) < min_gap(k, &c));
        let same = !c.row
            && kept.iter().any(|k| {
                k.cue.sound == c.cue.sound && apart(k.cue.at, c.cue.at) < same_gap(c.cue.sound)
            });
        if !clash && !same {
            kept.push(c);
        }
    }
    kept.sort_by_key(|k| k.cue.at);
    kept.into_iter().map(|k| k.cue).collect()
}

/// The glyph runs `list_reveal::draw` adds at `t`: one more for each line it
/// starts to draw.
fn runs(track: &list_reveal::Track, t: OutMs) -> usize {
    let mut out = Vec::new();
    list_reveal::draw(track, t, &mut out);
    out.iter()
        .filter(|cmd| matches!(cmd, DrawCmd::GlyphRun { .. }))
        .count()
}

/// The first instant in `(after, until]` at which `drawn` holds, when it holds
/// at `until` and not at `after`, and from there on: to the millisecond.
fn first_in(after: u32, until: u32, drawn: &impl Fn(OutMs) -> bool) -> u32 {
    let (mut lo, mut hi) = (after, until);
    while hi - lo > 1 {
        let mid = lo + (hi - lo) / 2;
        if drawn(OutMs::new(mid)) {
            hi = mid;
        } else {
            lo = mid;
        }
    }
    hi
}

impl Scene {
    /// D-743, D-744: the cues of what the scene draws, thinned: the list the
    /// mixer gets, in time order.
    pub fn sound_cues(&self) -> Vec<SoundCue> {
        thin(self.drawn_cues())
    }

    /// One cue for each item the scene draws, at the instant it is drawn,
    /// before thinning; in time order.
    pub fn drawn_cues(&self) -> Vec<Candidate> {
        let mut out = Vec::new();
        if self.reveals() {
            out.push(Candidate::new(OPEN, OutMs::new(OPEN_AFTER_MS)));
        }
        for (i, track) in self.tracks.iter().enumerate() {
            let cues = self.track_cues(i, track);
            out.extend(
                cues.into_iter()
                    .filter(|c| !self.hidden_at(track, c.cue.at)),
            );
        }
        for emoji in &self.emojis {
            if !self.hooked(emoji.start) && !self.in_end_hold(emoji.start) {
                out.push(Candidate::new(EMOJI, emoji.start));
            }
        }
        out.sort_by_key(|c| c.cue.at);
        out
    }

    /// The cues of the `i`th track, `track`, at their drawn instants.
    fn track_cues(&self, i: usize, track: &EventTrack) -> Vec<Candidate> {
        let one = |rule: CueRule, at: OutMs| vec![Candidate::new(rule, at)];
        let list = |card: CueRule, enters: OutMs, row: CueRule, rows: Vec<OutMs>| {
            let mut cues = vec![Candidate::new(card, enters).of_list(i, false)];
            cues.extend(
                rows.into_iter()
                    .map(|at| Candidate::new(row, at).of_list(i, true)),
            );
            cues
        };
        match track {
            EventTrack::Transition(wipe) if !self.hooked(wipe.from()) => one(TRANSITION, wipe.at),
            EventTrack::Transition(_) => Vec::new(),
            EventTrack::KineticMoment(moment) => one(KINETIC_MOMENT, moment.from()),
            EventTrack::BigEmoji(emoji) => one(EMOJI, emoji.start),
            EventTrack::IconPop(icon) => one(POP_SOFT, icon.start),
            EventTrack::KeywordPop(pop) => {
                let shown = self
                    .shown_chunk(pop.start)
                    .and_then(|chunk| chunk_holding(std::slice::from_ref(chunk), pop.word));
                shown.map_or_else(Vec::new, |_| one(POP_SOFT, pop.start))
            }
            EventTrack::ListBuilder(l) => {
                list(LIST_CARD, l.frame().enters(), LIST_ROW, l.row_times())
            }
            EventTrack::StepTracker(s) => list(STEP_CARD, s.frame().enters(), STEP, s.step_times()),
            EventTrack::Timeline(s) => list(STEP_CARD, s.frame().enters(), STEP, s.point_times()),
            EventTrack::Checklist(s) => list(STEP_CARD, s.frame().enters(), STEP, s.tick_times()),
            EventTrack::NumberMoment(number) => one(NUMBER, number.frame().enters()),
            EventTrack::Versus(versus) => one(VERSUS, versus.frame().enters()),
            EventTrack::DefinitionCard(card) => one(TEXT_CARD, card.frame().enters()),
            EventTrack::QuoteCard(card) => one(TEXT_CARD, card.frame().enters()),
            EventTrack::EndCard(card) => one(END_CARD, card.from()),
            EventTrack::NumberReveal(number) => self
                .first_drawn(0, |t| number_reveal::visible_at(number, t))
                .map_or_else(Vec::new, |at| one(NUMBER, at)),
            EventTrack::FromTo(from_to) => self
                .first_drawn(0, |t| from_to::visible_at(from_to, t))
                .map_or_else(Vec::new, |at| one(SWISH, at)),
            EventTrack::ListReveal(reveal) => self
                .line_starts(reveal)
                .into_iter()
                .map(|at| Candidate::new(LIST_ROW, at).of_list(i, true))
                .collect(),
            EventTrack::ShapeFrame(_) => self
                .shape_start(i)
                .map_or_else(Vec::new, |at| one(SWISH, at)),
            EventTrack::HookTitle(_)
            | EventTrack::PunchIn(_)
            | EventTrack::Emphasis(_)
            | EventTrack::Emoji(_) => Vec::new(),
        }
    }

    /// Whether the frame at `t` leaves `track` out whatever it draws: over the
    /// end card's hold (but the end card), and a visual of the zone moved to
    /// the top while the hook is (`frame_at`, `frame_with`).
    fn hidden_at(&self, track: &EventTrack, t: OutMs) -> bool {
        if self.in_end_hold(t) {
            return !matches!(track, EventTrack::EndCard(_));
        }
        // V6.11.1 (P609): and one that found no room on the wall over a low head.
        if self.wall_place(track) == Some(Place::NotDrawn) {
            return true;
        }
        in_zone(track)
            && self.hooked(t)
            && self.video.stage_at(t).is_none()
            && self.face_moves(t).is_some_and(|moves| moves.zone_on_top)
    }

    /// The first instant from `from` on at which `drawn` holds, to the
    /// millisecond; `None` when it holds at none before the program ends.
    fn first_drawn(&self, from: u32, drawn: impl Fn(OutMs) -> bool) -> Option<OutMs> {
        let end = self.duration().get();
        if from >= end {
            return None;
        }
        if drawn(OutMs::new(from)) {
            return Some(OutMs::new(from));
        }
        let mut t = from;
        while t < end {
            let next = t.saturating_add(SCAN_MS).min(end.saturating_sub(1));
            if next <= t {
                return None;
            }
            if drawn(OutMs::new(next)) {
                return Some(OutMs::new(first_in(t, next, &drawn)));
            }
            t = next;
        }
        None
    }

    /// The instants at which a `ListReveal` starts to draw a line: its first
    /// instant, then each at which its `draw` adds a line.
    fn line_starts(&self, track: &list_reveal::Track) -> Vec<OutMs> {
        let Some(start) = self.first_drawn(0, |t| list_reveal::visible_at(track, t)) else {
            return Vec::new();
        };
        let (mut starts, end) = (vec![start], self.duration().get());
        let (mut t, mut count) = (start.get(), runs(track, start));
        while t < end && list_reveal::visible_at(track, OutMs::new(t)) {
            let next = t.saturating_add(SCAN_MS).min(end);
            if next <= t {
                break;
            }
            let more = runs(track, OutMs::new(next));
            if more > count {
                let seen = count;
                let at = first_in(t, next, &|u| runs(track, u) > seen);
                starts.push(OutMs::new(at));
            }
            (t, count) = (next, more.max(count));
        }
        starts
    }

    /// The first instant the `i`th track, a shape frame, is drawn: as
    /// `shape_frame` draws it, from the reveal's end, and only where no
    /// shape before it holds the frame.
    fn shape_start(&self, i: usize) -> Option<OutMs> {
        let open = OutMs::new(if self.reveals() { REVEAL_MS } else { 0 });
        let shapes = || {
            self.tracks.iter().enumerate().filter_map(|(j, track)| {
                if let EventTrack::ShapeFrame(shape) = track {
                    Some((j, shape.not_before(open)))
                } else {
                    None
                }
            })
        };
        let (_, own) = shapes().find(|(j, _)| *j == i)?;
        let first_holding = |t: OutMs| {
            shapes()
                .find(|(_, shape)| shape.holds(t))
                .is_some_and(|(j, _)| j == i)
        };
        self.first_drawn(own.span.start.get(), first_holding)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn at(rule: CueRule, ms: u32) -> Candidate {
        Candidate::new(rule, OutMs::new(ms))
    }

    fn times(cues: &[SoundCue]) -> Vec<u32> {
        cues.iter().map(|c| c.at.get()).collect()
    }

    #[test]
    fn the_higher_priority_wins_a_clash_then_the_earlier() {
        let kept = thin(vec![at(POP_SOFT, 1_000), at(TRANSITION, 1_500)]);
        assert_eq!(times(&kept), [1_500]);
        let kept = thin(vec![at(EMOJI, 2_000), at(LIST_ROW, 1_000)]);
        assert_eq!(times(&kept), [1_000]);
    }

    #[test]
    fn a_ding_waits_eight_seconds_and_a_row_no_sound_gap() {
        let kept = thin(vec![at(NUMBER, 0), at(NUMBER, 7_999), at(NUMBER, 8_000)]);
        assert_eq!(times(&kept), [0, 8_000]);
        let rows = (0..3)
            .map(|k| at(LIST_ROW, k * 500).of_list(0, true))
            .collect();
        assert_eq!(times(&thin(rows)), [0, 500, 1_000]);
    }

    /// QT12: "3,000" counted up from 1,180 ms on a recording whose face sends
    /// the zone to the top of the safe area (`face_zones`' own test scene).
    fn zone_on_top() -> Scene {
        use offcut_types::{
            CropOffset, DurMs, EditState, FaceZone, FrameKey, FrameLayout, FramePath, Quantity,
            StyleId, TimeMap, TimeMs, Unit,
        };

        use crate::testing::{clip, number_event, plan, profile, transcript, word};
        use crate::{FontSet, SceneInput, Theme, build_scene};

        let words = [
            word("We", 500, 700),
            word("crossed", 780, 1_100),
            word("3000", 1_180, 1_600),
            word("users.", 1_680, 2_000),
        ];
        let transcript = transcript(&words);
        let value = Quantity {
            value: 3_000.0,
            unit: Unit::None,
            display: "3,000".to_owned(),
        };
        let landscape = clip(1920, 1080, 10_000);
        let scene = build_scene(SceneInput {
            transcript: &transcript,
            plan: &plan(&transcript, &[number_event(value, 2, 1_180, 1_600)]),
            edit: &EditState::default(),
            clip: &landscape,
            profile: &profile(1080),
            time_map: &TimeMap::identity(DurMs::new(10_000)),
            theme: &Theme::default_for(StyleId::Clean),
            fonts: &FontSet::embedded(),
        })
        .unwrap();
        let path = FramePath::from_stored(vec![FrameKey {
            at: TimeMs::new(0),
            cx: 0.5,
            cut: true,
            layout: FrameLayout::Single,
            zone: Some(FaceZone {
                eyes_y: 0.36,
                mouth_y: 0.56,
                height: 0.55,
            }),
        }]);
        scene.with_frame_path(&path, &landscape, CropOffset::new(0.0).unwrap())
    }

    /// QT12 (D-743): a visual the frame leaves out has no sound. A number
    /// moved to the top is not drawn while the hook title is there
    /// (`frame_with`), so its ding is not in the list; without the hook, or
    /// with the zone where it was, it is.
    #[test]
    fn a_visual_the_hook_title_hides_has_no_cue() {
        let mut scene = zone_on_top();
        let heard = |scene: &Scene| -> Vec<(CueSound, u32)> {
            let cues = scene.sound_cues();
            cues.iter().map(|c| (c.sound, c.at.get())).collect()
        };
        let ding = heard(&scene);
        assert_eq!(ding.len(), 1, "{ding:?}");
        let (sound, at) = ding[0];
        assert_eq!(sound, NUMBER.sound);
        assert!((1_180..1_600).contains(&at), "{at}");
        assert!(scene.face_moves(OutMs::new(at)).unwrap().zone_on_top);

        scene.hook_until = Some(OutMs::new(2_000));
        assert_eq!(heard(&scene), [], "hidden under the hook title");
        // The hook over, the same visual is heard again.
        scene.hook_until = Some(OutMs::new(at));
        assert_eq!(heard(&scene), ding);
        // It is the place at the top that hides it: without the face's moves
        // the number is drawn under the hook, and heard.
        scene.hook_until = Some(OutMs::new(2_000));
        scene.face = None;
        assert_eq!(heard(&scene), ding);
    }
}
