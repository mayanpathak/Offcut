//! The compositor: a display list drawn in its order on a canvas, its video
//! command with the frame of its slot, turned and cropped (TS §19, D-133). It
//! draws what it is given. It does not know what a scene means, it detects
//! nothing, and it closes no `VideoFrame`: the caller does (TS §19.6).

mod blur;
pub mod check;
mod composite;
mod frost;
mod gpu;
mod layered;
mod vello_backend;
mod video_pass;

/// The scene crate, for the binding crate: it builds a scene and hands the
/// renderer its display lists, and depends on this crate only (D-61).
pub use offcut_scene as scene;

pub use crate::blur::{BACKDROP_DIM, BLUR_FIRST, BLUR_LEVELS};
pub use crate::layered::{DrawPath, MAX_VIDEOS, path_of};

use offcut_scene::{CropRect, DisplayList, DrawCmd, FontSet, ImageSet, Rect};
use offcut_types::{Px, Rotation};
use thiserror::Error;

use crate::blur::Blur;
use crate::composite::Compositor;
use crate::frost::{FrostPass, Frosted};
use crate::gpu::{Frame, Gpu};
use crate::layered::{FramePart, Layers};
use crate::vello_backend::Overlay;
use crate::video_pass::VideoPass;

#[derive(Clone, Copy, Debug, PartialEq, Eq, Error)]
pub enum RenderError {
    #[error("no graphics adapter")]
    NoAdapter,
    #[error("the adapter gave no device")]
    DeviceRequest,
    #[error("the graphics device was lost")]
    DeviceLost,
    #[error("the canvas cannot be drawn to")]
    Surface,
    #[error("the video frame could not be read")]
    FrameImport,
    #[error("the overlay could not be drawn")]
    Overlay,
    /// A list this version cannot draw (D-133): a mask, a video that is not
    /// the first command or not opaque, or more than one; an image before the
    /// video, or one whose key `set_images` did not hand over (D-473, §9.2).
    /// V6.5 (D-638) draws one more shape: a fill first, then one or two
    /// videos that do not overlap, then the overlay. V6.6b (D-680) draws a
    /// third: one video, then the overlay with one or more frosts in it.
    #[error("the display list asks for what this renderer does not draw")]
    Unsupported,
}

/// The frames a list's `Video` commands draw, by slot, each with the
/// rotation of its clip (D-133).
pub struct VideoSources<'a> {
    pub main: (&'a web_sys::VideoFrame, Rotation),
}

/// An image in memory, row by row from the top-left, four bytes a pixel:
/// sRGB-encoded with straight alpha. A source frame and a rendered frame of
/// `render_to_image` (D-134).
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct RgbaImage {
    pub width: u32,
    pub height: u32,
    pub data: Vec<u8>,
}

/// One device, and the textures of one output size. Textures are made when
/// the renderer is, and again only when a size changes (TS §31).
pub struct Renderer {
    gpu: Gpu,
    video: VideoPass,
    overlay: Overlay,
    compositor: Compositor,
    /// V6.5 (D-638): the second video of a layered list.
    second: FramePart,
    /// V6.5 (D-639): the blurred fill of a layered list. None on a device
    /// that cannot make the pass, and before `ready_blur` has made it: the
    /// fill is then its plain colour.
    blur: Option<Blur>,
    /// V6.5 (P288): whether the blur's passes were asked for (`ready_blur`).
    blur_asked: bool,
    /// V6.6b (D-680): the pass that draws a list's frosts from the blur's
    /// picture. Made with the blur's passes, and only where the device made
    /// those: without it a frost is its plain colour.
    frost: Option<FrostPass>,
}

