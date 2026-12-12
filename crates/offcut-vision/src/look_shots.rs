//! V6.6b (QT6 to QT8; the founder, 2026-12-11: "if in a frame there seem 2
//! speakers show the whole frame with blur background", "no frame which is
//! out of focus and no speaker is there", "camera slowly moves the speaker
//! to the centre"). What the finished look adds to the base's shots and to
//! the framing of one shot. The base's rules (`shots.rs`, `layout.rs`,
//! `tracking.rs`) are not edited; `build_path_look` is the only caller.
//!
//! - **A cut the base does not see** (`look_cuts`). The base asks the sample
//!   after a cut to be still again (`changed_at_once`); a cut to a picture
//!   that moves, or out of one, or between two cameras on one dark room,
//!   is then no cut,
//!   and the crop of the shot before stays on the new picture: read on the
//!   product, a host drawn half out of the crop for 3.4 s. Here a sample
//!   whose picture is nearly all new, with its histogram moved and the
//!   followed face not where it was, starts a shot.
//! - **A shot nobody is found in** (`same_camera`): beside shots of the
//!   same camera in which the speaker was followed, it is framed where they
//!   are, not by the centre crop.
//! - **Two speakers** (`two_speakers`): two sure faces of a size in a shot
//!   are shown whole, never one of them alone and never a crop of the pair.
//! - **The speaker in the middle** (`at_rest`, `slow_pans`): while the crop
//!   holds, it holds on the place the face rests at, not where the face was
//!   when the crop arrived; and a move takes a second, not 0.4 s.
//! - **A face the crop does not hold** (QT12; the founder, 2026-12-12: "I
//!   don't want to see any user's face cut, trimmed down"). `not_held`: in
//!   a share of a followed shot's samples the crop cuts the speaker's face
//!   by its side, or the face is wider than the crop can show (a close-up
//!   that fills the frame). `build_path_look` shows such a shot whole. A
//!   shot nobody is found in keeps its full-screen crop (the founder, the
//!   same day: "B-roll full screen").

use offcut_types::{FaceSample, FrameKey, FramePath, LUMA_BINS, NormRect, TimeMs};

use crate::layout::median;
use crate::shots::{STILL_GAP_MS, cut_between, luma_diff};
use crate::tracking::{sure, the_face};

/// A picture that is nearly all new: at most this share of it unchanged
/// since the sample before (the base reads 0.01 to 0.05 at a cut).
pub const NEW_STILL: f32 = 0.05;
/// …and its histogram this far from the sample before's: a speaker who
/// lifts a book into the picture, or a camera that is knocked, leaves
/// nothing unchanged either and reads 0.02 to 0.09; the cuts the base
/// missed on the real clips read 0.13 to 0.34 (its own line is `SHOT_DIFF`).
pub const NEW_LUMA: f32 = 0.10;
/// …and that is this much less still than its shot has been (the median
/// of the samples before it). The base asks 0.30 (`STILL_DROP`) of both
/// neighbours; a cut out of a picture that moves (the shot's median 0.12
/// to 0.30 on the real clips) cannot fall that far, and with the two lines
/// above and the face's it does not need to: of 43 such samples on the 70
/// real clips, the 18 looked at were cuts.
pub const NEW_DROP: f32 = 0.10;
/// The followed face is "where it was" within this share of the width: the
/// same person in the same place needs no new shot.
pub const STAYED: f32 = 0.05;
/// The stillness a sample is measured against: the median of up to this
/// many samples of its shot before it.
const STILL_BACK: usize = 6;

/// Two sure faces of a size in at least this share of a shot's samples
/// that hold a sure face…
pub const TWO_SHARE: f32 = 0.25;
/// …and in at least this many of them: one sample is the detector's slip.
pub const TWO_MIN_SAMPLES: usize = 3;

