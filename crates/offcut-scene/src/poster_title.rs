//! (P288c) The hook title off the face, on a short's poster only. The
//! founder at CP 2 (2026-12-05), of posters 3 and 9 (the title over the
//! speaker's face, across the eyes): "Fix the poster only": the poster's
//! title moves off the face; the video's title stays where it is (questions
//! 9 and 10: "Yes, but it is fine"). A poster is the program frame at its
//! time (D-586, D-644); while the title shows, no caption does (D-484), so
//! the title may go anywhere in the safe area that keeps clear of the face:
//! above the eyes or under the mouth, the nearer at its own size; else
//! fitted, at no less than `BAND_MIN_SCALE`, above the face, then under it;
//! else where it was. A frame shown whole or split, a path without a face's
//! zone, and a time the title is not shown are drawn as `frame_at` draws
//! them.

use offcut_types::OutMs;

use crate::Scene;
use crate::display_list::{DisplayList, Rect};
use crate::events::EventTrack;
use crate::face_zones::{self, Bands, EYES_ROOM};
use crate::frame_layout;
use crate::safe_area::SAFE_AREA;
use crate::staged::{self, Place};

/// The room between the mouth and a title moved under it, in logical
/// pixels (assumption).
pub const TITLE_GAP: f32 = 24.0;

/// How a title whose box is `title` is scaled and moved, `(k, dx, dy)` as
/// `frame_layout::fitted` gives, to keep clear of the face of `bands`. None
/// when it is clear already, or when no place in the safe area holds it.
pub fn off_face(title: Rect, bands: Bands) -> Option<(f32, f32, f32)> {
    let face_top = bands.eyes.top - EYES_ROOM;
    let face_bottom = bands.mouth.bottom + TITLE_GAP;
    if title.y + title.h <= face_top || title.y >= face_bottom {
        return None;
    }
    let (top, bottom) = (SAFE_AREA.y, SAFE_AREA.y + SAFE_AREA.h);
    let up = face_top - (title.y + title.h);
    let down = face_bottom - title.y;
    let whole = [
        (title.y + up >= top).then_some(up),
        (title.y + title.h + down <= bottom).then_some(down),
    ];
    if let Some(dy) = whole
        .into_iter()
        .flatten()
        .min_by(|a, b| a.abs().total_cmp(&b.abs()))
    {
        return Some((1.0, 0.0, dy));
    }
    let band = |from: f32, to: f32| {
        (to > from).then_some(Rect {
            x: SAFE_AREA.x,
            y: from,
            w: SAFE_AREA.w,
            h: to - from,
        })
    };
    [band(top, face_top), band(face_bottom, bottom)]
        .into_iter()
        .flatten()
        .find_map(|room| frame_layout::fitted(title, room))
}

impl Scene {
    /// The frame at `t` as a poster draws it: `frame_at`'s, with the hook
    /// title off the face where it would be over it.
    pub fn poster_frame(&self, t: OutMs) -> DisplayList {
        match self.poster_title(t) {
            Some(hook) => self.frame_with(t, self.face_moves(t), hook),
            None => self.frame_at(t),
        }
    }

    /// Where the hook title goes on the poster at `t`; None: where any
    /// frame has it.
    fn poster_title(&self, t: OutMs) -> Option<Place> {
        if !self.hooked(t) || self.video.stage_at(t).is_some() {
            return None;
        }
        let title = self.tracks.iter().find_map(|track| {
            if let EventTrack::HookTitle(hook) = track {
                staged::lockup_box(hook)
            } else {
                None
            }
        })?;
        let (keys, clip) = self.video.framed()?;
        let rec = self.video.rec_at(t)?;
        let key = keys
            .iter()
            .rev()
            .find(|key| key.at <= rec)
            .or(keys.first())?;
        let bands = face_zones::bands(key.zone?, clip, self.video.scale_at(t));
        let (k, dx, dy) = off_face(title, bands)?;
        Some(Place::Fitted(k, dx, dy))
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::face_zones::Band;

    fn rect(y: f32, h: f32) -> Rect {
        Rect {
            x: SAFE_AREA.x,
            y,
            w: SAFE_AREA.w,
            h,
        }
    }

    fn face(eyes: f32, mouth: f32) -> Bands {
        Bands {
            eyes: Band {
                top: eyes - 20.0,
                bottom: eyes + 20.0,
            },
            mouth: Band {
                top: mouth - 20.0,
                bottom: mouth + 20.0,
            },
        }
    }

    #[test]
    fn a_title_clear_of_the_face_stays() {
        let bands = face(900.0, 1_150.0);
        assert_eq!(off_face(rect(300.0, 200.0), bands), None);
        assert_eq!(off_face(rect(1_250.0, 200.0), bands), None);
    }

    #[test]
    fn a_title_across_the_eyes_goes_to_the_nearer_clear_side_at_its_size() {
        // Eyes at 700, mouth at 950: the title from 600 to 800 crosses the eyes. Above, its bottom
        // goes to 640 (eyes band 680, less the room): 160 up. Under, its top to 994: 394 down.
        let bands = face(700.0, 950.0);
        let (k, dx, dy) = off_face(rect(600.0, 200.0), bands).unwrap();
        assert_eq!((k, dx), (1.0, 0.0));
        assert!((dy - (640.0 - 800.0)).abs() < 1e-3, "{dy}");
    }

    #[test]
    fn a_title_with_no_room_above_goes_under_the_mouth() {
        // Eyes near the safe area's top: no room above, so under the mouth.
        let bands = face(SAFE_AREA.y + 60.0, SAFE_AREA.y + 300.0);
        let title = rect(SAFE_AREA.y + 20.0, 200.0);
        let (k, _, dy) = off_face(title, bands).unwrap();
        assert_eq!(k, 1.0);
        let moved_top = title.y + dy;
        assert!(
            moved_top >= SAFE_AREA.y + 320.0 + TITLE_GAP - 1e-3,
            "{moved_top}"
        );
    }

    #[test]
    fn a_title_too_tall_for_either_side_is_fitted_smaller_or_stays() {
        // A face filling the middle: 150 above and below it in a 1,240-high safe area.
        let top = SAFE_AREA.y;
        let bottom = SAFE_AREA.y + SAFE_AREA.h;
        let bands = face(
            top + 150.0 + EYES_ROOM + 20.0,
            bottom - 150.0 - TITLE_GAP - 20.0,
        );
        // 180 high: fitted into 150 at 0.83.
        let (k, _, _) = off_face(rect(top + 300.0, 180.0), bands).unwrap();
        assert!((k - 150.0 / 180.0).abs() < 1e-3, "{k}");
        // 400 high: under 0.75 on either side: where it was.
        assert_eq!(off_face(rect(top + 300.0, 400.0), bands), None);
    }
}
