//! V6.5 (v6.5implementation D-642, section 12; the founder's QD-7): text off
//! the face. A path's keys say where the face they follow has its eyes and
//! its mouth. For each stretch (the keys from a cut, or from a key whose
//! face has moved, to the next) that is drawn as the 9:16 crop, those become
//! an eyes band and a mouth band on the canvas, through the crop and the
//! stretch's largest zoom; the stretch's captions get the placement nearest
//! the clip's own that keeps their lines clear of the face (under the mouth
//! or above the eyes, never between the two), and the event zone the first
//! of three places that is clear of both bands. Only while the caption placement is
//! the default, and only for a path with zones: any other scene is drawn
//! exactly as before.
//!
//! The captions of a stretch move together, block and lines: one block for
//! the stretch, so a caption does not jump from chunk to chunk; a stretch
//! that starts without a cut starts between two captions, and, when the
//! clip's own block is not clear of its face, keeps the block of the
//! stretch before while that is.
//! Constants are (assumption, TE-40).

use std::collections::{BTreeMap, BTreeSet};

use offcut_types::{CaptionPlacement, ClipInfo, FaceZone, FrameKey, OutMs, TimeMs};

use crate::captions::Chunk;
use crate::display_list::{DisplayList, Rect};
use crate::events::EventTrack;
use crate::placement::{self, EVENT_ZONE_GAP};
use crate::safe_area::{CANVAS_HEIGHT, SAFE_AREA};
use crate::staged::{self, Place};
use crate::{Scene, framing, hit};

mod wall;

/// The eyes band, above and below the eyes' line, in face heights.
pub const EYES_ABOVE: f32 = 0.06;
pub const EYES_BELOW: f32 = 0.06;
/// The mouth band, above and below the mouth's line, in face heights.
pub const MOUTH_ABOVE: f32 = 0.05;
pub const MOUTH_BELOW: f32 = 0.07;
/// The placements tried, from the clip's own upward.
pub const PLACEMENT_STEP: f32 = 0.05;
/// A caption above the eyes keeps this far above the eyes band, in logical
/// pixels: about one step of the search, for a head that bobs between two
/// of the path's keys.
pub const EYES_ROOM: f32 = 40.0;
/// How often a shot's zoom and texts are read along the program.
pub const SAMPLE_MS: u32 = 50;
/// A key whose eyes are this far, as a share of the source's display
/// height, from the first face of its stretch starts a new one: the speaker
/// has moved (`offcut-vision`'s `ZONE_STEP`: the eyes say it, a mouth moves
/// as it speaks).
pub const MOVED: f32 = 0.05;

/// A band across the canvas, in logical pixels.
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Band {
    pub top: f32,
    pub bottom: f32,
}

impl Band {
    /// How much of `r`'s height is inside the band: 0.0 when it is clear.
    pub fn over(self, r: Rect) -> f32 {
        (self.bottom.min(r.y + r.h) - self.top.max(r.y)).max(0.0)
    }

    fn join(self, other: Band) -> Band {
        Band {
            top: self.top.min(other.top),
            bottom: self.bottom.max(other.bottom),
        }
    }

    /// Every place the band has while the frame is zoomed from 1.0 to `zoom`
    /// about the canvas's middle (`video::Track`: a crop is zoomed about its
    /// centre, and a crop as high as the frame never moves up or down).
    fn zoomed(self, zoom: f32) -> Band {
        let middle = CANVAS_HEIGHT / 2.0;
        let at = |y: f32| middle + (y - middle) * zoom;
        Band {
            top: self.top.min(at(self.top)),
            bottom: self.bottom.max(at(self.bottom)),
        }
    }
}

/// Where a face has its eyes and its mouth on the canvas.
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Bands {
    pub eyes: Band,
    pub mouth: Band,
}

impl Bands {
    fn join(self, other: Bands) -> Bands {
        Bands {
            eyes: self.eyes.join(other.eyes),
            mouth: self.mouth.join(other.mouth),
        }
    }

    fn clear_of(self, r: Rect) -> bool {
        self.eyes.over(r) == 0.0 && self.mouth.over(r) == 0.0
    }
}

