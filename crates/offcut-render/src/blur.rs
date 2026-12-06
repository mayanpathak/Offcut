//! The blur (TS §47.4; v6.5implementation D-639): a part of the held frame
//! drawn at a quarter of the canvas, halved `BLUR_LEVELS` times and doubled
//! back with a dual filter, then drawn over the whole target, dimmed. Its
//! first user is the fill of a layered list (`DrawCmd::Backdrop` with `blur`
//! set). A device that cannot make the pass has no `Blur`, and the fill is
//! its plain colour.

use offcut_scene::{CropRect, Rect};
use offcut_types::Rotation;

use crate::RenderError;
use crate::layered::FramePart;
use crate::video_pass::{
    VideoPass, linear_sampler, sampler_entry, texture_entry, whole_target_pipeline,
};

/// How much darker the fill is than the blurred frame (D-639; the founder's
/// S2-A3): what is drawn is 1 - `BACKDROP_DIM` of it.
pub const BACKDROP_DIM: f32 = 0.35;
/// The frame is first drawn at the canvas over this, each way.
pub const BLUR_FIRST: u32 = 4;
/// How many times that picture is halved before it is doubled back.
pub const BLUR_LEVELS: usize = 3;
/// The smallest side a level may have: below it there is nothing to blur.
const LEVEL_MIN: u32 = 2;
/// `Params` of `shaders/blur.wgsl`: a `vec2<f32>` and two `f32`.
const PARAMS_BYTES: usize = 16;

/// One picture of the chain, with what a pass reads it through.
struct Level {
    view: wgpu::TextureView,
    read: wgpu::BindGroup,
    size: (u32, u32),
}

pub(crate) struct Blur {
    down: wgpu::RenderPipeline,
    up: wgpu::RenderPipeline,
    fill: wgpu::RenderPipeline,
    layout: wgpu::BindGroupLayout,
    sampler: wgpu::Sampler,
    format: wgpu::TextureFormat,
    /// Where the frame's part goes on the first level.
    frame: FramePart,
    /// The pictures for a canvas of `canvas` pixels: the first is a quarter
    /// of it. Made when a canvas of another size is first blurred for.
    levels: Vec<Level>,
    canvas: (u32, u32),
}

/// The sizes of the chain for a canvas of `canvas` pixels: the quarter, then
/// each half of the one before, while a side is at least `LEVEL_MIN`; at most
/// `BLUR_LEVELS` halvings. Empty when the canvas is too small to blur for, or
/// the quarter is larger than `limit` (the device's largest texture side).
pub(crate) fn sizes(canvas: (u32, u32), limit: u32) -> Vec<(u32, u32)> {
    let first = (canvas.0.div_ceil(BLUR_FIRST), canvas.1.div_ceil(BLUR_FIRST));
    if first.0 < LEVEL_MIN || first.1 < LEVEL_MIN || first.0 > limit || first.1 > limit {
        return Vec::new();
    }
    let mut sizes = vec![first];
    let mut last = first;
    for _ in 0..BLUR_LEVELS {
        let next = (last.0.div_ceil(2), last.1.div_ceil(2));
        if next.0 < LEVEL_MIN || next.1 < LEVEL_MIN {
            break;
        }
        sizes.push(next);
        last = next;
    }
    sizes
}

fn params(size: (u32, u32), dim: f32) -> [u8; PARAMS_BYTES] {
    let values = [
        1.0 / size.0.max(1) as f32,
        1.0 / size.1.max(1) as f32,
        dim,
        0.0,
    ];
    let mut bytes = [0u8; PARAMS_BYTES];
    for (slot, value) in bytes.as_chunks_mut::<4>().0.iter_mut().zip(values) {
        *slot = value.to_le_bytes();
    }
    bytes
}

impl Blur {
    /// The blur on `device`, drawing to targets of `format`, or none when
    /// the device refuses a pipeline of it: the fill is then plain.
    pub async fn checked(device: &wgpu::Device, format: wgpu::TextureFormat) -> Option<Blur> {
        let scope = device.push_error_scope(wgpu::ErrorFilter::Validation);
        let blur = Blur::new(device, format);
        match scope.pop().await {
            None => Some(blur),
            Some(_) => None,
        }
    }