/// Two shots are one camera's when the medians of their histograms are no
/// further apart than this…
pub const SAME_CAMERA: f32 = 0.12;
/// …and no shot framed somewhere else is nearly as near: a nearer camera
/// must be nearer by this much, or nothing is said.
pub const CAMERA_CLEAR: f32 = 0.04;
/// Two crops are one place within this share of the width.
const SAME_CX: f32 = 0.02;

/// The crop is moved to where the face rests when that is further than
/// this share of the crop's width from where it holds.
pub const REST_SLACK: f32 = 0.03;
/// A hold is read for its resting place when it lasts this long…
pub const REST_MIN_MS: u32 = 1_500;
/// …and the face is seen in this many of its samples.
pub const REST_MIN_SAMPLES: usize = 3;
/// A small move of the crop takes at least this long under the look (the
/// base's `MIN_PAN_MS` is 400), where the keys after it leave the room.
pub const SLOW_PAN_MS: u32 = 1_000;
/// A move is small up to this share of the crop's width: a seated speaker
/// who shifts. A longer one is a speaker who walks, and keeps the base's
/// pace: slowed, the crop was behind the face (on the real clips the face
/// cut by the crop's side went from 0.89% of samples to 1.16%).
pub const SLOW_PAN_FAR: f32 = 0.15;

fn stayed(before: &FaceSample, at: &FaceSample) -> bool {
    match (the_face(before), the_face(at)) {
        (Some(was), Some(is)) => (is.rect.centre_x() - was.rect.centre_x()).abs() <= STAYED,
        (Some(_), None) | (None, Some(_)) | (None, None) => false,
    }
}

/// The times of the cuts the base's rules do not see, in order: each the
/// time of the first sample of the new shot. `samples` are in order of
/// time; a pair the base already parts (`cut_between`, or a join between
/// them) is not named again.
pub fn look_cuts(samples: &[FaceSample], joins: &[TimeMs]) -> Vec<TimeMs> {
    let mut cuts = Vec::new();
    // The index of the first sample of the shot being read.
    let mut shot_from = 0_usize;
    for (i, pair) in samples.windows(2).enumerate() {
        let [before, at] = pair else { continue };
        let joined = joins.iter().any(|&join| before.at < join && join <= at.at);
        if joined || cut_between(before, at, samples.get(i + 2)) {
            shot_from = i + 1;
            continue;
        }
        let near = at.at.get().saturating_sub(before.at.get()) <= STILL_GAP_MS;
        let from = shot_from.max((i + 1).saturating_sub(STILL_BACK));
        let back: Vec<f32> = samples
            .get(from..=i)
            .map(|s| s.iter().map(|one| one.still).collect())
            .unwrap_or_default();
        let fell = median(back).is_some_and(|usual| at.still + NEW_DROP <= usual);
        if near
            && at.still <= NEW_STILL
            && fell
            && luma_diff(&before.luma, &at.luma) >= NEW_LUMA
            && !stayed(before, at)
        {
            cuts.push(at.at);
            shot_from = i + 1;
        }
    }
    cuts
}

/// Whether a shot starts at `at`, the sample after `before`, to the look:
/// the base's `cut_between`, or the look's own lines read on the two
/// samples alone (the stillness of `before` stands for its shot's). The
/// sampler asks it of two neighbours to know where to read every frame, so
/// that a cut of the look is on its own frame too; `look_cuts` then names
/// the cut from all the samples.
pub fn cut_between_look(before: &FaceSample, at: &FaceSample, after: Option<&FaceSample>) -> bool {
    let near = at.at > before.at && at.at.get().saturating_sub(before.at.get()) <= STILL_GAP_MS;
    cut_between(before, at, after)
        || (near
            && at.still <= NEW_STILL
            && at.still + NEW_DROP <= before.still
            && luma_diff(&before.luma, &at.luma) >= NEW_LUMA
            && !stayed(before, at))
}

/// `joins` with the look's cuts among them, in order: given to the base's
/// builder, each starts a shot as a join does.
pub fn joins_with_cuts(samples: &[FaceSample], joins: &[TimeMs]) -> Vec<TimeMs> {
    let mut all: Vec<TimeMs> = joins.to_vec();
    all.extend(look_cuts(samples, joins));
    all.sort_unstable();
    all.dedup();
    all
}