/// The bands of `zone` (shares of the source's display height) on the canvas
/// of `clip`'s 9:16 crop, for a frame zoomed from 1.0 to `zoom`.
pub fn bands(zone: FaceZone, clip: &ClipInfo, zoom: f32) -> Bands {
    let (width, height) = (
        clip.display_width.get() as f32,
        clip.display_height.get() as f32,
    );
    // The crop's rows: the whole height of a frame wider than 9:16, the
    // middle of a narrower one (`framing::crop_rect`).
    let (crop_y, crop_h) = if framing::loses_sides(clip) {
        (0.0, height)
    } else {
        let rows = width * 16.0 / 9.0;
        ((height - rows) / 2.0, rows)
    };
    let on_canvas = |share: f32| (share * height - crop_y) / crop_h * CANVAS_HEIGHT;
    let band = |centre: f32, above: f32, below: f32| {
        Band {
            top: on_canvas(centre - above * zone.height),
            bottom: on_canvas(centre + below * zone.height),
        }
        .zoomed(zoom.max(1.0))
    };
    Bands {
        eyes: band(zone.eyes_y, EYES_ABOVE, EYES_BELOW),
        mouth: band(zone.mouth_y, MOUTH_ABOVE, MOUTH_BELOW),
    }
}

/// What a shot's captions could be kept clear of.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Cleared {
    Both,
    /// No placement is clear of the face: the clip's own is kept, and it
    /// is clear of the eyes; the mouth is under a caption.
    Eyes,
    /// No placement is clear of the face, and the clip's own, kept, is
    /// over the eyes.
    Neither,
}

/// The face as a caption keeps off it: from `EYES_ROOM` above the eyes band
/// to the bottom of the mouth band. A caption is above it or under it, and
/// never between the eyes and the mouth (P285, TE-40 round 2: a caption
/// across the nose was over the eyes or the mouth as soon as the head
/// moved, and reads as a bar across the face).
fn face(bands: Bands) -> Band {
    Band {
        top: bands.eyes.top - EYES_ROOM,
        bottom: bands.mouth.bottom,
    }
}

/// Whether `texts`, moved by `dy`, are clear of the face of `bands`.
pub fn clear_at(texts: &[Rect], bands: Bands, dy: f32) -> bool {
    let face = face(bands);
    let mut moved = texts.iter().map(|r| Rect { y: r.y + dy, ..*r });
    moved.all(|r| face.over(r) == 0.0)
}

/// How far the captions whose boxes at the default placement are `texts`
/// move (0.0 or less: up) to stay off `bands`: to the placement nearest the
/// default that is clear of the face (under the mouth, or above the eyes);
/// with none, not at all: the clip's own placement, which is the lowest and
/// so has the least over the mouth; `Eyes` when it is clear of the eyes.
pub fn caption_move(texts: &[Rect], bands: Bands) -> (f32, Cleared) {
    let own = placement::block_at(CaptionPlacement::bottom());
    let steps = (1.0 / PLACEMENT_STEP).round() as u32;
    let clear = (0..=steps).find_map(|step| {
        let share = (1.0 - step as f32 * PLACEMENT_STEP).clamp(0.0, 1.0);
        let dy = placement::block_at(CaptionPlacement::new(share)?).y - own.y;
        clear_at(texts, bands, dy).then_some(dy)
    });
    if let Some(dy) = clear {
        return (dy, Cleared::Both);
    }
    let on_eyes = texts.iter().any(|r| bands.eyes.over(*r) > 0.0);
    (
        0.0,
        if on_eyes {
            Cleared::Neither
        } else {
            Cleared::Eyes
        },
    )
}

