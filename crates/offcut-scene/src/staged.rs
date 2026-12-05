//! V6.5 (v6.5implementation D-637, D-640): the frame of a shot shown whole
//! (Fit) or split: the fill, the picture or the two pictures of
//! `frame_layout`, and the texts in the bands the pictures leave free. A
//! time whose shot is Single never comes here: `Scene::frame_at` draws it as
//! it always did.

use offcut_types::{CaptionPlacement, OutMs};

use crate::captions::Chunk;
use crate::display_list::{DisplayList, DrawCmd, Rect, VideoSlot};
use crate::events::{self, EventTrack, hook_title};
use crate::frame_layout::{self, Stage};
use crate::hit::{self, Hit};
use crate::{Scene, captions_draw, placement, watermark};

/// Where a track's visual goes in a frame whose texts are moved.
#[derive(Clone, Copy, Debug, PartialEq)]
pub(crate) enum Place {
    /// Where it is in any other frame.
    Kept,
    NotDrawn,
    /// Scaled about the canvas's origin, then moved (`frame_layout::fitted`).
    Fitted(f32, f32, f32),
}

/// `dst`, in logical pixels, on whole pixels of a canvas `scale` times the
/// size: two pictures that do not overlap never share a pixel row.
fn on_pixels(dst: Rect, scale: f32, canvas: (f32, f32)) -> Rect {
    let edge = |v: f32, most: f32| (v * scale).round().clamp(0.0, most);
    let (left, top) = (edge(dst.x, canvas.0), edge(dst.y, canvas.1));
    let right = edge(dst.x + dst.w, canvas.0);
    let bottom = edge(dst.y + dst.h, canvas.1);
    Rect {
        x: left,
        y: top,
        w: right - left,
        h: bottom - top,
    }
}

/// The box of the hook's lockup at rest, its shadow included: `None` for a
/// lockup with no run.
pub(crate) fn lockup_box(track: &hook_title::Track) -> Option<Rect> {
    let first = track.pieces.first()?;
    let mut edges = (
        first.x,
        first.baseline - first.run.ascent,
        first.x,
        first.baseline,
    );
    for piece in &track.pieces {
        edges = (
            edges.0.min(piece.x),
            edges.1.min(piece.baseline - piece.run.ascent),
            edges.2.max(piece.x + piece.run.width),
            edges.3.max(piece.baseline + piece.run.descent + piece.drop),
        );
    }
    Some(Rect {
        x: edges.0,
        y: edges.1,
        w: edges.2 - edges.0,
        h: edges.3 - edges.1,
    })
}

/// `Scene::hit` for captions drawn `dy` lower than the scene laid them out.
/// A point outside the canvas is on nothing; a point that would be outside
/// it before the move is not on the captions.
pub(crate) fn hit_moved(
    chunk: Option<&Chunk>,
    block: Rect,
    (x, y): (f32, f32),
    dy: f32,
) -> Option<Hit> {
    hit::hit(None, block, x, y)?;
    Some(hit::hit(chunk, block, x, y - dy).unwrap_or(Hit::Video))
}

impl Scene {
    /// Whether the texts go to the bands of a stage: only while the caption
    /// placement is the default. A placement the person moved is kept, and
    /// every text with it (D-640).
    pub(crate) fn texts_move(&self) -> bool {
        self.caption_block == placement::block_at(CaptionPlacement::bottom())
    }

    /// V6.5 (D-637): the stage of the frame at `t`; `None` when its shot is
    /// Single (every frame of a scene with no path).
    pub fn stage_at(&self, t: OutMs) -> Option<Stage> {
        self.video.stage_at(t)
    }

    /// How much lower than `caption_block()` the captions are drawn at `t`:
    /// 0.0 but at the default placement in a Split frame, and in a shot
    /// whose captions are moved off the face (D-642).
    pub(crate) fn caption_shift(&self, t: OutMs) -> f32 {
        if !self.texts_move() {
            return 0.0;
        }
        match self.video.stage_at(t) {
            Some(stage) => stage.captions.y - self.caption_block.y,
            None => self.face_moves(t).map_or(0.0, |moves| moves.captions_dy),
        }
    }

    /// The caption block of the frame on screen at `t`, in logical pixels:
    /// `caption_block()`, moved in a Split frame and off a face.
    pub fn caption_block_at(&self, t: OutMs) -> Rect {
        Rect {
            y: self.caption_block.y + self.caption_shift(t),
            ..self.caption_block
        }
    }

    /// Where the hook's lockup goes on `stage`: its band, when it fits
    /// there at `BAND_MIN_SCALE` or more; else its own place (P284's (U)).
    fn hook_place(&self, track: &hook_title::Track, stage: &Stage) -> Place {
        let fitted = || {
            let band = stage.hook.filter(|_| self.texts_move())?;
            frame_layout::fitted(lockup_box(track)?, band)
        };
        fitted().map_or(Place::Kept, |(k, dx, dy)| Place::Fitted(k, dx, dy))
    }

