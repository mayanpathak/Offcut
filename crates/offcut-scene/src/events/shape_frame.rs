//! ShapeFrame (v6.6bimplementation D-684; Prompt 323): for a stretch the
//! speaker is framed in a circle or a rounded square over a soft background.
//! It draws nothing in any zone: over its span the frame's one video is
//! drawn smaller, inside the shape, over a blurred fill of the same picture,
//! and every caption, item and mark is drawn as on any frame.
//!
//! The frame enters from the full picture over `SHAPE_IN_MS` on `OUT`, and
//! leaves the same way before its span ends: at the span's first instant and
//! from its last on, the list is the list of the same scene without the
//! item, value for value (the renderer's first path).
//!
//! `apply` works on a frame's finished list, as the opening reveal does
//! (`reveal.rs`): a list that starts with its one video (a Single frame) has
//! that video replaced by a `Backdrop` and the video with a `mask`, which is
//! the renderer's fourth shape (`offcut-render/src/mask.rs`, D-683). A
//! stage's list starts with its fill and is left as it is; and a shape frame
//! whose span is not inside one Single shot has no track at all
//! (`Scene::keep_shape_frames_in_single_shots`), nor has one on a device
//! without the mask's pass (`Scene::without_mask`): not drawn, not counted.

use offcut_types::{OutMs, OutSpan, ShapeId};

use crate::Scene;
use crate::display_list::{CropRect, DrawCmd, PathEl, Rect, Rgba};
use crate::easing::{OUT, bezier};
use crate::events::EventTrack;
use crate::reveal::REVEAL_MS;

/// The side of the shape's square, as a share of the canvas' width (D-684).
pub const SHAPE_WIDTH: f32 = 0.86;
/// Where the square's centre is, as a share of the canvas' height (D-684:
/// the upper two thirds).
pub const SHAPE_CENTRE_Y: f32 = 0.40;
/// How far down the shape's centre may go for a low head, as a share of the
/// height (D-1229): the square it takes from the picture (9/16 of the height)
/// then ends with the picture.
pub const SHAPE_LOWEST_Y: f32 = 1.0 - 9.0 / 32.0;
/// How long the frame takes to go into its shape, and to come back
/// (D-684).
pub const SHAPE_IN_MS: u32 = 200;
/// The corners of the rounded square, as a share of its side (assumption,
/// CP 3).
pub const SHAPE_ROUND: f32 = 0.16;
/// Where the square is taken from the picture: its centre, as a share of
/// the picture's height. A speaker's face is above the middle (assumption,
/// CP 3).
pub const SHAPE_FACE_Y: f32 = 0.40;
/// A circle's quarter as one curve: how far its handles reach, as a share
/// of the radius.
const ARC: f32 = 0.552_284_8;

/// One shape frame: over `span` (the anchors' program time), in `shape`.
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Track {
    pub span: OutSpan,
    pub shape: ShapeId,
    /// How much lower than `SHAPE_CENTRE_Y` and `SHAPE_FACE_Y` the shape at
    /// rest stands and is taken from the picture, as a share of the height:
    /// 0.0 but for a low head on a new background (D-1229).
    pub lower: f32,
}

/// The item's frame over its program span.
pub fn layout(shape: ShapeId, span: OutSpan) -> Track {
    Track {
        span,
        shape,
        lower: 0.0,
    }
}

impl Track {
    /// How far the frame is into its shape at `t`: 0.0 the full picture
    /// (before the span, at its first instant and from its end), 1.0 the
    /// shape at rest. A span shorter than two entrances goes half way in
    /// time and comes back.
    pub fn share_at(&self, t: OutMs) -> f32 {
        let (start, end, t) = (self.span.start.get(), self.span.end.get(), t.get());
        if t <= start || t >= end {
            return 0.0;
        }
        let ramp = SHAPE_IN_MS.min((end - start) / 2).max(1) as f32;
        let passed = (t - start) as f32 / ramp;
        let left = (end - t) as f32 / ramp;
        bezier(OUT, passed.min(left).clamp(0.0, 1.0))
    }

    /// Whether the frame at `t` is drawn in the shape.
    pub fn holds(&self, t: OutMs) -> bool {
        self.share_at(t) > 0.0
    }

