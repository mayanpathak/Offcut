//! V6.6b (v6.6bimplementation D-683, DC-33; Prompt 322): the fourth shape of
//! the second path. A list of a fill, then one video with a mask, then the
//! overlay: the fill is drawn as V6.5 draws it, the video inside its
//! rectangle only where its mask covers the canvas, and the overlay over
//! both.
//!
//! Only a list V4's rule (`composite::video_of`) and V6.5's
//! (`layered::layers_of`) both refuse is read here: each refuses a mask, so
//! every list that drew before V6.6b is drawn by the code that drew it.
//!
//! The mask is a path in the canvas' pixels. Vello draws it alone into a
//! texture as large as the target, **only when the path is another than the
//! one drawn last** (compared by value) or the target is another size; the
//! video's draw reads that texture at each pixel and shows as much of the
//! frame as the mask covers. A frame whose mask did not change costs no pass
//! more than a layered frame.
//!
//! Where the device cannot make the pass (or `Renderer::ready_mask` was
//! never awaited) the list is still drawn: its video in its rectangle
//! without the mask, as `layered.rs` draws a video (plan §15.5: a render
//! never fails). A frost among the overlay's commands is its plain panel:
//! the blur of this list is its fill's.

use offcut_scene::{CropRect, DisplayList, DrawCmd, PathEl, Rect, VideoSlot};
use offcut_types::Rotation;

use crate::RenderError;
use crate::composite::{inside, is_part};
use crate::layered::{Fill, Layers};
use crate::vello_backend::{Overlay, mask_sheet};
use crate::video_pass::{
    VideoPass, linear_sampler, placement_bytes, sampler_entry, texture_entry, whole_target_pipeline,
};

/// The first command of a masked list's overlay: the fill and the video
/// stand before it.
pub(crate) const OVER_FROM: usize = 2;

/// What a masked list asks for.
#[derive(Clone, Debug, PartialEq)]
pub(crate) struct Masked {
    pub fill: Fill,
    /// The video: the part of the frame, and where it is drawn.
    pub video: (CropRect, Rect),
    /// Its mask, in the canvas' pixels.
    pub shape: Vec<PathEl>,
}

impl Masked {
    /// The same list without its mask, as `layered.rs` reads a list: what is
    /// drawn where the device has no mask.
    pub fn unmasked(&self) -> Layers {
        Layers {
            fill: self.fill,
            videos: vec![self.video],
            over_from: OVER_FROM,
        }
    }
}

/// Whether `shape` can be drawn: not empty, and every number of it finite.
fn is_shape(shape: &[PathEl]) -> bool {
    let finite = |values: &[f32]| values.iter().all(|value| value.is_finite());
    !shape.is_empty()
        && shape.iter().all(|element| match *element {
            PathEl::MoveTo(x, y) | PathEl::LineTo(x, y) => finite(&[x, y]),
            PathEl::QuadTo(a, b, x, y) => finite(&[a, b, x, y]),
            PathEl::CurveTo(a, b, c, d, x, y) => finite(&[a, b, c, d, x, y]),
            PathEl::Close => true,
        })
}

