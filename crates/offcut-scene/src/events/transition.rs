//! Transition (V6.6b, v6.6bimplementation D-684, P324): at a change of topic
//! a shape in the accent colour sweeps across the frame. An overlay only,
//! one filled path, on the renderer's old path: the shape grows to cover the
//! whole canvas over `WIPE_IN_MS`, covers it for `WIPE_HOLD_MS` centred on
//! the word's start, and leaves the other way over `WIPE_OUT_MS`, so the
//! picture is hidden only while the cut of topic is said.
//!
//! - `CircleWipe`: a circle grows from the canvas' centre until it covers
//!   the corners; then a hole grows from the centre the same way, and the
//!   colour leaves by the corners.
//! - `DiagonalWipe`: the colour comes in from the top-left corner behind an
//!   edge parallel to the canvas' other diagonal, and leaves by the
//!   bottom-right corner behind the same edge.
//! - `SlideWipe` (QT3): the colour rises from the bottom edge to the top,
//!   and leaves by the top edge.
//! - `BlindsWipe` (QT3): `BLINDS` bars, one to a band of the canvas, each
//!   growing down from its band's top until the bands are full; then each
//!   leaves the same way, its top edge going down.
//! - `ShutterWipe` (QT3): two halves come in from the left and right edges
//!   and meet in the middle; then they part up and down.
//!
//! It is drawn over everything but the watermark (`Scene::wipes`, after the
//! progress bar), and never while the plan's hook is shown: a wipe that
//! would start before the hook ends is not drawn at all.

use offcut_types::{OutMs, TransitionId};

use crate::Scene;
use crate::display_list::{DrawCmd, PathEl, Rgba};
use crate::easing::{IN_OUT, bezier};
use crate::events::EventTrack;
use crate::safe_area::{CANVAS_HEIGHT, CANVAS_WIDTH};

/// How long the shape takes to cover the canvas (assumption, CP 3).
pub const WIPE_IN_MS: u32 = 180;
/// How long the canvas stays covered, centred on the word's start.
pub const WIPE_HOLD_MS: u32 = 40;
/// How long the shape takes to leave.
pub const WIPE_OUT_MS: u32 = 180;

/// A quarter circle as one cubic: its control points lie this share of the
/// radius from its ends.
const ARC: f32 = 0.552_284_8;

/// One wipe: over the program instant `at` (its word's start), in `color`.
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Track {
    pub at: OutMs,
    pub wipe: TransitionId,
    pub color: Rgba,
}

/// The item's wipe at the program time its word starts.
pub fn layout(at: OutMs, wipe: TransitionId, color: Rgba) -> Track {
    Track { at, wipe, color }
}

/// Where a wipe is at an instant.
#[derive(Clone, Copy, Debug, PartialEq)]
pub enum Phase {
    /// Coming in: this share of the way to covering the canvas, above 0.
    In(f32),
    /// The canvas is covered.
    Held,
    /// Leaving: this share of the way out, below 1.
    Out(f32),
}

impl Track {
    /// The instant the shape starts to grow: nothing is drawn at it or
    /// before it.
    pub fn from(&self) -> OutMs {
        OutMs::new(self.at.get().saturating_sub(WIPE_HOLD_MS / 2 + WIPE_IN_MS))
    }

    /// The first instant after the wipe: nothing is drawn from it on.
    pub fn until(&self) -> OutMs {
        let after = WIPE_HOLD_MS - WIPE_HOLD_MS / 2 + WIPE_OUT_MS;
        OutMs::new(self.at.get().saturating_add(after))
    }