    /// The frame starting no earlier than `open`: one whose span is over
    /// by then is never drawn.
    #[must_use]
    pub fn not_before(mut self, open: OutMs) -> Track {
        self.span.start = self.span.start.max(open);
        self
    }

    /// The frame round a head whose middle is at `centre` of the height
    /// (V6.11.1, D-1229), never higher than any other. The shape is taken
    /// from the same height that it stands at, and is smaller than what it
    /// shows: what is above its centre goes down, so the hair never rises
    /// into the captions over it.
    #[must_use]
    pub fn around(mut self, centre: Option<f32>) -> Track {
        if let Some(centre) = centre {
            self.lower = centre.clamp(SHAPE_FACE_Y, SHAPE_LOWEST_Y) - SHAPE_FACE_Y;
        }
        self
    }
}

/// Nothing: the frame's video is drawn in the shape by `apply`.
pub fn draw(track: &Track, t: OutMs, out: &mut Vec<DrawCmd>) {
    let _ = (track, t, out);
}

/// Where the video is drawn `share` of the way into its shape on a canvas
/// of `canvas` output pixels, on whole pixels: the whole canvas at 0.0; at
/// 1.0 a square of `SHAPE_WIDTH` of the width, centred across it and at
/// `SHAPE_CENTRE_Y` of the height.
pub fn placed(share: f32, canvas: (f32, f32)) -> Rect {
    let side = (canvas.0 * SHAPE_WIDTH).round();
    let left = ((canvas.0 - side) / 2.0).round();
    let top = (canvas.1 * SHAPE_CENTRE_Y - side / 2.0)
        .round()
        .clamp(0.0, (canvas.1 - side).max(0.0));
    let between = |from: f32, to: f32| (from + (to - from) * share).round();
    let (x, y) = (between(0.0, left), between(0.0, top));
    Rect {
        x,
        y,
        w: between(canvas.0, left + side) - x,
        h: between(canvas.1, top + side) - y,
    }
}

/// The part of the picture `src` (what the frame shows on the whole canvas)
/// that is drawn in `dst` `share` of the way into the shape: as wide as
/// `src`, as high as `dst`'s shape asks (so the picture is never stretched),
/// its centre going from the picture's middle to `SHAPE_FACE_Y` of its
/// height, never outside `src`.
pub fn part(src: CropRect, dst: Rect, share: f32) -> CropRect {
    let h = (src.w * dst.h / dst.w).min(src.h);
    let centre = src.h * (0.5 + (SHAPE_FACE_Y - 0.5) * share);
    let y = (centre - h / 2.0).clamp(0.0, src.h - h);
    CropRect {
        y: src.y + y,
        h,
        ..src
    }
}

/// The mask of `shape` over `dst`, `share` of the way in: `dst` with round
/// corners, from square corners at 0.0 to the shape's at 1.0 (a circle's
/// are half its side).
pub fn mask(shape: ShapeId, dst: Rect, share: f32) -> Vec<PathEl> {
    let side = dst.w.min(dst.h);
    let most = match shape {
        ShapeId::Circle => side / 2.0,
        ShapeId::Rounded => side * SHAPE_ROUND,
    };
    let r = (most * share).clamp(0.0, side / 2.0);
    let k = r * (1.0 - ARC);
    let (x0, y0, x1, y1) = (dst.x, dst.y, dst.x + dst.w, dst.y + dst.h);
    vec![
        PathEl::MoveTo(x0 + r, y0),
        PathEl::LineTo(x1 - r, y0),
        PathEl::CurveTo(x1 - k, y0, x1, y0 + k, x1, y0 + r),
        PathEl::LineTo(x1, y1 - r),
        PathEl::CurveTo(x1, y1 - k, x1 - k, y1, x1 - r, y1),
        PathEl::LineTo(x0 + r, y1),
        PathEl::CurveTo(x0 + k, y1, x0, y1 - k, x0, y1 - r),
        PathEl::LineTo(x0, y0 + r),
        PathEl::CurveTo(x0, y0 + k, x0 + k, y0, x0 + r, y0),
        PathEl::Close,
    ]
}

