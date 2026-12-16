//! V6.6b (QT2): the path of a clip under the finished look. The base's path
//! (`build_path_with`, not edited), then one rule the base does not have:
//! **a clip has one speaker's window.**
//!
//! The base frames each shot alone. On a screen recording with the speaker
//! in a small window that leaves three faults, read on `hk-QcuoOgv2LI0`'s
//! shorts (the quick pass, 7 shorts): a part read at fewer than `MAPS_MIN`
//! points keeps the window in its screen, so the speaker is shown twice (1
//! short); a part whose screen scrolls is no "screen" to `decide`, which
//! then follows the small face as a Single, a crop of the frame's corner (4
//! shorts); and each part finds the window again, a cell away from the last
//! part's, so the speaker's picture and the painted cover jump at a join (1
//! short of the 3 read in full).
//!
//! Here the clip's best-read Split (the most cell maps) gives the window,
//! and every shot that shows the speaker in it is framed by it: the same
//! screen, the same speaker's picture, the same cover's place. A shot keeps
//! the colour its own cover found, since the page behind the window may
//! change; one without takes the nearest shot's. A shot nothing was read in
//! goes with the shots beside it, and a shot shorter than `MIN_LAYOUT_MS`
//! with its longer neighbour, as the base's does.
//!
//! QT6 to QT8 (`look_shots.rs`): the shots are the base's and the cuts the
//! base does not see; and a shot the window does not frame is the base's
//! with three rules of the look: two speakers are shown whole, a followed
//! speaker is held on the place the face rests at and moved to slowly, and
//! a shot nobody is found in is framed as its camera's other shots are.
//! QT12: a followed shot whose crop does not hold the face (the face cut by
//! the crop's side, or wider than the crop can show) is shown whole.
//! A shot none of this says anything of keeps the base's keys, key for key.

use std::cmp::Reverse;

use offcut_types::{
    CELL_MAP_BYTES, ClipInfo, Cover, FaceSample, FrameKey, FrameLayout, FramePath, LUMA_BINS,
    MAX_FACE_SAMPLES, MAX_FRAME_KEYS, NormRect, TimeMs,
};

use crate::layout::{Decision, MIN_LAYOUT_MS, SEEN_SHARE, WINDOW_GROW, decide};
// V6.7 part T (P356, F2): a shot with faces is never framed on none.
use crate::look_faces::faced;
use crate::look_shots::{
    at_rest, joins_with_cuts, not_held, picture, same_camera, slow_pans, two_speakers,
};
use crate::shots::{Shot, shots_of};
use crate::tracking::{SURE_SHARE, build_path_with, sure};
use crate::window::{CellMap, without_window};

/// The 9:16 crop's width over its height, as the base's own (`tracking.rs`).
const CROP_ASPECT: f32 = 9.0 / 16.0;

/// A shot's own window is the clip's only if it is at most this many times
/// as wide and as high as the clip's: a window twice the size is another
/// layout of the recording, and keeps its own framing.
pub const WINDOW_SAME: f32 = 2.0;

/// What one shot shows, read alone as the base reads it.
struct Seen {
    /// The base's decision for the shot.
    own: Decision,
    /// The cell maps read in it.
    maps: usize,
    /// The samples read in it.
    samples: usize,
    /// The sure faces of each sample that has one.
    faces: Vec<Vec<NormRect>>,
}

/// The clip's window: the Split every shot of it is framed by, and the room
/// a face is in when it is the speaker's in that window.
struct Window {
    top: NormRect,
    bottom: NormRect,
    cover: Option<Cover>,
    room: NormRect,
}

fn crop_share(clip: &ClipInfo) -> Option<f32> {
    let (w, h) = (clip.display_width.get(), clip.display_height.get());
    (w > 0 && h > 0).then(|| CROP_ASPECT * h as f32 / w as f32)
}

fn centre(rect: &NormRect) -> (f32, f32) {
    (rect.x + rect.w / 2.0, rect.y + rect.h / 2.0)
}

/// Whether `rect` has its centre in `room` and is no larger than it.
fn within(room: &NormRect, rect: &NormRect) -> bool {
    let (x, y) = centre(rect);
    (room.x..=room.x + room.w).contains(&x)
        && (room.y..=room.y + room.h).contains(&y)
        && rect.w <= room.w
        && rect.h <= room.h
}

