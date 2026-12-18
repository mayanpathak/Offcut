//! V6.7 part T, P356 (F2 of the 14 December report; and F1's measured
//! cause): under the finished look, **a shot whose source frames have faces
//! is never framed on none.**
//!
//! Two ways the look's path left the faces out, read on the founder's
//! sources (`two-80lpa`, the AV1 roadmap; `$KIT/runs/b6-p356/`):
//!
//! - A crop on the wall between two people. The base's key for a shot can
//!   sit where no face is (a short shot taking its neighbour's layout, the
//!   centre crop of a wide two-shot): the person sees an empty wall, and a
//!   shape frame opens around it (`0028`, 0 to 6.5 s).
//! - The whole frame, letterboxed, for one speaker with a smaller face
//!   behind them (a face on a monitor, a poster, a guest far back). QT7
//!   shows a shot whole when there "seem 2 speakers", and any second sure
//!   face less than half the speaker's height made two (the AV1 roadmap:
//!   the speaker 0.39 of the frame high, the monitor's face 0.22, in every
//!   speaker shot: every short of "Export all" letterboxed, face height p50
//!   0.18 to 0.22).
//!
//! The rule, as plan §13 gives it: the crop takes the larger or nearer
//! face; the whole frame (on its blur) only for two faces of a size, QT7's
//! two speakers. A shot shown whole for one person in front of the camera
//! (a face over `WINDOW_FACE_MAX` high, the base's own sign of it) with
//! only smaller faces beside them is framed on that person. A crop that
//! holds none of the shot's faces is moved to the larger face, or, for two
//! faces of a size, the shot is shown whole. A shot too short for a layout
//! of its own keeps its layout (D-636) and only moves to a face. Screens,
//! slides and speakers' windows (small faces, `Split`) are left as they are.

use offcut_types::{FaceBox, FaceSample, FaceZone, FrameKey, FrameLayout, FramePath, TimeMs};

use crate::layout::{SEEN_SHARE, WINDOW_FACE_MAX};
use crate::look_shots::{TWO_MIN_SAMPLES, TWO_SHARE, cut_by};
use crate::shots::Shot;
use crate::tracking::sure;

/// Two faces are of a size when the larger is less than this many times as
/// high as the smaller: two people at one distance (`two-80lpa`'s wide
/// shot: 0.16 and 0.14, 1.1 times). The roadmap's speaker is 1.8 times the
/// monitor's face; the base's `DOMINANT` (2.0) took both for two people.
pub const SIMILAR: f32 = 1.5;
/// A crop holds none of a shot's faces when every sure face is cut by it
/// (`cut_by`, QT12's measure) in at least this share of the samples that
/// hold one.
pub const NONE_SHARE: f32 = 0.5;

/// A sample's sure faces, the highest first.
fn ranked(sample: &FaceSample) -> Vec<&FaceBox> {
    let mut faces: Vec<&FaceBox> = sure(sample).collect();
    faces.sort_by(|a, b| b.rect.h.total_cmp(&a.rect.h));
    faces
}

/// Two faces apart: their centres further apart than half the wider one's
/// width (one face found twice is one face, as QT7's `pair`).
fn apart(a: &FaceBox, b: &FaceBox) -> bool {
    (a.rect.centre_x() - b.rect.centre_x()).abs() > a.rect.w.max(b.rect.w) / 2.0
}

/// Whether a sample shows two faces of a size, apart.
fn of_a_size(sample: &FaceSample) -> bool {
    let faces = ranked(sample);
    faces.iter().enumerate().any(|(i, a)| {
        faces
            .iter()
            .skip(i + 1)
            .any(|b| apart(a, b) && a.rect.h < SIMILAR * b.rect.h)
    })
}

/// Whether a shot shows two faces of a size: QT7's share and count
/// (`TWO_SHARE`, `TWO_MIN_SAMPLES`), with `SIMILAR` for "of a size".
pub fn similar_pair(inside: &[&FaceSample]) -> bool {
    let faced = inside.iter().filter(|s| sure(s).next().is_some()).count();
    let two = inside.iter().filter(|s| of_a_size(s)).count();
    two >= TWO_MIN_SAMPLES && two as f32 >= TWO_SHARE * faced as f32
}

/// The larger face of a sample: its highest sure face, when no other face
/// is of a size with it.
fn larger(sample: &FaceSample) -> Option<&FaceBox> {
    let faces = ranked(sample);
    let first = *faces.first()?;
    match faces.get(1) {
        Some(next) if first.rect.h < SIMILAR * next.rect.h => None,
        _ => Some(first),
    }
}

fn median(mut values: Vec<f32>) -> Option<f32> {
    values.retain(|v| v.is_finite());
    values.sort_by(f32::total_cmp);
    let n = values.len();
    match n {
        0 => None,
        _ if n % 2 == 1 => values.get(n / 2).copied(),
        _ => Some((values.get(n / 2 - 1)? + values.get(n / 2)?) / 2.0),
    }
}