/// Where the event zone goes for a stretch whose caption block is `block`
/// and whose captions' lines reach from `lines.top` to `lines.bottom`
/// (`None`: it shows no caption): today's side of the block, else the other
/// side, else the top of the safe area, else its bottom (where the captions
/// were, when they have gone above the eyes); the first that is inside the
/// safe area, `EVENT_ZONE_GAP` off the lines and clear of both bands, and
/// whether one was. With none, the one of them inside the safe area and off
/// the lines with the least over the eyes, then over the mouth; today's
/// side when there is none of those either.
pub fn zone_move(block: Rect, lines: Option<Band>, bands: Bands) -> (Rect, bool) {
    let today = placement::event_zone(block);
    let other = Rect {
        y: if today.y < block.y {
            block.y + block.h + EVENT_ZONE_GAP
        } else {
            block.y - EVENT_ZONE_GAP - today.h
        },
        ..today
    };
    let top = Rect {
        y: SAFE_AREA.y,
        ..today
    };
    let usable = |zone: &&Rect| {
        let in_safe_area = zone.y >= SAFE_AREA.y && zone.y + zone.h <= SAFE_AREA.y + SAFE_AREA.h;
        let off_captions = lines.is_none_or(|lines| {
            zone.y + zone.h + EVENT_ZONE_GAP <= lines.top || lines.bottom + EVENT_ZONE_GAP <= zone.y
        });
        in_safe_area && off_captions
    };
    let under = Rect {
        y: SAFE_AREA.y + SAFE_AREA.h - today.h,
        ..today
    };
    let places = [today, other, top, under];
    if let Some(zone) = places
        .iter()
        .filter(usable)
        .find(|zone| bands.clear_of(**zone))
    {
        return (*zone, true);
    }
    let least = places.iter().filter(usable).min_by(|a, b| {
        let eyes = bands.eyes.over(**a).total_cmp(&bands.eyes.over(**b));
        eyes.then(bands.mouth.over(**a).total_cmp(&bands.mouth.over(**b)))
    });
    (least.copied().unwrap_or(today), false)
}

/// A run of a path's keys whose face stays in one place: from a key that
/// starts a shot, or one whose face has moved, to the next such key.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct Stretch {
    /// The first and the last of its keys.
    pub first: usize,
    pub last: usize,
    /// Where it starts on the recording's time: a cut's own time, else half
    /// way from the key before (the picture eases from one to the other).
    pub from: TimeMs,
    /// It starts with a cut (the path's first key does).
    pub cut: bool,
}

/// The stretches of `keys`, in order. A stretch ends at a cut, and at a key
/// whose eyes are more than `MOVED` from the stretch's first face.
pub fn stretches(keys: &[FrameKey]) -> Vec<Stretch> {
    let mut out: Vec<Stretch> = Vec::new();
    let mut first_face: Option<FaceZone> = None;
    let mut before: Option<TimeMs> = None;
    for (i, key) in keys.iter().enumerate() {
        let moved = first_face
            .zip(key.zone)
            .is_some_and(|(was, is)| (is.eyes_y - was.eyes_y).abs() > MOVED);
        match (out.last_mut(), before) {
            (Some(open), Some(_)) if !key.cut && !moved => {
                open.last = i;
                first_face = first_face.or(key.zone);
            }
            (_, earlier) => {
                let half_way = earlier
                    .filter(|_| !key.cut)
                    .map(|earlier| TimeMs::new(earlier.get().midpoint(key.at.get())));
                out.push(Stretch {
                    first: i,
                    last: i,
                    from: half_way.unwrap_or(key.at),
                    cut: half_way.is_none(),
                });
                first_face = key.zone;
            }
        }
        before = Some(key.at);
    }
    out
}

/// Where the texts of one stretch go.
#[derive(Clone, Copy, Debug, PartialEq)]
pub(crate) struct Moves {
    /// The captions and their emoji, from where the scene laid them out.
    pub captions_dy: f32,
    /// The visuals of the event zone, from the clip's zone.
    pub zone_dy: f32,
    /// The zone is at the top of the safe area, where the hook title is.
    pub zone_on_top: bool,
}

/// What `place_texts` did, for the tests and TE-40's table.
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq)]
pub struct Report {
    /// Stretches drawn as the 9:16 crop whose keys have a zone.
    pub stretches: u32,
    pub captions_moved: u32,
    /// Stretches whose captions clear the eyes but not the mouth.
    pub captions_over_mouth: u32,
    /// Stretches whose captions could not clear the eyes: the clip's
    /// placement.
    pub captions_kept: u32,
    pub zones_moved: u32,
    /// Stretches with no place for the event zone that clears both bands.
    pub zones_kept: u32,
    /// The hook title's lockup reaches into the eyes band of a stretch it
    /// is shown in: it stays where it is (D-642: "when there is no room").
    pub hook_over_eyes: bool,
}

/// The moves of a scene's stretches along the program.
#[derive(Clone, Debug, PartialEq)]
pub struct FaceText {
    /// From which millisecond of the program each stretch is shown, in
    /// order, and its moves (`None`: nothing of it moves).
    spans: Vec<(u32, Option<Moves>)>,
    pub report: Report,
    /// V6.11.1 (P609): where each track stands on the wall of a new
    /// background; none but above a made-up face (`wall`).
    wall: Option<Vec<Place>>,
}