fn grown(rect: NormRect, by: f32) -> NormRect {
    let (left, top) = ((rect.x - by).clamp(0.0, 1.0), (rect.y - by).clamp(0.0, 1.0));
    let right = (rect.x + rect.w + by).clamp(0.0, 1.0);
    let bottom = (rect.y + rect.h + by).clamp(0.0, 1.0);
    NormRect {
        x: left,
        y: top,
        w: right - left,
        h: bottom - top,
    }
}

/// The samples in time order, each with its map, as `build_path_with` reads
/// them: at most `MAX_FACE_SAMPLES`, one a time, maps only when whole.
fn ordered<'a>(
    samples: &[FaceSample],
    maps: &'a [u8],
) -> (Vec<FaceSample>, Vec<Option<CellMap<'a>>>) {
    let whole = maps.len() == samples.len() * CELL_MAP_BYTES;
    let mut read: Vec<(FaceSample, Option<CellMap>)> = samples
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
    read.sort_by_key(|(sample, _)| sample.at);
    read.dedup_by_key(|(sample, _)| sample.at);
    read.into_iter().unzip()
}

fn seen_in(shot: &Shot, samples: &[FaceSample], maps: &[Option<CellMap>], crop: f32) -> Seen {
    let held: Vec<(&FaceSample, Option<CellMap>)> = samples
        .iter()
        .zip(maps.iter().copied())
        .filter(|(sample, _)| shot.holds(sample.at))
        .collect();
    let inside: Vec<&FaceSample> = held.iter().map(|(sample, _)| *sample).collect();
    let shot_maps: Vec<CellMap> = held.iter().filter_map(|(_, map)| *map).collect();
    Seen {
        own: without_window(decide(&inside, crop), &shot_maps),
        maps: shot_maps.len(),
        samples: inside.len(),
        faces: inside
            .iter()
            .map(|sample| sure(sample).map(|face| face.rect).collect::<Vec<_>>())
            .filter(|faces| !faces.is_empty())
            .collect(),
    }
}

/// The clip's window: the Split whose window the maps found (a cover, or a
/// screen cut to leave it out) in the shot with the most maps, the earliest
/// of equals. `None` when no shot of the clip has one.
fn window_of(seen: &[Seen]) -> Option<Window> {
    let found = |own: &Decision| match own {
        Decision::Split { top, cover, .. } => cover.is_some() || *top != NormRect::FULL,
        Decision::Single | Decision::Group | Decision::Fit | Decision::Centre => false,
    };
    let (_, best) = seen
        .iter()
        .enumerate()
        .filter(|(_, shot)| found(&shot.own))
        .max_by_key(|(i, shot)| (shot.maps, Reverse(*i)))?;
    let Decision::Split { top, bottom, cover } = best.own else {
        return None;
    };
    let room = cover.map_or_else(|| grown(bottom, WINDOW_GROW), |c| c.rect);
    Some(Window {
        top,
        bottom,
        cover,
        room,
    })
}

/// Whether a shot shows the speaker in the clip's window; `None` for a shot
/// nothing was read in. A Split: its own window in the clip's room and of
/// its size. Any other shot: a face in at least `SEEN_SHARE` of its samples,
/// and in `SURE_SHARE` of those every face inside the room.
fn in_window(shot: &Seen, window: &Window) -> Option<bool> {
    if shot.samples == 0 {
        return None;
    }
    let room = &window.room;
    Some(match shot.own {
        Decision::Split { bottom, .. } => {
            let (x, y) = centre(&bottom);
            (room.x..=room.x + room.w).contains(&x)
                && (room.y..=room.y + room.h).contains(&y)
                && bottom.w <= WINDOW_SAME * room.w
                && bottom.h <= WINDOW_SAME * room.h
        }
        Decision::Single | Decision::Group | Decision::Fit | Decision::Centre => {
            let with = shot.faces.len();
            let inside = shot
                .faces
                .iter()
                .filter(|faces| faces.iter().all(|face| within(room, face)))
                .count();
            with as f32 >= SEEN_SHARE * shot.samples as f32
                && inside as f32 >= SURE_SHARE * with as f32
        }
    })
}

fn length(shot: &Shot) -> u32 {
    shot.end.get().saturating_sub(shot.start.get())
}