/// What `list` asks for, if it is the masked shape on a canvas of `canvas`
/// pixels: a `Backdrop` first, its `src` a part of the frame; then one
/// `Video` command of the main slot, opaque, **with a mask** that can be
/// drawn, its `src` a part of the frame and its `dst` inside the canvas;
/// then the overlay's commands, with no other video and no fill among them.
/// Every other list is `Unsupported`.
pub(crate) fn masked_of(list: &DisplayList, canvas: (u32, u32)) -> Result<Masked, RenderError> {
    let mut cmds = list.cmds.iter();
    let Some(DrawCmd::Backdrop { src, blur, plain }) = cmds.next() else {
        return Err(RenderError::Unsupported);
    };
    let fill = Fill {
        src: *src,
        blur: *blur,
        plain: *plain,
    };
    let Some(DrawCmd::Video {
        slot,
        src: part,
        dst,
        opacity,
        mask: Some(shape),
    }) = cmds.next()
    else {
        return Err(RenderError::Unsupported);
    };
    let VideoSlot::Main = slot;
    let drawable = is_part(&fill.src)
        && *opacity == 1.0
        && is_part(part)
        && inside(dst, canvas)
        && is_shape(shape);
    if !drawable {
        return Err(RenderError::Unsupported);
    }
    for cmd in cmds {
        match cmd {
            DrawCmd::Video { .. } | DrawCmd::Backdrop { .. } => {
                return Err(RenderError::Unsupported);
            }
            DrawCmd::Frost { .. }
            | DrawCmd::Image { .. }
            | DrawCmd::FillRect { .. }
            | DrawCmd::FillPath { .. }
            | DrawCmd::GlyphRun { .. }
            | DrawCmd::PushLayer { .. }
            | DrawCmd::PopLayer => {}
        }
    }
    Ok(Masked {
        fill,
        video: (*part, *dst),
        shape: shape.clone(),
    })
}

/// The texture a mask is drawn into, with what was drawn into it last.
struct Sheet {
    view: wgpu::TextureView,
    size: (u32, u32),
    /// The path the texture holds; empty before the first is drawn.
    drawn: Vec<PathEl>,
}

/// The pass that draws a masked video. Made by `Renderer::ready_mask`, never
/// with the renderer.
pub(crate) struct MaskPass {
    pipeline: wgpu::RenderPipeline,
    layout: wgpu::BindGroupLayout,
    sampler: wgpu::Sampler,
    placement: wgpu::Buffer,
    /// Made for the first masked frame, and again only for a target of
    /// another size.
    sheet: Option<Sheet>,
    /// What the pipeline reads, made for the frame's texture and the sheet;
    /// made again only when either is another.
    bound: Option<(wgpu::Texture, wgpu::BindGroup)>,
    /// How many times a mask was drawn into the sheet: counted where the
    /// tests run, not in a browser.
    #[cfg(not(target_arch = "wasm32"))]
    draws: u64,
}

impl MaskPass {
    /// The pass on `device`, drawing to targets of `format`, or none when
    /// the device refuses its pipeline: a masked video is then drawn without
    /// its mask.
    pub async fn checked(device: &wgpu::Device, format: wgpu::TextureFormat) -> Option<MaskPass> {
        let scope = device.push_error_scope(wgpu::ErrorFilter::Validation);
        let pass = MaskPass::new(device, format);
        match scope.pop().await {
            None => Some(pass),
            Some(_) => None,
        }
    }

    fn new(device: &wgpu::Device, format: wgpu::TextureFormat) -> MaskPass {
        let shader = device.create_shader_module(wgpu::ShaderModuleDescriptor {
            label: Some("mask.wgsl"),
            source: wgpu::ShaderSource::Wgsl(include_str!("shaders/mask.wgsl").into()),
        });
        let layout = device.create_bind_group_layout(&wgpu::BindGroupLayoutDescriptor {
            label: Some("mask"),
            entries: &[
                texture_entry(0),
                sampler_entry(1),
                wgpu::BindGroupLayoutEntry {
                    binding: 2,
                    visibility: wgpu::ShaderStages::FRAGMENT,
                    ty: wgpu::BindingType::Buffer {
                        ty: wgpu::BufferBindingType::Uniform,
                        has_dynamic_offset: false,
                        min_binding_size: None,
                    },
                    count: None,
                },
                texture_entry(3),
            ],
        });
        // What the shader writes is premultiplied by its alpha, as the
        // overlay's is.
        let blend = Some(wgpu::BlendState::PREMULTIPLIED_ALPHA_BLENDING);
        MaskPass {
            pipeline: whole_target_pipeline(
                device,
                &shader,
                &layout,
                "video_masked",
                format,
                blend,
            ),
            sampler: linear_sampler(device),
            placement: VideoPass::placement_buffer(device, "masked placement"),
            layout,
            sheet: None,
            bound: None,
            #[cfg(not(target_arch = "wasm32"))]
            draws: 0,
        }
    }