impl Renderer {
    pub async fn new(
        canvas: web_sys::OffscreenCanvas,
        width: Px,
        height: Px,
    ) -> Result<Renderer, RenderError> {
        // V6.5 (P288, TE-38): the blur's passes are not made here. Made with
        // every renderer (three pipelines, and the device's answer awaited),
        // they held back the first frame of every clip by about 1.3 s on D1,
        // with or without a shot that draws a fill. `ready_blur` makes them
        // when a scene has such a shot.
        Renderer::on(Gpu::new(canvas, width.get(), height.get()).await?)
    }

    /// Whether `ready_blur` has still to be awaited before a layered list
    /// is drawn with its blurred fill.
    pub fn blur_pending(&self) -> bool {
        !self.blur_asked
    }

    /// Makes the blur's passes (D-639), once: whether the device takes them
    /// is known only once it has answered, so this waits for it. Until it
    /// has been awaited a layered list draws its plain fill. A second call
    /// does nothing. V6.6b (D-680): the frosts' pass is made with them, and
    /// until then a frost is its plain colour.
    pub async fn ready_blur(&mut self) {
        if self.blur_asked {
            return;
        }
        self.blur_asked = true;
        self.blur = Blur::checked(&self.gpu.device, self.gpu.format()).await;
        if self.blur.is_some() {
            self.frost = FrostPass::checked(&self.gpu.device, self.gpu.format()).await;
        }
    }

    /// The passes on `gpu`, at its size and in its format. The blur is made
    /// after (`ready_blur`): whether the device takes it is known only once
    /// it has answered.
    fn on(gpu: Gpu) -> Result<Renderer, RenderError> {
        let (width, height) = gpu.size();
        let shader = video_pass::shader(&gpu.device);
        let video = VideoPass::new(&gpu.device, &shader, gpu.format());
        let overlay = Overlay::new(&gpu.device, width, height)?;
        let compositor = Compositor::new(&gpu.device, &shader, gpu.format(), overlay.view());
        let second = FramePart::new(&gpu.device, "placement 2");
        Ok(Renderer {
            gpu,
            video,
            overlay,
            compositor,
            second,
            blur: None,
            blur_asked: false,
            frost: None,
        })
    }

    /// The images a list may name from now on, each decoded once, in place
    /// of those handed over before (D-472). Before the first call a list
    /// with an image is `Unsupported`. `Overlay` when a file is not an 8-bit
    /// RGBA PNG; the images held before are then kept.
    pub fn set_images(&mut self, images: &ImageSet) -> Result<(), RenderError> {
        self.overlay.set_images(images)
    }

    /// The output is `width` by `height` from now on. The same size again
    /// allocates nothing.
    pub fn resize(&mut self, width: Px, height: Px) -> Result<(), RenderError> {
        let size = (width.get(), height.get());
        if size == self.gpu.size() {
            return Ok(());
        }
        self.gpu.resize(size.0, size.1)?;
        self.overlay.resize(&self.gpu.device, size.0, size.1);
        self.compositor
            .set_overlay(&self.gpu.device, self.overlay.view());
        Ok(())
    }

    /// Draws to another canvas, on the same device: the canvas of an export
    /// after the canvas of the preview. TS §19.2 has no such call, and the
    /// session of TS §19.2 attaches a canvas more than once.
    pub fn set_canvas(
        &mut self,
        canvas: web_sys::OffscreenCanvas,
        width: Px,
        height: Px,
    ) -> Result<(), RenderError> {
        let before = self.gpu.size();
        self.gpu.set_canvas(canvas, width.get(), height.get())?;
        if before != self.gpu.size() {
            self.overlay
                .resize(&self.gpu.device, width.get(), height.get());
            self.compositor
                .set_overlay(&self.gpu.device, self.overlay.view());
        }
        Ok(())
    }

