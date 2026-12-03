//! `build_path`: a clip's face samples to its `FramePath` (D-635; TS §46.4;
//! v6.5implementation §9). Pure and deterministic.
//!
//! Per shot: a shot with one sure face is followed (Single); until P281's
//! layout decision every other shot keeps the centre crop. In a Single shot
//! the crop holds still while the face stays in the crop's dead zone; when
//! the face leaves it, the crop moves to the face over at least `MIN_PAN_MS`.
//! Every shot starts with a `cut` key, so the crop jumps with a cut or a
//! join and never pans across one. A face that is lost is held for
//! `LOST_HOLD_MS`, then the crop eases to where it was last seen.

use offcut_types::{
    ClipInfo, FaceBox, FaceSample, FaceZone, FrameKey, FrameLayout, FramePath, MAX_FACE_SAMPLES,
    MAX_FRAME_KEYS, ShotKind, TimeMs,
};

use crate::shots::{Shot, shots_of};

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

/// The one-euro filter's constants (an assumption, TE-39): the cutoff at
/// rest, in Hz; how much speed opens it; the cutoff of the speed itself.
const EURO_MIN_CUTOFF_HZ: f32 = 1.0;
const EURO_BETA: f32 = 0.5;
const EURO_SPEED_CUTOFF_HZ: f32 = 1.0;
/// A move smaller than this share of the width is no move.
const SAME_PLACE: f32 = 0.005;
/// The crop's shape: 9 wide, 16 high.
const CROP_ASPECT: f32 = 9.0 / 16.0;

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
fn sure(sample: &FaceSample) -> impl Iterator<Item = &FaceBox> {
    sample.faces.iter().filter(|face| face.score >= SURE_SCORE)
}

/// The one sure face of a sample, when there is exactly one.
pub(crate) fn the_face(sample: &FaceSample) -> Option<&FaceBox> {
    let mut faces = sure(sample);
    let first = faces.next()?;
    faces.next().is_none().then_some(first)
}

/// Until P281 (`layout.rs`): a shot is Single when exactly one sure face is
/// in at least `SURE_SHARE` of its samples; any other keeps the centre crop.
/// P280a: a sample with a second sure face counts against that share and no
/// more. Read five times a second, a shot of 19 s of the founder's walking
/// speaker held two sure faces in 1 sample of 100, and lost its whole path
/// to that one sample while "any sample with more than one" decided.
fn kind_of(samples: &[&FaceSample]) -> ShotKind {
    let with_one = samples.iter().filter(|s| the_face(s).is_some()).count();
    if !samples.is_empty() && with_one as f32 >= SURE_SHARE * samples.len() as f32 {
        ShotKind::Single
    } else {
        ShotKind::Centre
    }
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
}

/// The keys of a Single shot: the first at the shot's start, on the face;
/// then two for each move, where it starts and where it lands.
fn follow(shot: &Shot, samples: &[&FaceSample], crop: f32) -> Vec<FrameKey> {
    let mut filter = OneEuro { last: None };
    let mut path = Follow {
        keys: Vec::new(),
        crop,
    };
    let mut seen: Option<(f32, FaceZone)> = None;
    let mut lost_since: Option<TimeMs> = None;
    let mut before = shot.start;
    for sample in samples {
        match the_face(sample) {
            Some(face) => {
                lost_since = None;
                let x = path.place(filter.next(sample.at, face.rect.centre_x()));
                let zone = zone_of(face);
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
                        path.move_to(before, sample.at, x, Some(zone));
                    }
                    Some(_) => {}
                }
            }
            None => {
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

/// The one key of a shot that keeps the centre crop.
fn centre_key(shot: &Shot) -> FrameKey {
    FrameKey {
        at: shot.start,
        cx: 0.5,
        cut: true,
        layout: FrameLayout::Single,
        zone: None,
    }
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
    let Some(crop) = crop_share(clip) else {
        return FramePath::none();
    };
    let mut ordered: Vec<FaceSample> = samples.iter().take(MAX_FACE_SAMPLES).cloned().collect();
    ordered.sort_by_key(|sample| sample.at);
    ordered.dedup_by_key(|sample| sample.at);
    let mut keys: Vec<FrameKey> = Vec::new();
    for shot in shots_of(&ordered, joins) {
        let inside: Vec<&FaceSample> = ordered.iter().filter(|s| shot.holds(s.at)).collect();
        // A move of the shot before that would land after this shot's start is cut short.
        while keys.last().is_some_and(|key| key.at >= shot.start) {
            keys.pop();
        }
        match kind_of(&inside) {
            ShotKind::Single => keys.extend(follow(&shot, &inside, crop)),
            ShotKind::Centre | ShotKind::Fit | ShotKind::Split => keys.push(centre_key(&shot)),
        }
    }
    FramePath::from_stored(thin(keys))
}
