//! V6.11.1 (P609, D-1228): the cards of a short with a new background whose
//! head is too low for captions under it. The page then gives the whole short
//! one made-up face, as high as the picture, that begins with the hair
//! (D-1226, `web/src/workers/render/baked.ts`), and `face_zones` puts the
//! captions on the wall above it. Its rule for the event zone reads one box
//! round every caption of a stretch, here of the whole short: one caption
//! that reaches higher took the room above from every card, and each card
//! then stood on the face.
//!
//! Here each visual of the zone gets the room that is free on the wall while
//! it is shown itself: from the top of the safe area down to the captions on
//! screen in its time, or to the hair. It keeps that place for its whole time.
//! A room lower than the visual makes it smaller; one that would leave its
//! words too small to read leaves it out: the captions say them anyway.
//! Only for that made-up face: any other scene is drawn as before.
//!
//! `low_head` (P610, D-1229) says where the middle of such a head is, for the
//! shape that frames the speaker (`events/shape_frame.rs`).

use std::collections::BTreeMap;

use offcut_types::{ClipInfo, FaceZone, FrameKey, OutMs};

use super::{
    Band, EYES_ABOVE, FaceText, Moves, Report, SAMPLE_MS, Seen, bands, in_zone, last_at, union,
};
use crate::display_list::{DrawCmd, Rect};
use crate::events::{self, EventTrack};
use crate::placement::{self, EVENT_ZONE_GAP};
use crate::safe_area::SAFE_AREA;
use crate::staged::Place;
use crate::{Scene, frame_layout};

/// The finished picture of a new background (`look-numbers.ts`, `BAKED`).
const FINISHED: (u32, u32) = (1_088, 1_920);
/// The smallest words of a card made smaller, in logical pixels: a little
/// under the smallest a card is laid out with (24; assumption).
pub const WALL_TEXT_MIN: f32 = 22.0;
/// And a visual is never smaller than this much of its size (assumption).
pub const WALL_SCALE_MIN: f32 = 0.5;
/// The middle of such a head is this much of the height under the middle of
/// its zone's hair line and its mouth: the hair reaches 80 rows of 1,920 over
/// that line (`hairTouch`), the chin about 180 under the mouth (assumption).
const HEAD_BELOW: f32 = 50.0 / 1_920.0;

/// The made-up face of `keys`: the picture is a finished one, and every key
/// has the same face, as high as the picture. No face of a recording is that.
fn made_up(keys: &[FrameKey], clip: &ClipInfo) -> Option<FaceZone> {
    let zone = keys.first()?.zone?;
    let finished = (clip.display_width.get(), clip.display_height.get()) == FINISHED;
    let whole = zone.height == 1.0 && keys.iter().all(|key| key.zone == Some(zone));
    (finished && whole).then_some(zone)
}

/// The free rows of the wall over a face that begins at `hair`, beside
/// captions whose lines are `lines`: above them, or between them and the
/// hair where the person has put them at the top; the higher of the two.
fn room(lines: Option<Band>, hair: f32) -> Option<Rect> {
    let rows = |top: f32, bottom: f32| {
        (bottom > top).then_some(Rect {
            y: top,
            h: bottom - top,
            ..SAFE_AREA
        })
    };
    let Some(lines) = lines else {
        return rows(SAFE_AREA.y, hair);
    };
    let above = rows(SAFE_AREA.y, hair.min(lines.top - EVENT_ZONE_GAP));
    let under = rows((lines.bottom + EVENT_ZONE_GAP).max(SAFE_AREA.y), hair);
    [above, under]
        .into_iter()
        .flatten()
        .max_by(|a, b| a.h.total_cmp(&b.h))
}

/// Where a visual that is laid out in `content`, its smallest words `words`
/// high, goes in `room`.
fn placed(content: Rect, words: Option<f32>, room: Option<Rect>) -> Place {
    room.and_then(|room| frame_layout::squeezed(content, room))
        .filter(|(k, ..)| *k == 1.0 || *k >= WALL_SCALE_MIN)
        .filter(|(k, ..)| *k == 1.0 || words.is_none_or(|size| size * k >= WALL_TEXT_MIN))
        .map_or(Place::NotDrawn, |(k, dx, dy)| Place::Fitted(k, dx, dy))
}

