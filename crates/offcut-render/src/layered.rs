//! V6.5's second path (v6.5implementation D-638, DC-8): a list of a fill,
//! then one or two videos from the one decoded frame, then the overlay. Only
//! a list V4's rule (`composite::video_of`) refuses is read here, so every
//! list that drew before V6.5 is drawn by the code that drew it.

use offcut_scene::{CropRect, DisplayList, DrawCmd, Rect, Rgba, VideoSlot};
use offcut_types::Rotation;

use crate::RenderError;
use crate::composite::{inside, is_part, video_of};
use crate::video_pass::{VideoPass, placement_bytes};

/// A layered list draws at most this many videos (D-637: the screen and the
/// speaker's window).
pub const MAX_VIDEOS: usize = 2;

/// Which code draws a list.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum DrawPath {
    /// V4's: one video, then the overlay (D-133).
    Simple,
    /// V6.5's: a fill, one or two videos, then the overlay (D-638).
    Layered,
}

/// The fill of a layered list: its `Backdrop` command.
#[derive(Clone, Copy, Debug, PartialEq)]
pub(crate) struct Fill {
    /// The part of the frame the blurred fill is made of (P283).
    pub src: CropRect,
    pub blur: bool,
    pub plain: Rgba,
}

/// What a layered list asks for.
#[derive(Clone, Debug, PartialEq)]
pub(crate) struct Layers {
    pub fill: Fill,
    /// One or two: the part of the frame, and where it is drawn.
    pub videos: Vec<(CropRect, Rect)>,
    /// The first command of the overlay: every command from here on is its.
    pub over_from: usize,
}

impl Layers {
    /// The first video: the one the frame is loaded for.
    pub fn first(&self) -> Result<(CropRect, Rect), RenderError> {
        self.videos.first().copied().ok_or(RenderError::Unsupported)
    }
}

/// Whether two rectangles share any area.
fn overlap(a: &Rect, b: &Rect) -> bool {
    a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h
}

/// The layers of `list`, if it is one of V6.5's shapes on a canvas of
/// `canvas` pixels: a `Backdrop` first, its `src` a part of the frame; then
/// one or two `Video` commands of the main slot, each opaque, with no mask,
/// its `src` a part of the frame and its `dst` inside the canvas, the two not
/// overlapping; then the overlay's commands, with no video and no fill among
/// them. Every other list is `Unsupported`.
pub(crate) fn layers_of(list: &DisplayList, canvas: (u32, u32)) -> Result<Layers, RenderError> {
    let mut cmds = list.cmds.iter();
    let Some(DrawCmd::Backdrop { src, blur, plain }) = cmds.next() else {
        return Err(RenderError::Unsupported);
    };
    if !is_part(src) {
        return Err(RenderError::Unsupported);
    }
    let fill = Fill {
        src: *src,
        blur: *blur,
        plain: *plain,
    };
    let mut videos: Vec<(CropRect, Rect)> = Vec::with_capacity(MAX_VIDEOS);
    let mut over_from = None;
    for (index, cmd) in list.cmds.iter().enumerate().skip(1) {
        match cmd {
            DrawCmd::Video {
                slot,
                src,
                dst,
                opacity,
                mask,
            } => {
                let VideoSlot::Main = slot;
                let drawable = over_from.is_none()
                    && videos.len() < MAX_VIDEOS
                    && *opacity == 1.0
                    && mask.is_none()
                    && is_part(src)
                    && inside(dst, canvas)
                    && videos.iter().all(|(_, other)| !overlap(other, dst));
                if !drawable {
                    return Err(RenderError::Unsupported);
                }
                videos.push((*src, *dst));
            }
            DrawCmd::Backdrop { .. } => return Err(RenderError::Unsupported),
            // V6.6b (DC-30): no layered shape holds a frost until P302 adds the third.
            DrawCmd::Frost { .. } => return Err(RenderError::Unsupported),
            DrawCmd::Image { .. }
            | DrawCmd::FillRect { .. }
            | DrawCmd::FillPath { .. }
            | DrawCmd::GlyphRun { .. }
            | DrawCmd::PushLayer { .. }
            | DrawCmd::PopLayer => {
                over_from.get_or_insert(index);
            }
        }
    }
    if videos.is_empty() {
        return Err(RenderError::Unsupported);
    }
    Ok(Layers {
        fill,
        videos,
        over_from: over_from.unwrap_or(list.cmds.len()),
    })
}

/// Which code draws `list` on a canvas of `canvas` pixels: V4's when its rule
/// accepts the list, else V6.5's when the list is one of its shapes, else
/// `Unsupported`. `Renderer::render` chooses the same way.
pub fn path_of(list: &DisplayList, canvas: (u32, u32)) -> Result<DrawPath, RenderError> {
    if video_of(list, canvas).is_ok() {
        return Ok(DrawPath::Simple);
    }
    // V6.6b (D-680): the second path's third shape, one video and an overlay
    // with frosts, has its own reader (`frost.rs`): `layers_of` asks for a
    // fill first, and that shape has none.
    if crate::frost::frosted_of(list, canvas).is_ok() {
        return Ok(DrawPath::Layered);
    }
    // V6.6b (D-683): the second path's fourth shape, a fill and one video
    // with a mask, has its own reader too (`mask.rs`): `layers_of` refuses a
    // mask, as it did.
    if crate::mask::masked_of(list, canvas).is_ok() {
        return Ok(DrawPath::Layered);
    }
    layers_of(list, canvas).map(|_| DrawPath::Layered)
}

