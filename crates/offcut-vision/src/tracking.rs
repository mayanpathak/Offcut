//! `build_path`: a clip's face samples to its `FramePath` (D-635; TS §46.4;
//! v6.5implementation §9). Pure and deterministic.
//!
//! Per shot, `layout::decide` says what it is framed as (D-636). A shot with
//! one sure face, or with a group that fits one crop, is followed: the crop
//! holds still while the face (the group's middle) stays in the crop's dead
//! zone; when it leaves, the crop moves to it over at least `MIN_PAN_MS`. A
//! Fit, a Split and a Centre shot are one key each. A shot shorter than
//! `MIN_LAYOUT_MS` takes its longer neighbour's layout. Every shot starts
//! with a `cut` key, so the picture jumps with a cut or a join and never
//! pans across one. A face that is lost is held for `LOST_HOLD_MS`, then
//! the crop eases to where it was last seen.

use offcut_types::{
    CELL_MAP_BYTES, ClipInfo, FaceBox, FaceSample, FaceZone, FrameKey, FrameLayout, FramePath,
    MAX_FACE_SAMPLES, MAX_FRAME_KEYS, TimeMs,
};

use crate::layout::{Around, Decision, MIN_LAYOUT_MS, decide, group_zone, median};
use crate::shots::{Shot, shots_of};
use crate::window::{CellMap, without_window};

/// The crop holds still while the face is in the middle 20% of the crop
/// (TS §46.4 gave 30% as an assumption for TE-39 to settle). P279, round 1:
/// with 30% a move begins only once the face is 15% of the crop's width off
/// the centre, which is TE-39's line itself: a face walking 16% of the crop a
/// second was inside the line in 90.3% of frames (the worst 16.7%). With 20%
/// it is inside in every frame of `tests/follow_line.rs` (the worst 12.2%).
pub const DEAD_ZONE: f32 = 0.20;
/// A move takes at least this long (TS §46.4).
pub const MIN_PAN_MS: u32 = 400;
/// A lost face is held this long before the crop eases to its last place.
pub const LOST_HOLD_MS: u32 = 2_000;
/// A face the detector scores at least this is sure (D-636; TE-23 read 0.6).
pub const SURE_SCORE: f32 = 0.6;
/// A shot is one speaker's when one sure face is in at least this share of
/// its samples (D-636).
pub const SURE_SHARE: f32 = 0.8;

/// A face this many times as high as every other sure face of its sample
/// is the person in front of the camera; the others are behind them: a
/// poster, a screen, an audience (P281, TE-39: a commentator in front of a
/// film poster holds a face two to five times the poster's, and was shown
/// whole as "several people" in every shot).
pub const DOMINANT: f32 = 2.0;

/// The one-euro filter's constants (an assumption, TE-39): the cutoff at
/// rest, in Hz; how much speed opens it; the cutoff of the speed itself.
const EURO_MIN_CUTOFF_HZ: f32 = 1.0;
const EURO_BETA: f32 = 0.5;
const EURO_SPEED_CUTOFF_HZ: f32 = 1.0;
/// A move smaller than this share of the width is no move.
const SAME_PLACE: f32 = 0.005;
/// The crop's shape: 9 wide, 16 high.
const CROP_ASPECT: f32 = 9.0 / 16.0;
/// A followed face whose eyes are this far, as a share of the source's
/// height, from where the last key has them gets a key of its own though
/// the crop stays: a speaker who leans in or sits back moves up and down in
/// the picture, and the text kept off the face (D-642) is kept off where
/// the face is (P285, TE-40: a face held for 30 s by one key had its mouth
/// 0.17 of the height under where the key said). The eyes say it: a mouth
/// moves as it speaks, and a still, talking face read once a second had its
/// mouth anywhere in 0.10 of the height and its eyes within 0.04. One
/// sample alone may be the detector's slip: two running have to say it.
pub const ZONE_STEP: f32 = 0.05;
/// Such keys come no closer together than this.
pub const ZONE_KEY_MS: u32 = 1_000;
/// A zone's mouth and height are steadied over this many of the samples
/// last seen: the middle of each, measured from the eyes.
const SHAPE_SAMPLES: usize = 5;