    /// The wipe's phase at `t`; `None` outside `(from, until)`.
    pub fn phase_at(&self, t: OutMs) -> Option<Phase> {
        // Relative to the word's start, so a word in the clip's first 200 ms
        // is met by a wipe already on its way.
        let since = i64::from(t.get()) - i64::from(self.at.get());
        let (before, after) = (
            i64::from(WIPE_HOLD_MS / 2),
            i64::from(WIPE_HOLD_MS - WIPE_HOLD_MS / 2),
        );
        let (grow, leave) = (i64::from(WIPE_IN_MS), i64::from(WIPE_OUT_MS));
        if since <= -before - grow || since >= after + leave || t <= self.from() {
            None
        } else if since < -before {
            let passed = (since + before + grow) as f32 / grow as f32;
            Some(Phase::In(bezier(IN_OUT, passed.clamp(0.0, 1.0))))
        } else if since <= after {
            Some(Phase::Held)
        } else {
            let passed = (since - after) as f32 / leave as f32;
            Some(Phase::Out(bezier(IN_OUT, passed.clamp(0.0, 1.0))))
        }
    }
}

/// How many bars a `BlindsWipe` has (assumption, QT3).
pub const BLINDS: u16 = 6;

/// The whole canvas, clockwise from its top-left corner.
fn canvas() -> Vec<PathEl> {
    vec![
        PathEl::MoveTo(0.0, 0.0),
        PathEl::LineTo(CANVAS_WIDTH, 0.0),
        PathEl::LineTo(CANVAS_WIDTH, CANVAS_HEIGHT),
        PathEl::LineTo(0.0, CANVAS_HEIGHT),
        PathEl::Close,
    ]
}

/// The radius at which a circle about the canvas' centre covers its corners.
fn reach() -> f32 {
    (CANVAS_WIDTH / 2.0).hypot(CANVAS_HEIGHT / 2.0)
}

/// A circle of `radius` about the canvas' centre: clockwise, or the other
/// way round when it is a hole in a clockwise shape (the fill is non-zero).
fn circle(radius: f32, hole: bool) -> Vec<PathEl> {
    let (cx, cy, r) = (CANVAS_WIDTH / 2.0, CANVAS_HEIGHT / 2.0, radius);
    let k = r * ARC;
    // The four points of the compass, clockwise on the screen from the top.
    let (top, right, bottom, left) = ((cx, cy - r), (cx + r, cy), (cx, cy + r), (cx - r, cy));
    if hole {
        vec![
            PathEl::MoveTo(top.0, top.1),
            PathEl::CurveTo(cx - k, cy - r, cx - r, cy - k, left.0, left.1),
            PathEl::CurveTo(cx - r, cy + k, cx - k, cy + r, bottom.0, bottom.1),
            PathEl::CurveTo(cx + k, cy + r, cx + r, cy + k, right.0, right.1),
            PathEl::CurveTo(cx + r, cy - k, cx + k, cy - r, top.0, top.1),
            PathEl::Close,
        ]
    } else {
        vec![
            PathEl::MoveTo(top.0, top.1),
            PathEl::CurveTo(cx + k, cy - r, cx + r, cy - k, right.0, right.1),
            PathEl::CurveTo(cx + r, cy + k, cx + k, cy + r, bottom.0, bottom.1),
            PathEl::CurveTo(cx - k, cy + r, cx - r, cy + k, left.0, left.1),
            PathEl::CurveTo(cx - r, cy - k, cx - k, cy - r, top.0, top.1),
            PathEl::Close,
        ]
    }
}

/// The part of the canvas on the top-left side of the edge at `c`, where a
/// point's place across the sweep is `x / width + y / height` (0 at the
/// top-left corner, 1 on the other diagonal, 2 at the bottom-right corner).
fn before_edge(c: f32) -> Vec<PathEl> {
    let (w, h) = (CANVAS_WIDTH, CANVAS_HEIGHT);
    if c >= 2.0 {
        canvas()
    } else if c <= 1.0 {
        vec![
            PathEl::MoveTo(0.0, 0.0),
            PathEl::LineTo(c * w, 0.0),
            PathEl::LineTo(0.0, c * h),
            PathEl::Close,
        ]
    } else {
        vec![
            PathEl::MoveTo(0.0, 0.0),
            PathEl::LineTo(w, 0.0),
            PathEl::LineTo(w, (c - 1.0) * h),
            PathEl::LineTo((c - 1.0) * w, h),
            PathEl::LineTo(0.0, h),
            PathEl::Close,
        ]
    }
}

