//! The layout of a shot, by rule (D-636; the founder's F-5, AQ-2 and S2-A2;
//! v6.5implementation §9). `decide` reads a shot's samples and says what the
//! shot is framed as:
//!
//! - **Single**: one sure face through the shot. The crop follows it.
//! - **Group** (drawn as Single): two or more faces that stay inside one
//!   crop with room to spare. The crop follows the middle of the group.
//! - **Split**: a screen with the speaker in a small window that holds
//!   still. The screen on top, the window enlarged below.
//! - **Fit**: the whole frame. A screen with no face, faces too far apart
//!   for one crop, and every doubt: a face found in too few samples, the
//!   number of faces changing, a window that moves, a still picture with
//!   small faces in it.
//! - **Centre**: today's centre crop. Footage with no face, and a still
//!   photo of a person (S2-A2: a face in a photo is not followed).
//!
//! A wrong guess must fall toward Fit: a screen taken for footage loses its
//! text, while footage taken for a screen is only shown whole.
//!
//! What a screen is (P281, TE-39, on 70 clips of the 14 videos). The
//! picture of a screen recording is *exactly* unchanged from one sample to
//! the next, but for its speaker's window: 0.93 to 0.99 of it. A camera's
//! picture never is, however calm the speaker: 0.88 at most. (Unchanged
//! "within 8 levels", as `still` read until P281, gave a seated podcast
//! guest 0.92 and a slide 0.97.) Edge density does not tell them apart: a
//! studio with a bookshelf has more edges than an editor; but a still
//! picture with few edges is, most of the time, a calm guest in front of
//! a plain wall or a dark stage seen wide, and must be stiller yet to be
//! a screen. And a face that is large is a person in front of the camera
//! whatever the picture behind: a window's face is small.

use offcut_types::{Cover, FaceSample, FaceZone, NormRect, ShotKind};

use crate::tracking::{SURE_SHARE, sure, the_face};

/// A speaker's window is at most this share of the frame's width and of its
/// height (D-636).
pub const WINDOW_MAX: f32 = 0.35;
/// The window "holds still" while the box round its faces stays within this
/// share of the frame of where it is through the shot: a head moves inside
/// its window, a window that is dragged or a person who walks does not stay.
pub const WINDOW_STILL: f32 = 0.06;
/// The window's rectangle is the box round its faces grown by this share of
/// the frame on every side (plan §9), and kept inside the frame.
pub const WINDOW_GROW: f32 = 0.08;
/// A group is framed together while its span is at most this share of the
/// crop's width (AQ-2: "with room to spare").
pub const GROUP_FIT: f32 = 0.70;
/// A group is framed together only when at least this many samples hold
/// it: "through the whole shot" (AQ-2) cannot be said of one picture, and a
/// crop away from the middle on one sample was a film poster (TE-39).
pub const GROUP_MIN_SAMPLES: usize = 3;
/// A shot shorter than this takes its longer neighbour's layout (D-636).
pub const MIN_LAYOUT_MS: u32 = 1_500;
/// Screen-like: at least this share of the picture exactly unchanged
/// between two neighbouring samples (the shot's median), and an edge
/// density over `SCREEN_TEXT`: a page, a slide, an editor.
pub const SCREEN_STILL: f32 = 0.90;
/// The edge density (the shot's median) of a picture full of text or lines.
/// A dark stage seen wide reads 0.06 to 0.07; a slide or an editor 0.08 to
/// 0.17.
pub const SCREEN_TEXT: f32 = 0.072;
/// A plain picture (edges up to `SCREEN_TEXT`) is screen-like only when it
/// is this still: a nearly empty terminal reads 0.967; a calm guest in
/// front of a plain wall 0.90, a dark stage seen wide 0.957.
pub const SCREEN_STILL_PLAIN: f32 = 0.96;
/// …and has at least this edge density: a black or blank frame is no screen
/// (two lines of small text on black read 0.013).
pub const SCREEN_EDGES: f32 = 0.008;
/// With no face in it at all, a picture full of text or lines is shown whole
/// from this stillness: a chart being drawn reads 0.76, where a camera that
/// moves over a place reads under 0.5.
pub const SCREEN_STILL_EMPTY: f32 = 0.70;
/// One speaker's shot needs the one sure face alone in at least this share
/// of its samples; the rest, up to `SURE_SHARE`, may be finds the detector is
/// not sure of where that face sits (a hand or a microphone in front of it).
pub const SEEN_SHARE: f32 = 0.60;
/// A face higher than this share of the frame is a person in front of the
/// camera, not in a window: the shot is theirs whatever is behind them.
pub const WINDOW_FACE_MAX: f32 = 0.25;
/// Up to this share of a shot's samples may say something else and count
/// for nothing: one stray find in a hundred is not a face, and not "the
/// number of faces changing" (P280a's finding on the walking speaker).
pub const STRAY_SHARE: f32 = 0.05;
/// A still picture: the shot's median sample leaves at least this share of
/// the picture exactly unchanged (S2-A2). A film still held on screen reads
/// 0.97 to 1.0 (a fade or the encoder lowers a sample or two); the calmest
/// listener of a podcast 0.95.
pub const PHOTO_STILL: f32 = 0.97;
/// …and its faces are where they were, within this share of the frame: in
/// a picture that does not change the detector gives the same box each time
/// (0.0003 to 0.001); a living face strays 0.003 to 0.05.
pub const PHOTO_FACE_STILL: f32 = 0.002;
/// A still picture is told from at least this many samples with a face.
pub const PHOTO_MIN_SAMPLES: usize = 3;

