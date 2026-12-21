//! V6.8 (v6.8implementation §9, D-874, DC-54; Prompt 409): the join zoom.
//! Where two moments of a short meet (`Scene::join_points`), the picture grows
//! over the last `ZOOM_BEFORE_MS` before the cut and comes back over the first
//! `ZOOM_AFTER_MS` after it, under a frost that is strongest at the cut. It is
//! the opening reveal's way (`reveal.rs`) put on the finished list: the cut
//! stays a cut, nothing overlaps, no frame past it is needed, and the map,
//! the sound, the captions and the cards are the scene's own. Only the
//! picture moves, and only closer, so it never shows an edge or a part the
//! subtitle cut took away.
//!
//! None where a B-roll, a wipe, a shape, the hook or the end card is within
//! `ZOOM_CLEAR_MS` of the join, and none where either side is shown whole or
//! split (a stage keeps the bare cut). It belongs to Motion and has no switch
//! of its own. The frost has no plain colour: a device without the blur's
//! pass draws the movement alone.

use offcut_types::OutMs;

use super::config::{ZOOM_AFTER_MS, ZOOM_BEFORE_MS, ZOOM_CLEAR_MS};
use super::place::Placed;
use super::screen::Screen;
use crate::display_list::{DisplayList, DrawCmd, Rect, Rgba};
use crate::easing::{OUT, bezier};
use crate::events::EventTrack;
use crate::{Scene, video};

/// How far the picture grows at the cut, and how strong the frost is there.
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Strength {
    pub peak: f32,
    pub blur: f32,
}

/// §9's zoom: 1.18, blur 0.9 (`config::ZOOM_PEAK`, `ZOOM_BLUR`).
pub const STRONG: Strength = Strength {
    peak: super::config::ZOOM_PEAK,
    blur: super::config::ZOOM_BLUR,
};

/// The softer one shown beside it at CP 1 (TE-64): 1.10, blur 0.5.
pub const SOFT: Strength = Strength {
    peak: 1.10,
    blur: 0.5,
};

/// What a new short gets: §9's, until the founder picks at CP 1.
pub const JOIN_ZOOM: Strength = STRONG;

/// No plain colour: where the blur's pass cannot be made, the frost draws nothing.
const NO_PANEL: Rgba = Rgba::opaque([0, 0, 0]).with_alpha(0);

/// How far into the zoom of the join at `join` the instant `t` is, as the
/// share of the way to the cut (0 to 1) before it and of the way back after:
/// `(share, after)`; `None` outside it.
fn phase(join: u32, t: u32) -> Option<(f32, bool)> {
    if t < join {
        let into = t.checked_sub(join.checked_sub(ZOOM_BEFORE_MS)?)?;
        Some((into as f32 / ZOOM_BEFORE_MS as f32, false))
    } else if t - join < ZOOM_AFTER_MS {
        Some(((t - join) as f32 / ZOOM_AFTER_MS as f32, true))
    } else {
        None
    }
}

/// The zoom of the picture and the opacity of the frost at `share` of a
/// phase: in towards the cut (the time-reversed `easing::OUT`), out after it.
pub fn at(strength: Strength, share: f32, after: bool) -> (f32, f32) {
    let near = if after {
        1.0 - bezier(OUT, share)
    } else {
        1.0 - bezier(OUT, 1.0 - share)
    };
    (1.0 + (strength.peak - 1.0) * near, strength.blur * near)
}

/// Whether `[from, until)` lies within `ZOOM_CLEAR_MS` of `join`.
fn near(join: u32, (from, until): (u32, u32)) -> bool {
    from.saturating_sub(ZOOM_CLEAR_MS) <= join && join < until.saturating_add(ZOOM_CLEAR_MS)
}

/// The wipes and the shapes of `scene`, as `screen.rs` finds them.
fn wipes_and_shapes(scene: &Scene) -> Vec<(u32, u32)> {
    let span = |track: &EventTrack| match track {
        EventTrack::ShapeFrame(shape) => Some((shape.span.start.get(), shape.span.end.get())),
        EventTrack::Transition(wipe) if !scene.hooked(wipe.from()) => {
            Some((wipe.from().get(), wipe.until().get()))
        }
        EventTrack::Transition(_)
        | EventTrack::NumberReveal(_)
        | EventTrack::ListReveal(_)
        | EventTrack::FromTo(_)
        | EventTrack::KeywordPop(_)
        | EventTrack::PunchIn(_)
        | EventTrack::Emphasis(_)
        | EventTrack::Emoji(_)
        | EventTrack::IconPop(_)
        | EventTrack::HookTitle(_)
        | EventTrack::ListBuilder(_)
        | EventTrack::NumberMoment(_)
        | EventTrack::QuoteCard(_)
        | EventTrack::Versus(_)
        | EventTrack::BigEmoji(_)
        | EventTrack::EndCard(_)
        | EventTrack::DefinitionCard(_)
        | EventTrack::StepTracker(_)
        | EventTrack::Timeline(_)
        | EventTrack::Checklist(_)
        | EventTrack::KineticMoment(_) => None,
    };
    scene.tracks.iter().filter_map(span).collect()
}