/// The longer of the shots beside shot `i`, with what is known of it; the
/// later one of two of a length is not preferred (as the base's `settled`).
fn longer_beside<'a, T>(shots: &'a [Shot], known: &'a [T], i: usize) -> Option<&'a T> {
    let before = i
        .checked_sub(1)
        .and_then(|j| Some((shots.get(j)?, known.get(j)?)));
    let after = shots.get(i + 1).zip(known.get(i + 1));
    let longer = match (before, after) {
        (Some(b), Some(a)) => Some(if length(a.0) > length(b.0) { a } else { b }),
        (one, other) => one.or(other),
    };
    longer.map(|(_, what)| what)
}

/// Which shots are framed by the clip's window.
fn taken(shots: &[Shot], seen: &[Seen], window: &Window) -> Vec<bool> {
    let own: Vec<Option<bool>> = seen.iter().map(|shot| in_window(shot, window)).collect();
    // A shot nothing was read in goes with the shots beside it that were read.
    let known: Vec<bool> = own
        .iter()
        .enumerate()
        .map(|(i, mine)| {
            mine.unwrap_or_else(|| {
                let before = i.checked_sub(1).and_then(|j| own.get(j).copied().flatten());
                let after = own.get(i + 1).copied().flatten();
                match (before, after) {
                    (Some(b), Some(a)) => b && a,
                    (Some(one), None) | (None, Some(one)) => one,
                    (None, None) => false,
                }
            })
        })
        .collect();
    // A shot too short for a layout of its own goes with its longer neighbour.
    shots
        .iter()
        .enumerate()
        .map(|(i, shot)| {
            let mine = known.get(i).copied().unwrap_or(false);
            if length(shot) >= MIN_LAYOUT_MS {
                mine
            } else {
                longer_beside(shots, &known, i).copied().unwrap_or(mine)
            }
        })
        .collect()
}

/// The colour shot `i`'s cover is painted: its own cover's, or the nearest
/// taken shot's that has one (the earlier of two as near).
fn colour(seen: &[Seen], takes: &[bool], i: usize) -> Option<[u8; 3]> {
    seen.iter()
        .zip(takes)
        .enumerate()
        .filter(|(_, (_, take))| **take)
        .filter_map(|(j, (shot, _))| {
            if let Decision::Split {
                cover: Some(cover), ..
            } = shot.own
            {
                Some((j.abs_diff(i), cover.rgb))
            } else {
                None
            }
        })
        .min_by_key(|(far, _)| *far)
        .map(|(_, rgb)| rgb)
}

fn key_of(shot: &Shot, window: &Window, rgb: Option<[u8; 3]>) -> FrameKey {
    FrameKey {
        at: shot.start,
        cx: 0.5,
        cut: true,
        layout: FrameLayout::Split {
            top: window.top,
            bottom: window.bottom,
            cover: window.cover.map(|cover| Cover {
                rect: cover.rect,
                rgb: rgb.unwrap_or(cover.rgb),
            }),
        },
        zone: None,
    }
}

/// One key of a shot shown whole.
fn fit_key(shot: &Shot) -> FrameKey {
    FrameKey {
        at: shot.start,
        cx: 0.5,
        cut: true,
        layout: FrameLayout::Fit,
        zone: None,
    }
}

/// Whether a shot's keys are the base's centre crop: one key, the crop in
/// the middle, no face's zone.
fn centred(keys: &[FrameKey]) -> bool {
    let [key] = keys else {
        return false;
    };
    key.layout == FrameLayout::Single && key.zone.is_none() && key.cx == 0.5
}

/// Whether a shot's keys are the base's centre crop of a shot nobody was
/// found in.
fn blind(keys: &[FrameKey], inside: &[&FaceSample]) -> bool {
    inside.iter().all(|sample| sure(sample).next().is_none()) && centred(keys)
}

/// Whether a shot's keys follow one speaker: every key the single crop,
/// the first with a face's zone.
fn follows(keys: &[FrameKey]) -> bool {
    keys.first().is_some_and(|key| key.zone.is_some())
        && keys.iter().all(|key| key.layout == FrameLayout::Single)
}

/// The base's keys of one shot under the look's rules (`look_shots.rs`):
/// two speakers shown whole; a followed speaker held where the face rests,
/// and moved to slowly. A shot too short for a layout of its own, a clip
/// no wider than the crop, and every other shot keep the base's keys.
fn framed(
    own: Vec<FrameKey>,
    shot: &Shot,
    decision: Decision,
    inside: &[&FaceSample],
    crop: f32,
    end: TimeMs,
) -> Vec<FrameKey> {
    if crop >= 1.0 || length(shot) < MIN_LAYOUT_MS {
        return own;
    }
    match decision {
        Decision::Single | Decision::Group if two_speakers(inside) => vec![fit_key(shot)],
        Decision::Single => {
            let mut own = own;
            at_rest(&mut own, inside, crop, end);
            slow_pans(&mut own, crop, end);
            own
        }
        Decision::Group | Decision::Split { .. } | Decision::Fit | Decision::Centre => own,
    }
}

