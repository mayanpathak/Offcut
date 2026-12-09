//! V6.6b (v6.6bimplementation D-680, DC-30; Prompt 302): the third shape of
//! the second path. A list of one video, then the overlay's commands with
//! one or more `Frost` among them: the video is drawn as V4 draws it, then
//! each frost (the blurred picture of that video inside a rounded rectangle,
//! at an opacity, darkened), then the overlay over both.
//!
//! Only a list V4's rule (`composite::video_of`) refuses is read here, and a
//! list with a `Backdrop` is `layered.rs`': every list that drew before
//! V6.6b is drawn by the code that drew it.
//!
//! The blur is `blur.rs`' chain, made once a frame however many frosts the
//! list holds, and not at all when none of them shows. Its picture is the
//! video's part of the frame over the whole of a quarter-size texture; a
//! frost reads it by where each pixel lies in the video's rectangle, so what
//! it shows is the picture under it, soft. Every list the scene makes draws
//! its one video on the whole canvas, and there this is the blur of the
//! frame as it is on screen.
//!
//! A frost is drawn under the whole overlay, wherever it stands among the
//! overlay's commands, and its own `opacity` is all that fades it: a layer
//! of the overlay does not. Where the device cannot make the pass (or
//! `ready_blur` was never awaited), a frost is its `plain` colour at its
//! opacity, drawn by the overlay as a rounded rectangle in the list's order;
//! a `plain` that is fully transparent draws nothing.

use offcut_scene::{CropRect, DisplayList, DrawCmd, Rect, Rgba, VideoSlot};

use crate::RenderError;
use crate::composite::{inside, is_part};
use crate::video_pass::{linear_sampler, sampler_entry, texture_entry, whole_target_pipeline};

/// `Glass` of `shaders/frost.wgsl`: two `vec2<f32>`, a `vec4<f32>` and four
/// `f32`.
const GLASS_BYTES: usize = 48;

/// One frost of a list.
#[derive(Clone, Copy, Debug, PartialEq)]
pub(crate) struct Glass {
    pub rect: Rect,
    pub radius: f32,
    pub opacity: f32,
    pub dim: f32,
    pub plain: Rgba,
}

impl Glass {
    /// Whether anything of it is drawn: it is not clear, and not empty.
    pub fn shows(&self) -> bool {
        self.opacity > 0.0 && self.rect.w > 0.0 && self.rect.h > 0.0
    }

    /// What it is without the blur's pass: its plain colour at its opacity,
    /// as a rounded rectangle of the overlay. None when that draws nothing.
    fn plain_panel(&self) -> Option<DrawCmd> {
        let alpha = (f32::from(self.plain.a) * self.opacity).round() as u8;
        (self.shows() && alpha > 0).then_some(DrawCmd::FillRect {
            rect: self.rect,
            radius: self.radius,
            color: self.plain.with_alpha(alpha),
        })
    }
}

/// What a frosted list asks for.
#[derive(Clone, Debug, PartialEq)]
pub(crate) struct Frosted {
    /// The video: the part of the frame, and where it is drawn.
    pub video: (CropRect, Rect),
    /// Its frosts, in the list's order.
    pub frosts: Vec<Glass>,
}

impl Frosted {
    /// Whether any frost of the list is drawn.
    pub fn shows(&self) -> bool {
        self.frosts.iter().any(Glass::shows)
    }
}

/// The frost `cmd` is, with its numbers as they are drawn: an opacity and a
/// dim from 0 to 1, a radius of 0 at least. None for any other command;
/// `Unsupported` for a frost with a number that is not finite.
fn glass_of(cmd: &DrawCmd) -> Result<Option<Glass>, RenderError> {
    let DrawCmd::Frost {
        rect,
        radius,
        opacity,
        dim,
        plain,
    } = cmd
    else {
        return Ok(None);
    };
    let numbers = [rect.x, rect.y, rect.w, rect.h, *radius, *opacity, *dim];
    if !numbers.iter().all(|value| value.is_finite()) {
        return Err(RenderError::Unsupported);
    }
    Ok(Some(Glass {
        rect: *rect,
        radius: radius.max(0.0),
        opacity: opacity.clamp(0.0, 1.0),
        dim: dim.clamp(0.0, 1.0),
        plain: *plain,
    }))
}