/// The one-euro filter over a face's centre: little smoothing while it
/// moves, more while it rests, so a still face does not jitter and a moving
/// one is not left behind.
struct OneEuro {
    last: Option<(TimeMs, f32, f32)>,
}

impl OneEuro {
    fn alpha(dt_s: f32, cutoff_hz: f32) -> f32 {
        let tau = 1.0 / (2.0 * std::f32::consts::PI * cutoff_hz);
        1.0 / (1.0 + tau / dt_s)
    }

    fn next(&mut self, at: TimeMs, x: f32) -> f32 {
        let Some((before, value, speed)) = self.last else {
            self.last = Some((at, x, 0.0));
            return x;
        };
        let dt_s = at.get().saturating_sub(before.get()) as f32 / 1000.0;
        if dt_s <= 0.0 {
            return value;
        }
        let raw_speed = (x - value) / dt_s;
        let a_speed = Self::alpha(dt_s, EURO_SPEED_CUTOFF_HZ);
        let speed = a_speed * raw_speed + (1.0 - a_speed) * speed;
        let a = Self::alpha(dt_s, EURO_MIN_CUTOFF_HZ + EURO_BETA * speed.abs());
        let value = a * x + (1.0 - a) * value;
        self.last = Some((at, value, speed));
        value
    }
}

/// The 9:16 crop's width as a share of the clip's width; 1.0 or more for a
/// clip that is not wider than the crop, which has nowhere to move.
fn crop_share(clip: &ClipInfo) -> Option<f32> {
    let (w, h) = (clip.display_width.get(), clip.display_height.get());
    (w > 0 && h > 0).then(|| CROP_ASPECT * h as f32 / w as f32)
}

/// The sure faces of a sample.
pub(crate) fn sure(sample: &FaceSample) -> impl Iterator<Item = &FaceBox> {
    sample.faces.iter().filter(|face| face.score >= SURE_SCORE)
}

/// The speaker's face of a sample: its one sure face, or the sure face
/// that is at least `DOMINANT` times as high as every other. Two faces of
/// a size are two people, and there is no one face.
pub(crate) fn the_face(sample: &FaceSample) -> Option<&FaceBox> {
    let mut largest: Option<&FaceBox> = None;
    let mut next = 0.0_f32;
    for face in sure(sample) {
        match largest {
            Some(top) if face.rect.h > top.rect.h => {
                next = next.max(top.rect.h);
                largest = Some(face);
            }
            Some(_) => next = next.max(face.rect.h),
            None => largest = Some(face),
        }
    }
    largest.filter(|top| top.rect.h >= DOMINANT * next)
}

fn zone_of(face: &FaceBox) -> FaceZone {
    FaceZone {
        eyes_y: face.eyes_y.clamp(0.0, 1.0),
        mouth_y: face.mouth_y.clamp(0.0, 1.0),
        height: face.rect.h.clamp(0.0, 1.0),
    }
}

/// The keys of one Single shot being built.
struct Follow {
    keys: Vec<FrameKey>,
    crop: f32,
}

impl Follow {
    /// A centre the crop can take: inside the source, or the middle when
    /// the crop has nowhere to move.
    fn place(&self, x: f32) -> f32 {
        let half = self.crop / 2.0;
        if !x.is_finite() || half >= 0.5 {
            0.5
        } else {
            x.clamp(half, 1.0 - half)
        }
    }

    fn centre(&self) -> Option<f32> {
        self.keys.last().map(|key| key.cx)
    }

    /// A move to `target`, begun no earlier than `from` and landed no
    /// earlier than `by`. A move still under way is steered to the new
    /// target instead: its landing key takes the target and the later time.
    fn move_to(&mut self, from: TimeMs, by: TimeMs, target: f32, zone: Option<FaceZone>) {
        let Some(last) = self.keys.last().copied() else {
            return;
        };
        if by <= last.at {
            // The last move has not landed yet: steer it.
            if let Some(key) = self.keys.last_mut() {
                key.cx = target;
                key.zone = zone.or(key.zone);
            }
            return;
        }
        let start = from.max(last.at);
        if start > last.at {
            // Where the move starts: the crop as it stood.
            self.keys.push(FrameKey {
                at: start,
                cx: last.cx,
                cut: false,
                layout: FrameLayout::Single,
                zone: last.zone,
            });
        }
        let land = by.max(TimeMs::new(start.get().saturating_add(MIN_PAN_MS)));
        self.keys.push(FrameKey {
            at: land,
            cx: target,
            cut: false,
            layout: FrameLayout::Single,
            zone: zone.or(last.zone),
        });
    }