/// Whether a sample holds two people: two or more sure faces, none of them
/// the one in front (`the_face`), and two of them apart by more than half
/// the wider one's width (one face found twice is one face).
fn pair(sample: &FaceSample) -> bool {
    if the_face(sample).is_some() {
        return false;
    }
    let faces: Vec<_> = sure(sample).collect();
    faces.iter().enumerate().any(|(i, a)| {
        faces
            .iter()
            .skip(i + 1)
            .any(|b| (a.rect.centre_x() - b.rect.centre_x()).abs() > a.rect.w.max(b.rect.w) / 2.0)
    })
}

/// Whether a shot shows two speakers (the founder: "if in a frame there
/// seem 2 speakers show the whole frame").
pub fn two_speakers(inside: &[&FaceSample]) -> bool {
    let faced = inside.iter().filter(|s| sure(s).next().is_some()).count();
    let two = inside.iter().filter(|s| pair(s)).count();
    two >= TWO_MIN_SAMPLES && two as f32 >= TWO_SHARE * faced as f32
}

/// A shot's picture, for telling cameras apart: the median of each bin of
/// its samples' histograms.
pub fn picture(inside: &[&FaceSample]) -> [u8; LUMA_BINS] {
    let mut out = [0_u8; LUMA_BINS];
    for (bin, slot) in out.iter_mut().enumerate() {
        let values: Vec<f32> = inside
            .iter()
            .filter_map(|s| s.luma.get(bin).map(|&v| f32::from(v)))
            .collect();
        *slot = median(values).map_or(0, |v| v.clamp(0.0, 255.0) as u8);
    }
    out
}