    /// Where a visual of the event zone goes on `stage`: not drawn in a
    /// Split; in a Fit, the band above the picture, which the hook has while
    /// it is shown there.
    fn zone_place(&self, stage: &Stage, hook_in_band: bool) -> Place {
        if !stage.draws_events {
            return Place::NotDrawn;
        }
        let Some(band) = stage.events.filter(|_| self.texts_move()) else {
            return Place::Kept;
        };
        let zone = placement::event_zone(self.caption_block);
        match frame_layout::fitted(zone, band) {
            Some(_) if hook_in_band => Place::NotDrawn,
            Some((k, dx, dy)) => Place::Fitted(k, dx, dy),
            None => Place::Kept,
        }
    }

    /// `frame_at` for a time whose shot is shown on `stage`: the fill, the
    /// pictures (no drift, punch or jump zoom applies to them), then what
    /// `frame_at` draws over the video, each text where the stage has it.
    pub(crate) fn staged_frame(&self, t: OutMs, stage: &Stage) -> DisplayList {
        let mut cmds = vec![DrawCmd::Backdrop {
            src: stage.fill,
            blur: true,
            plain: self.theme.panel,
        }];
        for picture in &stage.pictures {
            cmds.push(DrawCmd::Video {
                slot: VideoSlot::Main,
                src: picture.src,
                dst: on_pixels(picture.dst, self.scale, self.canvas),
                opacity: 1.0,
                mask: None,
            });
        }
        // P288a: the speaker's window painted over in the screen, under every text.
        if let Some(cover) = stage.cover {
            cmds.push(DrawCmd::FillRect {
                rect: on_pixels(cover.dst, self.scale, self.canvas),
                radius: 0.0,
                color: cover.color,
            });
        }
        let hook_in_band = self.tracks.iter().any(|track| {
            matches!(track, EventTrack::HookTitle(hook)
                if t < hook.until && self.hook_place(hook, stage) != Place::Kept)
        });
        let place = |track: &EventTrack| match track {
            EventTrack::HookTitle(hook) => self.hook_place(hook, stage),
            EventTrack::NumberReveal(_)
            | EventTrack::ListReveal(_)
            | EventTrack::FromTo(_)
            | EventTrack::IconPop(_) => self.zone_place(stage, hook_in_band),
            // Drawn by the captions or the video: nothing of their own.
            EventTrack::KeywordPop(_)
            | EventTrack::PunchIn(_)
            | EventTrack::Emphasis(_)
            | EventTrack::Emoji(_) => Place::Kept,
        };
        self.compose(t, cmds, self.caption_shift(t), place)
    }

    /// What any frame draws over its video, after `cmds` (the video, or the
    /// fill and the pictures, in output pixels already): the caption chunk
    /// and its emoji `dy` lower than the scene laid them out, each track
    /// where `place` has it, the watermark; then the list in output pixels.
    pub(crate) fn compose(
        &self,
        t: OutMs,
        mut cmds: Vec<DrawCmd>,
        dy: f32,
        place: impl Fn(&EventTrack) -> Place,
    ) -> DisplayList {
        let mut texts = Vec::new();
        if let Some(chunk) = self.shown_chunk(t) {
            let look = (&self.style, &self.theme);
            captions_draw::draw_marked(chunk, t, look, &self.emphasis, &self.marks, &mut texts);
        }
        if !self.hooked(t) {
            for emoji in &self.emojis {
                events::emoji::draw_placed(emoji, t, &mut texts);
            }
        }
        if dy != 0.0 {
            for cmd in &mut texts {
                cmd.shift(0.0, dy);
            }
        }
        cmds.append(&mut texts);
        for track in &self.tracks {
            match place(track) {
                Place::Kept => events::draw(track, t, &mut cmds),
                Place::NotDrawn => {}
                Place::Fitted(k, dx, dy) => {
                    let mut drawn = Vec::new();
                    events::draw(track, t, &mut drawn);
                    for cmd in &mut drawn {
                        cmd.scale(k);
                        cmd.shift(dx, dy);
                    }
                    cmds.append(&mut drawn);
                }
            }
        }
        if let Some(mark) = &self.watermark {
            watermark::draw(mark, &mut cmds);
        }
        for cmd in &mut cmds {
            cmd.scale(self.scale);
        }
        DisplayList { cmds }
    }
}

#[cfg(test)]
mod tests {
    use offcut_types::{FrameLayout, NormRect, Quantity, Unit};

    use super::*;
    use crate::testing::{bounds, build, clip, number_event, transcript, word};

    fn scene() -> Scene {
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
        build(&transcript, &[number_event(value, 2, 1_180, 1_600)], 1080)
    }

    fn stage_of(layout: &FrameLayout, width: u32) -> Stage {
        frame_layout::stage(layout, &clip(width, 1080, 10_000)).unwrap()
    }

    fn split() -> FrameLayout {
        let part = |x: f32, y: f32, w: f32, h: f32| NormRect { x, y, w, h };
        FrameLayout::Split {
            top: part(0.0, 0.0, 1.0, 1.0),
            bottom: part(0.7, 0.6, 0.25, 0.35),
            cover: None,
        }
    }