/// What `list` asks for, if it is the frosted shape on a canvas of `canvas`
/// pixels: one `Video` command first, of the main slot, opaque, with no
/// mask, its `src` a part of the frame and its `dst` inside the canvas (V4's
/// own rule of its video); then the overlay's commands, with one `Frost` at
/// least among them, each with finite numbers, and no other video and no
/// fill. Every other list is `Unsupported`.
pub(crate) fn frosted_of(list: &DisplayList, canvas: (u32, u32)) -> Result<Frosted, RenderError> {
    let mut cmds = list.cmds.iter();
    let Some(DrawCmd::Video {
        slot,
        src,
        dst,
        opacity,
        mask,
    }) = cmds.next()
    else {
        return Err(RenderError::Unsupported);
    };
    let VideoSlot::Main = slot;
    let drawable = *opacity == 1.0 && mask.is_none() && is_part(src) && inside(dst, canvas);
    if !drawable {
        return Err(RenderError::Unsupported);
    }
    let mut frosts = Vec::new();
    for cmd in cmds {
        match cmd {
            DrawCmd::Frost { .. } => frosts.extend(glass_of(cmd)?),
            DrawCmd::Video { .. } | DrawCmd::Backdrop { .. } => {
                return Err(RenderError::Unsupported);
            }
            DrawCmd::Image { .. }
            | DrawCmd::FillRect { .. }
            | DrawCmd::FillPath { .. }
            | DrawCmd::GlyphRun { .. }
            | DrawCmd::PushLayer { .. }
            | DrawCmd::PopLayer => {}
        }
    }
    if frosts.is_empty() {
        return Err(RenderError::Unsupported);
    }
    Ok(Frosted {
        video: (*src, *dst),
        frosts,
    })
}

/// `cmds` as the overlay draws them where no frost can be drawn by its
/// pass: each frost as its plain panel in its place (left out when that
/// draws nothing), every other command as it is.
pub(crate) fn plain_panels(cmds: &[DrawCmd]) -> Vec<DrawCmd> {
    cmds.iter()
        .filter_map(|cmd| match glass_of(cmd) {
            Ok(Some(glass)) => glass.plain_panel(),
            Ok(None) => Some(cmd.clone()),
            Err(_) => None,
        })
        .collect()
}

/// The pixels of a target a frost can touch, as a scissor takes them: its
/// rectangle, and the half pixel its soft edge reaches past it. None when
/// it touches none.
pub(crate) fn reach(rect: &Rect, target: (u32, u32)) -> Option<(u32, u32, u32, u32)> {
    let span = |from: f32, length: f32, limit: u32| -> Option<(u32, u32)> {
        let first = (from - 0.5).floor().max(0.0);
        let past = (from + length + 0.5).ceil().min(limit as f32);
        (past > first).then_some((first as u32, (past - first) as u32))
    };
    let (x, width) = span(rect.x, rect.w, target.0)?;
    let (y, height) = span(rect.y, rect.h, target.1)?;
    Some((x, y, width, height))
}

/// The numbers the shader reads for `glass` over a video drawn in `video`:
/// the corners' radius is half the shorter side at most.
fn numbers(glass: &Glass, video: &Rect) -> [u8; GLASS_BYTES] {
    let half = (glass.rect.w / 2.0, glass.rect.h / 2.0);
    let values = [
        glass.rect.x + half.0,
        glass.rect.y + half.1,
        half.0,
        half.1,
        video.x,
        video.y,
        1.0 / video.w,
        1.0 / video.h,
        glass.radius.min(half.0).min(half.1),
        glass.opacity,
        glass.dim,
        0.0,
    ];
    let mut bytes = [0u8; GLASS_BYTES];
    for (slot, value) in bytes.as_chunks_mut::<4>().0.iter_mut().zip(values) {
        *slot = value.to_le_bytes();
    }
    bytes
}