    /// Draws `list` in its order: its video, the part `src` of the frame of
    /// its slot turned by the clip's rotation, in `dst`, black around it;
    /// then every command after it, with glyphs set in `fonts`. The result is
    /// on the canvas. `src` is in display pixels of the source (TS §19.7). A
    /// list V4 does not draw is tried as one of V6.5's (D-638: a fill, one or
    /// two videos from the same frame, then the overlay); any other is
    /// `Unsupported` (D-133).
    pub fn render(
        &mut self,
        sources: &VideoSources<'_>,
        list: &DisplayList,
        fonts: &FontSet,
    ) -> Result<(), RenderError> {
        let (frame, rotation) = sources.main;
        let drawn = match self.video_of(list) {
            Ok((src, dst, size)) => {
                self.video.load(
                    &self.gpu.device,
                    &self.gpu.queue,
                    frame,
                    src,
                    rotation,
                    (dst, size),
                )?;
                self.draw(list, fonts)?
            }
            Err(RenderError::Unsupported) => {
                // V6.6b (D-680): the third shape, read by `frost.rs`. A list with a
                // fill is never one, so V6.5's shapes are read as they were.
                if let Ok(frosted) = frost::frosted_of(list, self.gpu.size()) {
                    let (src, dst) = frosted.video;
                    self.video.load(
                        &self.gpu.device,
                        &self.gpu.queue,
                        frame,
                        src,
                        rotation,
                        (dst, self.gpu.size()),
                    )?;
                    let drawn = self.draw_frosted(&frosted, rotation, list, fonts)?;
                    self.gpu.present(drawn);
                    return Ok(());
                }
                let (layers, size) = self.layers_of(list)?;
                let (src, dst) = layers.first()?;
                self.video.load(
                    &self.gpu.device,
                    &self.gpu.queue,
                    frame,
                    src,
                    rotation,
                    (dst, size),
                )?;
                self.draw_layered(&layers, rotation, list, fonts)?
            }
            Err(error) => return Err(error),
        };
        self.gpu.present(drawn);
        Ok(())
    }

    /// V6.5 (D-638): the layers of a list V4's rule refused, with the
    /// target's size.
    fn layers_of(&self, list: &DisplayList) -> Result<(Layers, (u32, u32)), RenderError> {
        let size = self.gpu.size();
        Ok((layered::layers_of(list, size)?, size))
    }

    /// The rest of a layered frame, once its source is loaded as its first
    /// video: the second video's placement, the overlay of the commands
    /// after the videos, then one pass to the target.
    fn draw_layered(
        &mut self,
        layers: &Layers,
        rotation: Rotation,
        list: &DisplayList,
        fonts: &FontSet,
    ) -> Result<Frame, RenderError> {
        let size = self.gpu.size();
        if let Some((src, dst)) = layers.videos.get(1) {
            self.second.place(
                &self.gpu.device,
                &self.gpu.queue,
                &self.video,
                (*src, rotation),
                (*dst, size),
            )?;
        }
        // The fill, blurred from the frame (D-639), where the list asks for it and the
        // device can: else it stays the plain colour.
        let blurred = match self.blur.as_mut() {
            Some(blur) if layers.fill.blur => blur.render(
                &self.gpu.device,
                &self.gpu.queue,
                &self.video,
                (layers.fill.src, rotation),
                size,
            )?,
            Some(_) | None => false,
        };
        let over = list.cmds.get(layers.over_from..).unwrap_or_default();
        let with_overlay = !over.is_empty();
        if with_overlay {
            self.overlay
                .render(&self.gpu.device, &self.gpu.queue, over, fonts)?;
        }
        let frame = self.gpu.frame()?;
        self.compositor.draw_layered(
            &self.gpu,
            frame.texture(),
            (&self.video, &self.second),
            (layers, self.blur.as_ref().filter(|_| blurred)),
            with_overlay,
        );
        Ok(frame)
    }

