//! V6.5 (v6.5implementation D-637, D-640): the frame of a shot shown whole
//! (Fit) or split: the fill, the picture or the two pictures of
//! `frame_layout`, and the texts in the bands the pictures leave free. A
//! time whose shot is Single never comes here: `Scene::frame_at` draws it as
//! it always did. V6.5.1 (D-637 as changed): each picture moves as the video
//! of a Single frame does, and every visual is drawn.

use offcut_types::{CaptionPlacement, OutMs};

use crate::captions::Chunk;
use crate::display_list::{CropRect, DisplayList, DrawCmd, Rect, VideoSlot};
use crate::events::{self, EventTrack, hook_title};
use crate::frame_layout::{self, Painted, Stage};
use crate::hit::{self, Hit};
use crate::{Scene, captions_draw, placement, video, watermark, zone_panel};

/// Where a track's visual goes in a frame whose texts are moved.
#[derive(Clone, Copy, Debug, PartialEq)]
pub(crate) enum Place {
    /// Where it is in any other frame.
    Kept,
    NotDrawn,
    /// Scaled about the canvas's origin, then moved (`frame_layout::fitted`).
    Fitted(f32, f32, f32),
    /// V6.5.1 (V651-A7): `Fitted`, on a panel (`zone_panel`): a visual of the
    /// event zone over a Split's screen.
    Backed(f32, f32, f32),
    /// V6.6b (D-681, P303): a card on a stage: `Fitted` (1, 0, 0 where it
    /// is kept), and on its solid panel whatever the look says: a list that
    /// starts with a fill holds no `Frost`.
    Solid(f32, f32, f32),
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

/// V6.5.1 (D-637 as changed): `part` of the source as its picture shows it
/// at `scale`, the frame's `video::Track::scale_at` (the drift, the plan's
/// zoom, the jump zoom): shrunk by it about its centre, so never outside
/// `part`, and the picture's box does not move; `part` itself at 1.0.
fn zoomed_part(part: CropRect, scale: f32) -> CropRect {
    if scale == 1.0 {
        return part;
    }
    video::zoomed(part, scale, (part.x + part.w, part.y + part.h))
}

/// V6.5.1: the P288a cover of a picture drawn at `dst`, made for it showing
/// `base` of the source, when it shows `shown` instead: on the same part of
/// the source, so still exactly on the speaker's window; None when that part
/// is out of the picture.
fn moved_cover(cover: Painted, base: CropRect, shown: CropRect, dst: Rect) -> Option<Painted> {
    if shown == base {
        return Some(cover);
    }
    let (sx, sy) = (base.w / dst.w, base.h / dst.h);
    let part = CropRect {
        x: base.x + (cover.dst.x - dst.x) * sx,
        y: base.y + (cover.dst.y - dst.y) * sy,
        w: cover.dst.w * sx,
        h: cover.dst.h * sy,
    };
    Some(Painted {
        dst: frame_layout::mapped(part, shown, dst)?,
        ..cover
    })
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

    /// Where a visual of the event zone goes on `stage`, never hidden
    /// (V6.5.1, D-637 as changed). In a Split, over the screen: beside the
    /// captions as on any frame, else fitted into the screen's rows. In a
    /// Fit, the band above the picture; while the hook title has the band,
    /// or where the band is too small, its own place, over the picture.
    /// Was (V6.5): not drawn in a Split, nor in a Fit under the hook.
    fn zone_place(&self, stage: &Stage, hook_in_band: bool) -> Place {
        let Some(room) = stage.events.filter(|_| self.texts_move()) else {
            return Place::Kept;
        };
        let zone = placement::event_zone(self.caption_block);
        if stage.zone_in_screen {
            let dy = stage.captions.y - self.caption_block.y;
            let (top, bottom) = (zone.y + dy, zone.y + dy + zone.h);
            if room.y <= top && bottom <= room.y + room.h {
                return Place::Fitted(1.0, 0.0, dy);
            }
            return frame_layout::squeezed(zone, room)
                .map_or(Place::Kept, |(k, dx, dy)| Place::Fitted(k, dx, dy));
        }
        if hook_in_band {
            return Place::Kept;
        }
        frame_layout::fitted(zone, room).map_or(Place::Kept, |(k, dx, dy)| Place::Fitted(k, dx, dy))
    }

    /// V6.6b (D-670, P298): where a card goes on `stage`: `zone_place`'s
    /// rules, by the card's own rectangle `rect` and not the event zone (a
    /// card may be taller than the zone, `card::CARD_GROW`). It is never
    /// `Backed`: a card is on its own panel, and on a stage that panel is
    /// the solid one (`Place::Solid`, D-681).
    fn card_place(&self, rect: Rect, stage: &Stage, hook_in_band: bool) -> Place {
        const KEPT: Place = Place::Solid(1.0, 0.0, 0.0);
        let Some(room) = stage.events.filter(|_| self.texts_move()) else {
            return KEPT;
        };
        let place =
            |fit: Option<(f32, f32, f32)>| fit.map_or(KEPT, |(k, dx, dy)| Place::Solid(k, dx, dy));
        if stage.zone_in_screen {
            let dy = stage.captions.y - self.caption_block.y;
            let (top, bottom) = (rect.y + dy, rect.y + dy + rect.h);
            if room.y <= top && bottom <= room.y + room.h {
                return Place::Solid(1.0, 0.0, dy);
            }
            return place(frame_layout::squeezed(rect, room));
        }
        if hook_in_band {
            return KEPT;
        }
        place(frame_layout::fitted(rect, room))
    }

    /// `frame_at` for a time whose shot is shown on `stage`: the fill, the
    /// pictures, each zoomed in its box by the scale the video of a Single
    /// frame has at `t` (V6.5.1; was: none), then what `frame_at` draws over
    /// the video, each text where the stage has it.
    pub(crate) fn staged_frame(&self, t: OutMs, stage: &Stage) -> DisplayList {
        let cmds = self.pictures(t, stage);
        let hook_in_band = self.tracks.iter().any(|track| {
            matches!(track, EventTrack::HookTitle(hook)
                if t < hook.until && self.hook_place(hook, stage) != Place::Kept)
        });
        let place = |track: &EventTrack| match track {
            EventTrack::HookTitle(hook) => self.hook_place(hook, stage),
            // V6.5.1 (V651-A7): words over a Split's screen sit on a panel;
            // an icon has its own disc.
            EventTrack::NumberReveal(_) | EventTrack::ListReveal(_) | EventTrack::FromTo(_) => {
                match self.zone_place(stage, hook_in_band) {
                    Place::Fitted(k, dx, dy) if stage.zone_in_screen => Place::Backed(k, dx, dy),
                    place @ (Place::Kept
                    | Place::NotDrawn
                    | Place::Fitted(..)
                    | Place::Backed(..)
                    | Place::Solid(..)) => place,
                }
            }
            EventTrack::IconPop(_) => self.zone_place(stage, hook_in_band),
            // V6.6b (D-679, P310): a big emoji goes where an icon goes.
            EventTrack::BigEmoji(_) => self.zone_place(stage, hook_in_band),
            // V6.6b (D-670): a card, by its own rectangle, on its own panel.
            EventTrack::ListBuilder(list) => {
                self.card_place(list.frame().rect(), stage, hook_in_band)
            }
            EventTrack::NumberMoment(number) => {
                self.card_place(number.frame().rect(), stage, hook_in_band)
            }
            EventTrack::QuoteCard(quote) => {
                self.card_place(quote.frame().rect(), stage, hook_in_band)
            }
            EventTrack::Versus(versus) => {
                self.card_place(versus.frame().rect(), stage, hook_in_band)
            }
            // V6.6b (P317): a definition's card, by its own rectangle too.
            EventTrack::DefinitionCard(definition) => {
                self.card_place(definition.frame().rect(), stage, hook_in_band)
            }
            // V6.6b (P318): a step tracker's card.
            EventTrack::StepTracker(steps) => {
                self.card_place(steps.frame().rect(), stage, hook_in_band)
            }
            // V6.6b (P319): a timeline's card.
            EventTrack::Timeline(timeline) => {
                self.card_place(timeline.frame().rect(), stage, hook_in_band)
            }
            // V6.6b (P320): a checklist's card.
            EventTrack::Checklist(checklist) => {
                self.card_place(checklist.frame().rect(), stage, hook_in_band)
            }
            // Drawn by the captions, or by the pictures' zoom (a PunchIn):
            // nothing of their own. V6.6b (D-688, P316): the end card is
            // drawn by the hold's own frame (`Scene::end_frame`), never here.
            EventTrack::KeywordPop(_)
            | EventTrack::PunchIn(_)
            | EventTrack::Emphasis(_)
            | EventTrack::Emoji(_)
            | EventTrack::EndCard(_) => Place::Kept,
            // V6.6b (D-712, P321e): the text moment is over the whole canvas in every frame.
            EventTrack::KineticMoment(_) => Place::Kept,
            // V6.6b (D-684, P323): a shape frame draws nothing of its own, and none on a stage.
            EventTrack::ShapeFrame(_) => Place::Kept,
            // V6.6b (D-684, P324): a wipe is drawn by `wipes`, over the bar, on every frame.
            EventTrack::Transition(_) => Place::Kept,
        };
        self.compose(t, cmds, self.caption_shift(t), place)
    }

    /// V6.6b (P316): a staged frame's pictures at `t`, in output pixels: the
    /// fill, each picture at its zoom, and the cover of the speaker's window,
    /// as `staged_frame` draws them under its texts; and as the end card's
    /// hold draws the last played instant (`Scene::end_frame`).
    pub(crate) fn pictures(&self, t: OutMs, stage: &Stage) -> Vec<DrawCmd> {
        let mut cmds = vec![DrawCmd::Backdrop {
            src: stage.fill,
            blur: true,
            plain: self.theme.panel,
        }];
        // V6.5.1 (V651-A6): in a Split the plan's zoom is the speaker's
        // alone; the screen (the first picture) keeps the drift and the jump
        // zoom, so no text at its edges is cut.
        let scale = self.video.scale_at(t);
        let split = stage.pictures.len() > 1;
        let screen_scale = if split {
            self.video.scale_without_punch_at(t)
        } else {
            scale
        };
        // V6.6b (D-682, P312): a staged opening is the zoom of its pictures,
        // with no frost (D-681); 1.0 from `REVEAL_MS` on, and without it.
        let opening = self.opening_zoom(t);
        let (scale, screen_scale) = (scale * opening, screen_scale * opening);
        for (i, picture) in stage.pictures.iter().enumerate() {
            let scale = if i == 0 { screen_scale } else { scale };
            cmds.push(DrawCmd::Video {
                slot: VideoSlot::Main,
                src: zoomed_part(picture.src, scale),
                dst: on_pixels(picture.dst, self.scale, self.canvas),
                opacity: 1.0,
                mask: None,
            });
        }
        // P288a: the speaker's window painted over in the screen (the first
        // picture), under every text; V6.5.1: on it as the screen zooms.
        let cover = stage
            .cover
            .zip(stage.pictures.first())
            .and_then(|(cover, screen)| {
                moved_cover(
                    cover,
                    screen.src,
                    zoomed_part(screen.src, screen_scale),
                    screen.dst,
                )
            });
        if let Some(cover) = cover {
            cmds.push(DrawCmd::FillRect {
                rect: on_pixels(cover.dst, self.scale, self.canvas),
                radius: 0.0,
                color: cover.color,
            });
        }
        cmds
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
                // V6.6b (D-681): a stage's card, on its solid panel.
                Place::Solid(k, dx, dy) => {
                    let first = cmds.len();
                    events::draw_solid(track, t, &mut cmds);
                    let kept = k == 1.0 && dx == 0.0 && dy == 0.0;
                    for cmd in cmds.iter_mut().skip(first).filter(|_| !kept) {
                        cmd.scale(k);
                        cmd.shift(dx, dy);
                    }
                }
                Place::Fitted(k, dx, dy) | Place::Backed(k, dx, dy) => {
                    let mut drawn = Vec::new();
                    events::draw(track, t, &mut drawn);
                    for cmd in &mut drawn {
                        cmd.scale(k);
                        cmd.shift(dx, dy);
                    }
                    if matches!(place(track), Place::Backed(..)) {
                        zone_panel::backed(&mut drawn, self.theme.panel);
                    }
                    cmds.append(&mut drawn);
                }
            }
        }
        // V6.6b (D-673, P313): the progress bar, where every frame has it.
        self.progress_bar(t, &mut cmds);
        // V6.6b (D-684, P324): a wipe, over everything but the watermark.
        self.wipes(t, &mut cmds);
        if let Some(mark) = &self.watermark {
            watermark::draw(mark, &mut cmds);
        }
        for cmd in &mut cmds {
            cmd.scale(self.scale);
        }
        // V6.6b (D-682, P312): the opening reveal of a Single frame drawn
        // here (its texts moved off a face); a stage's list is not touched.
        self.reveal(t, &mut cmds);
        // V6.6b (D-684, P323): and the shape the video is held in, the same way.
        self.shape_frame(t, &mut cmds);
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
    fn a_zone_visual_goes_above_a_whole_frame_or_over_it_and_into_the_screen_of_a_split() {
        let scene = scene();
        let fit = stage_of(&FrameLayout::Fit, 1920);
        let Place::Fitted(k, dx, dy) = scene.zone_place(&fit, false) else {
            panic!("the zone fits the band of a 16:9 frame");
        };
        // The zone (60, 804, 900 x 320) in the band (60, 250, 900 x 286.5).
        assert!((k - 286.5 / 320.0).abs() < 1e-5);
        assert!((804.0 * k + dy - 250.0).abs() < 0.01);
        assert!((60.0 * k + dx + 450.0 * k - 510.0).abs() < 0.01);
        // While the hook title is in the band, the band is the hook's: the
        // visual keeps its own place, over the picture (V6.5.1; was: not drawn).
        assert_eq!(scene.zone_place(&fit, true), Place::Kept);
        // 4:3 leaves 84 lp: under `BAND_MIN_SCALE`, the visual keeps its place.
        let narrow = stage_of(&FrameLayout::Fit, 1440);
        assert_eq!(scene.zone_place(&narrow, false), Place::Kept);
        assert_eq!(scene.zone_place(&narrow, true), Place::Kept);
        // V6.5.1 (D-637 as changed; was: not drawn in a Split): over the
        // screen, 40 lp above the captions as on any frame, at its size.
        for hook_in_band in [false, true] {
            let split = stage_of(&split(), 1920);
            let dy = split.captions.y - scene.caption_block.y;
            assert_eq!(
                scene.zone_place(&split, hook_in_band),
                Place::Fitted(1.0, 0.0, dy)
            );
        }
        // A screen too short for it there (1920 x 324: 182 lp high): fitted
        // into the screen's rows, at whatever scale they take it to.
        let wide = FrameLayout::Split {
            top: NormRect {
                x: 0.0,
                y: 0.0,
                w: 1.0,
                h: 0.3,
            },
            bottom: NormRect {
                x: 0.7,
                y: 0.6,
                w: 0.25,
                h: 0.35,
            },
            cover: None,
        };
        let short = stage_of(&wide, 1920);
        let rows = short.events.unwrap();
        let Place::Fitted(k, _, dy) = scene.zone_place(&short, false) else {
            panic!("drawn in the screen");
        };
        assert!((k - rows.h / 320.0).abs() < 1e-5, "{k}");
        assert!((804.0 * k + dy - rows.y).abs() < 0.01);
    }