/// The pixels of a target a rectangle covers, as a scissor takes them:
/// `(x, y, width, height)`, or none when it covers no pixel's centre. A pixel
/// is the rectangle's when its centre is, which is the shader's own test, so
/// nothing of the video's black surround is drawn inside the scissor.
pub(crate) fn pixels(dst: &Rect, target: (u32, u32)) -> Option<(u32, u32, u32, u32)> {
    let span = |from: f32, length: f32, limit: u32| -> Option<(u32, u32)> {
        let first = (from - 0.5).ceil().max(0.0);
        let past = ((from + length - 0.5).floor() + 1.0).min(limit as f32);
        (past > first).then_some((first as u32, (past - first) as u32))
    };
    let (x, width) = span(dst.x, dst.w, target.0)?;
    let (y, height) = span(dst.y, dst.h, target.1)?;
    Some((x, y, width, height))
}

/// The colour a plain fill clears the target to: `plain` over black, as the
/// target stores it (sRGB-encoded, as every colour of the pass is).
pub(crate) fn clear_colour(plain: Rgba) -> wgpu::Color {
    let alpha = f64::from(plain.a) / 255.0;
    let channel = |value: u8| f64::from(value) / 255.0 * alpha;
    wgpu::Color {
        r: channel(plain.r),
        g: channel(plain.g),
        b: channel(plain.b),
        a: 1.0,
    }
}

/// One more drawing of the frame `VideoPass` holds: its own placement, read
/// by `VideoPass`'s pipeline from the same texture. The second video of a
/// layered list is one, and the part the blurred fill is made of (P283).
/// Made with the renderer; bound to the frame's texture when it is first
/// placed, and again only when that texture is another.
pub(crate) struct FramePart {
    placement: wgpu::Buffer,
    bound: Option<(wgpu::Texture, wgpu::BindGroup)>,
}

impl FramePart {
    pub fn new(device: &wgpu::Device, label: &str) -> FramePart {
        FramePart {
            placement: VideoPass::placement_buffer(device, label),
            bound: None,
        }
    }

    /// Sets where this drawing of the frame `video` holds goes: the
    /// part `src` of it, turned by `rotation`, into `dst` on a target of
    /// `target` pixels. `FrameImport` when `video` holds no frame.
    pub fn place(
        &mut self,
        device: &wgpu::Device,
        queue: &wgpu::Queue,
        video: &VideoPass,
        (src, rotation): (CropRect, Rotation),
        (dst, target): (Rect, (u32, u32)),
    ) -> Result<(), RenderError> {
        let (texture, stored) = video.held().ok_or(RenderError::FrameImport)?;
        let current = self
            .bound
            .as_ref()
            .is_some_and(|(bound, _)| bound == texture);
        if !current {
            let group = video.bind(device, texture, &self.placement);
            self.bound = Some((texture.clone(), group));
        }
        let bytes = placement_bytes((src, rotation), stored, (dst, target));
        queue.write_buffer(&self.placement, 0, &bytes);
        Ok(())
    }

    /// Draws the frame as `place` said, with `video`'s pipeline.
    pub fn draw(&self, pass: &mut wgpu::RenderPass<'_>, video: &VideoPass) {
        let Some((_, group)) = self.bound.as_ref() else {
            return;
        };
        video.draw_with(pass, group);
    }
}

#[cfg(test)]
mod tests {
    use offcut_scene::{Affine, FontKey};

    use super::*;

    const CANVAS: (u32, u32) = (540, 960);
    const PANEL: Rgba = Rgba {
        r: 16,
        g: 16,
        b: 20,
        a: 217,
    };

    fn whole_frame() -> CropRect {
        CropRect {
            x: 0.0,
            y: 0.0,
            w: 1920.0,
            h: 1080.0,
        }
    }

    fn fill() -> DrawCmd {
        DrawCmd::Backdrop {
            src: CropRect {
                x: 656.25,
                y: 0.0,
                w: 607.5,
                h: 1080.0,
            },
            blur: false,
            plain: PANEL,
        }
    }

    fn video(y: f32, h: f32) -> DrawCmd {
        DrawCmd::Video {
            slot: VideoSlot::Main,
            src: whole_frame(),
            dst: Rect {
                x: 0.0,
                y,
                w: 540.0,
                h,
            },
            opacity: 1.0,
            mask: None,
        }
    }

    fn text() -> DrawCmd {
        DrawCmd::GlyphRun {
            font: FontKey(0),
            size: 32.0,
            glyphs: Vec::new(),
            fill: PANEL,
            stroke: None,
            transform: Affine::IDENTITY,
            text: "hi".to_owned(),
        }
    }

