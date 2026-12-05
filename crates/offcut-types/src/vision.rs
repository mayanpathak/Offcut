//! (V6.5) What the vision pass sees in a clip's pictures: face samples, and
//! the kinds of shot they make (v6.5implementation §6, D-625, D-634, D-636).
//! No frame, image or pixel is here: a sample is numbers measured from one
//! picture (INV-28). V6.5's limits live in this file too, generated as
//! `VISION_LIMITS`, so `limits.rs` and its pinned count stay as they are.

use serde::{Deserialize, Serialize};
use ts_rs::TS;

use crate::units::TimeMs;

/// A `FramePath` holds at most this many keys (D-632).
pub const MAX_FRAME_KEYS: usize = 600;
/// A pass gives at most this many samples for one clip.
pub const MAX_FACE_SAMPLES: usize = 4_000;
/// A sample keeps at most this many faces, the largest.
pub const MAX_FACES_PER_SAMPLE: usize = 4;
/// The bins of a sample's luma histogram.
pub const LUMA_BINS: usize = 16;
/// (P288a) The columns of a sample's cell map: the picture cut in a grid
/// of `CELL_COLS` by `CELL_ROWS` cells, each a share of the frame.
pub const CELL_COLS: usize = 32;
/// (P288a) The rows of a sample's cell map.
pub const CELL_ROWS: usize = 18;
/// (P288a) The bytes of one sample's cell map: per cell, its edge share,
/// its share of points changed since the sample before in time (both
/// 0 to 255), and its mean red, green and blue. Numbers measured from the
/// picture, kept in the worker and the core only; never stored or sent.
pub const CELL_MAP_BYTES: usize = CELL_COLS * CELL_ROWS * 5;

/// A rectangle in shares of the source's display frame: every value is in
/// `0.0..=1.0`, and the rectangle ends inside the frame.
#[derive(Clone, Copy, Debug, PartialEq, Serialize, Deserialize, TS)]
pub struct NormRect {
    pub x: f32,
    pub y: f32,
    pub w: f32,
    pub h: f32,
}

/// How far past the frame a rectangle may end and still be read: a float's
/// rounding, nothing more.
const EDGE_SLACK: f32 = 1e-4;

/// Whether `v` is a share: finite and in `0.0..=1.0`.
pub(crate) fn is_share(v: f32) -> bool {
    v.is_finite() && (0.0..=1.0).contains(&v)
}

impl NormRect {
    /// The whole frame.
    pub const FULL: NormRect = NormRect {
        x: 0.0,
        y: 0.0,
        w: 1.0,
        h: 1.0,
    };

    /// Every value a share, and the rectangle inside the frame.
    pub fn is_inside(&self) -> bool {
        [self.x, self.y, self.w, self.h].into_iter().all(is_share)
            && self.x + self.w <= 1.0 + EDGE_SLACK
            && self.y + self.h <= 1.0 + EDGE_SLACK
    }

    /// Inside the frame, and not empty.
    pub fn has_area(&self) -> bool {
        self.is_inside() && self.w > 0.0 && self.h > 0.0
    }

    /// The share of the frame's width at the rectangle's middle.
    pub fn centre_x(&self) -> f32 {
        self.x + self.w / 2.0
    }
}

/// One face found in one picture. `eyes_y` and `mouth_y` are shares of the
/// display height; `score` is the detector's, `0.0..=1.0`.
#[derive(Clone, Copy, Debug, PartialEq, Serialize, Deserialize, TS)]
pub struct FaceBox {
    pub rect: NormRect,
    pub eyes_y: f32,
    pub mouth_y: f32,
    pub score: f32,
}

/// What one picture of the clip showed, at `at` on the clip's recording time.
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize, TS)]
pub struct FaceSample {
    pub at: TimeMs,
    /// At most `MAX_FACES_PER_SAMPLE`, the largest first.
    pub faces: Vec<FaceBox>,
    /// The picture's luma histogram: each bin's share of the pixels, 0 to 255.
    pub luma: [u8; LUMA_BINS],
    /// The share of the picture unchanged since the sample before.
    pub still: f32,
    /// The picture's edge density.
    pub edges: f32,
}

/// What a shot is framed as (D-636): one speaker, a screen with a speaker's
/// window, the whole frame, or today's centre crop.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Hash, Serialize, Deserialize, TS)]
#[serde(rename_all = "snake_case")]
pub enum ShotKind {
    Single,
    Split,
    Fit,
    Centre,
}