/// Where the camera of `shot` is framed in the shots that follow a face:
/// `others` holds, for each such shot, its picture and its crop's centre.
/// The nearest picture within `SAME_CAMERA` says it, unless a shot framed
/// somewhere else is within `CAMERA_CLEAR` of being as near.
pub fn same_camera(shot: &[u8; LUMA_BINS], others: &[([u8; LUMA_BINS], f32)]) -> Option<f32> {
    let (near, cx) = others
        .iter()
        .map(|(other, cx)| (luma_diff(shot, other), *cx))
        .min_by(|a, b| a.0.total_cmp(&b.0))?;
    if near > SAME_CAMERA {
        return None;
    }
    let contested = others.iter().any(|(other, at)| {
        (at - cx).abs() > SAME_CX && luma_diff(shot, other) < near + CAMERA_CLEAR
    });
    (!contested).then_some(cx)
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

/// The keys of one followed shot, each hold of the crop put on the place
/// the face rests at through it. A hold is a run of keys with one centre:
/// from a cut or a move's landing up to where the next move starts (`end`
/// for the shot's last). No key is added, moved in time or taken away.
pub fn at_rest(keys: &mut [FrameKey], inside: &[&FaceSample], crop: f32, end: TimeMs) {
    let mut from = 0_usize;
    while let Some(first) = keys.get(from).copied() {
        let mut until = from + 1;
        while keys
            .get(until)
            .is_some_and(|key| !key.cut && (key.cx - first.cx).abs() <= f32::EPSILON)
        {
            until += 1;
        }
        let held_to = if until < keys.len() {
            keys.get(until - 1).map_or(end, |key| key.at)
        } else {
            end
        };
        let seen: Vec<f32> = inside
            .iter()
            .filter(|s| first.at <= s.at && s.at <= held_to)
            .filter_map(|s| the_face(s))
            .map(|face| place(face.rect.centre_x(), crop))
            .collect();
        let long = held_to.get().saturating_sub(first.at.get()) >= REST_MIN_MS;
        if long
            && seen.len() >= REST_MIN_SAMPLES
            && let Some(rest) = median(seen)
            && (rest - first.cx).abs() > REST_SLACK * crop
        {
            for key in keys.iter_mut().take(until).skip(from) {
                key.cx = rest;
            }
        }
        from = until;
    }
}

/// The keys of one followed shot, each small move of the crop (up to
/// `SLOW_PAN_FAR` of the crop's width) after which the crop rests (no
/// other move for `REST_MIN_MS`) given at least `SLOW_PAN_MS` where the
/// key after it (or `end`) leaves the room: a landing is put later, never
/// earlier, and never onto the next key. A speaker who keeps moving is
/// followed at the base's pace.
pub fn slow_pans(keys: &mut [FrameKey], crop: f32, end: TimeMs) {
    for i in 1..keys.len() {
        let (Some(before), Some(land)) = (keys.get(i - 1).copied(), keys.get(i).copied()) else {
            continue;
        };
        let moved = (land.cx - before.cx).abs();
        if land.cut || moved <= f32::EPSILON || moved > SLOW_PAN_FAR * crop {
            continue;
        }
        // The crop rests after it: the key after the landing holds its centre for `REST_MIN_MS`.
        let next = keys.get(i + 1).copied();
        let after = keys.get(i + 2).map_or(end, |key| key.at);
        let rests = match next {
            None => end.get().saturating_sub(land.at.get()) >= REST_MIN_MS,
            Some(next) => {
                !next.cut
                    && (next.cx - land.cx).abs() <= f32::EPSILON
                    && after.get().saturating_sub(land.at.get()) >= REST_MIN_MS
            }
        };
        if !rests {
            continue;
        }
        let limit = next.map_or(end, |next| next.at).get();
        let want = before.at.get().saturating_add(SLOW_PAN_MS);
        let at = want.min(limit.saturating_sub(1));
        if at > land.at.get()
            && let Some(key) = keys.get_mut(i)
        {
            key.at = TimeMs::new(at);
        }
    }
}

/// A face is cut by a crop when more than this share of its width is
/// outside the crop.
pub const CUT_SHARE: f32 = 0.25;
/// A face is wider than a crop can show when its box (which leaves out the
/// hair and the ears) is over this share of the crop's width.
pub const WIDE_SHARE: f32 = 0.85;
/// A shot is not held by its crop when the face is cut in at least this
/// many of its samples…
pub const CUT_MIN_SAMPLES: usize = 2;
/// …and in at least this share of the samples the face is found in.
pub const CUT_SHOT_SHARE: f32 = 0.15;

/// Whether the crop of width `crop` (a share of the frame's) centred at
/// `cx` cuts `face`: more than `CUT_SHARE` of the face's width is outside
/// it. The crop never leaves the frame.
pub fn cut_by(face: &NormRect, cx: f32, crop: f32) -> bool {
    let left = (cx - crop / 2.0).clamp(0.0, (1.0 - crop).max(0.0));
    let right = left + crop;
    let outside = (left - face.x).max(0.0) + (face.x + face.w - right).max(0.0);
    outside > CUT_SHARE * face.w
}

/// Whether the crop of a followed shot (`keys`, the shot's own) does not
/// hold its speaker: the speaker's face (`the_face`) is cut by the crop, as
/// the keys move it, or is wider than `WIDE_SHARE` of the crop, in
/// `CUT_MIN_SAMPLES` samples or more and in at least `CUT_SHOT_SHARE` of
/// the samples the face is found in.
pub fn not_held(keys: &[FrameKey], inside: &[&FaceSample], crop: f32) -> bool {
    let path = FramePath::from_stored(keys.to_vec());
    let faced: Vec<(&FaceSample, &NormRect)> = inside
        .iter()
        .filter_map(|sample| the_face(sample).map(|face| (*sample, &face.rect)))
        .collect();
    let cut = faced
        .iter()
        .filter(|(sample, rect)| {
            rect.w > WIDE_SHARE * crop
                || path
                    .cx_at(sample.at)
                    .is_some_and(|cx| cut_by(rect, cx, crop))
        })
        .count();
    cut >= CUT_MIN_SAMPLES && cut as f32 >= CUT_SHOT_SHARE * faced.len() as f32
}