/// The shape frame on the finished list `cmds` of the frame at `t` (in
/// output pixels, on a canvas of `canvas`). A list that starts with its one
/// video, unmasked: a blurred fill of that video's picture (`plain` where
/// the device has no blur) is put first, and the video is drawn in the
/// shape's place, the part of its picture that fits it, under the shape's
/// mask. Any other list (a stage's starts with its fill), and any list
/// outside the frame's time, is left as it is.
pub fn apply(track: &Track, t: OutMs, cmds: &mut Vec<DrawCmd>, canvas: (f32, f32), plain: Rgba) {
    let share = track.share_at(t);
    if share <= 0.0 {
        return;
    }
    let Some(DrawCmd::Video {
        src,
        dst,
        mask: masked @ None,
        ..
    }) = cmds.first_mut()
    else {
        return;
    };
    let fill = DrawCmd::Backdrop {
        src: *src,
        blur: true,
        plain,
    };
    let mut place = placed(share, canvas);
    let mut shown = part(*src, place, share);
    if track.lower > 0.0 {
        let (room, rows) = (canvas.1 - place.h, src.y + src.h - shown.h);
        place.y = (place.y + (canvas.1 * track.lower * share).round()).min(room);
        shown.y = (shown.y + src.h * track.lower * share).min(rows);
    }
    *src = shown;
    *dst = place;
    *masked = Some(mask(track.shape, place, share));
    cmds.insert(0, fill);
}

/// V6.7 part T (P356, F2 of the 14 December report: `0028`'s circle opened
/// on the empty wall between two people): a shape frame opens only on a
/// crop that holds a face. The Single shot its span starts in follows a
/// face (its key has the face's zone); a crop with no face (the centre crop
/// of footage, a wall) has none, and the frame is neither drawn nor counted.
fn on_a_face(video: &crate::video::Track, shape: &Track) -> bool {
    let Some((keys, _)) = video.framed() else {
        return true;
    };
    video
        .shot_at(shape.span.start)
        .and_then(|shot| keys.get(shot))
        .is_some_and(|key| key.zone.is_some())
}

impl Scene {
    /// Whether the scene holds a shape frame: its frames may hold a masked
    /// video, which the renderer's mask is made ready for.
    pub fn masked(&self) -> bool {
        self.tracks
            .iter()
            .any(|track| matches!(track, EventTrack::ShapeFrame(_)))
    }

    /// The scene on a device without the mask's pass (`Renderer::has_mask`
    /// false once asked): no shape frame is drawn or counted (plan §15.5).
    #[must_use]
    pub fn without_mask(mut self) -> Scene {
        self.tracks
            .retain(|track| !matches!(track, EventTrack::ShapeFrame(_)));
        self
    }

    /// A shape frame stays only when every frame of its span is of one
    /// Single shot of the path the crop follows (D-684): one that touches a
    /// shot shown whole or split, or that crosses a cut, is neither drawn
    /// nor counted. Without a path every frame is of the one Single shot.
    pub(crate) fn keep_shape_frames_in_single_shots(&mut self) {
        if !self.masked() || self.video.framed().is_none() {
            return;
        }
        let video = &self.video;
        let step = 1_000 / offcut_types::OUTPUT_FPS;
        let in_one_shot = |shape: &Track| {
            let (start, end) = (shape.span.start.get(), shape.span.end.get());
            let shot = video.shot_at(shape.span.start);
            (start..end)
                .step_by(step.max(1) as usize)
                .chain([end.saturating_sub(1).max(start)])
                .map(OutMs::new)
                .all(|t| video.stage_at(t).is_none() && video.shot_at(t) == shot)
        };
        self.tracks.retain(|track| {
            if let EventTrack::ShapeFrame(shape) = track {
                // V6.7 part T (P356, F2): …and only on a crop that holds a face.
                in_one_shot(shape) && on_a_face(video, shape)
            } else {
                true
            }
        });
    }