/// What one frost of a frame is drawn with: its numbers, and what the
/// pipeline reads them and the blurred picture through.
struct Slot {
    numbers: wgpu::Buffer,
    read: wgpu::BindGroup,
}

/// The pass that draws a frame's frosts. Made with the blur's passes
/// (`Renderer::ready_blur`), never with the renderer.
pub(crate) struct FrostPass {
    pipeline: wgpu::RenderPipeline,
    layout: wgpu::BindGroupLayout,
    sampler: wgpu::Sampler,
    /// One a frost a frame has shown at once, kept from frame to frame.
    slots: Vec<Slot>,
    /// The blurred picture the slots read. When the blur makes another (a
    /// canvas of another size), the slots are made again.
    picture: Option<wgpu::TextureView>,
    /// The scissor of each frost of the frame last placed, slot by slot.
    placed: Vec<(u32, u32, u32, u32)>,
}

impl FrostPass {
    /// The pass on `device`, drawing to targets of `format`, or none when
    /// the device refuses its pipeline: a frost is then its plain colour.
    pub async fn checked(device: &wgpu::Device, format: wgpu::TextureFormat) -> Option<FrostPass> {
        let scope = device.push_error_scope(wgpu::ErrorFilter::Validation);
        let pass = FrostPass::new(device, format);
        match scope.pop().await {
            None => Some(pass),
            Some(_) => None,
        }
    }

    fn new(device: &wgpu::Device, format: wgpu::TextureFormat) -> FrostPass {
        let shader = device.create_shader_module(wgpu::ShaderModuleDescriptor {
            label: Some("frost.wgsl"),
            source: wgpu::ShaderSource::Wgsl(include_str!("shaders/frost.wgsl").into()),
        });
        let layout = device.create_bind_group_layout(&wgpu::BindGroupLayoutDescriptor {
            label: Some("frost"),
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
            ],
        });
        // What the shader writes is premultiplied by its alpha, as the
        // overlay's is.
        let blend = Some(wgpu::BlendState::PREMULTIPLIED_ALPHA_BLENDING);
        FrostPass {
            pipeline: whole_target_pipeline(device, &shader, &layout, "frost", format, blend),
            sampler: linear_sampler(device),
            layout,
            slots: Vec::new(),
            picture: None,
            placed: Vec::new(),
        }
    }

    fn slot(&self, device: &wgpu::Device, picture: &wgpu::TextureView) -> Slot {
        let numbers = device.create_buffer(&wgpu::BufferDescriptor {
            label: Some("frost"),
            size: GLASS_BYTES as u64,
            usage: wgpu::BufferUsages::UNIFORM | wgpu::BufferUsages::COPY_DST,
            mapped_at_creation: false,
        });
        let read = device.create_bind_group(&wgpu::BindGroupDescriptor {
            label: Some("frost"),
            layout: &self.layout,
            entries: &[
                wgpu::BindGroupEntry {
                    binding: 0,
                    resource: wgpu::BindingResource::TextureView(picture),
                },
                wgpu::BindGroupEntry {
                    binding: 1,
                    resource: wgpu::BindingResource::Sampler(&self.sampler),
                },
                wgpu::BindGroupEntry {
                    binding: 2,
                    resource: numbers.as_entire_binding(),
                },
            ],
        });
        Slot { numbers, read }
    }

    /// Sets what `draw` draws: each frost of `frosted` that shows, reading
    /// the blurred `picture`, on a target of `target` pixels.
    pub fn place(
        &mut self,
        device: &wgpu::Device,
        queue: &wgpu::Queue,
        picture: &wgpu::TextureView,
        frosted: &Frosted,
        target: (u32, u32),
    ) {
        if self.picture.as_ref() != Some(picture) {
            self.slots.clear();
            self.picture = Some(picture.clone());
        }
        self.placed.clear();
        let (_, video) = &frosted.video;
        for glass in frosted.frosts.iter().filter(|glass| glass.shows()) {
            let Some(scissor) = reach(&glass.rect, target) else {
                continue;
            };
            let index = self.placed.len();
            if self.slots.len() <= index {
                let slot = self.slot(device, picture);
                self.slots.push(slot);
            }
            if let Some(slot) = self.slots.get(index) {
                queue.write_buffer(&slot.numbers, 0, &numbers(glass, video));
                self.placed.push(scissor);
            }
        }
    }

    /// Draws the frosts `place` set, each inside its own pixels. The
    /// scissor is the caller's to set back.
    pub fn draw(&self, pass: &mut wgpu::RenderPass<'_>) {
        for (slot, (x, y, width, height)) in self.slots.iter().zip(&self.placed) {
            pass.set_scissor_rect(*x, *y, *width, *height);
            pass.set_pipeline(&self.pipeline);
            pass.set_bind_group(0, &slot.read, &[]);
            pass.draw(0..3, 0..1);
        }
    }
}