    /// How many times a mask was drawn into the texture since the pass was
    /// made: once for each run of frames with one path.
    #[cfg(not(target_arch = "wasm32"))]
    pub fn draws(&self) -> u64 {
        self.draws
    }

    /// Sets what `draw` draws: the frame `video` holds, the part and the
    /// rectangle `masked` names, turned by `rotation`, under its mask on a
    /// target of `target` pixels. The mask is drawn by `overlay`'s Vello
    /// only when it is another path than the texture holds, or the target
    /// another size. `FrameImport` when `video` holds no frame.
    pub fn place(
        &mut self,
        (device, queue): (&wgpu::Device, &wgpu::Queue),
        overlay: &mut Overlay,
        video: &VideoPass,
        (masked, rotation): (&Masked, Rotation),
        target: (u32, u32),
    ) -> Result<(), RenderError> {
        let (texture, stored) = video.held().ok_or(RenderError::FrameImport)?;
        let fits = self.sheet.as_ref().is_some_and(|held| held.size == target);
        if !fits {
            self.sheet = Some(Sheet {
                view: mask_sheet(device, target.0, target.1),
                size: target,
                drawn: Vec::new(),
            });
            self.bound = None;
        }
        let sheet = self.sheet.as_mut().ok_or(RenderError::Overlay)?;
        if sheet.drawn != masked.shape {
            overlay.render_mask(device, queue, &masked.shape, &sheet.view, target)?;
            sheet.drawn.clone_from(&masked.shape);
            #[cfg(not(target_arch = "wasm32"))]
            {
                self.draws = self.draws.saturating_add(1);
            }
        }
        let current = self
            .bound
            .as_ref()
            .is_some_and(|(bound, _)| bound == texture);
        if !current {
            let frame = texture.create_view(&wgpu::TextureViewDescriptor::default());
            let group = device.create_bind_group(&wgpu::BindGroupDescriptor {
                label: Some("mask"),
                layout: &self.layout,
                entries: &[
                    wgpu::BindGroupEntry {
                        binding: 0,
                        resource: wgpu::BindingResource::TextureView(&frame),
                    },
                    wgpu::BindGroupEntry {
                        binding: 1,
                        resource: wgpu::BindingResource::Sampler(&self.sampler),
                    },
                    wgpu::BindGroupEntry {
                        binding: 2,
                        resource: self.placement.as_entire_binding(),
                    },
                    wgpu::BindGroupEntry {
                        binding: 3,
                        resource: wgpu::BindingResource::TextureView(&sheet.view),
                    },
                ],
            });
            self.bound = Some((texture.clone(), group));
        }
        let (src, dst) = masked.video;
        let bytes = placement_bytes((src, rotation), stored, (dst, target));
        queue.write_buffer(&self.placement, 0, &bytes);
        Ok(())
    }

    /// Draws the video `place` set. The scissor is the caller's: the
    /// video's own pixels.
    pub fn draw(&self, pass: &mut wgpu::RenderPass<'_>) {
        let Some((_, group)) = self.bound.as_ref() else {
            return;
        };
        pass.set_pipeline(&self.pipeline);
        pass.set_bind_group(0, group, &[]);
        pass.draw(0..3, 0..1);
    }
}

#[cfg(test)]
mod tests {
    use std::collections::BTreeMap;

    use offcut_scene::{Affine, FontKey, Rgba};
    use wgpu::naga;