    /// V6.5.1: the part of the source a cover drawn at `cover` is on, in a
    /// picture showing `shown` at `dst`.
    fn under(cover: Rect, shown: CropRect, dst: Rect) -> CropRect {
        let (sx, sy) = (shown.w / dst.w, shown.h / dst.h);
        CropRect {
            x: shown.x + (cover.x - dst.x) * sx,
            y: shown.y + (cover.y - dst.y) * sy,
            w: cover.w * sx,
            h: cover.h * sy,
        }
    }

    #[test]
    fn a_zoomed_picture_stays_inside_its_part_and_its_cover_on_the_window() {
        // P288a's cut screen (from x 0.34375) and the window painted over in
        // it: low on the right, as on hk-Qcuo.
        let window = NormRect {
            x: 0.7,
            y: 0.6,
            w: 0.25,
            h: 0.35,
        };
        let layout = FrameLayout::Split {
            top: NormRect {
                x: 0.34375,
                y: 0.0,
                w: 0.65625,
                h: 1.0,
            },
            bottom: window,
            cover: Some(offcut_types::Cover {
                rect: window,
                rgb: [20, 20, 20],
            }),
        };
        let stage = stage_of(&layout, 1920);
        let (screen, cover) = (stage.pictures[0], stage.cover.unwrap());
        // The window's part of the source, inside the screen's.
        let part = |r: CropRect| (r.x, r.y, r.x + r.w, r.y + r.h);
        let was = part(under(cover.dst, screen.src, screen.dst));
        assert!((was.0 - 1_344.0).abs() < 0.01 && (was.1 - 648.0).abs() < 0.01);
        assert_eq!(
            zoomed_part(screen.src, 1.0),
            screen.src,
            "bit for bit at 1.0"
        );
        assert_eq!(
            moved_cover(cover, screen.src, screen.src, screen.dst),
            Some(cover)
        );
        for scale in [1.04, 1.12, 1.25, crate::video::MAX_TOTAL_ZOOM] {
            let shown = zoomed_part(screen.src, scale);
            let (base, now) = (part(screen.src), part(shown));
            assert!(
                now.0 >= base.0 && now.1 >= base.1 && now.2 <= base.2 && now.3 <= base.3,
                "{scale}: {shown:?} inside {:?}",
                screen.src
            );
            assert!((shown.w * scale - screen.src.w).abs() < 0.01, "{scale}");
            // The cover, wherever the zoom puts the window, is on it: the
            // window's part that is still shown, and only that.
            let moved = moved_cover(cover, screen.src, shown, screen.dst).unwrap();
            let on = part(under(moved.dst, shown, screen.dst));
            let want = (
                was.0.max(now.0),
                was.1.max(now.1),
                was.2.min(now.2),
                was.3.min(now.3),
            );
            for (got, want) in [
                (on.0, want.0),
                (on.1, want.1),
                (on.2, want.2),
                (on.3, want.3),
            ] {
                assert!((got - want).abs() < 0.05, "{scale}: {on:?} is {want:?}");
            }
            assert_eq!(moved.color, cover.color);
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