impl Scene {
    /// Where the middle of a head too low for captions under it is, hair to
    /// chin, as a share of the picture's height; `None` for a scene without a
    /// made-up face.
    pub(crate) fn low_head(&self) -> Option<f32> {
        let (keys, clip) = self.video.framed()?;
        let zone = made_up(keys, clip)?;
        Some((zone.eyes_y - EYES_ABOVE + zone.mouth_y) / 2.0 + HEAD_BELOW)
    }

    /// `face` with every visual of the event zone on the wall, for a scene of
    /// a made-up face; for any other, `face` as it is.
    pub(super) fn on_the_wall(&self, face: Option<FaceText>) -> Option<FaceText> {
        let Some((zone, clip)) = self
            .video
            .framed()
            .and_then(|(keys, clip)| Some((made_up(keys, clip)?, clip)))
        else {
            return face;
        };
        // A placement the person moved has no stretches: the captions stay.
        let mut face = face.unwrap_or_else(|| FaceText {
            spans: vec![(0, None)],
            report: Report::default(),
            wall: None,
        });
        for (_, moves) in &mut face.spans {
            // Every frame is drawn through `frame_with`, and under the hook
            // title no visual is: both stand on the wall.
            *moves = Some(Moves {
                zone_on_top: true,
                ..moves.unwrap_or(Moves {
                    captions_dy: 0.0,
                    zone_dy: 0.0,
                    zone_on_top: true,
                })
            });
        }
        let wall = self.tracks.iter().map(|track| {
            if in_zone(track) {
                self.wall_of(track, &face, (zone, clip))
            } else {
                Place::Kept
            }
        });
        face.wall = Some(wall.collect());
        Some(face)
    }

    /// The place of one visual of the zone for all of its time.
    fn wall_of(&self, track: &EventTrack, face: &FaceText, on: (FaceZone, &ClipInfo)) -> Place {
        let mut seen: BTreeMap<usize, Seen> = BTreeMap::new();
        let (mut zoom, mut words) = (1.0_f32, None::<f32>);
        let mut drawn = Vec::new();
        for ms in (0..self.time_map.out_duration().get()).step_by(SAMPLE_MS as usize) {
            let t = OutMs::new(ms);
            drawn.clear();
            events::draw(track, t, &mut drawn);
            if drawn.is_empty() || self.hooked(t) {
                continue;
            }
            for cmd in &drawn {
                // One character is a badge's number or a quote's mark: no word.
                if let DrawCmd::GlyphRun { size, text, .. } = cmd
                    && text.chars().nth(1).is_some()
                {
                    words = Some(words.map_or(*size, |least| least.min(*size)));
                }
            }
            zoom = zoom.max(self.video.scale_at(t));
            let span = last_at(face.spans.iter().map(|(from, _)| *from), ms).unwrap_or(0);
            let texts = seen.entry(span).or_default();
            let chunks = self.chunks.iter().enumerate();
            texts.chunks.extend(
                chunks
                    .filter(|(_, chunk)| chunk.visible_at(t))
                    .map(|(i, _)| i),
            );
            let emojis = self.emojis.iter().enumerate();
            texts.emojis.extend(
                emojis
                    .filter(|(_, emoji)| emoji.start <= t && t < emoji.until)
                    .map(|(i, _)| i),
            );
        }
        let lines = seen.iter().flat_map(|(span, texts)| {
            let moves = face.spans.get(*span).and_then(|(_, moves)| *moves);
            let dy = moves.map_or(0.0, |moves| moves.captions_dy);
            let boxes = self.caption_boxes(texts).into_iter();
            boxes.map(move |r| Rect { y: r.y + dy, ..r })
        });
        let lines = union(lines).map(|all| Band {
            top: all.y,
            bottom: all.y + all.h,
        });
        let content = track.card().map_or_else(
            || placement::event_zone(self.caption_block),
            |card| card.rect(),
        );
        let hair = bands(on.0, on.1, zoom).eyes.top;
        placed(content, words, room(lines, hair))
    }

    /// Where `track`, one of the scene's own, stands on the wall; `None` for
    /// a scene without a made-up face, and for what is not the zone's.
    pub(crate) fn wall_place(&self, track: &EventTrack) -> Option<Place> {
        let wall = self.face.as_ref()?.wall.as_ref()?;
        let at = self
            .tracks
            .iter()
            .position(|own| std::ptr::eq(own, track))?;
        wall.get(at).copied().filter(|_| in_zone(track))
    }
}

