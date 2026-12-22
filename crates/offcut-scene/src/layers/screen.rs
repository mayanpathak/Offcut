//! What a scene has on screen, and when, as a B-roll must know it (V6.8;
//! D-849, D-850). Each time is asked of the item itself, or found by asking
//! whether it is drawn, as `sound_cues.rs` does: no rule of an item is
//! written here again.

use offcut_types::OutMs;

use crate::Scene;
use crate::events::{EventTrack, end_card, from_to, list_reveal, number_reveal};

/// The step of the search for when an item is drawn; its ends are then found
/// to the millisecond. Shorter than any item (`sound_cues.rs`' own).
const SCAN_MS: u32 = 10;

/// A short's program as placement sees it, in its milliseconds.
#[derive(Clone, Debug, Default, PartialEq, Eq)]
pub(crate) struct Screen {
    pub duration: u32,
    /// Where the end card comes, or the program ends.
    pub until: u32,
    /// How long the hook title is shown; 0 for none.
    pub hook_until: u32,
    /// The text moments, the shapes and the wipes: nothing lies over or under them.
    pub visuals: Vec<(u32, u32)>,
    /// The cards, and the lists and numbers drawn without a panel.
    pub cards: Vec<(u32, u32)>,
    /// Where two moments of the short meet.
    pub joins: Vec<u32>,
}

/// From the first instant at which `drawn` holds before `end` to the one
/// after the last; `None` when it never holds.
fn drawn_over(end: u32, drawn: impl Fn(u32) -> bool) -> Option<(u32, u32)> {
    let seen = |t: &u32| drawn(*t);
    let near = (0..end).step_by(SCAN_MS as usize).find(seen)?;
    let first = (near.saturating_sub(SCAN_MS)..=near).find(seen)?;
    let gone = (near..end)
        .step_by(SCAN_MS as usize)
        .find(|t| !drawn(*t))
        .unwrap_or(end);
    let last = (gone.saturating_sub(SCAN_MS)..gone).rev().find(seen)?;
    Some((first, last + 1))
}

impl Screen {
    pub(crate) fn of(scene: &Scene) -> Screen {
        let duration = scene.duration().get();
        let mut screen = Screen {
            duration,
            until: end_card::hold_of(&scene.time_map).map_or(duration, |hold| hold.start.get()),
            hook_until: scene.hook_until.map_or(0, OutMs::get),
            joins: scene.join_points().iter().map(|at| at.get()).collect(),
            ..Screen::default()
        };
        for track in &scene.tracks {
            let over =
                |drawn: &dyn Fn(OutMs) -> bool| drawn_over(duration, |t| drawn(OutMs::new(t)));
            match track {
                EventTrack::KineticMoment(moment) => {
                    let span = (moment.from().get(), moment.until().get());
                    screen.visuals.push(span);
                }
                EventTrack::ShapeFrame(shape) => {
                    let span = (shape.span.start.get(), shape.span.end.get());
                    screen.visuals.push(span);
                }
                // One that would start under the hook title is not drawn (`Scene::wipes`).
                EventTrack::Transition(wipe) if !scene.hooked(wipe.from()) => {
                    screen.visuals.push((wipe.from().get(), wipe.until().get()));
                }
                EventTrack::NumberReveal(t) => {
                    screen
                        .cards
                        .extend(over(&|at| number_reveal::visible_at(t, at)));
                }
                EventTrack::ListReveal(t) => {
                    screen
                        .cards
                        .extend(over(&|at| list_reveal::visible_at(t, at)));
                }
                EventTrack::FromTo(t) => {
                    screen.cards.extend(over(&|at| from_to::visible_at(t, at)));
                }
                EventTrack::ListBuilder(_)
                | EventTrack::NumberMoment(_)
                | EventTrack::QuoteCard(_)
                | EventTrack::Versus(_)
                | EventTrack::DefinitionCard(_)
                | EventTrack::StepTracker(_)
                | EventTrack::Timeline(_)
                | EventTrack::Checklist(_) => {
                    let times = track.card().map(|c| (c.enters().get(), c.gone().get()));
                    screen.cards.extend(times);
                }
                // The end card is where the program ends for a B-roll (`until`),
                // and the hook title where it begins (`hook_until`).
                EventTrack::EndCard(_) | EventTrack::HookTitle(_) => {}
                // A wipe under the hook title; what stands small beside the
                // words; and what is no picture of its own.
                EventTrack::Transition(_)
                | EventTrack::KeywordPop(_)
                | EventTrack::PunchIn(_)
                | EventTrack::Emphasis(_)
                | EventTrack::Emoji(_)
                | EventTrack::IconPop(_)
                | EventTrack::BigEmoji(_) => {}
            }
        }
        screen
    }
}