/// The face the crop takes through a shot: the centre and the zone of the
/// median of each sample's `pick`, when one is picked in at least
/// `SEEN_SHARE` of the samples that hold a sure face.
fn through(
    inside: &[&FaceSample],
    pick: impl Fn(&FaceSample) -> Option<&FaceBox>,
) -> Option<(f32, FaceZone)> {
    let faced = inside.iter().filter(|s| sure(s).next().is_some()).count();
    let picked: Vec<&FaceBox> = inside.iter().filter_map(|s| pick(s)).collect();
    if faced == 0 || (picked.len() as f32) < SEEN_SHARE * faced as f32 {
        return None;
    }
    let zone = FaceZone {
        eyes_y: median(picked.iter().map(|f| f.eyes_y).collect())?.clamp(0.0, 1.0),
        mouth_y: median(picked.iter().map(|f| f.mouth_y).collect())?.clamp(0.0, 1.0),
        height: median(picked.iter().map(|f| f.rect.h).collect())?.clamp(0.0, 1.0),
    };
    Some((
        median(picked.iter().map(|f| f.rect.centre_x()).collect())?,
        zone,
    ))
}

/// The larger face through a shot (no face of a size beside it).
pub fn larger_face(inside: &[&FaceSample]) -> Option<(f32, FaceZone)> {
    through(inside, larger)
}

/// A sample's highest sure face, of a size with another or not.
fn highest(sample: &FaceSample) -> Option<&FaceBox> {
    ranked(sample).first().copied()
}

/// The highest face through a shot.
fn highest_face(inside: &[&FaceSample]) -> Option<(f32, FaceZone)> {
    through(inside, highest)
}

/// Whether the crop of `keys` holds none of the shot's faces: in at least
/// `NONE_SHARE` of the samples with a sure face, every one is cut by the
/// crop where the keys put it. Only a crop can: a key showing the whole
/// frame, or a screen and its window, holds what the frame holds.
pub fn holds_none(keys: &[FrameKey], inside: &[&FaceSample], crop: f32) -> bool {
    if keys.is_empty() || keys.iter().any(|key| key.layout != FrameLayout::Single) {
        return false;
    }
    let path = FramePath::from_stored(keys.to_vec());
    let faced: Vec<&&FaceSample> = inside.iter().filter(|s| sure(s).next().is_some()).collect();
    let none = faced
        .iter()
        .filter(|s| {
            path.cx_at(s.at)
                .is_some_and(|cx| sure(s).all(|face| cut_by(&face.rect, cx, crop)))
        })
        .count();
    !faced.is_empty() && none as f32 >= NONE_SHARE * faced.len() as f32
}

/// A centre the crop can take (the base's `Follow::place`).
fn place(x: f32, crop: f32) -> f32 {
    let half = crop / 2.0;
    if !x.is_finite() || half >= 0.5 {
        0.5
    } else {
        x.clamp(half, 1.0 - half)
    }
}

fn single(at: TimeMs, cx: f32, zone: FaceZone, crop: f32) -> FrameKey {
    FrameKey {
        at,
        cx: place(cx, crop),
        cut: true,
        layout: FrameLayout::Single,
        zone: Some(zone),
    }
}

fn whole(at: TimeMs) -> FrameKey {
    FrameKey {
        at,
        cx: 0.5,
        cut: true,
        layout: FrameLayout::Fit,
        zone: None,
    }
}

/// The module's rule on one shot's keys, as the look framed them. `long`:
/// the shot may have a layout of its own (`MIN_LAYOUT_MS`, D-636). A clip
/// no wider than the crop, and a shot with no face in most of its samples,
/// keep their keys.
pub fn faced(keys: &mut Vec<FrameKey>, shot: &Shot, inside: &[&FaceSample], crop: f32, long: bool) {
    if crop >= 1.0 || keys.is_empty() {
        return;
    }
    let faced = inside.iter().filter(|s| sure(s).next().is_some()).count();
    if (faced as f32) < SEEN_SHARE * inside.len() as f32 {
        return;
    }
    let at = keys.first().map_or(shot.start, |key| key.at);
    if keys.iter().all(|key| key.layout == FrameLayout::Fit) {
        // Shown whole: for two faces of a size, yes; for one person in front of the camera, no.
        if long
            && !similar_pair(inside)
            && let Some((cx, zone)) = larger_face(inside)
            && zone.height >= WINDOW_FACE_MAX
        {
            *keys = vec![single(at, cx, zone, crop)];
        }
        return;
    }
    if !holds_none(keys, inside, crop) {
        return;
    }
    if long && similar_pair(inside) {
        *keys = vec![whole(at)];
    } else if let Some((cx, zone)) = larger_face(inside).or_else(|| highest_face(inside)) {
        *keys = vec![single(at, cx, zone, crop)];
    }
}