/// What is read of one stretch along the program.
#[derive(Default)]
struct Seen {
    zoom: f32,
    chunks: BTreeSet<usize>,
    emojis: BTreeSet<usize>,
    hooked: bool,
}

fn union(boxes: impl Iterator<Item = Rect>) -> Option<Rect> {
    boxes.reduce(|a, b| {
        let (x, y) = (a.x.min(b.x), a.y.min(b.y));
        Rect {
            x,
            y,
            w: (a.x + a.w).max(b.x + b.w) - x,
            h: (a.y + a.h).max(b.y + b.h) - y,
        }
    })
}

/// The index of the last of `starts` (in order) at or before `at`.
fn last_at<T: PartialOrd + Copy>(starts: impl Iterator<Item = T>, at: T) -> Option<usize> {
    starts
        .take_while(|start| *start <= at)
        .count()
        .checked_sub(1)
}

pub(crate) fn in_zone(track: &EventTrack) -> bool {
    match track {
        EventTrack::NumberReveal(_)
        | EventTrack::ListReveal(_)
        | EventTrack::FromTo(_)
        | EventTrack::IconPop(_) => true,
        // V6.6b (D-679, P310): a big emoji is the zone's, as an icon is.
        EventTrack::BigEmoji(_) => true,
        // V6.6b (D-670): the cards.
        EventTrack::ListBuilder(_)
        | EventTrack::NumberMoment(_)
        | EventTrack::QuoteCard(_)
        | EventTrack::Versus(_) => true,
        // V6.6b (P317): a definition's card.
        EventTrack::DefinitionCard(_) => true,
        // V6.6b (P318): a step tracker's card.
        EventTrack::StepTracker(_) => true,
        // V6.6b (P319): a timeline's card.
        EventTrack::Timeline(_) => true,
        // V6.6b (P320): a checklist's card.
        EventTrack::Checklist(_) => true,
        // V6.6b (D-688, P316): the end card stands low over the held frame, in no zone of a face.
        EventTrack::EndCard(_) => false,
        // V6.6b (D-712, P321e): the text moment is over the whole canvas, not moved off a face.
        EventTrack::KineticMoment(_) => false,
        // V6.6b (D-684, P323): a shape frame holds the video, and stands in no zone.
        EventTrack::ShapeFrame(_) => false,
        // V6.6b (D-684, P324): a wipe is over the whole canvas, in no zone.
        EventTrack::Transition(_) => false,
        EventTrack::HookTitle(_)
        | EventTrack::KeywordPop(_)
        | EventTrack::PunchIn(_)
        | EventTrack::Emphasis(_)
        | EventTrack::Emoji(_) => false,
    }
}

/// V6.6b (D-670, P298): where a card taller than the event zone `zone`
/// (`card::CARD_GROW`) goes in a stretch whose face is known and whose zone is
/// moved by `zone_dy`: fitted into the zone there, at one scale. The zone is
/// what `zone_move` keeps clear of the face; the room a card grows into above
/// it is not. `None` for a card that fits the zone, and for any other track.
fn tall_card_place(track: &EventTrack, zone: Rect, zone_dy: f32) -> Option<Place> {
    let rect = track.card()?.rect();
    if rect.h <= zone.h {
        return None;
    }
    let placed = Rect {
        y: zone.y + zone_dy,
        ..zone
    };
    let (k, dx, dy) = crate::frame_layout::squeezed(rect, placed)?;
    Some(Place::Fitted(k, dx, dy))
}

impl Scene {
    /// Places every stretch's texts for the path the video follows: called
    /// when the path or the zoom changes.
    pub(crate) fn place_texts(&mut self) {
        self.face = self.on_the_wall(self.placed_texts());
    }

    /// V6.5 (D-642): what was moved off the face, by stretch; `None` for a
    /// scene with no zones or a caption placement the person moved.
    pub fn face_text(&self) -> Option<Report> {
        self.face.as_ref().map(|face| face.report)
    }

