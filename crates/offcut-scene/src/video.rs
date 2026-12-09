//! The video of a frame, as a draw command (D-130, D-131). The crop is per
//! frame: V6.2's punch-in, V6.3's jump-cut zoom and V6.6's shapes are keys of
//! this track, all in this file.

use offcut_types::{ClipInfo, CropOffset, FrameKey, FramePath, OutMs, SrcPos, TimeMap, TimeMs};

use crate::camera::CameraTrack;
use crate::display_list::{CropRect, DrawCmd, Rect, VideoSlot};
use crate::events::punch_in;
use crate::frame_layout::{self, Stage};
use crate::framing;

/// The most the frame is ever zoomed: the camera's drift times the plan's
/// punch-in (P200), and later the cut's jump zoom (v6.2implementation D-477,
/// TS §47.2; assumption).
pub const MAX_TOTAL_ZOOM: f32 = 1.35;

/// V6.3 (D-552): the jump-cut zoom. From the first join the frame is zoomed
/// in by this, from the second back out, and so on, so each join reads as an
/// edit (TS §40, assumption; item 29).
/// V6.3 (P236a, the founder's CP 2b answer CP2b-4): 4%, from 8%.
pub const JUMP_ZOOM: f32 = 1.04;

/// The video of a scene: the crop, zoomed about its centre by the scale of
/// the camera at each time (V6.2, D-477). A scale of 1.0 is the crop itself.
#[derive(Clone, Debug, PartialEq)]
pub(crate) struct Track {
    crop: CropRect,
    camera: CameraTrack,
    /// The plan's zooms (P200, D-478), in the plan's order.
    punches: Vec<punch_in::Track>,
    /// The source frame's display size: a zoomed crop never leaves it.
    frame: (f32, f32),
    /// V6.3 (D-552): the program's joins and join points, ascending.
    jumps: Vec<OutMs>,
    /// V6.5 (D-633, DC-9): the path the crop follows; none, and the crop is
    /// `crop` at every time.
    framed: Option<Framed>,
    /// V6.6b (D-682, P312): the scene opens with the reveal (`reveal.rs`).
    reveal: bool,
}

/// V6.5 (D-633, DC-9): a clip's `FramePath` and what turns a program time
/// into its crop: the scene's time map (the path is on the recording's
/// clock), the clip's shape and the person's offset.
#[derive(Clone, Debug, PartialEq)]
struct Framed {
    path: FramePath,
    map: TimeMap,
    clip: ClipInfo,
    offset: CropOffset,
}

impl Track {
    /// One crop for the whole clip: V4's track, and V6.2's with motion off.
    pub fn fixed(crop: CropRect) -> Track {
        Track {
            crop,
            camera: CameraTrack::none(),
            punches: Vec::new(),
            frame: (crop.x + crop.w, crop.y + crop.h),
            jumps: Vec::new(),
            framed: None,
            reveal: false,
        }
    }

    /// The crop zoomed by `camera`, inside a source frame of `frame` display pixels.
    pub fn with_camera(crop: CropRect, camera: CameraTrack, frame: (f32, f32)) -> Track {
        Track {
            crop,
            camera,
            punches: Vec::new(),
            frame,
            jumps: Vec::new(),
            framed: None,
            reveal: false,
        }
    }

    /// The same track with the plan's zooms (P200, D-478).
    pub fn with_punches(self, punches: Vec<punch_in::Track>) -> Track {
        Track { punches, ..self }
    }

    /// V6.3 (D-552): the same track with the jump-cut zoom at `jumps`, the
    /// program's joins and join points (sorted here, each once). A function
    /// of the joins only; with none, the track is unchanged.
    pub fn with_jumps(self, mut jumps: Vec<OutMs>) -> Track {
        jumps.sort_unstable();
        jumps.dedup();
        Track { jumps, ..self }
    }

    /// V6.5 (D-633, DC-9): the same track with its crop following `path`,
    /// read at the recording time `map` gives each program time. With no
    /// path, or a clip that has no sides to lose, the track is unchanged.
    pub fn with_frame_path(
        self,
        path: &FramePath,
        map: &TimeMap,
        clip: &ClipInfo,
        offset: CropOffset,
    ) -> Track {
        if path.is_none() || !framing::loses_sides(clip) {
            return self;
        }
        Track {
            // A crop that moves can be anywhere in the source frame.
            frame: (
                clip.display_width.get() as f32,
                clip.display_height.get() as f32,
            ),
            framed: Some(Framed {
                path: path.clone(),
                map: map.clone(),
                clip: clip.clone(),
                offset,
            }),
            ..self
        }
    }