#[cfg(test)]
mod tests {
    use std::collections::BTreeMap;

    use offcut_scene::{Affine, FontKey};
    use wgpu::naga;

    use super::*;
    use crate::composite::video_of;
    use crate::layered::{DrawPath, layers_of, path_of};

    const CANVAS: (u32, u32) = (540, 960);
    const PANEL: Rgba = Rgba {
        r: 16,
        g: 16,
        b: 20,
        a: 209,
    };

    fn video() -> DrawCmd {
        DrawCmd::Video {
            slot: VideoSlot::Main,
            src: CropRect {
                x: 656.25,
                y: 0.0,
                w: 607.5,
                h: 1080.0,
            },
            dst: Rect {
                x: 0.0,
                y: 0.0,
                w: 540.0,
                h: 960.0,
            },
            opacity: 1.0,
            mask: None,
        }
    }

    fn card() -> Rect {
        Rect {
            x: 30.0,
            y: 402.0,
            w: 480.0,
            h: 160.0,
        }
    }

    fn frost(opacity: f32) -> DrawCmd {
        DrawCmd::Frost {
            rect: card(),
            radius: 14.0,
            opacity,
            dim: 0.2,
            plain: PANEL,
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

    fn fill() -> DrawCmd {
        DrawCmd::Backdrop {
            src: CropRect {
                x: 0.0,
                y: 0.0,
                w: 1920.0,
                h: 1080.0,
            },
            blur: true,
            plain: PANEL,
        }
    }

    fn list(cmds: Vec<DrawCmd>) -> DisplayList {
        DisplayList { cmds }
    }

    #[test]
    fn a_video_then_an_overlay_with_a_frost_is_the_third_shape() {
        let one = list(vec![video(), frost(1.0), text()]);
        let frosted = frosted_of(&one, CANVAS).unwrap();
        assert_eq!(frosted.frosts.len(), 1);
        assert_eq!(frosted.frosts[0].rect, card());
        assert!(frosted.shows());
        // V4's rule refuses it, V6.5's reader refuses it, and it is drawn on the second path.
        assert_eq!(video_of(&one, CANVAS), Err(RenderError::Unsupported));
        assert_eq!(layers_of(&one, CANVAS), Err(RenderError::Unsupported));
        assert_eq!(path_of(&one, CANVAS), Ok(DrawPath::Layered));
        // Any number of them, anywhere among the overlay's commands.
        let more = list(vec![
            video(),
            text(),
            frost(1.0),
            DrawCmd::PushLayer {
                opacity: 0.5,
                clip: None,
            },
            frost(0.5),
            text(),
            DrawCmd::PopLayer,
            frost(0.0),
        ]);
        let frosted = frosted_of(&more, CANVAS).unwrap();
        assert_eq!(frosted.frosts.len(), 3);
        assert_eq!(path_of(&more, CANVAS), Ok(DrawPath::Layered));
    }

    #[test]
    fn a_list_without_a_frost_is_not_read_here() {
        // V4's own list: taken by `video_of`, as before.
        let simple = list(vec![video(), text()]);
        assert_eq!(frosted_of(&simple, CANVAS), Err(RenderError::Unsupported));
        assert_eq!(path_of(&simple, CANVAS), Ok(DrawPath::Simple));
        // A list with a fill is `layered.rs`'.
        let layered = list(vec![fill(), video(), text()]);
        assert_eq!(frosted_of(&layered, CANVAS), Err(RenderError::Unsupported));
        assert_eq!(path_of(&layered, CANVAS), Ok(DrawPath::Layered));
    }

    #[test]
    fn every_other_list_with_a_frost_is_unsupported() {
        let change = |change: fn(&mut DrawCmd)| {
            let mut cmd = video();
            change(&mut cmd);
            vec![cmd, frost(1.0)]
        };
        let not_finite = |opacity: f32, w: f32| DrawCmd::Frost {
            rect: Rect { w, ..card() },
            radius: 14.0,
            opacity,
            dim: 0.2,
            plain: PANEL,
        };
        let cases = [
            ("a frost before the video", vec![frost(1.0), video()]),
            ("a frost and no video", vec![frost(1.0), text()]),
            ("two videos", vec![video(), frost(1.0), video()]),
            ("a fill after the video", vec![video(), frost(1.0), fill()]),
            ("a fill first", vec![fill(), video(), frost(1.0)]),
            ("no command", vec![]),
            (
                "a video that is not opaque",
                change(|cmd| {
                    if let DrawCmd::Video { opacity, .. } = cmd {
                        *opacity = 0.5;
                    }
                }),
            ),
            (
                "a video past the canvas",
                change(|cmd| {
                    if let DrawCmd::Video { dst, .. } = cmd {
                        dst.y = 10.0;
                    }
                }),
            ),
            (
                "a video of no part",
                change(|cmd| {
                    if let DrawCmd::Video { src, .. } = cmd {
                        src.w = 0.0;
                    }
                }),
            ),
            (
                "an opacity that is not a number",
                vec![video(), not_finite(f32::NAN, 480.0)],
            ),
            (
                "a rectangle without an end",
                vec![video(), not_finite(1.0, f32::INFINITY)],
            ),
        ];
        for (name, cmds) in cases {
            let list = list(cmds);
            assert_eq!(
                frosted_of(&list, CANVAS),
                Err(RenderError::Unsupported),
                "{name}"
            );
            assert_eq!(
                path_of(&list, CANVAS),
                Err(RenderError::Unsupported),
                "{name}"
            );
        }
    }

    #[test]
    fn a_frost_s_numbers_are_kept_to_what_can_be_drawn() {
        let wild = DrawCmd::Frost {
            rect: card(),
            radius: -3.0,
            opacity: 1.5,
            dim: -0.5,
            plain: PANEL,
        };
        let glass = glass_of(&wild).unwrap().unwrap();
        assert_eq!((glass.radius, glass.opacity, glass.dim), (0.0, 1.0, 0.0));
        assert_eq!(glass_of(&text()), Ok(None));
        // Clear, or empty: nothing of it is drawn.
        let clear = glass_of(&frost(0.0)).unwrap().unwrap();
        assert!(!clear.shows());
        let empty = Glass {
            rect: Rect { h: 0.0, ..card() },
            ..glass
        };
        assert!(!empty.shows());
        let only = list(vec![video(), frost(0.0)]);
        assert!(!frosted_of(&only, CANVAS).unwrap().shows());
    }

    #[test]
    fn without_the_pass_a_frost_is_its_plain_colour_at_its_opacity() {
        let cmds = [text(), frost(0.5), frost(0.0), text()];
        let drawn = plain_panels(&cmds);
        // The clear frost is left out; the other is a rounded rectangle in its place.
        assert_eq!(drawn.len(), 3);
        assert_eq!(drawn[0], text());
        assert_eq!(
            drawn[1],
            DrawCmd::FillRect {
                rect: card(),
                radius: 14.0,
                color: PANEL.with_alpha(105),
            }
        );
        assert_eq!(drawn[2], text());
        // A reveal's frost has no plain colour: nothing is drawn for it.
        let reveal = DrawCmd::Frost {
            rect: card(),
            radius: 0.0,
            opacity: 1.0,
            dim: 0.0,
            plain: PANEL.with_alpha(0),
        };
        assert_eq!(plain_panels(&[reveal]), []);
    }

    #[test]
    fn a_frost_reaches_the_pixels_its_soft_edge_touches() {
        let at = |x: f32, y: f32, w: f32, h: f32| reach(&Rect { x, y, w, h }, CANVAS);
        // The whole canvas: every pixel, and none past it.
        assert_eq!(at(0.0, 0.0, 540.0, 960.0), Some((0, 0, 540, 960)));
        // Half a pixel past each edge, to whole pixels.
        assert_eq!(at(30.0, 402.0, 480.0, 160.0), Some((29, 401, 482, 162)));
        assert_eq!(at(30.25, 402.0, 480.0, 160.0), Some((29, 401, 482, 162)));
        // Off the canvas: none.
        assert_eq!(at(600.0, 402.0, 480.0, 160.0), None);
        assert_eq!(at(30.0, -500.0, 480.0, 160.0), None);
    }

    #[test]
    fn the_numbers_are_the_shader_s_glass() {
        let glass = glass_of(&frost(0.75)).unwrap().unwrap();
        let dst = Rect {
            x: 0.0,
            y: 0.0,
            w: 540.0,
            h: 960.0,
        };
        let bytes = numbers(&glass, &dst);
        let read: Vec<f32> = bytes
            .as_chunks::<4>()
            .0
            .iter()
            .map(|chunk| f32::from_le_bytes(*chunk))
            .collect();
        let want = [
            270.0,
            482.0,
            240.0,
            80.0,
            0.0,
            0.0,
            1.0 / 540.0,
            1.0 / 960.0,
            14.0,
            0.75,
            0.2,
            0.0,
        ];
        assert_eq!(read, want);
        // A radius past half the shorter side is that half: a pill.
        let pill = Glass {
            radius: 500.0,
            ..glass
        };
        let bytes = numbers(&pill, &dst);
        assert_eq!(bytes.as_chunks::<4>().0[8], 80.0f32.to_le_bytes());
    }

    /// As `blur.rs`' test of `blur.wgsl`: read by the compiler the browser
    /// build uses; the fragment entry uses the three bindings of the pass's
    /// layout and no other, and its uniform is `GLASS_BYTES` long.
    #[test]
    fn the_shader_is_valid_and_its_entry_uses_the_three_bindings() {
        let module = naga::front::wgsl::parse_str(include_str!("shaders/frost.wgsl")).unwrap();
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
                    .map(|(_, global)| global.binding.as_ref().unwrap().binding)
                    .collect();
                bindings.sort_unstable();
                (entry.name.as_str(), bindings)
            })
            .collect();
        let expected = BTreeMap::from([("whole_target", vec![]), ("frost", vec![0, 1, 2])]);
        assert_eq!(used, expected);
        let (_, glass) = module
            .global_variables
            .iter()
            .find(|(_, global)| global.name.as_deref() == Some("glass"))
            .unwrap();
        let size = module.types[glass.ty].inner.size(module.to_ctx());
        assert_eq!(size as usize, GLASS_BYTES);
    }
}