    #[test]
    fn a_picture_is_on_whole_pixels_and_two_that_meet_share_no_row() {
        let whole = Rect {
            x: 0.0,
            y: 536.5,
            w: 1_080.0,
            h: 607.5,
        };
        let on = |scale: f32| on_pixels(whole, scale, (1_080.0 * scale, 1_920.0 * scale));
        assert_eq!((on(1.0).y, on(1.0).h), (537.0, 607.0));
        assert_eq!((on(0.5).y, on(0.5).h, on(0.5).w), (268.0, 304.0, 540.0));
        // One ends at 857.5 where the other starts: one edge for both.
        let above = Rect { y: 250.0, ..whole };
        let below = Rect { y: 857.5, ..whole };
        let (a, b) = (
            on_pixels(above, 1.0, (1_080.0, 1_920.0)),
            on_pixels(below, 1.0, (1_080.0, 1_920.0)),
        );
        assert_eq!(a.y + a.h, b.y);
        // Never outside the canvas.
        let past = on_pixels(
            Rect {
                y: 1_500.0,
                ..whole
            },
            1.0,
            (1_080.0, 1_920.0),
        );
        assert_eq!(past.y + past.h, 1_920.0);
    }

    #[test]
    fn a_zone_visual_goes_above_a_whole_frame_unless_the_hook_is_there_and_is_not_drawn_in_a_split()
    {
        let scene = scene();
        let fit = stage_of(&FrameLayout::Fit, 1920);
        let Place::Fitted(k, dx, dy) = scene.zone_place(&fit, false) else {
            panic!("the zone fits the band of a 16:9 frame");
        };
        // The zone (60, 804, 900 x 320) in the band (60, 250, 900 x 286.5).
        assert!((k - 286.5 / 320.0).abs() < 1e-5);
        assert!((804.0 * k + dy - 250.0).abs() < 0.01);
        assert!((60.0 * k + dx + 450.0 * k - 510.0).abs() < 0.01);
        // While the hook title is in the band, the band is the hook's.
        assert_eq!(scene.zone_place(&fit, true), Place::NotDrawn);
        // 4:3 leaves 84 lp: under `BAND_MIN_SCALE`, the visual keeps its place.
        let narrow = stage_of(&FrameLayout::Fit, 1440);
        assert_eq!(scene.zone_place(&narrow, false), Place::Kept);
        assert_eq!(scene.zone_place(&narrow, true), Place::Kept);
        for hook_in_band in [false, true] {
            let split = stage_of(&split(), 1920);
            assert_eq!(scene.zone_place(&split, hook_in_band), Place::NotDrawn);
        }
    }

    #[test]
    fn a_shift_moves_every_command_but_the_video_and_the_fill() {
        let scene = scene();
        let list = scene.frame_at(OutMs::new(1_500));
        let mut boxes = 0;
        for cmd in &list.cmds {
            let mut moved = cmd.clone();
            moved.shift(10.0, -20.0);
            let (Some(was), Some(now)) = (bounds(cmd), bounds(&moved)) else {
                continue;
            };
            boxes += 1;
            let near = |a: f32, b: f32| (a - b).abs() < 0.001;
            assert!(
                near(now.x, was.x + 10.0) && near(now.y, was.y - 20.0),
                "{cmd:?}"
            );
            assert!(near(now.w, was.w) && near(now.h, was.h), "{cmd:?}");
        }
        assert!(boxes > 3, "captions and a visual are drawn");
        let fit = stage_of(&FrameLayout::Fit, 1920);
        for cmd in scene
            .staged_frame(OutMs::new(1_500), &fit)
            .cmds
            .iter()
            .take(2)
        {
            let mut moved = cmd.clone();
            moved.shift(10.0, -20.0);
            assert_eq!(&moved, cmd);
        }
    }

    #[test]
    fn a_point_is_tested_against_the_captions_where_they_are_drawn() {
        let scene = scene();
        let t = OutMs::new(1_500);
        let chunk = scene.shown_chunk(t);
        let block = scene.caption_block;
        let (x, y) = (block.x + 2.0, block.y + 2.0);
        assert_eq!(hit::hit(chunk, block, x, y), Some(Hit::Captions));
        // Drawn 306 lp higher: the block is there, and not where it was.
        assert_eq!(
            hit_moved(chunk, block, (x, y - 306.0), -306.0),
            Some(Hit::Captions)
        );
        assert_eq!(hit_moved(chunk, block, (x, y), -306.0), Some(Hit::Video));
        // A point of the canvas whose unmoved place is outside it.
        assert_eq!(
            hit_moved(chunk, block, (x, 1_900.0), -306.0),
            Some(Hit::Video)
        );
        assert_eq!(hit_moved(chunk, block, (x, 1_921.0), -306.0), None);
        assert_eq!(hit_moved(chunk, block, (-1.0, 900.0), -306.0), None);
    }
}