/// What a shot is framed as, with what its keys need.
#[derive(Clone, Copy, Debug, PartialEq)]
pub enum Decision {
    /// The crop follows the one sure face.
    Single,
    /// The crop follows the middle of a group that fits one crop (AQ-2).
    Group,
    /// The screen (`top`) over the speaker's window (`bottom`); the
    /// window's place in the screen painted over (`cover`, P288a).
    Split {
        top: NormRect,
        bottom: NormRect,
        cover: Option<Cover>,
    },
    /// The whole frame.
    Fit,
    /// The centre crop.
    Centre,
}

impl Decision {
    /// The kind a decision is counted as (D-636): a group is a Single shot.
    pub fn kind(&self) -> ShotKind {
        match self {
            Decision::Single | Decision::Group => ShotKind::Single,
            Decision::Split { .. } => ShotKind::Split,
            Decision::Fit => ShotKind::Fit,
            Decision::Centre => ShotKind::Centre,
        }
    }
}

/// The box round a sample's sure faces: left, top, right, bottom, in shares
/// of the frame. `None` for a sample without one.
#[derive(Clone, Copy, Debug, PartialEq)]
pub(crate) struct Around {
    pub left: f32,
    pub top: f32,
    pub right: f32,
    pub bottom: f32,
}

impl Around {
    pub(crate) fn of(sample: &FaceSample) -> Option<Around> {
        sure(sample).fold(None, |around: Option<Around>, face| {
            let rect = face.rect;
            let (right, bottom) = (rect.x + rect.w, rect.y + rect.h);
            Some(match around {
                None => Around {
                    left: rect.x,
                    top: rect.y,
                    right,
                    bottom,
                },
                Some(a) => Around {
                    left: a.left.min(rect.x),
                    top: a.top.min(rect.y),
                    right: a.right.max(right),
                    bottom: a.bottom.max(bottom),
                },
            })
        })
    }

    pub(crate) fn width(&self) -> f32 {
        self.right - self.left
    }

    fn height(&self) -> f32 {
        self.bottom - self.top
    }

    pub(crate) fn centre_x(&self) -> f32 {
        (self.left + self.right) / 2.0
    }

    fn centre_y(&self) -> f32 {
        (self.top + self.bottom) / 2.0
    }
}

/// The zone of a group's faces, for the text that must stay off them: the
/// highest eyes, the lowest mouth, and the height of the box round them.
pub(crate) fn group_zone(sample: &FaceSample) -> Option<FaceZone> {
    let around = Around::of(sample)?;
    let eyes = sure(sample).map(|f| f.eyes_y).fold(f32::INFINITY, f32::min);
    let mouth = sure(sample).map(|f| f.mouth_y).fold(0.0, f32::max);
    Some(FaceZone {
        eyes_y: eyes.clamp(0.0, 1.0),
        mouth_y: mouth.clamp(0.0, 1.0),
        height: around.height().clamp(0.0, 1.0),
    })
}