    fn list(cmds: Vec<DrawCmd>) -> DisplayList {
        DisplayList { cmds }
    }

    #[test]
    fn a_fill_then_one_or_two_videos_then_the_overlay_is_layered() {
        let one = list(vec![fill(), video(268.0, 304.0), text(), DrawCmd::PopLayer]);
        let layers = layers_of(&one, CANVAS).unwrap();
        assert_eq!(layers.videos.len(), 1);
        assert_eq!(layers.over_from, 2);
        assert_eq!(layers.fill.plain, PANEL);
        assert_eq!(path_of(&one, CANVAS), Ok(DrawPath::Layered));
        // Two videos that touch but do not overlap; nothing over them.
        let two = list(vec![fill(), video(125.0, 304.0), video(429.0, 304.0)]);
        let layers = layers_of(&two, CANVAS).unwrap();
        assert_eq!(layers.videos.len(), 2);
        assert_eq!(layers.over_from, 3);
        assert_eq!(path_of(&two, CANVAS), Ok(DrawPath::Layered));
    }

    #[test]
    fn a_list_v4_draws_is_never_layered() {
        let simple = list(vec![video(0.0, 960.0), text()]);
        assert_eq!(path_of(&simple, CANVAS), Ok(DrawPath::Simple));
        assert_eq!(layers_of(&simple, CANVAS), Err(RenderError::Unsupported));
    }

    #[test]
    fn every_other_list_is_unsupported() {
        let cases = [
            (
                "three videos",
                vec![
                    fill(),
                    video(0.0, 300.0),
                    video(300.0, 300.0),
                    video(600.0, 300.0),
                ],
            ),
            (
                "an overlapping pair",
                vec![fill(), video(100.0, 304.0), video(403.0, 304.0)],
            ),
            (
                "a fill that is not first",
                vec![video(268.0, 304.0), fill()],
            ),
            (
                "a fill after the videos' text",
                vec![fill(), video(268.0, 304.0), text(), fill()],
            ),
            ("a fill and no video", vec![fill(), text()]),
            (
                "a video after the overlay began",
                vec![fill(), video(125.0, 304.0), text(), video(429.0, 304.0)],
            ),
            ("two fills", vec![fill(), fill(), video(268.0, 304.0)]),
            ("a video past the canvas", vec![fill(), video(700.0, 304.0)]),
            ("no command", vec![]),
        ];
        for (name, cmds) in cases {
            let list = list(cmds);
            assert_eq!(
                layers_of(&list, CANVAS),
                Err(RenderError::Unsupported),
                "{name}"
            );
            // "a fill that is not first" is V4's own shape but for the fill, which V4 refuses.
            assert_eq!(
                path_of(&list, CANVAS),
                Err(RenderError::Unsupported),
                "{name}"
            );
        }
        let change = |change: fn(&mut DrawCmd)| {
            let mut cmd = video(268.0, 304.0);
            change(&mut cmd);
            list(vec![fill(), cmd])
        };
        let half = change(|cmd| {
            if let DrawCmd::Video { opacity, .. } = cmd {
                *opacity = 0.5;
            }
        });
        assert_eq!(layers_of(&half, CANVAS), Err(RenderError::Unsupported));
        let empty = change(|cmd| {
            if let DrawCmd::Video { src, .. } = cmd {
                src.w = 0.0;
            }
        });
        assert_eq!(layers_of(&empty, CANVAS), Err(RenderError::Unsupported));
        let no_part = list(vec![
            DrawCmd::Backdrop {
                src: CropRect {
                    x: 0.0,
                    y: 0.0,
                    w: 0.0,
                    h: 1080.0,
                },
                blur: true,
                plain: PANEL,
            },
            video(268.0, 304.0),
        ]);
        assert_eq!(layers_of(&no_part, CANVAS), Err(RenderError::Unsupported));
    }

    #[test]
    fn a_rectangle_covers_the_pixels_whose_centres_it_holds() {
        let at = |x: f32, y: f32, w: f32, h: f32| pixels(&Rect { x, y, w, h }, CANVAS);
        assert_eq!(at(0.0, 0.0, 540.0, 960.0), Some((0, 0, 540, 960)));
        assert_eq!(at(0.0, 268.0, 540.0, 304.0), Some((0, 268, 540, 304)));
        // Edges between pixels' centres: 268.125 to 571.875 holds rows 268 to 571.
        assert_eq!(at(0.0, 268.125, 540.0, 303.75), Some((0, 268, 540, 304)));
        // 268.6 to 571.4 holds rows 269 (centre 269.5) to 570.
        assert_eq!(at(0.0, 268.6, 540.0, 302.8), Some((0, 269, 540, 302)));
        assert_eq!(at(10.0, 10.0, 0.4, 0.4), None);
    }

    #[test]
    fn the_plain_fill_is_its_colour_over_black() {
        let colour = clear_colour(PANEL);
        assert!((colour.r - 16.0 / 255.0 * 217.0 / 255.0).abs() < 1e-12);
        assert!((colour.b - 20.0 / 255.0 * 217.0 / 255.0).abs() < 1e-12);
        assert_eq!(colour.a, 1.0);
    }
}