    /// The moves of the stretch of the frame at `t`; `None` when nothing of
    /// it moves.
    pub(crate) fn face_moves(&self, t: OutMs) -> Option<Moves> {
        let face = self.face.as_ref()?;
        let span = last_at(face.spans.iter().map(|(from, _)| *from), t.get())?;
        face.spans.get(span)?.1
    }

    /// `frame_at` for a time whose stretch has moves (or none): the video
    /// as any frame has it, the captions and the zone's visuals moved, the
    /// hook title where `hook` has it (P288c: a poster's may move off the
    /// face). While the hook title is shown, a visual moved to the top of
    /// the safe area is not drawn: the title is there.
    pub(crate) fn frame_with(&self, t: OutMs, moves: Option<Moves>, hook: Place) -> DisplayList {
        let moves = moves.unwrap_or(Moves {
            captions_dy: 0.0,
            zone_dy: 0.0,
            zone_on_top: false,
        });
        let under_hook = moves.zone_on_top && self.hooked(t);
        let zone = placement::event_zone(self.caption_block);
        let place = |track: &EventTrack| {
            if matches!(track, EventTrack::HookTitle(_)) {
                hook
            } else if let Some(on_wall) = self.wall_place(track) {
                if under_hook { Place::NotDrawn } else { on_wall }
            } else if let Some(fitted) = tall_card_place(track, zone, moves.zone_dy) {
                // V6.6b: a tall card keeps to the zone, moved or not.
                if under_hook { Place::NotDrawn } else { fitted }
            } else if !in_zone(track) || moves.zone_dy == 0.0 {
                Place::Kept
            } else if under_hook {
                Place::NotDrawn
            } else {
                Place::Fitted(1.0, 0.0, moves.zone_dy)
            }
        };
        let video = vec![self.video.cmd(t, self.canvas)];
        self.compose(t, video, moves.captions_dy, place)
    }

    /// A visual of the event zone is on screen at `t`.
    fn zone_shown(&self, t: OutMs) -> bool {
        let mut drawn = Vec::new();
        for track in self.tracks.iter().filter(|track| in_zone(track)) {
            crate::events::draw(track, t, &mut drawn);
        }
        !drawn.is_empty()
    }

    /// The first time at or after `ms` when no caption and no visual of the
    /// event zone is part-way shown: a stretch that starts without a cut
    /// starts there, so that no text moves while it is read.
    fn settled(&self, ms: u32, end: u32) -> u32 {
        let mut at = ms;
        while at < end {
            let t = OutMs::new(at);
            let part_way = |chunk: &&Chunk| chunk.show.start < t && t < chunk.show.end;
            if let Some(chunk) = self.chunks.iter().find(part_way) {
                at = chunk.show.end.get();
            } else if at > 0 && self.zone_shown(OutMs::new(at - 1)) && self.zone_shown(t) {
                at += SAMPLE_MS;
            } else {
                break;
            }
        }
        at
    }

    /// From which millisecond of the program each of `runs` is shown, in
    /// order: at its cut, else at the first settled time after its start.
    fn spans(&self, runs: &[Stretch]) -> Vec<(u32, usize)> {
        let end = self.time_map.out_duration().get();
        let run_at = |ms: u32| {
            let at = self.video.rec_at(OutMs::new(ms))?;
            Some(last_at(runs.iter().map(|run| run.from), at).unwrap_or(0))
        };
        let mut spans: Vec<(u32, usize)> = Vec::new();
        for ms in (0..end).step_by(SAMPLE_MS as usize) {
            let Some(run) = run_at(ms) else {
                continue;
            };
            let Some((_, shown)) = spans.last() else {
                spans.push((0, run));
                continue;
            };
            if *shown == run {
                continue;
            }
            // The millisecond it starts at, between this sample and the last.
            let sampled = ms.saturating_sub(SAMPLE_MS) + 1..=ms;
            let exact = sampled.into_iter().find(|ms| run_at(*ms) == Some(run));
            let start = exact.unwrap_or(ms);
            let cut = runs.get(run).is_some_and(|run| run.cut);
            let from = if cut { start } else { self.settled(start, end) };
            // A stretch that would start after this one is never shown.
            while spans.last().is_some_and(|(earlier, _)| *earlier >= from) {
                spans.pop();
            }
            spans.push((from, run));
        }
        spans
    }

