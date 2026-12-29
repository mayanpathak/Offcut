//! V6.11 (v6.11implementation D-1196, §6.7; P598): letters behind the person.
//! Before the compositor runs, one pass copies the overlay into a texture of
//! its own and makes it clearer wherever a cutout says "person", inside one
//! box; the compositor then reads that texture. The display list and the
//! compositor's paths are what they were, and with nothing to hide this file
//! does nothing at all.
//!
//! The cutout is upright and has the shape of the clip as it is shown,
//! whatever its own size: it goes through the placement of the list's first
//! video, so the crop and the zoom of the picture are the cutout's too, and
//! the frame's rotation is not.
//!
//! The pass is made by `ready_behind`, once, and only where it is asked for.
//! A device that refuses it is an answer (`has_behind`): the caller then
//! draws the letters in front.

use offcut_scene::{DisplayList, DrawCmd, Rect};
use offcut_types::Rotation;

use crate::composite::Compositor;
use crate::gpu::Gpu;
use crate::vello_backend::Overlay;
use crate::video_pass::{
    linear_sampler, placement_bytes, sampler_entry, texture_entry, whole_target_pipeline,
};
use crate::{RenderError, Renderer};

/// What the next frame hides of its overlay.
pub struct Hide<'a> {
    /// One byte a pixel, row by row: 0 nobody, 255 the person.
    pub cutout: &'a [u8],
    pub size: (u32, u32),
    /// The clip's size as it is shown: what the video's `src` is measured in.
    pub shown: (u32, u32),
    /// The box, in pixels of the output: outside it nothing is hidden.
    pub within: Rect,
}

/// The overlay's own format, which a pass can draw to as well.
const SHEET_FORMAT: wgpu::TextureFormat = wgpu::TextureFormat::Rgba8Unorm;
/// The shader's `Hidden`: a placement and the box.
const HIDDEN_BYTES: u64 = 48 + 16;

struct Pass {
    pipeline: wgpu::RenderPipeline,
    layout: wgpu::BindGroupLayout,
    sampler: wgpu::Sampler,
    numbers: wgpu::Buffer,
}

impl Pass {
    /// The pass on `device`, or none when the device refuses it.
    async fn checked(device: &wgpu::Device) -> Option<Pass> {
        let scope = device.push_error_scope(wgpu::ErrorFilter::Validation);
        let pass = Pass::new(device);
        match scope.pop().await {
            None => Some(pass),
            Some(_) => None,
        }
    }

