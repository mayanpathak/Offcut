//! V6.6b (QT25; Night 2, issue 6; the founder's Q3, 2026-12-12: "under the
//! mouth first, even over the microphone; above the eyes only when there is
//! no room below"): under a look, a stretch's captions stay at the clip's own
//! place while every line of them is under the lips.
//!
//! V6.5's rule (`face_zones`, kept for every clip without a look) keeps the
//! captions clear of the mouth band, which reaches `MOUTH_BELOW` face heights
//! under the mouth's line, and goes above the eyes when no placement is clear
//! of it. Zoomed in (a punch-in, V6.6b's tuning asks four a short), that band
//! comes down to the captions' own place: a stack of four Silk words starts at
//! 1,178 lp and the band of a face of 0.36 at zoom 1.31 ends at 1,174, so the
//! whole stretch went up onto the forehead and the hair (the founder's short
//! of 2026-12-12, 57 s to the end). Under a look, the lips are what a caption
//! keeps off: the band from `MOUTH_ABOVE` over the mouth's line to `LIP_BELOW`
//! under it, read through the crop and the stretch's largest zoom as the
//! other bands are. A block whose lines are all below that band, and clear of
//! the eyes, is under the mouth where it is, and is not moved; any other is
//! placed by V6.5's rule, unchanged. Constants are (assumption, TE-40).

use offcut_types::{ClipInfo, FaceZone, FrameKey};

use crate::display_list::Rect;
use crate::face_zones::{Band, Bands, MOUTH_ABOVE};
use crate::framing;
use crate::safe_area::CANVAS_HEIGHT;

/// The lips reach this far under the mouth's line, in face heights: the
/// lower lip, not the chin.
pub const LIP_BELOW: f32 = 0.04;

/// The lips of `zone` on the canvas of `clip`'s 9:16 crop, for a frame zoomed
/// from 1.0 to `zoom` about the canvas's middle (`face_zones::bands`).
pub fn lips(zone: FaceZone, clip: &ClipInfo, zoom: f32) -> Band {
    let (width, height) = (
        clip.display_width.get() as f32,
        clip.display_height.get() as f32,
    );
    let (crop_y, crop_h) = if framing::loses_sides(clip) {
        (0.0, height)
    } else {
        let rows = width * 16.0 / 9.0;
        ((height - rows) / 2.0, rows)
    };
    let on_canvas = |share: f32| (share * height - crop_y) / crop_h * CANVAS_HEIGHT;
    let middle = CANVAS_HEIGHT / 2.0;
    let at = |y: f32| middle + (y - middle) * zoom.max(1.0);
    let top = on_canvas(zone.mouth_y - MOUTH_ABOVE * zone.height);
    let bottom = on_canvas(zone.mouth_y + LIP_BELOW * zone.height);
    Band {
        top: top.min(at(top)),
        bottom: bottom.max(at(bottom)),
    }
}

/// The lips of a stretch: of every key from its first to its last that has
/// a zone, at the stretch's largest zoom.
pub(crate) fn stretch_lips(keys: &[FrameKey], clip: &ClipInfo, zoom: f32) -> Option<Band> {
    keys.iter()
        .filter_map(|key| Some(lips(key.zone?, clip, zoom)))
        .reduce(|a, b| Band {
            top: a.top.min(b.top),
            bottom: a.bottom.max(b.bottom),
        })
}

/// Whether `texts`, where they are, are under the mouth: every box below the
/// lips and clear of the eyes. A stretch with no caption is not.
pub fn under_mouth(texts: &[Rect], bands: Bands, lips: Band) -> bool {
    !texts.is_empty()
        && texts
            .iter()
            .all(|r| r.y >= lips.bottom && bands.eyes.over(*r) == 0.0)
}