    fn new(device: &wgpu::Device, format: wgpu::TextureFormat) -> Blur {
        let shader = device.create_shader_module(wgpu::ShaderModuleDescriptor {
            label: Some("blur.wgsl"),
            source: wgpu::ShaderSource::Wgsl(include_str!("shaders/blur.wgsl").into()),
        });
        let layout = device.create_bind_group_layout(&wgpu::BindGroupLayoutDescriptor {
            label: Some("blur"),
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
        let pipeline =
            |entry: &str| whole_target_pipeline(device, &shader, &layout, entry, format, None);
        Blur {
            down: pipeline("down"),
            up: pipeline("up"),
            fill: pipeline("fill"),
            sampler: linear_sampler(device),
            layout,
            format,
            frame: FramePart::new(device, "placement of the fill"),
            levels: Vec::new(),
            canvas: (0, 0),
        }
    }

    fn level(&self, device: &wgpu::Device, queue: &wgpu::Queue, size: (u32, u32)) -> Level {
        let texture = device.create_texture(&wgpu::TextureDescriptor {
            label: Some("blur level"),
            size: wgpu::Extent3d {
                width: size.0,
                height: size.1,
                depth_or_array_layers: 1,
            },
            mip_level_count: 1,
            sample_count: 1,
            dimension: wgpu::TextureDimension::D2,
            format: self.format,
            usage: wgpu::TextureUsages::RENDER_ATTACHMENT | wgpu::TextureUsages::TEXTURE_BINDING,
            view_formats: &[],
        });
        let view = texture.create_view(&wgpu::TextureViewDescriptor::default());
        let buffer = device.create_buffer(&wgpu::BufferDescriptor {
            label: Some("blur level"),
            size: PARAMS_BYTES as u64,
            usage: wgpu::BufferUsages::UNIFORM | wgpu::BufferUsages::COPY_DST,
            mapped_at_creation: false,
        });
        queue.write_buffer(&buffer, 0, &params(size, BACKDROP_DIM));
        let read = device.create_bind_group(&wgpu::BindGroupDescriptor {
            label: Some("blur level"),
            layout: &self.layout,
            entries: &[
                wgpu::BindGroupEntry {
                    binding: 0,
                    resource: wgpu::BindingResource::TextureView(&view),
                },
                wgpu::BindGroupEntry {
                    binding: 1,
                    resource: wgpu::BindingResource::Sampler(&self.sampler),
                },
                wgpu::BindGroupEntry {
                    binding: 2,
                    resource: buffer.as_entire_binding(),
                },
            ],
        });
        Level { view, read, size }
    }

    /// The chain for a canvas of `canvas` pixels: the one held when it is
    /// for that size, else made now. False when there can be none.
    fn fit(&mut self, device: &wgpu::Device, queue: &wgpu::Queue, canvas: (u32, u32)) -> bool {
        if self.canvas != canvas {
            let limit = device.limits().max_texture_dimension_2d;
            self.levels = sizes(canvas, limit)
                .into_iter()
                .map(|size| self.level(device, queue, size))
                .collect();
            self.canvas = canvas;
        }
        !self.levels.is_empty()
    }

    /// Blurs the part `src` of the frame `video` holds, turned by
    /// `rotation`, for a canvas of `canvas` pixels, and submits the passes.
    /// False when no blur can be made for that canvas: the caller draws the
    /// plain fill.
    pub fn render(
        &mut self,
        device: &wgpu::Device,
        queue: &wgpu::Queue,
        video: &VideoPass,
        (src, rotation): (CropRect, Rotation),
        canvas: (u32, u32),
    ) -> Result<bool, RenderError> {
        if !self.fit(device, queue, canvas) {
            return Ok(false);
        }
        let Some(first) = self.levels.first() else {
            return Ok(false);
        };
        let whole = Rect {
            x: 0.0,
            y: 0.0,
            w: first.size.0 as f32,
            h: first.size.1 as f32,
        };
        self.frame
            .place(device, queue, video, (src, rotation), (whole, first.size))?;
        let mut encoder = device.create_command_encoder(&wgpu::CommandEncoderDescriptor {
            label: Some("blur"),
        });
        let begin = |encoder: &mut wgpu::CommandEncoder, view: &wgpu::TextureView| {
            encoder
                .begin_render_pass(&wgpu::RenderPassDescriptor {
                    label: Some("blur"),
                    color_attachments: &[Some(wgpu::RenderPassColorAttachment {
                        view,
                        depth_slice: None,
                        resolve_target: None,
                        ops: wgpu::Operations {
                            load: wgpu::LoadOp::Clear(wgpu::Color::BLACK),
                            store: wgpu::StoreOp::Store,
                        },
                    })],
                    depth_stencil_attachment: None,
                    timestamp_writes: None,
                    occlusion_query_set: None,
                    multiview_mask: None,
                })
                .forget_lifetime()
        };
        {
            let mut pass = begin(&mut encoder, &first.view);
            self.frame.draw(&mut pass, video);
        }
        // Down: each level from the one above it.
        for pair in self.levels.windows(2) {
            let [above, below] = pair else { continue };
            let mut pass = begin(&mut encoder, &below.view);
            pass.set_pipeline(&self.down);
            pass.set_bind_group(0, &above.read, &[]);
            pass.draw(0..3, 0..1);
        }
        // Up: each level from the one below it, back to the first.
        for pair in self.levels.windows(2).rev() {
            let [above, below] = pair else { continue };
            let mut pass = begin(&mut encoder, &above.view);
            pass.set_pipeline(&self.up);
            pass.set_bind_group(0, &below.read, &[]);
            pass.draw(0..3, 0..1);
        }
        queue.submit([encoder.finish()]);
        Ok(true)
    }

    /// Draws what `render` made over the whole target, dimmed.
    pub fn draw(&self, pass: &mut wgpu::RenderPass<'_>) {
        let Some(first) = self.levels.first() else {
            return;
        };
        pass.set_pipeline(&self.fill);
        pass.set_bind_group(0, &first.read, &[]);
        pass.draw(0..3, 0..1);
    }
}

/// V6.6b (v6.6bimplementation D-680): what a frost needs of the blur. Nothing
/// above calls this; a fill is drawn as it was.
impl Blur {
    /// The picture `render` made last: the frame's part, blurred, over the
    /// whole of the chain's first level. None before a chain was made.
    pub fn picture(&self) -> Option<&wgpu::TextureView> {
        self.levels.first().map(|level| &level.view)
    }
}

#[cfg(test)]
mod tests {
    use std::collections::BTreeMap;

    use wgpu::naga;

    use super::*;

    /// As `video_pass.rs`' test of `video.wgsl`: read by the compiler the
    /// browser build uses, each entry point with the bindings of its
    /// pipeline's layout and no other.
    #[test]
    fn the_shader_is_valid_and_each_pass_uses_the_three_bindings() {
        let module = naga::front::wgsl::parse_str(include_str!("shaders/blur.wgsl")).unwrap();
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
        let expected = BTreeMap::from([
            ("whole_target", vec![]),
            ("down", vec![0, 1, 2]),
            ("up", vec![0, 1, 2]),
            ("fill", vec![0, 1, 2]),
        ]);
        assert_eq!(used, expected);
    }

    #[test]
    fn the_chain_starts_at_a_quarter_and_halves_three_times() {
        // The preview and the export: the same picture at the same shares of the canvas.
        assert_eq!(
            sizes((540, 960), 8192),
            vec![(135, 240), (68, 120), (34, 60), (17, 30)]
        );
        assert_eq!(
            sizes((1080, 1920), 8192),
            vec![(270, 480), (135, 240), (68, 120), (34, 60)]
        );
        assert_eq!(sizes((1080, 1920), 8192).len(), 1 + BLUR_LEVELS);
        // A small canvas has fewer levels; a tiny one, or a device whose textures are
        // too small, has none, and the fill is plain.
        assert_eq!(sizes((32, 32), 8192), vec![(8, 8), (4, 4), (2, 2)]);
        assert_eq!(sizes((8, 8), 8192), vec![(2, 2)]);
        assert!(sizes((4, 4), 8192).is_empty());
        assert!(sizes((1080, 1920), 256).is_empty());
    }

    #[test]
    fn a_level_is_read_by_its_own_texel_and_the_dim() {
        let bytes = params((135, 240), BACKDROP_DIM);
        let value = |at: usize| {
            f32::from_le_bytes([bytes[at], bytes[at + 1], bytes[at + 2], bytes[at + 3]])
        };
        assert_eq!(value(0), 1.0 / 135.0);
        assert_eq!(value(4), 1.0 / 240.0);
        assert_eq!(value(8), BACKDROP_DIM);
    }
}