    /// The scale of the frame at `t`: the camera's drift times the plan's
    /// zoom (the strongest at `t`, should a release touch the next zoom:
    /// two zooms never multiply), capped at `MAX_TOTAL_ZOOM`, never below 1.0.
    /// V6.3 (D-552): the jump zoom takes the plan's place where no `PunchIn`
    /// holds the frame; the stronger of the two at a punch's release.
    pub fn scale_at(&self, t: OutMs) -> f32 {
        let punch = self
            .punches
            .iter()
            .map(|p| p.scale_at(t))
            .fold(1.0, f32::max);
        let held = self
            .punches
            .iter()
            .any(|p| p.span.start <= t && t < p.span.end);
        let jump = if held { 1.0 } else { self.jump_at(t) };
        (self.camera.scale_at(t) * punch.max(jump)).clamp(1.0, MAX_TOTAL_ZOOM)
    }

    /// V6.5.1 (the founder's V651-A6): the scale of a Split's screen at `t`:
    /// the camera's drift times the jump zoom, without the plan's zoom (which
    /// the speaker's picture takes alone, so no text at the screen's edges is
    /// cut), capped at `MAX_TOTAL_ZOOM`, never below 1.0.
    pub fn scale_without_punch_at(&self, t: OutMs) -> f32 {
        (self.camera.scale_at(t) * self.jump_at(t)).clamp(1.0, MAX_TOTAL_ZOOM)
    }

    /// V6.3 (D-552): `JUMP_ZOOM` after an odd number of joins at or before
    /// `t`, else 1.0: in, out, in… from the first join. Half-open: the frame
    /// at a join is the one after it.
    pub fn jump_at(&self, t: OutMs) -> f32 {
        let passed = self.jumps.partition_point(|join| *join <= t);
        if passed % 2 == 1 { JUMP_ZOOM } else { 1.0 }
    }

    /// The clip's crop: every frame's `src` with motion off (V6.2, DC-16).
    pub fn crop(&self) -> CropRect {
        self.crop
    }

    /// The part of the source shown at `t`: the crop itself at a scale of
    /// exactly 1.0 (bit for bit), else the crop shrunk by the scale about
    /// its centre and moved back inside the source frame.
    pub fn src_at(&self, t: OutMs) -> CropRect {
        let crop = self.crop_at(t);
        let scale = self.scale_at(t);
        if scale == 1.0 {
            return crop;
        }
        zoomed(crop, scale, self.frame)
    }

    /// The crop at `t`, before any zoom: the clip's crop, or with a path
    /// (V6.5, D-633) the strip the path centres at the recording time of
    /// `t`; a held frame keeps the crop of the instant it holds.
    fn crop_at(&self, t: OutMs) -> CropRect {
        let Some(framed) = &self.framed else {
            return self.crop;
        };
        let (SrcPos::At(at) | SrcPos::Held(at)) = framed.map.to_src(t);
        framed.path.cx_at(at).map_or(self.crop, |cx| {
            framing::crop_rect_at(&framed.clip, framed.offset, cx)
        })
    }

    /// V6.5 (D-637): the stage of the frame at `t`, when its shot is shown
    /// whole or split: the layout of the last key that starts a shot at or
    /// before the recording time of `t` (a layout changes only at a cut; a
    /// held frame keeps the layout of the instant it holds). None for a
    /// Single shot, and with no path.
    pub fn stage_at(&self, t: OutMs) -> Option<Stage> {
        let (keys, clip) = self.framed()?;
        let shot = keys.get(self.shot_at(t)?)?;
        frame_layout::stage(&shot.layout, clip)
    }

    /// V6.5 (D-637, D-642): the shot of the frame at `t`, as the index among
    /// the path's keys of the key that starts it: the last key marked `cut`
    /// at or before the recording time of `t`, and the path's first key
    /// before any. None with no path.
    pub fn shot_at(&self, t: OutMs) -> Option<usize> {
        let at = self.rec_at(t)?;
        let keys = self.framed.as_ref()?.path.keys();
        let passed = keys.partition_point(|key| key.at <= at);
        let started = keys.get(..passed)?.iter().rposition(|key| key.cut);
        Some(started.unwrap_or(0))
    }