/// `build_path_with`'s path under the finished look (the module's rules).
/// The same arguments, read the same way.
pub fn build_path_look(
    samples: &[FaceSample],
    maps: &[u8],
    joins: &[TimeMs],
    clip: &ClipInfo,
) -> FramePath {
    let Some(crop) = crop_share(clip) else {
        return build_path_with(samples, maps, joins, clip);
    };
    let (read, read_maps) = ordered(samples, maps);
    let joins = joins_with_cuts(&read, joins);
    let base = build_path_with(samples, maps, &joins, clip);
    let shots = shots_of(&read, &joins);
    let seen: Vec<Seen> = shots
        .iter()
        .map(|shot| seen_in(shot, &read, &read_maps, crop))
        .collect();
    let window = window_of(&seen);
    let takes = window
        .as_ref()
        .map_or_else(Vec::new, |window| taken(&shots, &seen, window));
    let mut parts: Vec<Vec<FrameKey>> = Vec::with_capacity(shots.len());
    let mut insides: Vec<Vec<&FaceSample>> = Vec::with_capacity(shots.len());
    for (i, shot) in shots.iter().enumerate() {
        let from = (i > 0).then_some(shot.start);
        let until = shots.get(i + 1).map(|next| next.start);
        let inside: Vec<&FaceSample> = read.iter().filter(|s| shot.holds(s.at)).collect();
        let taken = takes.get(i).copied().unwrap_or(false);
        let keys = match (&window, taken, seen.get(i)) {
            (Some(window), true, _) => vec![key_of(shot, window, colour(&seen, &takes, i))],
            (_, _, shot_seen) => {
                let own: Vec<FrameKey> = base
                    .keys()
                    .iter()
                    .copied()
                    .filter(|key| {
                        from.is_none_or(|start| key.at >= start)
                            && until.is_none_or(|end| key.at < end)
                    })
                    .collect();
                match shot_seen {
                    Some(one) => {
                        framed(own, shot, one.own, &inside, crop, until.unwrap_or(shot.end))
                    }
                    None => own,
                }
            }
        };
        parts.push(keys);
        insides.push(inside);
    }
    // V6.7 part T (P356, F2): a shot whose frames have faces is never framed on none: the crop takes
    // the larger face, the whole frame only for two faces of a size (`look_faces.rs`). Before QT12,
    // which still shows whole a followed shot whose crop cuts the face.
    for ((keys, inside), shot) in parts.iter_mut().zip(&insides).zip(&shots) {
        faced(keys, shot, inside, crop, length(shot) >= MIN_LAYOUT_MS);
    }
    // A shot nobody is found in, beside its camera's shots that follow a face.
    let followed: Vec<([u8; LUMA_BINS], f32)> = parts
        .iter()
        .zip(&insides)
        .filter_map(|(keys, inside)| {
            let first = keys.first()?;
            (first.layout == FrameLayout::Single && first.zone.is_some())
                .then(|| (picture(inside), first.cx))
        })
        .collect();
    // QT12 (the founder, 2026-12-12: "I don't want to see any user's face cut"): and a followed
    // shot whose crop does not hold the face (cut by the crop's side, or wider than the crop can
    // show) is shown whole. Never a shot too short for a layout of its own (the base's rule,
    // D-636). A shot nobody is found in whose camera is not known keeps the base's full-screen
    // crop (the founder, the same day: "B-roll full screen").
    for ((keys, inside), shot) in parts.iter_mut().zip(&insides).zip(&shots) {
        if crop >= 1.0 {
            continue;
        }
        if blind(keys, inside) {
            if let Some(cx) = same_camera(&picture(inside), &followed)
                && let Some(key) = keys.first_mut()
            {
                key.cx = cx;
            }
        } else if length(shot) >= MIN_LAYOUT_MS && follows(keys) && not_held(keys, inside, crop) {
            *keys = vec![fit_key(shot)];
        }
    }
    let keys: Vec<FrameKey> = parts.into_iter().flatten().collect();
    if keys.len() > MAX_FRAME_KEYS {
        return base;
    }
    FramePath::from_stored(keys)
}
