//! V6.6b (v6.6bimplementation D-674, D-682; TS §47.4; Prompt 312): the
//! opening reveal. A short opens with a blur-zoom into its first frame: over
//! `[0, REVEAL_MS)` the picture goes from soft and `REVEAL_ZOOM` to sharp and
//! 1.0 on `easing::OUT`. Only the picture moves: the map, the sound, the
//! duration, the captions, the items and what a point of the canvas is on
//! (`Scene::hit`) are the scene's own. From `REVEAL_MS` on every list is the
//! list of the same scene without the reveal, value for value.
//!
//! It belongs to Motion (D-674): a scene reveals only when the edit's look
//! asks for it and `Enhance.motion` is on (`Scene::with_reveal`, given to the
//! scene that is built, as its look is: `build_scene` is not changed).
//!
//! - A Single frame (its list starts with the one video): the video's `src`
//!   is zoomed about its centre, never past the source frame
//!   (`video::zoomed`), and a `Frost` of the whole canvas follows the video,
//!   so every text is drawn sharp over the soft picture. The frost has no
//!   plain colour: a device without the blur's pass draws the zoom alone
//!   (plan §15.5).
//! - A frame on a stage (Fit or Split): the zoom of its pictures only
//!   (`staged_frame` multiplies its scales by `opening_zoom`), with no frost
//!   (D-681).

use offcut_types::{Look, OutMs};

use crate::display_list::{DrawCmd, Rect, Rgba};
use crate::easing::{OUT, bezier};
use crate::{Scene, video};

/// How long the reveal lasts, from the program's start: the founder's choice
/// at CP 3 (2026-12-10), blind among 300, 400 and 500 (P327a; 400 until then).
pub const REVEAL_MS: u32 = 500;

/// How much the first frame is zoomed when the reveal starts (assumption,
/// CP 3).
pub const REVEAL_ZOOM: f32 = 1.15;

/// No plain colour: where the blur's pass cannot be made, the reveal's frost
/// draws nothing.
const NO_PANEL: Rgba = Rgba::opaque([0, 0, 0]).with_alpha(0);

/// The reveal at `t`: the zoom of the picture (`REVEAL_ZOOM` at 0, towards
/// 1.0) and the opacity of the frost over it (1.0 at 0, towards 0.0), both
/// on `easing::OUT`. None from `REVEAL_MS` on.
pub fn at(t: OutMs) -> Option<(f32, f32)> {
    if t.get() >= REVEAL_MS {
        return None;
    }
    let done = bezier(OUT, t.get() as f32 / REVEAL_MS as f32);
    Some((REVEAL_ZOOM - (REVEAL_ZOOM - 1.0) * done, 1.0 - done))
}

/// The reveal on the finished list `cmds` of the frame at `t` (in output
/// pixels, on a canvas of `canvas`), whose video is of a source frame of
/// `frame` display pixels. A list that starts with its one video: that
/// video's zoom is multiplied by the reveal's and a frost of the whole
/// canvas is put right after it. Any other list (a stage's starts with its
/// fill), and any list from `REVEAL_MS` on, is left as it is.
pub fn apply(cmds: &mut Vec<DrawCmd>, t: OutMs, frame: (f32, f32), canvas: (f32, f32)) {
    let Some((zoom, opacity)) = at(t) else {
        return;
    };
    let Some(DrawCmd::Video { src, .. }) = cmds.first_mut() else {
        return;
    };
    *src = video::zoomed(*src, zoom, frame);
    let frost = DrawCmd::Frost {
        rect: Rect {
            x: 0.0,
            y: 0.0,
            w: canvas.0,
            h: canvas.1,
        },
        radius: 0.0,
        opacity,
        dim: 0.0,
        plain: NO_PANEL,
    };
    cmds.insert(1, frost);
}

impl Scene {
    /// The scene opening with the reveal when the edit's `look` asks for it
    /// and `motion` (`Enhance.motion`) is on (D-674: the Motion switch
    /// removes it); otherwise without it, whatever it had.
    #[must_use]
    pub fn with_reveal(mut self, look: Look, motion: bool) -> Scene {
        self.video = self.video.with_reveal(look.reveal && motion);
        self
    }

    /// Whether the scene opens with the reveal: its first frames may hold a
    /// `Frost`, which the renderer's blur is made ready for.
    pub fn reveals(&self) -> bool {
        self.video.reveals()
    }

    /// The last step of a frame's list (`frame_at`, `compose`): the reveal
    /// on it, when the scene opens with one.
    pub(crate) fn reveal(&self, t: OutMs, cmds: &mut Vec<DrawCmd>) {
        if self.video.reveals() {
            apply(cmds, t, self.video.frame(), self.canvas);
        }
    }

    /// What a stage's pictures are zoomed by at `t`, over the scale they
    /// have: the reveal's zoom, and 1.0 without a reveal or after it.
    pub(crate) fn opening_zoom(&self, t: OutMs) -> f32 {
        if !self.video.reveals() {
            return 1.0;
        }
        at(t).map_or(1.0, |(zoom, _)| zoom)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn the_reveal_starts_soft_and_zoomed_and_is_over_at_its_end() {
        assert_eq!(at(OutMs::new(0)), Some((REVEAL_ZOOM, 1.0)));
        assert_eq!(at(OutMs::new(REVEAL_MS)), None);
        assert_eq!(at(OutMs::new(REVEAL_MS + 1)), None);
        let (zoom, opacity) = at(OutMs::new(REVEAL_MS - 1)).unwrap_or((0.0, 1.0));
        assert!(zoom > 1.0 && zoom < 1.001, "{zoom}");
        assert!(opacity > 0.0 && opacity < 0.01, "{opacity}");
    }

    #[test]
    fn the_picture_only_sharpens_and_only_comes_back() {
        let mut last = (f32::INFINITY, f32::INFINITY);
        for ms in 0..REVEAL_MS {
            let now = at(OutMs::new(ms)).unwrap_or(last);
            assert!(now.0 <= last.0 && now.1 <= last.1, "{ms}: {now:?}");
            assert!((1.0..=REVEAL_ZOOM).contains(&now.0), "{ms}: {now:?}");
            assert!((0.0..=1.0).contains(&now.1), "{ms}: {now:?}");
            last = now;
        }
        // An ease-out: most of the way in the first half.
        let half = at(OutMs::new(REVEAL_MS / 2)).unwrap_or(last);
        assert!(half.1 < 0.5 && half.0 < 1.0 + (REVEAL_ZOOM - 1.0) / 2.0);
    }

    #[test]
    fn a_list_that_does_not_start_with_its_video_is_left_as_it_is() {
        let fill = DrawCmd::Backdrop {
            src: crate::display_list::CropRect {
                x: 0.0,
                y: 0.0,
                w: 1920.0,
                h: 1080.0,
            },
            blur: true,
            plain: NO_PANEL,
        };
        let mut cmds = vec![fill.clone()];
        apply(&mut cmds, OutMs::new(0), (1920.0, 1080.0), (1080.0, 1920.0));
        assert_eq!(cmds, [fill]);
        let mut none = Vec::new();
        apply(&mut none, OutMs::new(0), (1920.0, 1080.0), (1080.0, 1920.0));
        assert!(none.is_empty());
    }
}