    /// V6.5 (D-642): the recording time of the frame at `t` (a held frame
    /// has the time of the instant it holds). None with no path.
    pub fn rec_at(&self, t: OutMs) -> Option<TimeMs> {
        let framed = self.framed.as_ref()?;
        let (SrcPos::At(at) | SrcPos::Held(at)) = framed.map.to_src(t);
        Some(at)
    }

    /// V6.5 (D-642): the keys of the path the crop follows, and the clip
    /// they were made for. None with no path.
    pub fn framed(&self) -> Option<(&[FrameKey], &ClipInfo)> {
        let framed = self.framed.as_ref()?;
        Some((framed.path.keys(), &framed.clip))
    }

    /// V6.6b (D-682, P312): the same track, opening with the reveal when `on`.
    pub fn with_reveal(self, on: bool) -> Track {
        Track { reveal: on, ..self }
    }

    /// V6.6b (D-682, P312): whether the scene opens with the reveal.
    pub fn reveals(&self) -> bool {
        self.reveal
    }

    /// The source frame's display size, which no crop leaves.
    pub fn frame(&self) -> (f32, f32) {
        self.frame
    }

    /// The `Video` command of the frame at `t`: `src_at(t)`, on the whole
    /// canvas of `canvas` output pixels, opaque, with no mask.
    pub fn cmd(&self, t: OutMs, canvas: (f32, f32)) -> DrawCmd {
        DrawCmd::Video {
            slot: VideoSlot::Main,
            src: self.src_at(t),
            dst: Rect {
                x: 0.0,
                y: 0.0,
                w: canvas.0,
                h: canvas.1,
            },
            opacity: 1.0,
            mask: None,
        }
    }
}

