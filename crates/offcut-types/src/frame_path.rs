//! (V6.5) `FramePath`: where the 9:16 crop looks along a clip's recording
//! time (v6.5implementation §6, D-632, DC-9; refines TS §46.3). It is made by
//! `offcut-vision`, by `FramePath::none()`, or read back by `from_stored`,
//! which checks every bound and gives `none()` on any violation: a wrong
//! value cannot be held.
//!
//! Between two keys of one shot the centre moves along a monotone cubic
//! (smooth through a walk, eased at a start and a stop, never past a key's
//! value); a key whose `cut` is set starts a shot, and the centre before it
//! is held, so the crop jumps with the cut and never pans across it.

use serde::{Deserialize, Serialize};
use ts_rs::TS;

use crate::units::TimeMs;
use crate::vision::{MAX_FRAME_KEYS, NormRect, is_share};

/// How a shot is laid out on the canvas (D-636, D-637).
#[derive(Clone, Copy, Debug, Default, PartialEq, Serialize, Deserialize, TS)]
#[serde(tag = "kind", rename_all = "snake_case")]
pub enum FrameLayout {
    /// The 9:16 crop, centred at the key's `cx`.
    #[default]
    Single,
    /// The whole frame fitted over a fill.
    Fit,
    /// A screen fitted on top (`top`) and a speaker's window below (`bottom`).
    /// `cover` (P288a): the window's place in `top` painted over, when no
    /// cut of the screen leaves the window out without losing its text.
    Split {
        top: NormRect,
        bottom: NormRect,
        #[serde(default, skip_serializing_if = "Option::is_none")]
        #[ts(optional)]
        cover: Option<Cover>,
    },
}

/// (P288a; the founder, CP 2: "fill the window's spot with the slide's own
/// background colour, taken from the pixels around it") A rectangle of the
/// source frame painted one colour, over the screen of a Split.
#[derive(Clone, Copy, Debug, PartialEq, Serialize, Deserialize, TS)]
pub struct Cover {
    pub rect: NormRect,
    /// Red, green, blue.
    pub rgb: [u8; 3],
}

/// Where the face a key follows has its eyes and its mouth, and how high
/// the face is: shares of the source's display height.
#[derive(Clone, Copy, Debug, PartialEq, Serialize, Deserialize, TS)]
pub struct FaceZone {
    pub eyes_y: f32,
    pub mouth_y: f32,
    pub height: f32,
}

/// One key of a path, at `at` on the clip's recording time. `cx` is the
/// crop's centre, a share of the source's display width.
#[derive(Clone, Copy, Debug, PartialEq, Serialize, Deserialize, TS)]
pub struct FrameKey {
    pub at: TimeMs,
    pub cx: f32,
    /// This key starts a shot: the centre jumps here.
    pub cut: bool,
    #[serde(default)]
    pub layout: FrameLayout,
    #[serde(default)]
    pub zone: Option<FaceZone>,
}

/// A clip's path. Empty is "none": the clip is framed as it was before V6.5.
#[derive(Clone, Debug, Default, PartialEq)]
pub struct FramePath {
    keys: Vec<FrameKey>,
    /// The curve's slope at each key, in shares of the width per millisecond.
    slopes: Vec<f32>,
}

const SINGLE: FrameLayout = FrameLayout::Single;

fn key_is_valid(key: &FrameKey) -> bool {
    let layout = match key.layout {
        FrameLayout::Single | FrameLayout::Fit => true,
        FrameLayout::Split { top, bottom, cover } => {
            top.has_area() && bottom.has_area() && cover.is_none_or(|c| c.rect.has_area())
        }
    };
    let zone = key
        .zone
        .is_none_or(|z| is_share(z.eyes_y) && is_share(z.mouth_y) && is_share(z.height));
    is_share(key.cx) && layout && zone
}

/// The slope from one key to the next, per millisecond.
fn slope(from: &FrameKey, to: &FrameKey) -> f32 {
    let span = to.at.get().saturating_sub(from.at.get());
    if span == 0 {
        0.0
    } else {
        (to.cx - from.cx) / span as f32
    }
}