    use super::*;
    use crate::layered::{DrawPath, layers_of, path_of};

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
            w: 1080.0,
            h: 1920.0,
        }
    }

    fn fill() -> DrawCmd {
        DrawCmd::Backdrop {
            src: whole_frame(),
            blur: true,
            plain: PANEL,
        }
    }

    fn square() -> Rect {
        Rect {
            x: 38.0,
            y: 152.0,
            w: 464.0,
            h: 464.0,
        }
    }

    /// A diamond inside `square`.
    fn diamond() -> Vec<PathEl> {
        vec![
            PathEl::MoveTo(270.0, 152.0),
            PathEl::LineTo(502.0, 384.0),
            PathEl::LineTo(270.0, 616.0),
            PathEl::LineTo(38.0, 384.0),
            PathEl::Close,
        ]
    }

    fn video(mask: Option<Vec<PathEl>>) -> DrawCmd {
        DrawCmd::Video {
            slot: VideoSlot::Main,
            src: whole_frame(),
            dst: square(),
            opacity: 1.0,
            mask,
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

    fn frost() -> DrawCmd {
        DrawCmd::Frost {
            rect: square(),
            radius: 14.0,
            opacity: 1.0,
            dim: 0.2,
            plain: PANEL,
        }
    }

    fn list(cmds: Vec<DrawCmd>) -> DisplayList {
        DisplayList { cmds }
    }

    #[test]
    fn a_fill_then_one_masked_video_then_the_overlay_is_the_fourth_shape() {
        let masked = list(vec![fill(), video(Some(diamond())), text(), frost()]);
        let read = masked_of(&masked, CANVAS).unwrap();
        assert_eq!(read.video, (whole_frame(), square()));
        assert_eq!(read.shape, diamond());
        assert_eq!(read.fill.plain, PANEL);
        assert!(read.fill.blur);
        assert_eq!(path_of(&masked, CANVAS), Ok(DrawPath::Layered));
        // V6.5's reader refuses it, as it did: the mask is this file's.
        assert_eq!(layers_of(&masked, CANVAS), Err(RenderError::Unsupported));
        // Nothing over it is the shape too.
        let bare = list(vec![fill(), video(Some(diamond()))]);
        assert!(masked_of(&bare, CANVAS).is_ok());
        // Without its mask it is the list V6.5 reads.
        let unmasked = read.unmasked();
        assert_eq!(unmasked.videos, vec![(whole_frame(), square())]);
        assert_eq!(unmasked.over_from, OVER_FROM);
        assert_eq!(
            layers_of(&list(vec![fill(), video(None), text()]), CANVAS).unwrap(),
            unmasked
        );
    }

    #[test]
    fn a_list_without_a_mask_is_not_read_here() {
        // V6.5's shapes and V4's stay their readers'.
        let layered = list(vec![fill(), video(None), text()]);
        assert_eq!(masked_of(&layered, CANVAS), Err(RenderError::Unsupported));
        assert_eq!(path_of(&layered, CANVAS), Ok(DrawPath::Layered));
        assert!(layers_of(&layered, CANVAS).is_ok());
        let whole = DrawCmd::Video {
            slot: VideoSlot::Main,
            src: whole_frame(),
            dst: Rect {
                x: 0.0,
                y: 0.0,
                w: 540.0,
                h: 960.0,
            },
            opacity: 1.0,
            mask: None,
        };
        let simple = list(vec![whole, text()]);
        assert_eq!(masked_of(&simple, CANVAS), Err(RenderError::Unsupported));
        assert_eq!(path_of(&simple, CANVAS), Ok(DrawPath::Simple));
    }

    #[test]
    fn every_other_list_with_a_mask_is_unsupported() {
        let masked = || video(Some(diamond()));
        let faint = DrawCmd::Video {
            slot: VideoSlot::Main,
            src: whole_frame(),
            dst: square(),
            opacity: 0.5,
            mask: Some(diamond()),
        };
        let outside = DrawCmd::Video {
            slot: VideoSlot::Main,
            src: whole_frame(),
            dst: Rect {
                x: 300.0,
                ..square()
            },
            opacity: 1.0,
            mask: Some(diamond()),
        };
        let no_part = DrawCmd::Backdrop {
            src: CropRect {
                w: 0.0,
                ..whole_frame()
            },
            blur: true,
            plain: PANEL,
        };
        let broken = vec![PathEl::MoveTo(f32::NAN, 0.0), PathEl::Close];
        let cases: Vec<(&str, Vec<DrawCmd>)> = vec![
            ("no fill", vec![masked(), text()]),
            ("the fill after the video", vec![masked(), fill()]),
            ("a fill that is no part", vec![no_part, masked()]),
            ("two masked videos", vec![fill(), masked(), masked()]),
            (
                "a second video without a mask",
                vec![fill(), masked(), video(None)],
            ),
            (
                "a masked video after a plain one",
                vec![fill(), video(None), masked()],
            ),
            ("a video after the overlay", vec![fill(), text(), masked()]),
            ("a second fill", vec![fill(), masked(), fill()]),
            ("not opaque", vec![fill(), faint]),
            ("outside the canvas", vec![fill(), outside]),
            ("an empty mask", vec![fill(), video(Some(Vec::new()))]),
            (
                "a mask that is not a number",
                vec![fill(), video(Some(broken))],
            ),
            ("nothing", Vec::new()),
        ];
        for (name, cmds) in cases {
            let list = list(cmds);
            assert_eq!(
                masked_of(&list, CANVAS),
                Err(RenderError::Unsupported),
                "{name}"
            );
            // And no other reader's answer is changed by this file.
            let before = match crate::composite::video_of(&list, CANVAS) {
                Ok(_) => Ok(DrawPath::Simple),
                Err(_) => layers_of(&list, CANVAS).map(|_| DrawPath::Layered),
            };
            assert_eq!(path_of(&list, CANVAS), before, "{name}");
        }
    }

    /// No frame is drawn before a browser runs this crate, so the shader is
    /// read here by the compiler the browser build uses: it must be valid,
    /// and its entry must use the four bindings of `MaskPass::new`.
    #[test]
    fn the_shader_is_valid_and_its_entry_uses_the_four_bindings() {
        let module = naga::front::wgsl::parse_str(include_str!("shaders/mask.wgsl")).unwrap();
        let flags = naga::valid::ValidationFlags::all();
        let info = naga::valid::Validator::new(flags, naga::valid::Capabilities::empty())
            .validate(&module)
            .unwrap();
        let used: BTreeMap<&str, Vec<u32>> = module
            .entry_points
            .iter()
            .enumerate()
            .map(|(index, entry)| {
                let uses = info.get_entry_point(index);
                let mut bindings: Vec<u32> = module
                    .global_variables
                    .iter()
                    .filter(|(handle, _)| !uses[*handle].is_empty())
                    .map(|(_, global)| {
                        let binding = global.binding.as_ref().unwrap();
                        assert_eq!(binding.group, 0);
                        binding.binding
                    })
                    .collect();
                bindings.sort_unstable();
                (entry.name.as_str(), bindings)
            })
            .collect();
        let expected =
            BTreeMap::from([("whole_target", vec![]), ("video_masked", vec![0, 1, 2, 3])]);
        assert_eq!(used, expected);
        // The placement is video.wgsl's, number for number: `placement_bytes`
        // writes both.
        let size = |source: &str| {
            let module = naga::front::wgsl::parse_str(source).unwrap();
            let (_, placement) = module
                .types
                .iter()
                .find(|(_, ty)| ty.name.as_deref() == Some("Placement"))
                .unwrap();
            placement.inner.size(module.to_ctx())
        };
        assert_eq!(size(include_str!("shaders/mask.wgsl")), 48);
        assert_eq!(
            size(include_str!("shaders/mask.wgsl")),
            size(include_str!("shaders/video.wgsl"))
        );
    }
}