/// The part of the canvas on the bottom-right side of the edge at `c`.
fn after_edge(c: f32) -> Vec<PathEl> {
    let (w, h) = (CANVAS_WIDTH, CANVAS_HEIGHT);
    if c <= 0.0 {
        canvas()
    } else if c < 1.0 {
        vec![
            PathEl::MoveTo(c * w, 0.0),
            PathEl::LineTo(w, 0.0),
            PathEl::LineTo(w, h),
            PathEl::LineTo(0.0, h),
            PathEl::LineTo(0.0, c * h),
            PathEl::Close,
        ]
    } else {
        vec![
            PathEl::MoveTo(w, (c - 1.0) * h),
            PathEl::LineTo(w, h),
            PathEl::LineTo((c - 1.0) * w, h),
            PathEl::Close,
        ]
    }
}

/// The canvas' rows from `top` to `bottom`, each a share of its height:
/// clockwise; nothing when there is no row between them.
fn band(top: f32, bottom: f32) -> Vec<PathEl> {
    let (w, h) = (CANVAS_WIDTH, CANVAS_HEIGHT);
    let (top, bottom) = (top.clamp(0.0, 1.0), bottom.clamp(0.0, 1.0));
    if bottom <= top {
        return Vec::new();
    }
    vec![
        PathEl::MoveTo(0.0, top * h),
        PathEl::LineTo(w, top * h),
        PathEl::LineTo(w, bottom * h),
        PathEl::LineTo(0.0, bottom * h),
        PathEl::Close,
    ]
}

/// The canvas' columns from `left` to `right`, each a share of its width.
fn column(left: f32, right: f32) -> Vec<PathEl> {
    let (w, h) = (CANVAS_WIDTH, CANVAS_HEIGHT);
    let (left, right) = (left.clamp(0.0, 1.0), right.clamp(0.0, 1.0));
    if right <= left {
        return Vec::new();
    }
    vec![
        PathEl::MoveTo(left * w, 0.0),
        PathEl::LineTo(right * w, 0.0),
        PathEl::LineTo(right * w, h),
        PathEl::LineTo(left * w, h),
        PathEl::Close,
    ]
}

/// `BLINDS` bars, one to a band of the canvas: each covers its band from
/// `from` to `to`, shares of the band's height.
fn blinds(from: f32, to: f32) -> Vec<PathEl> {
    let bands = f32::from(BLINDS);
    let mut bars = Vec::new();
    for i in 0..BLINDS {
        let top = f32::from(i);
        bars.extend(band((top + from) / bands, (top + to) / bands));
    }
    bars
}

/// The shape of `wipe` in `phase`, in logical pixels of the canvas; empty
/// when nothing of it is left.
pub fn path(wipe: TransitionId, phase: Phase) -> Vec<PathEl> {
    match phase {
        Phase::Held => canvas(),
        Phase::In(share) => match wipe {
            TransitionId::CircleWipe => circle(reach() * share, false),
            TransitionId::DiagonalWipe => before_edge(2.0 * share),
            // The three of QT3 are made of pieces that meet edge to edge when
            // the canvas is covered: covered, they are the canvas itself.
            TransitionId::SlideWipe | TransitionId::BlindsWipe | TransitionId::ShutterWipe
                if share >= 1.0 =>
            {
                canvas()
            }
            TransitionId::SlideWipe => band(1.0 - share, 1.0),
            TransitionId::BlindsWipe => blinds(0.0, share),
            TransitionId::ShutterWipe => {
                let mut halves = column(0.0, share / 2.0);
                halves.extend(column(1.0 - share / 2.0, 1.0));
                halves
            }
        },
        Phase::Out(share) if share >= 1.0 => Vec::new(),
        Phase::Out(share) => match wipe {
            TransitionId::CircleWipe => {
                let mut ring = canvas();
                if share > 0.0 {
                    ring.extend(circle(reach() * share, true));
                }
                ring
            }
            TransitionId::DiagonalWipe => after_edge(2.0 * share),
            TransitionId::SlideWipe | TransitionId::BlindsWipe | TransitionId::ShutterWipe
                if share <= 0.0 =>
            {
                canvas()
            }
            TransitionId::SlideWipe => band(0.0, 1.0 - share),
            TransitionId::BlindsWipe => blinds(share, 1.0),
            TransitionId::ShutterWipe => {
                let half = (1.0 - share) / 2.0;
                let mut halves = band(0.0, half);
                halves.extend(band(1.0 - half, 1.0));
                halves
            }
        },
    }
}