    /// The last step of a frame's list (`frame_at`, `compose`), after the
    /// reveal: the shape frame on it, when one holds the frame at `t`.
    pub(crate) fn shape_frame(&self, t: OutMs, cmds: &mut Vec<DrawCmd>) {
        // The opening reveal plays whole first (its frost is the frame's):
        // a shape that would start inside it starts at its end.
        let open = OutMs::new(if self.reveals() { REVEAL_MS } else { 0 });
        for track in &self.tracks {
            if let EventTrack::ShapeFrame(shape) = track {
                let shape = shape.not_before(open).around(self.low_head());
                if shape.holds(t) {
                    apply(&shape, t, cmds, self.canvas, self.theme.panel);
                    return;
                }
            }
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    const CANVAS: (f32, f32) = (1080.0, 1920.0);

    fn span(start: u32, end: u32) -> OutSpan {
        OutSpan::new(OutMs::new(start), OutMs::new(end)).unwrap()
    }

    fn at(track: &Track, t: u32) -> f32 {
        track.share_at(OutMs::new(t))
    }

    fn crop() -> CropRect {
        CropRect {
            x: 656.25,
            y: 0.0,
            w: 607.5,
            h: 1080.0,
        }
    }

    #[test]
    fn the_frame_goes_in_over_200_ms_holds_and_is_back_by_its_end() {
        let track = layout(ShapeId::Circle, span(1_000, 3_000));
        assert_eq!(at(&track, 0), 0.0);
        assert_eq!(at(&track, 1_000), 0.0);
        assert!(at(&track, 1_001) > 0.0);
        assert_eq!(at(&track, 1_000 + SHAPE_IN_MS), 1.0);
        assert_eq!(at(&track, 2_000), 1.0);
        assert_eq!(at(&track, 3_000 - SHAPE_IN_MS), 1.0);
        assert!(at(&track, 2_999) > 0.0 && at(&track, 2_999) < 0.1);
        assert_eq!(at(&track, 3_000), 0.0);
        assert_eq!(at(&track, 9_000), 0.0);
        // In only, then out only, on an ease-out: most of the way in half the time.
        let mut before = 0.0;
        for t in 1_000..=1_000 + SHAPE_IN_MS {
            let now = at(&track, t);
            assert!(now >= before && now <= 1.0, "{t}");
            before = now;
        }
        assert!(at(&track, 1_000 + SHAPE_IN_MS / 2) > 0.5);
        for t in 3_000 - SHAPE_IN_MS..=3_000 {
            let now = at(&track, t);
            assert!(now <= before, "{t}");
            before = now;
        }
        // The way out is the way in, played back.
        assert_eq!(at(&track, 1_050), at(&track, 2_950));
        assert!(track.holds(OutMs::new(1_001)) && !track.holds(OutMs::new(3_000)));
    }

    #[test]
    fn a_span_shorter_than_two_entrances_goes_in_half_its_time_and_back() {
        let short = layout(ShapeId::Rounded, span(1_000, 1_200));
        assert_eq!(at(&short, 1_100), 1.0);
        assert!(at(&short, 1_050) > 0.0 && at(&short, 1_050) < 1.0);
        assert_eq!(at(&short, 1_200), 0.0);
        let none = layout(ShapeId::Rounded, span(1_000, 1_000));
        for t in [999, 1_000, 1_001] {
            assert_eq!(at(&none, t), 0.0);
        }
    }

    #[test]
    fn at_rest_the_video_is_a_square_of_86_percent_centred_at_40_percent() {
        let rest = placed(1.0, CANVAS);
        assert_eq!(
            rest,
            Rect {
                x: 76.0,
                y: 304.0,
                w: 929.0,
                h: 929.0
            }
        );
        assert_eq!(rest.y + rest.h / 2.0, 768.5);
        // The whole canvas at 0, and inside it on whole pixels all the way.
        assert_eq!(
            placed(0.0, CANVAS),
            Rect {
                x: 0.0,
                y: 0.0,
                w: 1080.0,
                h: 1920.0
            }
        );
        let mut last = placed(0.0, CANVAS);
        for step in 0..=100u8 {
            let r = placed(f32::from(step) / 100.0, CANVAS);
            for v in [r.x, r.y, r.w, r.h] {
                assert_eq!(v, v.round(), "{step}");
            }
            assert!(r.x >= 0.0 && r.y >= 0.0 && r.x + r.w <= 1080.0 && r.y + r.h <= 1920.0);
            assert!(r.w <= last.w && r.h <= last.h && r.x >= last.x && r.y >= last.y);
            last = r;
        }
        // The preview's canvas too.
        let small = placed(1.0, (540.0, 960.0));
        assert_eq!(
            (small.x, small.y, small.w, small.h),
            (38.0, 152.0, 464.0, 464.0)
        );
    }

    #[test]
    fn the_picture_is_never_stretched_and_never_leaves_its_part() {
        let src = crop();
        assert_eq!(part(src, placed(0.0, CANVAS), 0.0), src);
        for step in 0..=100u8 {
            let share = f32::from(step) / 100.0;
            let dst = placed(share, CANVAS);
            let shown = part(src, dst, share);
            assert_eq!((shown.x, shown.w), (src.x, src.w), "{step}");
            assert!(shown.y >= src.y && shown.y + shown.h <= src.y + src.h + 1e-3);
            let (picture, place) = (shown.w / shown.h, dst.w / dst.h);
            assert!((picture - place).abs() < 1e-4, "{step}: {picture} {place}");
        }
        // At rest: a square of the part's width, its centre at 40% of the height.
        let rest = part(src, placed(1.0, CANVAS), 1.0);
        assert_eq!(rest.h, src.w);
        assert!((rest.y + rest.h / 2.0 - 1080.0 * SHAPE_FACE_Y).abs() < 1e-3);
    }

    fn corners(path: &[PathEl]) -> Vec<(f32, f32)> {
        path.iter()
            .filter_map(|el| match *el {
                PathEl::MoveTo(x, y) | PathEl::LineTo(x, y) => Some((x, y)),
                PathEl::CurveTo(.., x, y) | PathEl::QuadTo(.., x, y) => Some((x, y)),
                PathEl::Close => None,
            })
            .collect()
    }

    #[test]
    fn the_mask_is_its_rectangle_with_corners_that_round_into_the_shape() {
        let dst = placed(1.0, CANVAS);
        // A circle at rest: every point of the path is the radius from the centre.
        let circle = mask(ShapeId::Circle, dst, 1.0);
        let (cx, cy, r) = (dst.x + dst.w / 2.0, dst.y + dst.h / 2.0, dst.w / 2.0);
        for (x, y) in corners(&circle) {
            let far = ((x - cx).powi(2) + (y - cy).powi(2)).sqrt();
            assert!((far - r).abs() < 1e-2, "{x},{y}: {far}");
        }
        // A rounded square at rest: its corners are 16% of its side.
        let rounded = mask(ShapeId::Rounded, dst, 1.0);
        assert_eq!(
            rounded[0],
            PathEl::MoveTo(dst.x + dst.w * SHAPE_ROUND, dst.y)
        );
        // Every point of either, at any share, is inside the rectangle.
        for shape in ShapeId::ALL {
            for step in 0..=10u8 {
                let share = f32::from(step) / 10.0;
                let dst = placed(share, CANVAS);
                let path = mask(shape, dst, share);
                assert_eq!(path.len(), 10);
                for (x, y) in corners(&path) {
                    assert!(x >= dst.x && x <= dst.x + dst.w, "{shape:?} {step}");
                    assert!(y >= dst.y && y <= dst.y + dst.h, "{shape:?} {step}");
                }
            }
        }
        // At no share the corners are square: the rectangle itself.
        let flat = mask(ShapeId::Circle, placed(0.0, CANVAS), 0.0);
        assert_eq!(flat[0], PathEl::MoveTo(0.0, 0.0));
        assert_eq!(flat[1], PathEl::LineTo(1080.0, 0.0));
    }

    fn video() -> DrawCmd {
        DrawCmd::Video {
            slot: crate::display_list::VideoSlot::Main,
            src: crop(),
            dst: placed(0.0, CANVAS),
            opacity: 1.0,
            mask: None,
        }
    }

    const PANEL: Rgba = Rgba::opaque([16, 16, 20]);

    #[test]
    fn a_single_frame_becomes_a_fill_and_its_video_in_the_shape() {
        let track = layout(ShapeId::Circle, span(1_000, 3_000));
        let bar = DrawCmd::FillRect {
            rect: placed(1.0, CANVAS),
            radius: 0.0,
            color: PANEL,
        };
        let mut cmds = vec![video(), bar.clone()];
        apply(&track, OutMs::new(2_000), &mut cmds, CANVAS, PANEL);
        assert_eq!(cmds.len(), 3);
        assert_eq!(
            cmds[0],
            DrawCmd::Backdrop {
                src: crop(),
                blur: true,
                plain: PANEL
            }
        );
        let dst = placed(1.0, CANVAS);
        assert_eq!(
            cmds[1],
            DrawCmd::Video {
                slot: crate::display_list::VideoSlot::Main,
                src: part(crop(), dst, 1.0),
                dst,
                opacity: 1.0,
                mask: Some(mask(ShapeId::Circle, dst, 1.0)),
            }
        );
        assert_eq!(cmds[2], bar);
        // Outside its time the list is left as it is.
        for t in [0, 1_000, 3_000, 5_000] {
            let mut cmds = vec![video(), bar.clone()];
            apply(&track, OutMs::new(t), &mut cmds, CANVAS, PANEL);
            assert_eq!(cmds, [video(), bar.clone()], "{t}");
        }
    }

    #[test]
    fn round_a_low_head_the_shape_stands_and_is_taken_lower_and_nothing_over_its_middle_rises() {
        let track = layout(ShapeId::Rounded, span(1_000, 3_000));
        let at = |track: &Track, t: u32| {
            let mut cmds = vec![video()];
            apply(track, OutMs::new(t), &mut cmds, CANVAS, PANEL);
            match cmds.pop() {
                Some(DrawCmd::Video { src, dst, .. }) => (src, dst),
                other => panic!("{other:?}"),
            }
        };
        // No low head, or one that is higher: the list is what it was.
        for centre in [None, Some(0.1), Some(SHAPE_FACE_Y)] {
            assert_eq!(track.around(centre), track);
        }
        // The square may end with the picture, and never leaves it.
        for centre in [0.6, 0.67, SHAPE_LOWEST_Y, 1.0] {
            let low = track.around(Some(centre));
            for t in (1_000..=3_000).step_by(20) {
                let (src, dst) = at(&low, t);
                let end = crop().y + crop().h;
                assert!(src.y >= crop().y && src.y + src.h <= end + 1e-2, "{t}");
                assert!(dst.y >= 0.0 && dst.y + dst.h <= CANVAS.1, "{t}");
                // The top row that is shown: on the full picture, and in the shape.
                let full = (src.y - crop().y) / crop().h * CANVAS.1;
                assert!(dst.y >= full - 1.0, "{centre} {t}: {} {full}", dst.y);
            }
            let rest = at(&low, 2_000);
            let middle = (rest.0.y + rest.0.h / 2.0) / crop().h;
            assert!((middle - centre.min(SHAPE_LOWEST_Y)).abs() < 1e-3);
            assert!((rest.1.y + rest.1.h / 2.0 - middle * CANVAS.1).abs() <= 1.0);
        }
    }

    #[test]
    fn a_list_that_does_not_start_with_its_unmasked_video_is_left_as_it_is() {
        let track = layout(ShapeId::Rounded, span(1_000, 3_000));
        let fill = DrawCmd::Backdrop {
            src: crop(),
            blur: true,
            plain: PANEL,
        };
        // A stage's list.
        let staged = vec![fill.clone(), video()];
        let mut cmds = staged.clone();
        apply(&track, OutMs::new(2_000), &mut cmds, CANVAS, PANEL);
        assert_eq!(cmds, staged);
        // A list already in a shape is not put in one again.
        let mut once = vec![video()];
        apply(&track, OutMs::new(2_000), &mut once, CANVAS, PANEL);
        let mut twice = once.clone();
        apply(&track, OutMs::new(2_000), &mut twice, CANVAS, PANEL);
        assert_eq!(twice, once);
        let mut none = Vec::new();
        apply(&track, OutMs::new(2_000), &mut none, CANVAS, PANEL);
        assert!(none.is_empty());
    }

    #[test]
    fn it_draws_nothing_of_its_own() {
        let track = layout(ShapeId::Circle, span(0, 500));
        let mut out = Vec::new();
        for t in [0, 250, 600] {
            draw(&track, OutMs::new(t), &mut out);
        }
        assert!(out.is_empty());
    }
}