#[cfg(test)]
mod tests {
    use offcut_types::{
        CropOffset, DurMs, EditState, FrameLayout, FramePath, Quantity, StyleId, TimeMap, TimeMs,
        Unit,
    };

    use super::*;
    use crate::testing::{clip, number_event, plan, profile, transcript, word};
    use crate::{FontSet, SceneInput, Theme, build_scene};

    /// "3,000" at 1,180 ms on a picture of `size`, whose one face is `zone`.
    fn scene((width, height): (u32, u32), zone: FaceZone) -> Scene {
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
        let picture = clip(width, height, 10_000);
        let scene = build_scene(SceneInput {
            transcript: &transcript,
            plan: &plan(&transcript, &[number_event(value, 2, 1_180, 1_600)]),
            edit: &EditState::default(),
            clip: &picture,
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
            zone: Some(zone),
        }]);
        scene.with_frame_path(&path, &picture, CropOffset::new(0.0).unwrap())
    }

    /// The hair begins at `hair` of 1,920 (`lowZone` in `baked.ts`).
    fn made_up_at(hair: f32) -> FaceZone {
        FaceZone {
            eyes_y: hair / 1_920.0 + 0.06,
            mouth_y: 0.82,
            height: 1.0,
        }
    }

    #[test]
    fn only_the_made_up_face_of_a_finished_picture_has_a_wall() {
        let zone = made_up_at(900.0);
        assert!(scene(FINISHED, zone).face.unwrap().wall.is_some());
        // The hair line at 900, the mouth at 1,574: the middle of the head is at 1,287.
        let head = scene(FINISHED, zone).low_head().unwrap();
        assert!((head * 1_920.0 - 1_287.2).abs() < 0.5);
        let real = FaceZone {
            height: 0.99,
            ..zone
        };
        for (size, zone) in [
            (FINISHED, real),
            ((1_080, 1_920), zone),
            ((1_920, 1_080), zone),
        ] {
            let scene = scene(size, zone);
            // What the scene draws by is what it was without this file.
            assert_eq!(
                scene.on_the_wall(scene.placed_texts()),
                scene.placed_texts()
            );
            assert_eq!(scene.face, scene.placed_texts());
            assert_eq!(scene.low_head(), None);
            assert!(scene.tracks.iter().all(|t| scene.wall_place(t).is_none()));
        }
    }

    #[test]
    fn a_number_stands_on_the_wall_and_with_no_room_there_is_neither_drawn_nor_heard() {
        let number = |scene: &Scene| scene.wall_place(scene.tracks.first().unwrap());
        let free = scene(FINISHED, made_up_at(900.0));
        assert!(matches!(number(&free), Some(Place::Fitted(k, _, dy)) if k == 1.0 && dy < 0.0));
        assert_eq!(free.sound_cues().len(), 1);
        let none = scene(FINISHED, made_up_at(300.0));
        assert_eq!(number(&none), Some(Place::NotDrawn));
        assert!(none.sound_cues().is_empty());
        let shown = |scene: &Scene| scene.frame_at(OutMs::new(1_500)).cmds.len();
        assert!(shown(&none) < shown(&free));
    }

    #[test]
    fn a_lower_room_makes_a_card_smaller_until_its_words_would_be_too_small() {
        let card = Rect {
            y: 800.0,
            h: 400.0,
            ..SAFE_AREA
        };
        let lines = |top: f32| {
            Some(Band {
                top,
                bottom: top + 180.0,
            })
        };
        let at = |top: f32, words: f32| placed(card, Some(words), room(lines(top), 900.0));
        // 300 free rows for 400: three quarters.
        assert!(matches!(at(590.0, 40.0), Place::Fitted(k, ..) if (k - 0.75).abs() < 1e-3));
        assert_eq!(at(590.0, 24.0), Place::NotDrawn);
        // 190 rows over the captions and 150 under them: less than half.
        let least = placed(card, None, room(lines(480.0), 850.0));
        assert_eq!(least, Place::NotDrawn);
        // Nothing is made larger, and captions put at the top leave the rows under them.
        assert!(matches!(at(800.0, 24.0), Place::Fitted(k, ..) if k == 1.0));
        assert_eq!(room(lines(250.0), 900.0).unwrap().y, 470.0);
        assert_eq!(room(None, 200.0), None);
    }
}