    /// The zoom and the texts of each of `spans`, by its index, read every
    /// `SAMPLE_MS` of the program. A span shown whole or split is left out:
    /// its texts are off its pictures already (D-637).
    fn seen(&self, spans: &[(u32, usize)]) -> BTreeMap<usize, Seen> {
        let mut all: BTreeMap<usize, Seen> = BTreeMap::new();
        let end = self.time_map.out_duration().get();
        for ms in (0..end).step_by(SAMPLE_MS as usize) {
            let t = OutMs::new(ms);
            let Some(span) = last_at(spans.iter().map(|(from, _)| *from), ms) else {
                continue;
            };
            if self.video.stage_at(t).is_some() {
                continue;
            }
            let seen = all.entry(span).or_default();
            seen.zoom = seen.zoom.max(self.video.scale_at(t));
            if self.hooked(t) {
                seen.hooked = true;
                continue;
            }
            if let Some(chunk) = self.chunks.iter().position(|chunk| chunk.visible_at(t)) {
                seen.chunks.insert(chunk);
            }
            let shown = |emoji: &crate::events::emoji::Placed| emoji.start <= t && t < emoji.until;
            let emojis = self.emojis.iter().enumerate();
            seen.emojis
                .extend(emojis.filter(|(_, emoji)| shown(emoji)).map(|(i, _)| i));
        }
        all
    }

    /// The boxes of what `seen` shows with the captions: each chunk's lines,
    /// with the style's decoration above and below, and each emoji.
    fn caption_boxes(&self, seen: &Seen) -> Vec<Rect> {
        let around = self.style.decoration_height();
        let lines = seen.chunks.iter().filter_map(|i| {
            let words = hit::word_boxes(self.chunks.get(*i)?);
            let lines = union(words.into_iter().map(|(_, r)| r))?;
            Some(Rect {
                y: lines.y - around,
                h: lines.h + 2.0 * around,
                ..lines
            })
        });
        let emojis = seen
            .emojis
            .iter()
            .filter_map(|i| Some(self.emojis.get(*i)?.rect));
        lines.chain(emojis).collect()
    }

    fn placed_texts(&self) -> Option<FaceText> {
        if !self.texts_move() {
            return None;
        }
        let (keys, clip) = self.video.framed()?;
        if keys.iter().all(|key| key.zone.is_none()) {
            return None;
        }
        let hook = self.tracks.iter().find_map(|track| {
            if let EventTrack::HookTitle(hook) = track {
                staged::lockup_box(hook)
            } else {
                None
            }
        });
        let zone = placement::event_zone(self.caption_block);
        // V6.6b (P298): a scene with a card taller than the zone draws every
        // stretch that has a face through `frame_with`, which keeps the card
        // to the zone; a scene without one is placed as before.
        let tall = self
            .tracks
            .iter()
            .any(|track| tall_card_place(track, zone, 0.0).is_some());
        let runs = stretches(keys);
        let shown = self.spans(&runs);
        let seen = self.seen(&shown);
        let mut report = Report::default();
        let mut spans = Vec::new();
        // Where the captions of the stretch before are, within one shot.
        let mut stays: Option<f32> = None;
        for (i, (from, run)) in shown.iter().enumerate() {
            let bands = seen.get(&i).and_then(|seen| {
                let run = runs.get(*run)?;
                let zones = keys.get(run.first..=run.last)?.iter();
                let on_canvas = zones.filter_map(|key| Some(bands(key.zone?, clip, seen.zoom)));
                Some((seen, on_canvas.reduce(Bands::join)?))
            });
            let Some((seen, bands)) = bands else {
                spans.push((*from, None));
                stays = None;
                continue;
            };
            report.stretches += 1;
            // The speaker has moved inside a shot: the captions go back to
            // the clip's own place when that is clear, and else stay where
            // they are while that is clear of the face's new place, so that
            // they move as seldom as they can (R-10).
            let texts = self.caption_boxes(seen);
            let same_shot = runs.get(*run).is_some_and(|run| !run.cut);
            let stay = |dy: &f32| {
                same_shot && !clear_at(&texts, bands, 0.0) && clear_at(&texts, bands, *dy)
            };
            // V6.6b (QT25): under a look, a block under the lips is under the mouth where it is.
            let lips = runs.get(*run).filter(|_| self.mouth_first).and_then(|run| {
                let keys = keys.get(run.first..=run.last)?;
                crate::mouth_first::stretch_lips(keys, clip, seen.zoom)
            });
            let (captions_dy, cleared) =
                if lips.is_some_and(|lips| crate::mouth_first::under_mouth(&texts, bands, lips)) {
                    (0.0, Cleared::Both)
                } else {
                    stays
                        .filter(stay)
                        .map_or_else(|| caption_move(&texts, bands), |dy| (dy, Cleared::Both))
                };
            stays = Some(captions_dy);
            let block = Rect {
                y: self.caption_block.y + captions_dy,
                ..self.caption_block
            };
            let lines = union(texts.iter().copied()).map(|all| Band {
                top: all.y + captions_dy,
                bottom: all.y + all.h + captions_dy,
            });
            let (placed, clear) = zone_move(block, lines, bands);
            let zone_dy = placed.y - zone.y;
            report.captions_moved += u32::from(captions_dy != 0.0);
            report.captions_over_mouth += u32::from(cleared == Cleared::Eyes);
            report.captions_kept += u32::from(cleared == Cleared::Neither);
            report.zones_moved += u32::from(zone_dy != 0.0);
            report.zones_kept += u32::from(!clear);
            if seen.hooked && hook.is_some_and(|lockup| bands.eyes.over(lockup) > 0.0) {
                report.hook_over_eyes = true;
            }
            let moves = Moves {
                captions_dy,
                zone_dy,
                zone_on_top: placed.y == SAFE_AREA.y,
            };
            let moved = captions_dy != 0.0 || zone_dy != 0.0;
            let moved = moved || tall;
            spans.push((*from, moved.then_some(moves)));
        }
        (report.stretches > 0).then_some(FaceText {
            spans,
            report,
            wall: None,
        })
    }
}