    /// The face is at `zone` at `at` and the crop need not move. Its eyes
    /// more than `ZONE_STEP` up or down from where the last key has them,
    /// in two samples running (`waiting` is the first of the two; one
    /// sample alone may be the detector's slip): two keys with the crop as
    /// it stands, one at the sample before the first, where the face still
    /// was where the last key has it, and one at the first with the zone it
    /// had. So the text kept off the face moves when the face did, not half
    /// way back to a key that may be many seconds old (P285, TE-40 round
    /// 3). A move still under way takes the zone where it lands. Gives the
    /// sample to wait on at the next one.
    fn refresh(
        &mut self,
        waiting: Option<Stirred>,
        from: TimeMs,
        at: TimeMs,
        zone: FaceZone,
    ) -> Option<Stirred> {
        let last = self.keys.last().copied()?;
        let by = zone.eyes_y - last.zone?.eyes_y;
        if by.abs() <= ZONE_STEP {
            return None;
        }
        if at <= last.at {
            if let Some(key) = self.keys.last_mut() {
                key.zone = Some(zone);
            }
            return None;
        }
        let now = Stirred { from, at, zone, by };
        let Some(first) = waiting.filter(|first| (first.by > 0.0) == (by > 0.0)) else {
            return Some(now);
        };
        if first.at <= last.at || first.at.get() - last.at.get() < ZONE_KEY_MS {
            return Some(now);
        }
        let still = FrameKey {
            at: first.from,
            cx: last.cx,
            cut: false,
            layout: FrameLayout::Single,
            zone: last.zone,
        };
        if first.from > last.at && first.from < first.at {
            self.keys.push(still);
        }
        self.keys.push(FrameKey {
            at: first.at,
            zone: Some(first.zone),
            ..still
        });
        // The face may have gone on: this sample against the new key.
        self.refresh(None, from, at, zone)
    }
}

/// A sample whose eyes were more than `ZONE_STEP` from the last key's:
/// where the sample before it was, where it is, its zone, and which way.
#[derive(Clone, Copy)]
struct Stirred {
    from: TimeMs,
    at: TimeMs,
    zone: FaceZone,
    by: f32,
}

/// The shape of the face a shot follows, as its last samples have it: how
/// far the mouth is under the eyes, and how high the face is. A detector
/// reads the eyes steadily; the mouth moves as it speaks and the box's
/// height stirs, so a key's zone takes the middle of the last few.
#[derive(Default)]
struct Shape {
    seen: Vec<(f32, f32)>,
}

impl Shape {
    fn steady(&mut self, zone: FaceZone) -> FaceZone {
        if self.seen.len() == SHAPE_SAMPLES {
            self.seen.remove(0);
        }
        self.seen.push((zone.mouth_y - zone.eyes_y, zone.height));
        let under = median(self.seen.iter().map(|s| s.0).collect());
        let height = median(self.seen.iter().map(|s| s.1).collect());
        FaceZone {
            eyes_y: zone.eyes_y,
            mouth_y: under.map_or(zone.mouth_y, |under| (zone.eyes_y + under).clamp(0.0, 1.0)),
            height: height.unwrap_or(zone.height),
        }
    }
}

/// What a followed shot follows: its one sure face, or the middle of its
/// group (AQ-2). A sample that does not hold it is a lost one: one face of
/// a pair alone, or a second face beside the speaker (P280a: read five
/// times a second, 19 s of the founder's walking speaker held a second
/// sure face in 1 sample of 100).
#[derive(Clone, Copy)]
enum Followed {
    Face,
    Group,
}