/// The slope at each key of a monotone cubic through the keys (Fritsch and
/// Carlson): flat at a shot's first and last key and wherever the centre
/// turns or holds, so nothing overshoots and every move eases in and out.
fn slopes_of(keys: &[FrameKey]) -> Vec<f32> {
    let mut out = vec![0.0_f32; keys.len()];
    // Each shot is a run of keys from one `cut` key up to the next.
    let mut start = 0;
    while start < keys.len() {
        let end = keys
            .iter()
            .enumerate()
            .skip(start + 1)
            .find(|(_, key)| key.cut)
            .map_or(keys.len(), |(i, _)| i);
        let run = keys.get(start..end).unwrap_or_default();
        let secants: Vec<f32> = run
            .windows(2)
            .map(|w| match w {
                [a, b] => slope(a, b),
                _ => 0.0,
            })
            .collect();
        let mut tangents = vec![0.0_f32; run.len()];
        for (i, pair) in secants.windows(2).enumerate() {
            if let ([before, after], Some(t)) = (pair, tangents.get_mut(i + 1))
                && before * after > 0.0
            {
                *t = (before + after) / 2.0;
            }
        }
        // Keep the curve between its keys' values.
        for (i, secant) in secants.iter().enumerate() {
            let (a, b) = (
                tangents.get(i).copied().unwrap_or(0.0),
                tangents.get(i + 1).copied().unwrap_or(0.0),
            );
            if *secant == 0.0 {
                if let Some(t) = tangents.get_mut(i) {
                    *t = 0.0;
                }
                if let Some(t) = tangents.get_mut(i + 1) {
                    *t = 0.0;
                }
                continue;
            }
            let (alpha, beta) = (a / secant, b / secant);
            let size = alpha * alpha + beta * beta;
            if size > 9.0 {
                let scale = 3.0 / size.sqrt();
                if let Some(t) = tangents.get_mut(i) {
                    *t = scale * alpha * secant;
                }
                if let Some(t) = tangents.get_mut(i + 1) {
                    *t = scale * beta * secant;
                }
            }
        }
        for (slot, tangent) in out.iter_mut().skip(start).zip(tangents) {
            *slot = tangent;
        }
        start = end;
    }
    out
}

impl FramePath {
    /// No path: the clip is framed as before V6.5.
    pub fn none() -> FramePath {
        FramePath::default()
    }

    pub fn is_none(&self) -> bool {
        self.keys.is_empty()
    }

    /// A path from its keys, as stored or as `offcut-vision` made them. The
    /// keys must be in order of time with no two at one time, at most
    /// `MAX_FRAME_KEYS`, every `cx`, rectangle and zone value a finite share,
    /// and a Split's rectangles not empty. Anything else is `none()`.
    pub fn from_stored(keys: Vec<FrameKey>) -> FramePath {
        let ordered = keys.windows(2).all(|w| match w {
            [a, b] => a.at < b.at,
            _ => true,
        });
        if keys.len() > MAX_FRAME_KEYS || !ordered || !keys.iter().all(key_is_valid) {
            return FramePath::none();
        }
        let slopes = slopes_of(&keys);
        FramePath { keys, slopes }
    }

    pub fn keys(&self) -> &[FrameKey] {
        &self.keys
    }

    /// The index of the last key at or before `t`; the first key before any.
    fn index_at(&self, t: TimeMs) -> Option<usize> {
        if self.keys.is_empty() {
            return None;
        }
        let after = self.keys.partition_point(|key| key.at <= t);
        Some(after.saturating_sub(1))
    }

    /// The crop's centre at `t`: `None` for no path. Before the first key
    /// it is the first key's; after the last, the last key's.
    pub fn cx_at(&self, t: TimeMs) -> Option<f32> {
        let i = self.index_at(t)?;
        let from = self.keys.get(i)?;
        let Some(to) = self.keys.get(i + 1) else {
            return Some(from.cx);
        };
        if to.cut || t <= from.at {
            return Some(from.cx);
        }
        let span = to.at.get().saturating_sub(from.at.get()) as f32;
        let u = (t.get().saturating_sub(from.at.get()) as f32 / span).clamp(0.0, 1.0);
        let (m0, m1) = (
            self.slopes.get(i).copied().unwrap_or(0.0) * span,
            self.slopes.get(i + 1).copied().unwrap_or(0.0) * span,
        );
        let (u2, u3) = (u * u, u * u * u);
        let cx = (2.0 * u3 - 3.0 * u2 + 1.0) * from.cx
            + (u3 - 2.0 * u2 + u) * m0
            + (-2.0 * u3 + 3.0 * u2) * to.cx
            + (u3 - u2) * m1;
        let (low, high) = (from.cx.min(to.cx), from.cx.max(to.cx));
        Some(cx.clamp(low, high))
    }

    /// The layout at `t`: that of the last key at or before it. `Single`
    /// for no path.
    pub fn layout_at(&self, t: TimeMs) -> &FrameLayout {
        self.index_at(t)
            .and_then(|i| self.keys.get(i))
            .map_or(&SINGLE, |key| &key.layout)
    }

    /// The face zone at `t`: that of the last key at or before it.
    pub fn zone_at(&self, t: TimeMs) -> Option<FaceZone> {
        self.index_at(t)
            .and_then(|i| self.keys.get(i))
            .and_then(|key| key.zone)
    }
}
