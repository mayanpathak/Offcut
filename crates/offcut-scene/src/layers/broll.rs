//! The frame of a B-roll (V6.8; D-846 to D-848, P389): the speaker's own
//! list at that instant, with only its pictures taken out and the B-roll's
//! put in their place. So captions, cards, the bar and the watermark stand
//! exactly where they stood, and no text is placed by two pieces of code.

use offcut_types::{AssetRef, BrollFit, OutMs, OutSpan};

use super::place::Placed;
use crate::camera::DRIFT;
use crate::display_list::{CropRect, DisplayList, DrawCmd, Rect, VideoSlot};
use crate::easing::{STANDARD, bezier};
use crate::{Scene, video};

/// How a B-roll stands when nobody has chosen (D-846): a picture wider than
/// it is tall is shown whole, so a screenshot is never cropped to a third of
/// itself; everything else fills the frame.
pub fn default_fit(asset: &AssetRef) -> BrollFit {
    if asset.picture && asset.width > asset.height {
        BrollFit::Whole
    } else {
        BrollFit::Cover
    }
}

/// The scale of a B-roll shown over `span` at `t`: from 1.0 to the camera's
/// own 5% over its time (D-847).
fn drift_at(span: OutSpan, t: OutMs) -> f32 {
    let length = span.end.get().saturating_sub(span.start.get()).max(1);
    let into = t.get().saturating_sub(span.start.get()).min(length);
    1.0 + DRIFT * bezier(STANDARD, into as f32 / length as f32)
}

/// The largest part of a picture of `size` in the shape of `shape`, in its middle.
fn centre_crop(size: (f32, f32), shape: (f32, f32)) -> CropRect {
    let w = size.0.min(size.1 * shape.0 / shape.1);
    let h = size.1.min(size.0 * shape.1 / shape.0);
    CropRect {
        x: (size.0 - w) / 2.0,
        y: (size.1 - h) / 2.0,
        w,
        h,
    }
}

/// The whole of a picture of `size`, as large as `canvas` lets it be, in its
/// middle, on whole pixels.
fn whole_in(size: (f32, f32), canvas: (f32, f32)) -> Rect {
    let scale = (canvas.0 / size.0).min(canvas.1 / size.1);
    let side = |length: f32, room: f32| (length * scale).round().clamp(1.0, room);
    let (w, h) = (side(size.0, canvas.0), side(size.1, canvas.1));
    Rect {
        x: ((canvas.0 - w) / 2.0).floor(),
        y: ((canvas.1 - h) / 2.0).floor(),
        w,
        h,
    }
}

/// A glass panel as the renderer draws one where it has no blur (its own
/// `plain_panels`): a list that starts with a fill holds no frost (D-681).
fn without_glass(cmd: DrawCmd) -> DrawCmd {
    let DrawCmd::Frost {
        rect,
        radius,
        opacity,
        plain,
        ..
    } = cmd
    else {
        return cmd;
    };
    let alpha = f32::from(plain.a) * opacity.clamp(0.0, 1.0);
    DrawCmd::FillRect {
        rect,
        radius,
        color: plain.with_alpha(alpha.round() as u8),
    }
}

impl Scene {
    /// How many of `frame_at(t)`'s first commands are the speaker's picture:
    /// the one video; or, of a shot shown whole or split, the fill, its
    /// pictures and the cover, as many as `pictures` makes for it.
    pub(crate) fn pictures_at(&self, t: OutMs) -> usize {
        match self.video.stage_at(t) {
            Some(stage) => self.pictures(t, &stage).len(),
            None => 1,
        }
    }
}

/// The frame at `t` with `placed` in the speaker's place, moving when `motion`.
pub(super) fn list(scene: &Scene, placed: &Placed, motion: bool, t: OutMs) -> DisplayList {
    let canvas = scene.canvas;
    let asset = &placed.asset;
    let size = (asset.width.get() as f32, asset.height.get() as f32);
    let scale = if motion {
        drift_at(placed.span, t)
    } else {
        1.0
    };
    let crop = centre_crop(size, canvas);
    let picture = |src: CropRect, dst: Rect| DrawCmd::Video {
        slot: VideoSlot::Main,
        src: if scale == 1.0 {
            src
        } else {
            video::zoomed(src, scale, size)
        },
        dst,
        opacity: 1.0,
        mask: None,
    };
    let over = scene
        .frame_at(t)
        .cmds
        .into_iter()
        .skip(scene.pictures_at(t));
    let mut cmds = Vec::new();
    match placed.fit {
        BrollFit::Cover => {
            let all = Rect {
                x: 0.0,
                y: 0.0,
                w: canvas.0,
                h: canvas.1,
            };
            cmds.push(picture(crop, all));
            cmds.extend(over);
        }
        BrollFit::Whole => {
            let all = CropRect {
                x: 0.0,
                y: 0.0,
                w: size.0,
                h: size.1,
            };
            cmds.push(DrawCmd::Backdrop {
                src: crop,
                blur: true,
                plain: scene.theme.panel,
            });
            cmds.push(picture(all, whole_in(size, canvas)));
            cmds.extend(over.map(without_glass));
        }
    }
    DisplayList { cmds }
}