/// The joins of `scene` that zoom beside the B-rolls `placed`, in time order.
pub(crate) fn joins(scene: &Scene, placed: &[Placed]) -> Vec<OutMs> {
    let screen = Screen::of(scene);
    let busy = wipes_and_shapes(scene);
    let staged = |t: u32| scene.stage_at(OutMs::new(t)).is_some();
    let clear = |join: u32| {
        join > screen.hook_until.saturating_add(ZOOM_CLEAR_MS)
            && join.saturating_add(ZOOM_CLEAR_MS) < screen.until
            && !placed
                .iter()
                .any(|b| near(join, (b.span.start.get(), b.span.end.get())))
            && !busy.iter().any(|span| near(join, *span))
            && ![
                join.saturating_sub(ZOOM_BEFORE_MS),
                join.saturating_sub(1),
                join,
                join + ZOOM_AFTER_MS - 1,
            ]
            .into_iter()
            .any(staged)
    };
    screen
        .joins
        .iter()
        .copied()
        .filter(|join| *join >= ZOOM_BEFORE_MS && clear(*join))
        .map(OutMs::new)
        .collect()
}

/// The zoom of `joins` on the finished list `list` of the frame at `t`: a
/// list that starts with its one video gets that video's zoom and a frost of
/// the whole canvas right after it. Any other list, and any frame outside a
/// zoom, is returned as it was given.
pub(crate) fn over(
    scene: &Scene,
    joins: &[OutMs],
    strength: Strength,
    mut list: DisplayList,
    t: OutMs,
) -> DisplayList {
    let Some((share, after)) = joins.iter().find_map(|join| phase(join.get(), t.get())) else {
        return list;
    };
    let (zoom, opacity) = at(strength, share, after);
    let Some(DrawCmd::Video { src, .. }) = list.cmds.first_mut() else {
        return list;
    };
    *src = video::zoomed(*src, zoom, scene.video.frame());
    let frost = DrawCmd::Frost {
        rect: Rect {
            x: 0.0,
            y: 0.0,
            w: scene.canvas.0,
            h: scene.canvas.1,
        },
        radius: 0.0,
        opacity,
        dim: 0.0,
        plain: NO_PANEL,
    };
    list.cmds.insert(1, frost);
    list
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn it_grows_to_the_cut_and_comes_back_after_it_and_is_nothing_outside() {
        let join = 5_000;
        assert_eq!(phase(join, join - ZOOM_BEFORE_MS - 1), None);
        assert_eq!(phase(join, join - ZOOM_BEFORE_MS), Some((0.0, false)));
        assert_eq!(phase(join, join), Some((0.0, true)));
        assert_eq!(phase(join, join + ZOOM_AFTER_MS), None);
        assert_eq!(phase(100, 50), None, "no zoom reaches before the program");
        assert_eq!(at(STRONG, 0.0, false), (1.0, 0.0));
        assert_eq!(at(STRONG, 0.0, true), (STRONG.peak, STRONG.blur));
        assert_eq!(at(STRONG, 1.0, true), (1.0, 0.0));
    }

    #[test]
    fn it_only_grows_before_and_only_shrinks_after_never_past_its_peak() {
        let join = 1_000;
        let mut last = (1.0_f32, 0.0_f32);
        for t in join - ZOOM_BEFORE_MS..join {
            let (share, after) = phase(join, t).unwrap_or((0.0, false));
            let now = at(SOFT, share, after);
            assert!(!after && now.0 >= last.0 && now.1 >= last.1, "{t}: {now:?}");
            last = now;
        }
        for t in join..join + ZOOM_AFTER_MS {
            let (share, after) = phase(join, t).unwrap_or((0.0, true));
            let now = at(SOFT, share, after);
            assert!(
                after && now.0 <= SOFT.peak && now.1 <= SOFT.blur,
                "{t}: {now:?}"
            );
            assert!(
                t == join || (now.0 <= last.0 && now.1 <= last.1),
                "{t}: {now:?}"
            );
            last = now;
        }
        // In towards the cut: most of the growth comes late; out after it: most of the way back comes early.
        let (half_in, _) = at(STRONG, 0.5, false);
        let (half_out, _) = at(STRONG, 0.5, true);
        assert!(half_in < 1.0 + (STRONG.peak - 1.0) / 2.0, "{half_in}");
        assert!(half_out < 1.0 + (STRONG.peak - 1.0) / 2.0, "{half_out}");
    }

    #[test]
    fn the_softer_one_is_softer_and_a_new_short_gets_the_plan_s() {
        const { assert!(SOFT.peak < STRONG.peak && SOFT.blur < STRONG.blur) };
        assert_eq!((STRONG.peak, STRONG.blur), (1.18, 0.9));
        assert_eq!(JOIN_ZOOM, STRONG);
    }
}