    /// V6.6b (D-680): the rest of a frosted frame, once its source is loaded
    /// as its video. The blur of that video is made once, however many
    /// frosts the list holds, and not at all when none of them shows; each
    /// frost is then drawn from it in the frame's one pass, between the
    /// video and the overlay. Where the device has no such pass, or no blur
    /// can be made for this canvas, each frost is its plain colour, drawn
    /// by the overlay in the list's order.
    fn draw_frosted(
        &mut self,
        frosted: &Frosted,
        rotation: Rotation,
        list: &DisplayList,
        fonts: &FontSet,
    ) -> Result<Frame, RenderError> {
        let size = self.gpu.size();
        let (src, _) = frosted.video;
        let mut blurred = false;
        if let (Some(blur), Some(pass)) = (self.blur.as_mut(), self.frost.as_mut())
            && frosted.shows()
            && blur.render(
                &self.gpu.device,
                &self.gpu.queue,
                &self.video,
                (src, rotation),
                size,
            )?
            && let Some(picture) = blur.picture()
        {
            pass.place(&self.gpu.device, &self.gpu.queue, picture, frosted, size);
            blurred = true;
        }
        // The video is the first command. The overlay draws nothing for a
        // frost its pass drew; one it did not draw is its plain panel.
        let rest = list.cmds.get(1..).unwrap_or_default();
        let plain;
        let over: &[DrawCmd] = if blurred || !frosted.shows() {
            rest
        } else {
            plain = frost::plain_panels(rest);
            &plain
        };
        let with_overlay = over.iter().any(|cmd| !matches!(cmd, DrawCmd::Frost { .. }));
        if with_overlay {
            self.overlay
                .render(&self.gpu.device, &self.gpu.queue, over, fonts)?;
        }
        let frame = self.gpu.frame()?;
        self.compositor.draw_frosted(
            &self.gpu,
            frame.texture(),
            &self.video,
            self.frost.as_ref().filter(|_| blurred),
            with_overlay,
        );
        Ok(frame)
    }

    /// The part of the source and the rectangle of the list's video, on a
    /// device that is not lost, with the target's size.
    fn video_of(&self, list: &DisplayList) -> Result<(CropRect, Rect, (u32, u32)), RenderError> {
        if self.gpu.is_lost() {
            return Err(RenderError::DeviceLost);
        }
        let size = self.gpu.size();
        let (src, dst) = composite::video_of(list, size)?;
        Ok((src, dst, size))
    }

    /// The rest of a frame, once its source is loaded: the overlay of the
    /// commands after the video, then one pass to the target.
    fn draw(&mut self, list: &DisplayList, fonts: &FontSet) -> Result<Frame, RenderError> {
        // The video is the first command; a frame with nothing over it costs
        // no overlay pass.
        let over = list.cmds.get(1..).unwrap_or_default();
        let with_overlay = !over.is_empty();
        if with_overlay {
            self.overlay
                .render(&self.gpu.device, &self.gpu.queue, over, fonts)?;
        }
        let frame = self.gpu.frame()?;
        self.compositor
            .draw(&self.gpu, frame.texture(), &self.video, with_overlay);
        Ok(frame)
    }
}

/// The renderer without a browser (D-134): on a software adapter, from an
/// image in memory, to an image in memory. Every step but the source and the
/// target is `render`'s.
#[cfg(not(target_arch = "wasm32"))]
impl Renderer {
    /// `NoAdapter` when the machine has no software adapter.
    pub async fn new_headless(width: Px, height: Px) -> Result<Renderer, RenderError> {
        let mut renderer = Renderer::new_headless_lazy(width, height).await?;
        renderer.ready_blur().await;
        Ok(renderer)
    }

    /// V6.5 (P288): as the browser's renderer is made: without the blur's
    /// passes, until `ready_blur`.
    pub async fn new_headless_lazy(width: Px, height: Px) -> Result<Renderer, RenderError> {
        let gpu = Gpu::new_headless(width.get(), height.get(), dx12_compiler()).await?;
        Renderer::on(gpu)
    }

    /// Whether this device made the blur's pass (D-639).
    pub fn has_blur(&self) -> bool {
        self.blur.is_some()
    }