impl Followed {
    fn seen(self, sample: &FaceSample) -> Option<(f32, FaceZone)> {
        match self {
            Followed::Face => the_face(sample).map(|face| (face.rect.centre_x(), zone_of(face))),
            Followed::Group => {
                let more = sure(sample).count() > 1;
                let around = Around::of(sample).filter(|_| more)?;
                Some((around.centre_x(), group_zone(sample)?))
            }
        }
    }
}

/// The keys of a followed shot: the first at the shot's start, on the face;
/// then two for each move, where it starts and where it lands, and two
/// where the face has moved up or down while the crop stood.
fn follow(shot: &Shot, samples: &[&FaceSample], crop: f32, followed: Followed) -> Vec<FrameKey> {
    let mut filter = OneEuro { last: None };
    let mut path = Follow {
        keys: Vec::new(),
        crop,
    };
    let mut seen: Option<(f32, FaceZone)> = None;
    let mut shape = Shape::default();
    let mut stirred: Option<Stirred> = None;
    let mut lost_since: Option<TimeMs> = None;
    let mut before = shot.start;
    for sample in samples {
        match followed.seen(sample) {
            Some((centre, zone)) => {
                lost_since = None;
                let zone = shape.steady(zone);
                let x = path.place(filter.next(sample.at, centre));
                seen = Some((x, zone));
                match path.centre() {
                    None => path.keys.push(FrameKey {
                        at: shot.start,
                        cx: x,
                        cut: true,
                        layout: FrameLayout::Single,
                        zone: Some(zone),
                    }),
                    Some(centre) if (x - centre).abs() > DEAD_ZONE * crop / 2.0 => {
                        stirred = None;
                        path.move_to(before, sample.at, x, Some(zone));
                    }
                    Some(_) => stirred = path.refresh(stirred, before, sample.at, zone),
                }
            }
            None => {
                stirred = None;
                let since = *lost_since.get_or_insert(sample.at);
                let waited = sample.at.get().saturating_sub(since.get());
                if let (Some((x, zone)), Some(centre)) = (seen, path.centre())
                    && waited >= LOST_HOLD_MS
                    && (x - centre).abs() > SAME_PLACE
                {
                    let from = TimeMs::new(since.get().saturating_add(LOST_HOLD_MS));
                    path.move_to(from, from, x, Some(zone));
                }
            }
        }
        before = sample.at;
    }
    if path.keys.is_empty() {
        path.keys.push(centre_key(shot));
    }
    path.keys
}

/// The one key of a shot that is not followed: the centre crop, or the
/// layout that shows the frame whole or split.
fn one_key(shot: &Shot, layout: FrameLayout) -> FrameKey {
    FrameKey {
        at: shot.start,
        cx: 0.5,
        cut: true,
        layout,
        zone: None,
    }
}

fn centre_key(shot: &Shot) -> FrameKey {
    one_key(shot, FrameLayout::Single)
}

/// A shot's length. The last shot ends just after its last sample.
fn length(shot: &Shot) -> u32 {
    shot.end.get().saturating_sub(shot.start.get())
}

/// The decision shot `i` is framed by: its own, or, for a shot shorter than
/// `MIN_LAYOUT_MS`, its longer neighbour's own (D-636): a flash of another
/// picture does not change the layout for a second.
fn settled(shots: &[Shot], own: &[Decision], i: usize) -> Option<Decision> {
    let (shot, mine) = (shots.get(i)?, own.get(i).copied()?);
    if length(shot) >= MIN_LAYOUT_MS {
        return Some(mine);
    }
    let before = i
        .checked_sub(1)
        .and_then(|j| Some((shots.get(j)?, own.get(j)?)));
    let after = shots.get(i + 1).zip(own.get(i + 1));
    let longer = match (before, after) {
        (Some(b), Some(a)) => Some(if length(a.0) > length(b.0) { a } else { b }),
        (one, other) => one.or(other),
    };
    Some(longer.map_or(mine, |(_, decision)| *decision))
}