/// Whether `count` of `of` is at least `share` of them.
fn at_least(count: usize, share: f32, of: usize) -> bool {
    of > 0 && count as f32 >= share * of as f32
}

/// The middle value; the upper of the two middles of an even count.
pub(crate) fn median(mut values: Vec<f32>) -> Option<f32> {
    values.sort_by(f32::total_cmp);
    values.get(values.len() / 2).copied()
}

/// How much of the picture each sample of the shot left unchanged. The
/// shot's first sample is measured against the shot before, so it says
/// nothing of this one.
fn stills<'a>(samples: &'a [&'a FaceSample]) -> impl Iterator<Item = f32> + 'a {
    samples.iter().skip(1).map(|s| s.still)
}

/// Screen-like (D-636): the picture holds still as a screen's does, but
/// for a speaker's window, and is full of edges; or it is plain and stiller
/// yet. One sample cannot say.
fn screen_like(samples: &[&FaceSample]) -> bool {
    let (Some(still), Some(edges)) = (
        median(stills(samples).collect()),
        median(samples.iter().map(|s| s.edges).collect()),
    ) else {
        return false;
    };
    (still >= SCREEN_STILL && edges > SCREEN_TEXT)
        || (still >= SCREEN_STILL_PLAIN && edges > SCREEN_EDGES)
}

/// A picture with no face that is full of text or lines and mostly still:
/// a chart being drawn, a page being scrolled.
fn calm_text(samples: &[&FaceSample]) -> bool {
    text_like(samples)
        && median(stills(samples).collect()).is_some_and(|still| still >= SCREEN_STILL_EMPTY)
}

/// How many samples hold no sure face but a find where the shot's one sure
/// face sits, within half its width: the speaker, half hidden.
fn half_hidden(samples: &[&FaceSample]) -> usize {
    let faces = || samples.iter().filter_map(|s| the_face(s));
    let (Some(middle), Some(width)) = (
        median(faces().map(|f| f.rect.x + f.rect.w / 2.0).collect()),
        median(faces().map(|f| f.rect.w).collect()),
    ) else {
        return 0;
    };
    samples
        .iter()
        .filter(|s| sure(s).count() == 0)
        .filter(|s| {
            s.faces
                .iter()
                .any(|f| (f.rect.x + f.rect.w / 2.0 - middle).abs() <= width / 2.0)
        })
        .count()
}

/// Whether the picture is as full of edges as a page, a slide or an editor.
fn text_like(samples: &[&FaceSample]) -> bool {
    median(samples.iter().map(|s| s.edges).collect()).is_some_and(|edges| edges > SCREEN_TEXT)
}

/// The boxes round the faces of the samples that hold any.
fn boxes(samples: &[&FaceSample]) -> Vec<Around> {
    samples.iter().filter_map(|s| Around::of(s)).collect()
}

/// Whether the shot's faces are small enough to be in a window: the median
/// height of its sure faces.
fn small_faces(samples: &[&FaceSample]) -> bool {
    let heights = samples
        .iter()
        .flat_map(|s| sure(s))
        .map(|face| face.rect.h)
        .collect();
    median(heights).is_none_or(|height| height <= WINDOW_FACE_MAX)
}

/// The box most samples agree on: the median of each side.
fn median_box(boxes: &[Around]) -> Option<Around> {
    Some(Around {
        left: median(boxes.iter().map(|b| b.left).collect())?,
        top: median(boxes.iter().map(|b| b.top).collect())?,
        right: median(boxes.iter().map(|b| b.right).collect())?,
        bottom: median(boxes.iter().map(|b| b.bottom).collect())?,
    })
}

/// How many of `boxes` sit where `middle` is, within `slack` of the frame.
fn staying(boxes: &[Around], middle: &Around, slack: f32) -> usize {
    boxes
        .iter()
        .filter(|b| {
            (b.centre_x() - middle.centre_x()).abs() <= slack
                && (b.centre_y() - middle.centre_y()).abs() <= slack
                && b.width() <= WINDOW_MAX
                && b.height() <= WINDOW_MAX
        })
        .count()
}

/// The speaker's window of a screen-like shot: the median box round the
/// faces, when it is small and nearly every sample's faces are in it; grown
/// and kept inside the frame.
fn window_of(boxes: &[Around]) -> Option<NormRect> {
    let middle = median_box(boxes)?;
    if middle.width() > WINDOW_MAX || middle.height() > WINDOW_MAX {
        return None;
    }
    if !at_least(
        staying(boxes, &middle, WINDOW_STILL),
        1.0 - STRAY_SHARE,
        boxes.len(),
    ) {
        return None;
    }
    let left = (middle.left - WINDOW_GROW).clamp(0.0, 1.0);
    let top = (middle.top - WINDOW_GROW).clamp(0.0, 1.0);
    let right = (middle.right + WINDOW_GROW).clamp(0.0, 1.0);
    let bottom = (middle.bottom + WINDOW_GROW).clamp(0.0, 1.0);
    let window = NormRect {
        x: left,
        y: top,
        w: right - left,
        h: bottom - top,
    };
    window.has_area().then_some(window)
}

/// A still picture that holds a face (S2-A2): the picture does not
/// change from one sample to the next, and its faces are exactly where
/// they were. A person in front of a camera never holds that still, in a
/// window or out of one.
fn frozen(samples: &[&FaceSample], boxes: &[Around]) -> bool {
    if boxes.len() < PHOTO_MIN_SAMPLES
        || !median(stills(samples).collect()).is_some_and(|still| still >= PHOTO_STILL)
    {
        return false;
    }
    let Some(middle) = median_box(boxes) else {
        return false;
    };
    boxes.iter().all(|b| {
        (b.centre_x() - middle.centre_x()).abs() <= PHOTO_FACE_STILL
            && (b.width() - middle.width()).abs() <= PHOTO_FACE_STILL
    })
}

/// What the shot with these samples is framed as. `crop` is the 9:16 crop's
/// width as a share of the clip's width: 1.0 or more is a clip that is not
/// wider than the crop, which is never Fit or Split.
pub fn decide(samples: &[&FaceSample], crop: f32) -> Decision {
    let n = samples.len();
    let with_one = samples.iter().filter(|s| the_face(s).is_some()).count();
    let several = |s: &&&FaceSample| sure(s).count() > 1 && the_face(s).is_none();
    let with_many = samples.iter().filter(several).count();
    let with_any = samples.iter().filter(|s| !s.faces.is_empty()).count();
    let one_speaker = at_least(with_one, SEEN_SHARE, n)
        && at_least(with_one + half_hidden(samples), SURE_SHARE, n);
    if !crop.is_finite() || crop >= 1.0 {
        return if one_speaker {
            Decision::Single
        } else {
            Decision::Centre
        };
    }
    let screen = screen_like(samples);
    // No face, but for a stray find: a screen is shown whole, footage keeps the centre crop.
    if !at_least(with_any, STRAY_SHARE, n) {
        return if screen || calm_text(samples) {
            Decision::Fit
        } else {
            Decision::Centre
        };
    }
    let boxes = boxes(samples);
    let frozen = frozen(samples, &boxes);
    if screen && small_faces(samples) {
        // A still picture with small faces in it: a slide, a screenshot, a poster. Whole.
        if frozen {
            return Decision::Fit;
        }
        // A screen with its speaker in a small window that holds still.
        if at_least(with_one + with_many, SURE_SHARE, n)
            && let Some(bottom) = window_of(&boxes)
        {
            return Decision::Split {
                top: NormRect::FULL,
                bottom,
                cover: None,
            };
        }
        // A page, a slide or an editor with faces anywhere else, or in too few samples, or in
        // a window that moves: shown whole.
        if text_like(samples) {
            return Decision::Fit;
        }
        // Still and plain, with a small face that moves: a stage seen wide, and its speaker's
        // shot (F-5: a single moving speaker is followed).
    }
    if frozen {
        // A photo of a person, held on screen (S2-A2).
        return Decision::Centre;
    }
    if one_speaker {
        return Decision::Single;
    }
    // Two or more, through the shot, never wider than one crop with room to spare.
    let fits = samples
        .iter()
        .filter(several)
        .filter_map(|s| Around::of(s))
        .all(|around| around.width() <= GROUP_FIT * crop);
    if at_least(with_many, SURE_SHARE, n) && with_many >= GROUP_MIN_SAMPLES && fits {
        return Decision::Group;
    }
    Decision::Fit
}