/// `crop` shrunk by `scale` (above 1.0) about its centre, then moved, if it
/// must, to lie inside a frame of `frame` pixels.
pub(crate) fn zoomed(crop: CropRect, scale: f32, frame: (f32, f32)) -> CropRect {
    let (w, h) = (crop.w / scale, crop.h / scale);
    let inside = |at: f32, size: f32, room: f32| at.min(room - size).max(0.0);
    CropRect {
        x: inside(crop.x + (crop.w - w) / 2.0, w, frame.0),
        y: inside(crop.y + (crop.h - h) / 2.0, h, frame.1),
        w,
        h,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_fixed_track_draws_its_crop_on_the_whole_canvas_at_every_time() {
        let crop = CropRect {
            x: 656.25,
            y: 0.0,
            w: 607.5,
            h: 1080.0,
        };
        let track = Track::fixed(crop);
        let expected = DrawCmd::Video {
            slot: VideoSlot::Main,
            src: crop,
            dst: Rect {
                x: 0.0,
                y: 0.0,
                w: 540.0,
                h: 960.0,
            },
            opacity: 1.0,
            mask: None,
        };
        for t in [0, 1, 33, 59_999] {
            assert_eq!(track.cmd(OutMs::new(t), (540.0, 960.0)), expected);
        }
    }

    const CROP: CropRect = CropRect {
        x: 656.25,
        y: 0.0,
        w: 607.5,
        h: 1080.0,
    };
    const FRAME: (f32, f32) = (1920.0, 1080.0);

    /// Every frame time of a program `ms` long at 30 fps.
    fn frames(ms: u32) -> impl Iterator<Item = OutMs> {
        (0..ms * 30 / 1000).map(|n| OutMs::new(n * 1000 / 30))
    }

    fn bits(r: CropRect) -> [u32; 4] {
        [r.x.to_bits(), r.y.to_bits(), r.w.to_bits(), r.h.to_bits()]
    }

    #[test]
    fn no_drift_is_todays_track_at_every_frame_of_a_60_s_clip() {
        let today = Track::fixed(CROP);
        let none = Track::with_camera(CROP, CameraTrack::none(), FRAME);
        for t in frames(60_000) {
            assert_eq!(
                none.cmd(t, (540.0, 960.0)),
                today.cmd(t, (540.0, 960.0)),
                "{t:?}"
            );
            assert_eq!(bits(none.src_at(t)), bits(CROP), "{t:?}");
        }
    }

    #[test]
    fn a_scale_of_exactly_one_gives_the_crop_bit_for_bit() {
        // A still segment at 1.0, and the first instant of a moving one.
        let still = crate::camera::build(&[], &[], OutMs::new(500));
        assert_eq!(still.scale_at(OutMs::new(250)), 1.0);
        let moving = crate::camera::build(&[], &[], OutMs::new(3_000));
        assert_eq!(moving.scale_at(OutMs::new(0)), 1.0);
        for (camera, t) in [(still, 250), (moving, 0)] {
            let track = Track::with_camera(CROP, camera, FRAME);
            assert_eq!(bits(track.src_at(OutMs::new(t))), bits(CROP));
        }
    }

    #[test]
    fn a_zoom_shrinks_the_crop_about_its_centre() {
        let camera = crate::camera::build(&[], &[], OutMs::new(3_000));
        let track = Track::with_camera(CROP, camera.clone(), FRAME);
        for t in frames(3_000) {
            let (scale, src) = (camera.scale_at(t), track.src_at(t));
            assert!((src.w - CROP.w / scale).abs() < 1e-3, "{t:?}");
            assert!((src.h - CROP.h / scale).abs() < 1e-3, "{t:?}");
            let centre = (src.x + src.w / 2.0, src.y + src.h / 2.0);
            assert!((centre.0 - (CROP.x + CROP.w / 2.0)).abs() < 1e-3, "{t:?}");
            assert!((centre.1 - (CROP.y + CROP.h / 2.0)).abs() < 1e-3, "{t:?}");
        }
        // Halfway the drift is under way, and inside the crop.
        let mid = track.src_at(OutMs::new(1_500));
        assert!(mid.w < CROP.w && mid.x > CROP.x, "{mid:?}");
    }

    #[test]
    fn a_zoomed_crop_never_leaves_the_source_frame() {
        // A crop at the frame's right edge stays inside when zoomed.
        let edge = CropRect { x: 1_312.5, ..CROP };
        let z = zoomed(edge, 1.35, FRAME);
        assert!(z.x >= 0.0 && z.x + z.w <= FRAME.0 && z.y >= 0.0 && z.y + z.h <= FRAME.1);
        // A crop that reaches past the frame (as a face-centred crop of V6.5
        // could) is moved back inside, its size kept.
        let past = CropRect {
            x: 1_500.0,
            y: -40.0,
            ..CROP
        };
        let z = zoomed(past, 1.05, FRAME);
        assert_eq!(z.x, FRAME.0 - z.w);
        assert_eq!(z.y, 0.0);
        assert!((z.w - CROP.w / 1.05).abs() < 1e-3);
    }

    #[test]
    fn the_scale_is_capped_at_the_total_zoom() {
        let camera = CameraTrack::from_segs(vec![crate::camera::CameraSeg {
            start: OutMs::new(0),
            end: OutMs::new(1_000),
            from: 2.0,
            to: 2.0,
        }]);
        let src = Track::with_camera(CROP, camera, FRAME).src_at(OutMs::new(500));
        assert!((src.w - CROP.w / MAX_TOTAL_ZOOM).abs() < 1e-3, "{src:?}");
    }

    /// A plan zoom over `[start, end)` ms.
    fn punch(start: u32, end: u32, scale: offcut_types::ZoomScale) -> punch_in::Track {
        let span = offcut_types::OutSpan::new(OutMs::new(start), OutMs::new(end)).unwrap();
        punch_in::layout(scale, offcut_types::ZoomMotion::Snap, span)
    }

    #[test]
    fn a_plan_zoom_multiplies_the_drift() {
        use offcut_types::ZoomScale::Strong;
        let camera = crate::camera::build(&[], &[], OutMs::new(3_000));
        let track = Track::with_camera(CROP, camera.clone(), FRAME)
            .with_punches(vec![punch(1_000, 2_000, Strong)]);
        for t in [500, 1_000, 1_500, 1_999, 2_150, 2_400] {
            let t = OutMs::new(t);
            let want = camera.scale_at(t) * punch(1_000, 2_000, Strong).scale_at(t);
            assert!((track.scale_at(t) - want).abs() < 1e-6, "{t:?}");
            assert!((track.src_at(t).w - CROP.w / want).abs() < 1e-3, "{t:?}");
        }
        // With no drift, the zoom alone; before and after it, the crop bit for bit.
        let alone = Track::with_camera(CROP, CameraTrack::none(), FRAME)
            .with_punches(vec![punch(1_000, 2_000, Strong)]);
        assert_eq!(alone.scale_at(OutMs::new(1_500)), 1.25);
        assert_eq!(bits(alone.src_at(OutMs::new(999))), bits(CROP));
        assert_eq!(bits(alone.src_at(OutMs::new(2_300))), bits(CROP));
    }

    #[test]
    fn two_zooms_never_multiply_each_other() {
        use offcut_types::ZoomScale::{Mild, Strong};
        // The first's release (2,000 to 2,300) touches the second, from 2,010.
        let (strong, mild) = (punch(1_000, 2_000, Strong), punch(2_010, 3_000, Mild));
        let track =
            Track::with_camera(CROP, CameraTrack::none(), FRAME).with_punches(vec![strong, mild]);
        for t in [2_010, 2_030, 2_150, 2_299, 2_500] {
            let t = OutMs::new(t);
            let (a, b) = (strong.scale_at(t), mild.scale_at(t));
            // The stronger of the two, never their product.
            assert_eq!(track.scale_at(t), a.max(b), "{t:?}");
            assert!(track.scale_at(t) < a * b || a == 1.0, "{t:?}");
        }
        // Just after the second starts the first is still the stronger; soon after, the second.
        assert!(strong.scale_at(OutMs::new(2_010)) > 1.12);
        assert_eq!(track.scale_at(OutMs::new(2_500)), 1.12);
    }

    #[test]
    fn the_product_is_capped_at_the_total_zoom() {
        let camera = CameraTrack::from_segs(vec![crate::camera::CameraSeg {
            start: OutMs::new(0),
            end: OutMs::new(4_000),
            from: 1.2,
            to: 1.2,
        }]);
        let track = Track::with_camera(CROP, camera, FRAME).with_punches(vec![punch(
            0,
            2_000,
            offcut_types::ZoomScale::Strong,
        )]);
        assert_eq!(track.scale_at(OutMs::new(1_000)), MAX_TOTAL_ZOOM);
        assert_eq!(track.scale_at(OutMs::new(3_000)), 1.2);
    }

    // V6.3 (D-552): the jump-cut zoom.
    fn at(ms: u32) -> OutMs {
        OutMs::new(ms)
    }

    #[test]
    fn the_jump_zoom_alternates_in_and_out_from_the_first_join() {
        let track = Track::fixed(CROP).with_jumps(vec![at(3_000), at(1_000), at(5_000)]);
        let scales: Vec<f32> = [0, 999, 1_000, 2_999, 3_000, 4_999, 5_000, 9_000]
            .into_iter()
            .map(|t| track.scale_at(at(t)))
            .collect();
        let (i, o) = (JUMP_ZOOM, 1.0);
        assert_eq!(scales, [o, o, i, i, o, o, i, i]);
        // Zoomed about the crop's centre, inside it; the crop itself at 1.0.
        let zoomed = track.src_at(at(1_000));
        assert_eq!(zoomed.w, CROP.w / JUMP_ZOOM);
        assert_eq!(zoomed.x + zoomed.w / 2.0, CROP.x + CROP.w / 2.0);
        assert_eq!(track.src_at(at(3_000)), CROP);
        // A join given twice counts once.
        let twice = Track::fixed(CROP).with_jumps(vec![at(1_000), at(1_000), at(3_000)]);
        assert_eq!(twice, track.clone().with_jumps(vec![at(1_000), at(3_000)]));
        // No joins: the track as it was, bit for bit.
        assert_eq!(
            Track::fixed(CROP).with_jumps(Vec::new()),
            Track::fixed(CROP)
        );
    }

    #[test]
    fn a_punch_in_holding_the_frame_takes_the_jump_zooms_place() {
        let span = offcut_types::OutSpan::new(at(1_500), at(2_500)).unwrap();
        let punch = punch_in::Track {
            span,
            scale: punch_in::MILD,
            motion: offcut_types::ZoomMotion::Snap,
        };
        let track = Track::with_camera(CROP, CameraTrack::none(), FRAME)
            .with_punches(vec![punch])
            .with_jumps(vec![at(1_000)]);
        assert_eq!(track.scale_at(at(1_200)), JUMP_ZOOM);
        // Held by the punch: its scale alone, never the two multiplied.
        assert_eq!(track.scale_at(at(2_000)), punch_in::MILD);
        // In its release, the stronger of the two; then the jump zoom again.
        let release = track.scale_at(at(2_520));
        assert!(release > JUMP_ZOOM && release < punch_in::MILD, "{release}");
        assert_eq!(track.scale_at(at(4_000)), JUMP_ZOOM);
    }
}