/// At most `MAX_FRAME_KEYS` keys: every `cut` key kept, the others thinned
/// evenly.
fn thin(keys: Vec<FrameKey>) -> Vec<FrameKey> {
    if keys.len() <= MAX_FRAME_KEYS {
        return keys;
    }
    let cuts = keys.iter().filter(|key| key.cut).count();
    if cuts >= MAX_FRAME_KEYS {
        return keys
            .into_iter()
            .filter(|key| key.cut)
            .take(MAX_FRAME_KEYS)
            .collect();
    }
    let (free, keep) = (keys.len() - cuts, MAX_FRAME_KEYS - cuts);
    let mut seen = 0_usize;
    keys.into_iter()
        .filter(|key| {
            if key.cut {
                return true;
            }
            let i = seen;
            seen += 1;
            (i * keep) / free != ((i + 1) * keep) / free
        })
        .collect()
}

/// The path of a clip from its samples (in any order; at most
/// `MAX_FACE_SAMPLES` are read), the times where two of its parts join, and
/// its shape. No samples, or a clip with no size, give no path.
pub fn build_path(samples: &[FaceSample], joins: &[TimeMs], clip: &ClipInfo) -> FramePath {
    build_path_with(samples, &[], joins, clip)
}

/// `build_path` with each sample's cell map (P288a): `maps` holds
/// `CELL_MAP_BYTES` for each of `samples`, in the same order, or nothing.
/// A Split's screen then leaves its speaker's window out (`window.rs`).
pub fn build_path_with(
    samples: &[FaceSample],
    maps: &[u8],
    joins: &[TimeMs],
    clip: &ClipInfo,
) -> FramePath {
    let Some(crop) = crop_share(clip) else {
        return FramePath::none();
    };
    let whole = maps.len() == samples.len() * CELL_MAP_BYTES;
    let mut ordered: Vec<(FaceSample, Option<CellMap>)> = samples
        .iter()
        .enumerate()
        .take(MAX_FACE_SAMPLES)
        .map(|(i, sample)| {
            let map = whole
                .then(|| maps.get(i * CELL_MAP_BYTES..(i + 1) * CELL_MAP_BYTES))
                .flatten()
                .and_then(CellMap::of);
            (sample.clone(), map)
        })
        .collect();
    ordered.sort_by_key(|(sample, _)| sample.at);
    ordered.dedup_by_key(|(sample, _)| sample.at);
    let (ordered, maps): (Vec<FaceSample>, Vec<Option<CellMap>>) = ordered.into_iter().unzip();
    let shots = shots_of(&ordered, joins);
    let mut inside: Vec<Vec<&FaceSample>> = Vec::with_capacity(shots.len());
    let mut own: Vec<Decision> = Vec::with_capacity(shots.len());
    for shot in &shots {
        let held: Vec<(&FaceSample, Option<CellMap>)> = ordered
            .iter()
            .zip(maps.iter().copied())
            .filter(|(s, _)| shot.holds(s.at))
            .collect();
        let samples: Vec<&FaceSample> = held.iter().map(|(s, _)| *s).collect();
        let shot_maps: Vec<CellMap> = held.iter().filter_map(|(_, map)| *map).collect();
        own.push(without_window(decide(&samples, crop), &shot_maps));
        inside.push(samples);
    }
    let mut keys: Vec<FrameKey> = Vec::new();
    for (i, (shot, inside)) in shots.iter().zip(&inside).enumerate() {
        // A move of the shot before that would land after this shot's start is cut short.
        while keys.last().is_some_and(|key| key.at >= shot.start) {
            keys.pop();
        }
        match settled(&shots, &own, i) {
            Some(Decision::Single) => keys.extend(follow(shot, inside, crop, Followed::Face)),
            Some(Decision::Group) => keys.extend(follow(shot, inside, crop, Followed::Group)),
            Some(Decision::Fit) => keys.push(one_key(shot, FrameLayout::Fit)),
            Some(Decision::Split { top, bottom, cover }) => {
                keys.push(one_key(shot, FrameLayout::Split { top, bottom, cover }));
            }
            Some(Decision::Centre) | None => keys.push(centre_key(shot)),
        }
    }
    FramePath::from_stored(thin(keys))
}