/// Adds the wipe's shape at `t`: one filled path; nothing outside its time.
pub fn draw(track: &Track, t: OutMs, out: &mut Vec<DrawCmd>) {
    let Some(phase) = track.phase_at(t) else {
        return;
    };
    let path = path(track.wipe, phase);
    if path.is_empty() || matches!(phase, Phase::In(share) if share <= 0.0) {
        return;
    }
    out.push(DrawCmd::FillPath {
        path,
        color: track.color,
    });
}

impl Scene {
    /// The wipes of the frame at `t`, in logical pixels: after the progress
    /// bar and before the watermark, so over everything else (`frame_at`,
    /// `compose`). A wipe that would start while the plan's hook is shown
    /// (before `hook_until`) is not drawn at any instant.
    pub(crate) fn wipes(&self, t: OutMs, cmds: &mut Vec<DrawCmd>) {
        for track in &self.tracks {
            if let EventTrack::Transition(wipe) = track
                && !self.hooked(wipe.from())
            {
                draw(wipe, t, cmds);
            }
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    const INK: Rgba = Rgba::opaque([250, 204, 21]);

    fn track(wipe: TransitionId) -> Track {
        layout(OutMs::new(5_000), wipe, INK)
    }

    /// The points a path goes through or is pulled towards.
    fn points(path: &[PathEl]) -> Vec<(f32, f32)> {
        let mut points = Vec::new();
        for el in path {
            match *el {
                PathEl::MoveTo(x, y) | PathEl::LineTo(x, y) => points.push((x, y)),
                PathEl::QuadTo(a, b, x, y) => points.extend([(a, b), (x, y)]),
                PathEl::CurveTo(a, b, c, d, x, y) => points.extend([(a, b), (c, d), (x, y)]),
                PathEl::Close => {}
            }
        }
        points
    }

    fn drawn(track: &Track, t: u32) -> Vec<DrawCmd> {
        let mut out = Vec::new();
        draw(track, OutMs::new(t), &mut out);
        out
    }

    #[test]
    fn a_wipe_is_drawn_from_200_ms_before_its_word_to_200_ms_after() {
        for wipe in TransitionId::ALL {
            let track = track(wipe);
            assert_eq!((track.from().get(), track.until().get()), (4_800, 5_200));
            for t in [0, 4_000, 4_799, 4_800, 5_200, 5_201, 5_220, 9_000] {
                assert!(drawn(&track, t).is_empty(), "{wipe:?} at {t}");
            }
            for t in 4_801..5_200 {
                let cmds = drawn(&track, t);
                let [DrawCmd::FillPath { path, color }] = cmds.as_slice() else {
                    panic!("{wipe:?} at {t}: one filled path: {cmds:?}");
                };
                assert_eq!(*color, INK);
                assert!(path.len() >= 4, "{wipe:?} at {t}");
                assert!(matches!(path.last(), Some(PathEl::Close)));
                for (x, y) in points(path) {
                    assert!(x.is_finite() && y.is_finite(), "{wipe:?} at {t}");
                }
            }
        }
    }

    #[test]
    fn the_canvas_is_covered_for_40_ms_about_the_word_s_start() {
        for wipe in TransitionId::ALL {
            let track = track(wipe);
            for t in 4_980..=5_020 {
                assert_eq!(track.phase_at(OutMs::new(t)), Some(Phase::Held), "{t}");
                let cmds = drawn(&track, t);
                let [DrawCmd::FillPath { path, .. }] = cmds.as_slice() else {
                    panic!("{wipe:?} at {t}");
                };
                assert_eq!(*path, canvas(), "{wipe:?} at {t}");
            }
            assert!(matches!(
                track.phase_at(OutMs::new(4_979)),
                Some(Phase::In(_))
            ));
            assert!(matches!(
                track.phase_at(OutMs::new(5_021)),
                Some(Phase::Out(_))
            ));
        }
    }

    #[test]
    fn it_comes_in_and_leaves_without_a_jump() {
        let track = track(TransitionId::CircleWipe);
        let (mut last_in, mut last_out) = (0.0_f32, 0.0_f32);
        for t in 4_801..4_980 {
            let Some(Phase::In(share)) = track.phase_at(OutMs::new(t)) else {
                panic!("coming in at {t}");
            };
            assert!(share >= last_in && share - last_in < 0.02, "{t}: {share}");
            last_in = share;
        }
        assert!(last_in > 0.99, "{last_in}");
        for t in 5_021..5_200 {
            let Some(Phase::Out(share)) = track.phase_at(OutMs::new(t)) else {
                panic!("leaving at {t}");
            };
            assert!(share >= last_out && share - last_out < 0.02, "{t}: {share}");
            last_out = share;
        }
        assert!(last_out > 0.99 && last_out < 1.0, "{last_out}");
    }

    #[test]
    fn the_circle_grows_from_the_centre_to_the_corners_and_a_hole_follows_it() {
        let (cx, cy) = (CANVAS_WIDTH / 2.0, CANVAS_HEIGHT / 2.0);
        // Coming in: every point of the circle is its radius from the centre.
        for share in [0.1, 0.5, 1.0] {
            let path = path(TransitionId::CircleWipe, Phase::In(share));
            let on_circle: Vec<(f32, f32)> = path
                .iter()
                .filter_map(|el| match *el {
                    PathEl::MoveTo(x, y) | PathEl::CurveTo(_, _, _, _, x, y) => Some((x, y)),
                    PathEl::LineTo(..) | PathEl::QuadTo(..) | PathEl::Close => None,
                })
                .collect();
            assert_eq!(on_circle.len(), 5);
            for (x, y) in on_circle {
                let r = (x - cx).hypot(y - cy);
                assert!((r - reach() * share).abs() < 0.01, "{share}: {r}");
            }
        }
        // At the full share the circle reaches the canvas' corners.
        assert!((reach() - (0.0 - cx).hypot(0.0 - cy)).abs() < 0.01);
        assert!((reach() - (CANVAS_WIDTH - cx).hypot(CANVAS_HEIGHT - cy)).abs() < 0.01);
        // Leaving: the canvas, then a hole wound the other way.
        let ring = path(TransitionId::CircleWipe, Phase::Out(0.5));
        assert_eq!(ring[..5], canvas()[..]);
        assert_eq!(ring.len(), 5 + 6);
        let hole = circle(reach() * 0.5, true);
        assert_eq!(ring[5..], hole[..]);
        // The hole runs the other way round: its second point is on the left.
        let PathEl::CurveTo(_, _, _, _, x, _) = hole[1] else {
            panic!("a curve");
        };
        assert!(x < cx);
        assert!(path(TransitionId::CircleWipe, Phase::Out(1.0)).is_empty());
    }

    #[test]
    fn the_diagonal_comes_in_by_the_top_left_and_leaves_by_the_bottom_right() {
        let (w, h) = (CANVAS_WIDTH, CANVAS_HEIGHT);
        let across = |(x, y): (f32, f32)| x / w + y / h;
        for share in [0.05, 0.3, 0.5, 0.8, 0.99] {
            let c = 2.0 * share;
            // Coming in: every point is on the top-left side of the edge, inside the canvas.
            for point in points(&path(TransitionId::DiagonalWipe, Phase::In(share))) {
                assert!(across(point) <= c + 1e-4, "{share}: {point:?}");
                assert!((0.0..=w).contains(&point.0) && (0.0..=h).contains(&point.1));
            }
            // Leaving: every point is on the bottom-right side.
            for point in points(&path(TransitionId::DiagonalWipe, Phase::Out(share))) {
                assert!(across(point) >= c - 1e-4, "{share}: {point:?}");
                assert!((0.0..=w).contains(&point.0) && (0.0..=h).contains(&point.1));
            }
        }
        // Half way in the edge is the other diagonal: the top-left triangle.
        assert_eq!(
            path(TransitionId::DiagonalWipe, Phase::In(0.5)),
            [
                PathEl::MoveTo(0.0, 0.0),
                PathEl::LineTo(w, 0.0),
                PathEl::LineTo(0.0, h),
                PathEl::Close
            ]
        );
        assert_eq!(path(TransitionId::DiagonalWipe, Phase::In(1.0)), canvas());
        assert!(path(TransitionId::DiagonalWipe, Phase::Out(1.0)).is_empty());
    }

    #[test]
    fn a_word_in_the_first_200_ms_is_met_by_a_wipe_on_its_way() {
        let track = layout(OutMs::new(100), TransitionId::DiagonalWipe, INK);
        assert_eq!(track.from(), OutMs::new(0));
        assert!(drawn(&track, 0).is_empty());
        assert!(matches!(
            track.phase_at(OutMs::new(1)),
            Some(Phase::In(share)) if share > 0.3
        ));
        assert_eq!(track.phase_at(OutMs::new(100)), Some(Phase::Held));
        assert!(drawn(&track, 300).is_empty());
    }
    /// The three kinds of QT3.
    const NEW: [TransitionId; 3] = [
        TransitionId::SlideWipe,
        TransitionId::BlindsWipe,
        TransitionId::ShutterWipe,
    ];

    /// A path of straight pieces as its sub-paths' corners.
    fn rings(path: &[PathEl]) -> Vec<Vec<(f32, f32)>> {
        let (mut rings, mut ring) = (Vec::new(), Vec::new());
        for el in path {
            match *el {
                PathEl::MoveTo(x, y) | PathEl::LineTo(x, y) => ring.push((x, y)),
                PathEl::QuadTo(..) | PathEl::CurveTo(..) => panic!("straight pieces only"),
                PathEl::Close => rings.push(std::mem::take(&mut ring)),
            }
        }
        assert!(ring.is_empty(), "every sub-path is closed");
        rings
    }

    /// The area a path of straight pieces fills: its sub-paths' areas added.
    fn area(path: &[PathEl]) -> f32 {
        rings(path)
            .iter()
            .map(|ring| {
                let twice: f32 = (0..ring.len())
                    .map(|i| {
                        let (a, b) = (ring[i], ring[(i + 1) % ring.len()]);
                        a.0 * b.1 - b.0 * a.1
                    })
                    .sum();
                twice.abs() / 2.0
            })
            .sum()
    }

    /// A ring's box: left, top, right, bottom.
    fn bounds(ring: &[(f32, f32)]) -> (f32, f32, f32, f32) {
        let fold = |pick: fn(&(f32, f32)) -> f32, least: bool| {
            ring.iter()
                .map(pick)
                .fold(if least { f32::MAX } else { f32::MIN }, |a, b| {
                    if least { a.min(b) } else { a.max(b) }
                })
        };
        (
            fold(|p| p.0, true),
            fold(|p| p.1, true),
            fold(|p| p.0, false),
            fold(|p| p.1, false),
        )
    }

    fn near(a: (f32, f32, f32, f32), b: (f32, f32, f32, f32)) -> bool {
        (a.0 - b.0).abs() < 0.01
            && (a.1 - b.1).abs() < 0.01
            && (a.2 - b.2).abs() < 0.01
            && (a.3 - b.3).abs() < 0.01
    }

    #[test]
    fn the_three_of_qt3_cover_as_much_of_the_canvas_as_their_share_says() {
        let whole = CANVAS_WIDTH * CANVAS_HEIGHT;
        for wipe in NEW {
            for share in [0.01, 0.25, 0.5, 0.75, 0.99] {
                let coming = path(wipe, Phase::In(share));
                let leaving = path(wipe, Phase::Out(share));
                assert!(
                    (area(&coming) - whole * share).abs() < whole * 1e-4,
                    "{wipe:?} in {share}"
                );
                assert!(
                    (area(&leaving) - whole * (1.0 - share)).abs() < whole * 1e-4,
                    "{wipe:?} out {share}"
                );
                for (x, y) in points(&coming).into_iter().chain(points(&leaving)) {
                    assert!((0.0..=CANVAS_WIDTH).contains(&x), "{wipe:?} {share}: {x}");
                    assert!((0.0..=CANVAS_HEIGHT).contains(&y), "{wipe:?} {share}: {y}");
                }
            }
            // Covered, each is the canvas itself: no seam where its pieces meet.
            assert_eq!(path(wipe, Phase::In(1.0)), canvas(), "{wipe:?}");
            assert_eq!(path(wipe, Phase::Out(0.0)), canvas(), "{wipe:?}");
            assert!(path(wipe, Phase::Out(1.0)).is_empty(), "{wipe:?}");
        }
    }

    #[test]
    fn the_slide_rises_from_the_bottom_and_leaves_by_the_top() {
        let (w, h) = (CANVAS_WIDTH, CANVAS_HEIGHT);
        let coming = rings(&path(TransitionId::SlideWipe, Phase::In(0.25)));
        let [ring] = coming.as_slice() else {
            panic!("one piece: {coming:?}");
        };
        assert!(near(bounds(ring), (0.0, 0.75 * h, w, h)));
        let leaving = rings(&path(TransitionId::SlideWipe, Phase::Out(0.25)));
        let [ring] = leaving.as_slice() else {
            panic!("one piece: {leaving:?}");
        };
        assert!(near(bounds(ring), (0.0, 0.0, w, 0.75 * h)));
    }

    #[test]
    fn the_blinds_are_bars_that_fill_their_bands_from_the_top_and_leave_downwards() {
        let (w, h) = (CANVAS_WIDTH, CANVAS_HEIGHT);
        let band = h / f32::from(BLINDS);
        let coming = rings(&path(TransitionId::BlindsWipe, Phase::In(0.5)));
        assert_eq!(coming.len(), usize::from(BLINDS));
        for (i, ring) in coming.iter().enumerate() {
            let top = band * i as f32;
            assert!(near(bounds(ring), (0.0, top, w, top + band / 2.0)), "{i}");
        }
        let leaving = rings(&path(TransitionId::BlindsWipe, Phase::Out(0.25)));
        assert_eq!(leaving.len(), usize::from(BLINDS));
        for (i, ring) in leaving.iter().enumerate() {
            let top = band * i as f32;
            assert!(
                near(bounds(ring), (0.0, top + band / 4.0, w, top + band)),
                "{i}"
            );
        }
    }

    #[test]
    fn the_shutter_closes_from_the_sides_and_parts_up_and_down() {
        let (w, h) = (CANVAS_WIDTH, CANVAS_HEIGHT);
        let coming = rings(&path(TransitionId::ShutterWipe, Phase::In(0.5)));
        let [left, right] = coming.as_slice() else {
            panic!("two halves: {coming:?}");
        };
        assert!(near(bounds(left), (0.0, 0.0, 0.25 * w, h)));
        assert!(near(bounds(right), (0.75 * w, 0.0, w, h)));
        let leaving = rings(&path(TransitionId::ShutterWipe, Phase::Out(0.5)));
        let [upper, lower] = leaving.as_slice() else {
            panic!("two halves: {leaving:?}");
        };
        assert!(near(bounds(upper), (0.0, 0.0, w, 0.25 * h)));
        assert!(near(bounds(lower), (0.0, 0.75 * h, w, h)));
    }
}