    /// From now on this renderer draws as a device that could not make the
    /// blur's pass does: a fill is its plain colour (the fallback's test).
    pub fn without_blur(&mut self) {
        self.blur_asked = true;
        self.blur = None;
        self.frost = None;
    }

    /// What the adapter says it is: its name, its backend, and whether it is
    /// a software one (`DeviceType::Cpu`).
    pub fn adapter_info(&self) -> wgpu::AdapterInfo {
        self.gpu.adapter_info()
    }

    /// `render` with `source` as the main video, turned by `rotation`; the
    /// frame drawn, read back.
    pub fn render_to_image(
        &mut self,
        source: &RgbaImage,
        rotation: Rotation,
        list: &DisplayList,
        fonts: &FontSet,
    ) -> Result<RgbaImage, RenderError> {
        let drawn = match self.video_of(list) {
            Ok((src, dst, size)) => {
                self.video.load_image(
                    &self.gpu.device,
                    &self.gpu.queue,
                    source,
                    src,
                    rotation,
                    (dst, size),
                )?;
                self.draw(list, fonts)?
            }
            Err(RenderError::Unsupported) => {
                // V6.6b (D-680): the third shape, as `render` reads it.
                if let Ok(frosted) = frost::frosted_of(list, self.gpu.size()) {
                    let (src, dst) = frosted.video;
                    self.video.load_image(
                        &self.gpu.device,
                        &self.gpu.queue,
                        source,
                        src,
                        rotation,
                        (dst, self.gpu.size()),
                    )?;
                    let drawn = self.draw_frosted(&frosted, rotation, list, fonts)?;
                    return self.gpu.read(&drawn);
                }
                let (layers, size) = self.layers_of(list)?;
                let (src, dst) = layers.first()?;
                self.video.load_image(
                    &self.gpu.device,
                    &self.gpu.queue,
                    source,
                    src,
                    rotation,
                    (dst, size),
                )?;
                self.draw_layered(&layers, rotation, list, fonts)?
            }
            Err(error) => return Err(error),
        };
        self.gpu.read(&drawn)
    }
}

/// The DX12 shader compiler of a headless renderer: wgpu's own variable
/// `WGPU_DX12_COMPILER` when it is set, else the newest Windows SDK's
/// `dxcompiler.dll` when there is one, else wgpu's choice. WARP draws the
/// overlay only with DXC: with FXC, Vello's shaders crash it (v4changelog
/// known issue 3, Entry 11). No other backend reads it.
#[cfg(not(target_arch = "wasm32"))]
fn dx12_compiler() -> wgpu::Dx12Compiler {
    if let Some(chosen) = wgpu::Dx12Compiler::from_env() {
        return chosen;
    }
    windows_sdk_dxc().map_or(wgpu::Dx12Compiler::Auto, |dxc_path| {
        wgpu::Dx12Compiler::DynamicDxc { dxc_path }
    })
}

/// `%ProgramFiles(x86)%/Windows Kits/10/bin/<version>/x64/dxcompiler.dll` of the highest
/// version. Off Windows there is no `ProgramFiles(x86)`, and so none.
#[cfg(not(target_arch = "wasm32"))]
fn windows_sdk_dxc() -> Option<String> {
    let root = std::path::PathBuf::from(std::env::var_os("ProgramFiles(x86)")?)
        .join("Windows Kits")
        .join("10")
        .join("bin");
    let version = |name: &str| -> Option<Vec<u32>> {
        name.split('.').map(|part| part.parse().ok()).collect()
    };
    let mut found: Vec<(Vec<u32>, std::path::PathBuf)> = std::fs::read_dir(root)
        .ok()?
        .filter_map(Result::ok)
        .filter_map(|entry| {
            let number = version(entry.file_name().to_str()?)?;
            let dll = entry.path().join("x64").join("dxcompiler.dll");
            dll.is_file().then_some((number, dll))
        })
        .collect();
    found.sort();
    found.pop()?.1.to_str().map(str::to_owned)
}