    fn new(device: &wgpu::Device) -> Pass {
        let shader = device.create_shader_module(wgpu::ShaderModuleDescriptor {
            label: Some("behind.wgsl"),
            source: wgpu::ShaderSource::Wgsl(include_str!("shaders/behind.wgsl").into()),
        });
        let layout = device.create_bind_group_layout(&wgpu::BindGroupLayoutDescriptor {
            label: Some("behind"),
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
        Pass {
            pipeline: whole_target_pipeline(
                device,
                &shader,
                &layout,
                "hidden_overlay",
                SHEET_FORMAT,
                None,
            ),
            sampler: linear_sampler(device),
            numbers: device.create_buffer(&wgpu::BufferDescriptor {
                label: Some("behind"),
                size: HIDDEN_BYTES,
                usage: wgpu::BufferUsages::UNIFORM | wgpu::BufferUsages::COPY_DST,
                mapped_at_creation: false,
            }),
            layout,
        }
    }
}

/// A texture of one size, made again only for another.
struct Held {
    texture: wgpu::Texture,
    size: (u32, u32),
}

fn held(
    before: Option<Held>,
    device: &wgpu::Device,
    size: (u32, u32),
    (label, format, usage): (&str, wgpu::TextureFormat, wgpu::TextureUsages),
) -> Held {
    if let Some(held) = before.filter(|held| held.size == size) {
        return held;
    }
    Held {
        texture: device.create_texture(&wgpu::TextureDescriptor {
            label: Some(label),
            size: extent(size),
            mip_level_count: 1,
            sample_count: 1,
            dimension: wgpu::TextureDimension::D2,
            format,
            usage: usage | wgpu::TextureUsages::TEXTURE_BINDING,
            view_formats: &[],
        }),
        size,
    }
}

fn extent((width, height): (u32, u32)) -> wgpu::Extent3d {
    wgpu::Extent3d {
        width,
        height,
        depth_or_array_layers: 1,
    }
}

/// What is hidden in the frames to come: nothing, until `Renderer::hide_next`.
#[derive(Default)]
pub(crate) struct Behind {
    asked: bool,
    pass: Option<Pass>,
    cutout: Option<Held>,
    /// The overlay with the person taken out of its letters.
    sheet: Option<Held>,
    /// The clip's shown size and the box, while there is something to hide.
    next: Option<((u32, u32), Rect)>,
}

impl Behind {
    /// The overlay of `list` was just drawn: where something is to be hidden,
    /// the compositor gets a copy without it; else nothing happens.
    pub fn apply(
        &mut self,
        gpu: &Gpu,
        list: &DisplayList,
        compositor: &mut Compositor,
        overlay: &Overlay,
    ) -> Result<(), RenderError> {
        let (Some((shown, within)), Some(pass), Some(cutout)) =
            (self.next, self.pass.as_ref(), self.cutout.as_ref())
        else {
            return Ok(());
        };
        let Some(DrawCmd::Video { src, dst, .. }) = list.cmds.first() else {
            return Ok(());
        };
        let target = gpu.size();
        let sheet = held(
            self.sheet.take(),
            &gpu.device,
            target,
            (
                "overlay behind",
                SHEET_FORMAT,
                wgpu::TextureUsages::RENDER_ATTACHMENT,
            ),
        );
        let mut bytes = placement_bytes((*src, Rotation::R0), shown, (*dst, target)).to_vec();
        for value in [within.x, within.y, within.x + within.w, within.y + within.h] {
            bytes.extend(value.to_le_bytes());
        }
        gpu.queue.write_buffer(&pass.numbers, 0, &bytes);
        let view =
            |texture: &wgpu::Texture| texture.create_view(&wgpu::TextureViewDescriptor::default());
        let (person, into) = (view(&cutout.texture), view(&sheet.texture));
        let group = gpu.device.create_bind_group(&wgpu::BindGroupDescriptor {
            label: Some("behind"),
            layout: &pass.layout,
            entries: &[
                wgpu::BindGroupEntry {
                    binding: 0,
                    resource: wgpu::BindingResource::TextureView(&person),
                },
                wgpu::BindGroupEntry {
                    binding: 1,
                    resource: wgpu::BindingResource::Sampler(&pass.sampler),
                },
                wgpu::BindGroupEntry {
                    binding: 2,
                    resource: pass.numbers.as_entire_binding(),
                },
                wgpu::BindGroupEntry {
                    binding: 3,
                    resource: wgpu::BindingResource::TextureView(overlay.view()),
                },
            ],
        });
        let mut encoder = gpu
            .device
            .create_command_encoder(&wgpu::CommandEncoderDescriptor {
                label: Some("behind"),
            });
        {
            let mut drawing = encoder.begin_render_pass(&wgpu::RenderPassDescriptor {
                label: Some("behind"),
                color_attachments: &[Some(wgpu::RenderPassColorAttachment {
                    view: &into,
                    depth_slice: None,
                    resolve_target: None,
                    ops: wgpu::Operations {
                        load: wgpu::LoadOp::Clear(wgpu::Color::TRANSPARENT),
                        store: wgpu::StoreOp::Store,
                    },
                })],
                depth_stencil_attachment: None,
                timestamp_writes: None,
                occlusion_query_set: None,
                multiview_mask: None,
            });
            drawing.set_pipeline(&pass.pipeline);
            drawing.set_bind_group(0, &group, &[]);
            drawing.draw(0..3, 0..1);
        }
        gpu.queue.submit([encoder.finish()]);
        compositor.set_overlay(&gpu.device, &into);
        self.sheet = Some(sheet);
        Ok(())
    }
}

impl Renderer {
    /// Whether `ready_behind` has still to be awaited before anything can be
    /// hidden.
    pub fn behind_pending(&self) -> bool {
        !self.hide.asked
    }

    /// Makes the pass, once. A second call does nothing.
    pub async fn ready_behind(&mut self) {
        if !self.hide.asked {
            self.hide.pass = Pass::checked(&self.gpu.device).await;
            self.hide.asked = true;
        }
    }

    /// Whether this device made the pass.
    pub fn has_behind(&self) -> bool {
        self.hide.pass.is_some()
    }

    /// From now on this renderer is one whose device refused the pass (the
    /// fallback's tests).
    pub fn without_behind(&mut self) {
        self.hide = Behind {
            asked: true,
            ..Behind::default()
        };
        self.compositor
            .set_overlay(&self.gpu.device, self.overlay.view());
    }

    /// What the frames drawn from now on hide of their overlay; `None`:
    /// nothing, and the compositor reads the overlay itself again. The
    /// caller gives `None` after its frame, also after an error (B-3).
    /// `Overlay` without the pass, or for a cutout that is not of its size:
    /// then nothing is hidden.
    pub fn hide_next(&mut self, hide: Option<Hide<'_>>) -> Result<(), RenderError> {
        if self.hide.next.take().is_some() {
            self.compositor
                .set_overlay(&self.gpu.device, self.overlay.view());
        }
        let Some(hide) = hide else {
            return Ok(());
        };
        let (width, height) = hide.size;
        let most = self.gpu.device.limits().max_texture_dimension_2d;
        let area = u64::from(width) * u64::from(height);
        let numbers = [hide.within.x, hide.within.y, hide.within.w, hide.within.h];
        let fits = area > 0
            && width.max(height) <= most
            && hide.cutout.len() as u64 == area
            && hide.shown.0 > 0
            && hide.shown.1 > 0
            && numbers.iter().all(|value| value.is_finite());
        if !fits || self.hide.pass.is_none() {
            return Err(RenderError::Overlay);
        }
        let cutout = held(
            self.hide.cutout.take(),
            &self.gpu.device,
            hide.size,
            (
                "cutout",
                wgpu::TextureFormat::R8Unorm,
                wgpu::TextureUsages::COPY_DST,
            ),
        );
        self.gpu.queue.write_texture(
            cutout.texture.as_image_copy(),
            hide.cutout,
            wgpu::TexelCopyBufferLayout {
                offset: 0,
                bytes_per_row: Some(width),
                rows_per_image: Some(height),
            },
            extent(hide.size),
        );
        self.hide.cutout = Some(cutout);
        self.hide.next = Some((hide.shown, hide.within));
        Ok(())
    }
}