#[cfg(test)]
mod tests {
    use offcut_types::{
        CropOffset, DurMs, EditState, FrameKey, FrameLayout, FramePath, Quantity, StyleId, TimeMap,
        TimeMs, Unit,
    };

    use super::*;
    use crate::testing::{clip, number_event, plan, profile, transcript, word};
    use crate::{FontSet, SceneInput, Theme, build_scene};

    /// "3,000" counted up from 1,180 ms on a 1920 x 1080 recording whose one
    /// shot follows the drills' face.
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
            // A mouth in today's event zone, above the captions: the
            // captions stay and the zone goes to the top of the safe area.
            zone: Some(FaceZone {
                eyes_y: 0.36,
                mouth_y: 0.56,
                height: 0.55,
            }),
        }]);
        assert_eq!(path.keys().len(), 1);
        scene.with_frame_path(&path, &landscape, CropOffset::new(0.0).unwrap())
    }

    #[test]
    fn a_visual_moved_to_the_top_waits_for_the_hook_title_to_end() {
        let mut scene = scene();
        let t = OutMs::new(1_500);
        let moves = scene.face_moves(t).unwrap();
        assert!(moves.zone_on_top && moves.zone_dy == SAFE_AREA.y - 804.0);
        let shown = scene.frame_at(t).cmds.len();
        assert!(shown > 1);
        // Under a hook title neither the caption nor the visual is drawn.
        scene.hook_until = Some(OutMs::new(2_000));
        assert_eq!(scene.frame_at(t).cmds.len(), 1);
        // It is the place at the top that hides the visual: one moved
        // anywhere else is drawn under the hook, as today's is.
        let elsewhere = Moves {
            zone_on_top: false,
            ..moves
        };
        assert!(scene.frame_with(t, Some(elsewhere), Place::Kept).cmds.len() > 1);
        // From the hook's end the visual is there, still held.
        assert!(scene.frame_at(OutMs::new(2_050)).cmds.len() > 1);
    }

    #[test]
    fn a_stretchs_bands_are_read_at_its_largest_zoom() {
        let scene = scene();
        let still = scene.seen(&[(0, 0)]);
        assert_eq!(still.get(&0).map(|seen| seen.zoom), Some(1.0));
        // A join at 1 s: the jump-cut zoom from there on, and the texts are
        // placed again for it.
        let joined = scene.with_join_points(&[TimeMs::new(1_000)]);
        let seen = joined.seen(&[(0, 0)]);
        assert_eq!(seen.get(&0).map(|seen| seen.zoom), Some(crate::JUMP_ZOOM));
        assert!(joined.face.is_some());
    }
}
