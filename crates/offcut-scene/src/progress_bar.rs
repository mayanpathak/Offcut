//! V6.6b (v6.6bimplementation F-2, D-673; Prompt 313): the progress bar, a
//! thin line along the safe area's top edge that fills as the short plays.
//! Off unless the person asks (`Look.progress_bar`); the scene is given it
//! with its look (`Scene::with_look`), so `build_scene` is not changed and a
//! scene without it is the scene it was.
//!
//! Two rounded rectangles: the whole line in the theme's text colour at
//! `PROGRESS_TRACK_ALPHA`, and over it the part played in the theme's
//! accent. Drawn after every item and before the watermark, at the same
//! place in every frame, whatever its shape (plain, moved off a face, on a
//! stage). What fills it is the played part of the program: over an end
//! card's held frame (D-685) the line is full.

use offcut_types::{OutMs, Segment, TimeMap};

use crate::Scene;
use crate::display_list::{DrawCmd, Rect, Rgba};
use crate::safe_area::SAFE_AREA;
use crate::theme::{Role, Theme};

/// The line's height, in logical pixels (assumption, CP 3).
pub const PROGRESS_HEIGHT: f32 = 6.0;

/// The opacity of the part not played yet (assumption, CP 3).
pub const PROGRESS_TRACK_ALPHA: f32 = 0.30;

/// The progress bar laid out: the same line at every frame, and how long
/// the program plays before it is full.
#[derive(Clone, Debug, PartialEq)]
pub struct Track {
    line: Rect,
    rest: Rgba,
    played: Rgba,
    /// The program's length without a hold at its end, in milliseconds.
    full_at: u32,
}

/// The length of `map`'s program up to a hold that ends it: what the line
/// measures. A map without such a hold: its whole length.
fn played_length(map: &TimeMap) -> u32 {
    let whole = map.out_duration().get();
    match map.segments().last() {
        Some(Segment::Hold { dur, .. }) => whole.saturating_sub(dur.get()),
        Some(Segment::Source { .. }) | None => whole,
    }
}

/// The bar of a program on `map`, in the colours of `theme`: along the safe
/// area's top edge, across its width.
pub fn layout(theme: &Theme, map: &TimeMap) -> Track {
    let alpha = (PROGRESS_TRACK_ALPHA * 255.0).round() as u8;
    Track {
        line: Rect {
            x: SAFE_AREA.x,
            y: SAFE_AREA.y,
            w: SAFE_AREA.w,
            h: PROGRESS_HEIGHT,
        },
        rest: theme.color(Role::Text).with_alpha(alpha),
        played: theme.color(Role::Accent),
        full_at: played_length(map),
    }
}

/// The whole line, in logical pixels: inside the safe area.
pub fn bounds(track: &Track) -> Rect {
    track.line
}

/// How much of the line is filled at `t`: 0.0 at the program's start, 1.0
/// from the end of its played part on.
pub fn share(track: &Track, t: OutMs) -> f32 {
    if track.full_at == 0 {
        return 1.0;
    }
    (t.get() as f32 / track.full_at as f32).min(1.0)
}

/// Adds the bar as it is at `t`: the line, then the part played over it
/// (left out while nothing is played yet).
pub fn draw(track: &Track, t: OutMs, out: &mut Vec<DrawCmd>) {
    let radius = PROGRESS_HEIGHT / 2.0;
    out.push(DrawCmd::FillRect {
        rect: track.line,
        radius,
        color: track.rest,
    });
    let width = track.line.w * share(track, t);
    if width > 0.0 {
        out.push(DrawCmd::FillRect {
            rect: Rect {
                w: width,
                ..track.line
            },
            // A part shorter than the line is high keeps its round ends.
            radius: radius.min(width / 2.0),
            color: track.played,
        });
    }
}

impl Scene {
    /// The progress bar of the frame at `t`, when the scene's look has one:
    /// after the items, before the watermark (`frame_at`, `compose`).
    pub(crate) fn progress_bar(&self, t: OutMs, out: &mut Vec<DrawCmd>) {
        if let Some(bar) = &self.progress_bar {
            draw(bar, t, out);
        }
    }
}

#[cfg(test)]
mod tests {
    use offcut_types::{DurMs, StyleId};

    use super::*;

    fn bar(ms: u32) -> Track {
        let theme = Theme::default_for(StyleId::Clean);
        layout(&theme, &TimeMap::identity(DurMs::new(ms)))
    }

    #[test]
    fn the_line_is_the_safe_areas_top_edge_six_pixels_high() {
        let track = bar(30_000);
        let line = bounds(&track);
        assert_eq!((line.x, line.y, line.w), (60.0, 250.0, 900.0));
        assert_eq!(line.h, PROGRESS_HEIGHT);
        assert!(line.y >= SAFE_AREA.y && line.y + line.h <= SAFE_AREA.y + SAFE_AREA.h);
    }

    #[test]
    fn the_fill_follows_the_program_and_never_passes_the_line() {
        let track = bar(30_000);
        assert_eq!(share(&track, OutMs::new(0)), 0.0);
        assert_eq!(share(&track, OutMs::new(15_000)), 0.5);
        assert_eq!(share(&track, OutMs::new(30_000)), 1.0);
        assert_eq!(share(&track, OutMs::new(45_000)), 1.0);
        // A program of no length has nothing left to play.
        assert_eq!(share(&bar(0), OutMs::new(0)), 1.0);
    }

    #[test]
    fn nothing_played_draws_the_line_alone_and_a_sliver_keeps_round_ends() {
        let track = bar(30_000);
        let mut start = Vec::new();
        draw(&track, OutMs::new(0), &mut start);
        assert_eq!(start.len(), 1, "{start:?}");
        let mut early = Vec::new();
        draw(&track, OutMs::new(33), &mut early);
        let Some(DrawCmd::FillRect { rect, radius, .. }) = early.get(1) else {
            panic!("the part played: {early:?}");
        };
        assert!(rect.w > 0.0 && rect.w < PROGRESS_HEIGHT, "{rect:?}");
        assert_eq!(*radius, rect.w / 2.0);
    }
}
