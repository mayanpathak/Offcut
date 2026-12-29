//! One clip being drawn: its source file, its scene and the renderer
//! (TS §19.6). The session reads video samples for the decoder, builds the
//! scene and draws frames. It closes no `VideoFrame`: the caller does. The
//! scene's exports are in `scene_api.rs` (v4implementation D-150).

use js_sys::{Object, Reflect, Uint8Array};
use offcut_mp4::decoder_config::video_decoder_config;
use offcut_mp4::demux::Demuxer;
use offcut_mp4::reader::RandomAccess;
use offcut_mp4::{ContainerError, IoError};
// The scene crate, through the renderer: this crate does not depend on it (D-61).
use offcut_render::scene::{Scene, SceneError};
// V6.2 (v6.2implementation D-471, §9.2): the images a list may name.
use offcut_render::scene::ImageSet;
// V6.8 (D-845): the B-rolls of the scene.
use offcut_render::scene::layers::SceneLayers;
use offcut_render::{RenderError, Renderer, VideoSources};
use offcut_types::{Bytes, ClipInfo, ErrorCode, OutMs, Px, TimeMs};
// V6.3 (P224, TS §44.3): the session's `Assembly`, `whole` until P229's `openSession` gives a short's.
use offcut_types::Assembly;
// V6.3 (P229b, §12.2): where the session's media is.
use offcut_types::SourceMedia;
use wasm_bindgen::JsValue;
use wasm_bindgen::prelude::wasm_bindgen;
use web_sys::{
    FileSystemReadWriteOptions, FileSystemSyncAccessHandle, OffscreenCanvas, VideoFrame,
};

use crate::{failure, from_js};

/// How much of the file one call into the browser fetches for a small read.
/// A call costs about 0.4 ms whatever its size (measured in Prompt 37), and a
/// clip's video frames after a keyframe are a few kilobytes each.
const WINDOW_BYTES: usize = 1 << 20;

/// A file in OPFS, read where the demuxer asks, through one window of bytes
/// read ahead. The file must not change while this is open. The core bundle
/// has its own: the two bundles share no binding code (D-30).
pub struct JsRandomAccess {
    handle: FileSystemSyncAccessHandle,
    len: Bytes,
    /// The bytes of the file from `window_at` on.
    window: Vec<u8>,
    window_at: u64,
}

impl JsRandomAccess {
    fn new(handle: FileSystemSyncAccessHandle, len: Bytes) -> Self {
        Self {
            handle,
            len,
            window: Vec::new(),
            window_at: 0,
        }
    }

    /// One read from the file. Fewer bytes than asked for is a failure: the
    /// file ends before the box said it would.
    fn read_exact(
        handle: &FileSystemSyncAccessHandle,
        at: u64,
        buf: &mut [u8],
    ) -> Result<(), IoError> {
        let options = FileSystemReadWriteOptions::new();
        options.set_at(at as f64);
        let read = handle
            .read_with_u8_array_and_options(buf, &options)
            .map_err(|_| IoError::Read)?;
        if read == buf.len() as f64 {
            Ok(())
        } else {
            Err(IoError::Read)
        }
    }

    /// The part of the window that holds `len` bytes from `at`, if it holds them all.
    fn in_window(&self, at: u64, len: usize) -> Option<&[u8]> {
        let start = usize::try_from(at.checked_sub(self.window_at)?).ok()?;
        self.window.get(start..start.checked_add(len)?)
    }
}

impl RandomAccess for JsRandomAccess {
    fn len(&self) -> Bytes {
        self.len
    }

    fn read_at(&mut self, offset: Bytes, buf: &mut [u8]) -> Result<(), IoError> {
        if buf.is_empty() {
            return Ok(());
        }
        let at = offset.get();
        // A read as large as the window gains nothing from it.
        if buf.len() >= WINDOW_BYTES {
            return Self::read_exact(&self.handle, at, buf);
        }
        if self.in_window(at, buf.len()).is_none() {
            // The window moves to start at this read. It ends with the file,
            // but is never shorter than the read, so that a read past the end
            // fails as it would without a window.
            let left = usize::try_from(self.len.get().saturating_sub(at)).unwrap_or(usize::MAX);
            self.window.clear();
            self.window.resize(left.min(WINDOW_BYTES).max(buf.len()), 0);
            self.window_at = at;
            if let Err(error) = Self::read_exact(&self.handle, at, &mut self.window) {
                self.window.clear();
                return Err(error);
            }
        }
        let bytes = self.in_window(at, buf.len()).ok_or(IoError::Read)?;
        buf.copy_from_slice(bytes);
        Ok(())
    }
}

/// V6.3 (P230): a part file's reader, for `part_api.rs`' `PartDemuxer`.
impl JsRandomAccess {
    pub(crate) fn of(handle: FileSystemSyncAccessHandle, len: Bytes) -> Self {
        Self::new(handle, len)
    }
}

/// V6.3 (P230): the variant's name, for `part_api.rs`.
pub(crate) fn container_error_name(error: ContainerError) -> &'static str {
    container_name(error)
}

/// The variant's name: the `detail` of a failure.
fn container_name(error: ContainerError) -> &'static str {
    match error {
        ContainerError::NotIsoBmff => "NotIsoBmff",
        ContainerError::Fragmented => "Fragmented",
        ContainerError::Truncated => "Truncated",
        ContainerError::Malformed(_) => "Malformed",
        ContainerError::Unsupported(_) => "Unsupported",
        ContainerError::Io(IoError::Read) => "Read",
        ContainerError::Io(IoError::Write) => "Write",
        ContainerError::Io(IoError::OutOfBounds) => "OutOfBounds",
    }
}

/// What a failure of the renderer is to the app (v2implementation §12).
fn render_failure(error: RenderError) -> (ErrorCode, &'static str) {
    match error {
        RenderError::NoAdapter => (ErrorCode::GpuInit, "NoAdapter"),
        RenderError::DeviceRequest => (ErrorCode::GpuInit, "DeviceRequest"),
        RenderError::Surface => (ErrorCode::GpuInit, "Surface"),
        RenderError::DeviceLost => (ErrorCode::GpuLost, "DeviceLost"),
        RenderError::FrameImport => (ErrorCode::Internal, "FrameImport"),
        RenderError::Overlay => (ErrorCode::Internal, "Overlay"),
        RenderError::Unsupported => (ErrorCode::Internal, "Unsupported"),
    }
}

pub(crate) fn scene_error_name(error: SceneError) -> &'static str {
    match error {
        SceneError::Font => "Font",
        SceneError::Layout => "Layout",
        SceneError::TimeMap => "TimeMap",
    }
}

fn render_error(error: RenderError) -> JsValue {
    let (code, detail) = render_failure(error);
    failure(code, detail)
}

/// The same failure, for the development check of `check_api.rs` (P197).
pub(crate) fn render_error_value(error: RenderError) -> JsValue {
    render_error(error)
}

#[wasm_bindgen]
pub struct RenderSession {
    pub(crate) clip: ClipInfo,
    pub(crate) demuxer: Demuxer<JsRandomAccess>,
    /// The bytes of the last sample read, kept so that each read does not allocate.
    pub(crate) sample: Vec<u8>,
    pub(crate) scene: Option<Scene>,
    pub(crate) renderer: Option<Renderer>,
    /// V6.5 (P288): whether the scene has a shot shown whole or split (a
    /// key of its path that is Fit or Split): only such a scene draws the
    /// blurred fill (`needs_fill`, `ready_fill`).
    pub(crate) layered: bool,
    /// V6.6b (P302, D-680): whether the scene can draw a frost (its edit
    /// asks for glass): such a scene needs the blur's passes too, and its
    /// frosts are their plain colour until `ready_fill` has made them.
    pub(crate) frosted: bool,
    /// V6.6b (P322, D-683): whether the scene can draw a masked video (it
    /// holds a shape frame): such a scene needs the mask's pass, and the
    /// blur's for its fill; `ready_fill` makes both before its first frame.
    /// Until then, and on a device that refuses the pass, the video is drawn
    /// in its rectangle without its mask.
    pub(crate) masked: bool,
    /// V6.3 (P224, TS §44.3): what the program plays of the source; its
    /// joins are the scene's `join_points`. `Assembly::whole` for a dropped clip.
    pub(crate) assembly: Assembly,
    /// V6.3 (P229b, §12.2): the files the media is read from, set once by
    /// `use_whole` or `use_short` (`cuts_api.rs`); `None` before.
    pub(crate) media: Option<SourceMedia>,
    /// V6.3 (P233a): the decoder configuration, `avcC` or `hvcC`, read once
    /// at open (`video_decoder_config`).
    pub(crate) video_config: Option<Vec<u8>>,
    /// V6.5 (P288c): the scene was set for a short's poster (`set_scene`'s
    /// `poster`): `render_frame` draws its hook title off the face (the
    /// founder at CP 2: "Fix the poster only").
    pub(crate) poster: bool,
    /// V6.6b (D-679, P310): the renderer holds the big emoji's pictures too.
    /// They are a set apart, handed over by `render_frame` before the first
    /// frame of a scene that draws one; a session that never has such a
    /// scene decodes what it decoded before V6.6b, and nothing more.
    pub(crate) big_images: bool,
    /// V6.7 part T (P361, F3): under a look, the share of the source's
    /// height shown, above the subtitles burnt into it (`set_scene`'s
    /// `textTop`, `text_crop.rs`); `None`, and every frame is as before.
    pub(crate) text_top: Option<f32>,
    /// V6.8 (D-845, `layers_api.rs`): the B-rolls of the scene, placed;
    /// none for an edit without one and for a poster.
    pub(crate) layers: SceneLayers,
    /// V6.10 (D-1117, `brand_api.rs`): the person's logo: its file, and its places in the scene.
    pub(crate) logo: crate::brand_api::HeldLogo,
    /// V6.11 (D-1200, `behind_api.rs`): whether the opening title stands behind the person.
    pub(crate) behind: crate::behind_api::HeldBehind,
}

impl RenderSession {
    /// Opens the demuxer on the source. No GPU work yet. The clip was
    /// accepted before a session is opened, so a file that does not open is
    /// a failure, never a rejection.
    pub async fn open(clip: ClipInfo, source: JsRandomAccess) -> Result<RenderSession, JsValue> {
        let demuxer = Demuxer::open(source).map_err(|error| {
            let code = match error {
                ContainerError::Io(_) => ErrorCode::StorageIo,
                ContainerError::NotIsoBmff
                | ContainerError::Fragmented
                | ContainerError::Truncated
                | ContainerError::Malformed(_)
                | ContainerError::Unsupported(_) => ErrorCode::Internal,
            };
            failure(code, container_name(error))
        })?;
        let assembly = Assembly::whole(clip.duration);
        // V6.3 (P233a): the decoder configuration is read once, here.
        let mut demuxer = demuxer;
        let video_config = video_decoder_config(&mut demuxer);
        Ok(RenderSession {
            clip,
            demuxer,
            sample: Vec::new(),
            scene: None,
            renderer: None,
            layered: false,
            frosted: false,
            masked: false,
            assembly,
            media: None,
            video_config,
            poster: false,
            big_images: false,
            text_top: None,
            layers: SceneLayers::none(),
            logo: Default::default(),
            behind: Default::default(),
        })
    }
}

/// A session on the clip `clip` (a `ClipInfo`), whose file is open on
/// `source`. JavaScript cannot pass the two Rust types `RenderSession::open`
/// takes, so this reads them and calls it.
#[wasm_bindgen]
pub async fn open_session(
    clip: JsValue,
    source: FileSystemSyncAccessHandle,
) -> Result<RenderSession, JsValue> {
    let clip: ClipInfo = from_js(clip, "ClipInfo")?;
    let size = source
        .get_size()
        .map_err(|_| failure(ErrorCode::StorageIo, "Read"))?;
    RenderSession::open(clip, JsRandomAccess::new(source, Bytes::new(size as u64))).await
}

#[wasm_bindgen]
impl RenderSession {
    /// Draws to `canvas` from now on, at `width` by `height`. The first call
    /// makes the renderer; a later one gives it the new canvas, on the same
    /// device. JavaScript gets a promise.
    pub async fn attach_canvas(
        &mut self,
        canvas: OffscreenCanvas,
        width: u32,
        height: u32,
    ) -> Result<(), JsValue> {
        let (width, height) = (Px::new(width), Px::new(height));
        self.canvas_of(canvas, width, height).await?;
        // V6.5 (P288, TE-38): a scene with a shot shown whole or split is
        // drawn with its blurred fill from its first frame on this canvas.
        self.ready_fill().await;
        Ok(())
    }
}

impl RenderSession {
    /// `attach_canvas`' own work: the renderer made, or given the canvas.
    async fn canvas_of(
        &mut self,
        canvas: OffscreenCanvas,
        width: Px,
        height: Px,
    ) -> Result<(), JsValue> {
        match self.renderer.as_mut() {
            Some(renderer) => renderer
                .set_canvas(canvas, width, height)
                .map_err(render_error),
            None => {
                let renderer = Renderer::new(canvas, width, height)
                    .await
                    .map_err(render_error)?;
                // V6.2 (D-471, §9.2): the bundle's images, each decoded once,
                // handed over when the renderer is made; a later canvas
                // keeps them. The scene names them by key from P204.
                let mut renderer = renderer;
                renderer
                    .set_images(&ImageSet::embedded())
                    .map_err(render_error)?;
                self.renderer = Some(renderer);
                Ok(())
            }
        }
    }
}

#[wasm_bindgen]
impl RenderSession {
    /// V6.5 (P288, TE-38): whether `ready_fill` has work to do: the scene
    /// has a shot shown whole or split, a renderer is made, and the blurred
    /// fill's passes were not asked for yet. False for every clip without
    /// such a shot, which then starts as before V6.5.
    pub fn needs_fill(&self) -> bool {
        // V6.11 (P600, B-11): the pass that hides letters, before the frosted scenes' early answer.
        if self.behind.is_owed(self.renderer.as_ref()) {
            return true;
        }
        // V6.6b (P322, D-683): a scene with a masked video needs the mask's pass and the blur's.
        if self.masked
            && self
                .renderer
                .as_ref()
                .is_some_and(|renderer| renderer.mask_pending() || renderer.blur_pending())
        {
            return true;
        }
        // V6.6b (P302, D-680): a scene that can draw a frost needs the same passes.
        if self.frosted && self.renderer.as_ref().is_some_and(Renderer::blur_pending) {
            return true;
        }
        self.layered && self.renderer.as_ref().is_some_and(Renderer::blur_pending)
    }

    /// V6.5 (P288, TE-38): makes the blurred fill's passes when
    /// `needs_fill` says so, and waits for the device's answer; nothing
    /// otherwise. `attach_canvas` awaits it; JavaScript awaits it after a
    /// scene set on a canvas already attached (a path that came late),
    /// holding the session meanwhile. A frame drawn before it has the plain
    /// fill.
    pub async fn ready_fill(&mut self) {
        // V6.11 (P600, B2-3): the pass that hides letters, before the frosted scenes return.
        self.behind.ready(self.renderer.as_mut()).await;
        // V6.6b (P322, D-683): the mask's pass, and the blur's for the fill behind it.
        if self.masked
            && let Some(renderer) = self.renderer.as_mut()
        {
            renderer.ready_mask().await;
            renderer.ready_blur().await;
            // V6.6b (P323, D-684): the device refused the mask's pass: the scene's shape
            // frame is neither drawn nor counted from here on (plan section 15.5).
            if !renderer.has_mask() {
                self.scene = self.scene.take().map(Scene::without_mask);
                self.masked = false;
            }
        }
        // V6.6b (P302, D-680): the frosts' pass is made with the blur's (`ready_blur`).
        if self.frosted {
            if let Some(renderer) = self.renderer.as_mut() {
                renderer.ready_blur().await;
            }
            return;
        }
        if !self.layered {
            return;
        }
        if let Some(renderer) = self.renderer.as_mut() {
            renderer.ready_blur().await;
        }
    }

    /// Draws at `width` by `height` from now on, on the canvas it has: the
    /// preview's 360 x 640 fallback (v4implementation D-149). The scene is
    /// the caller's to set again at that size.
    pub fn resize(&mut self, width: u32, height: u32) -> Result<(), JsValue> {
        let Some(renderer) = self.renderer.as_mut() else {
            return Err(failure(ErrorCode::Internal, "NoCanvas"));
        };
        renderer
            .resize(Px::new(width), Px::new(height))
            .map_err(render_error)
    }

    /// Draws what the scene shows at the program time `t_out_ms`, with
    /// `frame` as its main video: the frame of the source time `source_at`
    /// gives. The frame stays the caller's.
    pub fn render_frame(&mut self, frame: &VideoFrame, t_out_ms: u32) -> Result<(), JsValue> {
        let Some(scene) = self.scene.as_ref() else {
            return Err(failure(ErrorCode::Internal, "NoScene"));
        };
        let Some(renderer) = self.renderer.as_mut() else {
            return Err(failure(ErrorCode::Internal, "NoCanvas"));
        };
        // V6.6b (D-679, P310): a list of this scene can name a big emoji's picture, and a key
        // the renderer does not hold fails the frame: both sets, once, before such a list.
        if !self.big_images && scene.draws_big_emoji() {
            renderer
                .set_images(&ImageSet::embedded().with(&ImageSet::embedded_big()))
                .map_err(render_error)?;
            self.big_images = true;
        }
        // V6.10 (D-1117): the person's logo, before a list that can name it.
        self.logo.hand(renderer);
        let list = scene.frame_at(OutMs::new(t_out_ms));
        // V6.5 (P288c): a poster's list, for a scene set for a poster.
        let list = if self.poster {
            scene.poster_frame(OutMs::new(t_out_ms))
        } else {
            list
        };
        // V6.7 part T (P361, F3): nothing of the source at or below its subtitles' cut.
        let list = match self.text_top {
            Some(top) => crate::text_crop::above(list, top * self.clip.display_height.get() as f32),
            None => list,
        };
        // V6.10 (D-1117): the logo, over the finished list.
        let list = self.logo.over(list, OutMs::new(t_out_ms));
        let sources = VideoSources {
            main: (frame, self.clip.rotation),
        };
        renderer
            .render(&sources, &list, scene.fonts())
            .map_err(render_error)
    }

    /// The number of output frames of the scene; 0 before a scene is set.
    pub fn frame_count(&self) -> u32 {
        self.scene.as_ref().map_or(0, Scene::frame_count)
    }

    // The four calls a video decoder is fed through (D-30).

    /// The raw `avcC` payload.
    /// V6.3 (P233a): or an HEVC track's `hvcC`, as read at open
    /// (`video_decoder_config`); the `avcC` itself is the same bytes as V5's.
    pub fn video_description(&self) -> Option<Vec<u8>> {
        if self.video_config.is_some() {
            return self.video_config.clone();
        }
        self.demuxer.video_decoder_description().map(<[u8]>::to_vec)
    }

    /// Whether the clip's video says it is full-range. A decoder that reads
    /// it as limited-range must be told so (v2implementation D-70). `false`
    /// also when the stream does not say.
    pub fn video_full_range(&self) -> bool {
        self.demuxer
            .video_decoder_description()
            .and_then(offcut_mp4::sps::full_range)
            == Some(true)
    }

    pub fn video_sample_count(&self) -> u32 {
        self.demuxer.video_sample_count()
    }

    /// `{ data: Uint8Array, ptsUs: number, durationUs: number, isKeyframe: boolean }`.
    pub fn read_video_sample(&mut self, index: u32) -> Result<JsValue, JsValue> {
        let meta = self
            .demuxer
            .read_video_sample(index, &mut self.sample)
            .map_err(|error| failure(ErrorCode::DecodeVideo, container_name(error)))?;
        let fields = [
            (
                "data",
                JsValue::from(Uint8Array::from(self.sample.as_slice())),
            ),
            ("ptsUs", JsValue::from_f64(meta.pts.get() as f64)),
            ("durationUs", JsValue::from_f64(meta.duration.get() as f64)),
            ("isKeyframe", JsValue::from_bool(meta.is_keyframe)),
        ];
        let sample = Object::new();
        for (name, value) in fields {
            Reflect::set(&sample, &JsValue::from_str(name), &value)
                .map_err(|_| failure(ErrorCode::Internal, "Serialize"))?;
        }
        Ok(sample.into())
    }

    /// The number of the last keyframe at or before `t_ms`: where decoding
    /// starts to show that time.
    pub fn keyframe_at_or_before(&self, t_ms: u32) -> u32 {
        self.demuxer.keyframe_at_or_before(TimeMs::new(t_ms))
    }
}

impl RenderSession {
    /// V6.6b (P323, D-684): `scene` as this session can draw it, and `masked`
    /// set from it: with its shape frame, whose masked video `ready_fill`
    /// then makes the passes for; without it on a device that was asked for
    /// the mask's pass and refused it (`Renderer::has_mask`), where a shape
    /// frame is neither drawn nor counted.
    pub(crate) fn maskable(&mut self, scene: Scene) -> Scene {
        let refused = self
            .renderer
            .as_ref()
            .is_some_and(|renderer| !renderer.mask_pending() && !renderer.has_mask());
        let scene = if refused { scene.without_mask() } else { scene };
        self.masked = scene.masked();
        scene
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_failure_of_the_renderer_has_the_code_of_the_plan_and_its_own_name() {
        let cases = [
            (RenderError::NoAdapter, ErrorCode::GpuInit, "NoAdapter"),
            (
                RenderError::DeviceRequest,
                ErrorCode::GpuInit,
                "DeviceRequest",
            ),
            (RenderError::Surface, ErrorCode::GpuInit, "Surface"),
            (RenderError::DeviceLost, ErrorCode::GpuLost, "DeviceLost"),
            (RenderError::FrameImport, ErrorCode::Internal, "FrameImport"),
            (RenderError::Overlay, ErrorCode::Internal, "Overlay"),
            (RenderError::Unsupported, ErrorCode::Internal, "Unsupported"),
        ];
        for (error, code, name) in cases {
            assert_eq!(render_failure(error), (code, name));
        }
        // A detail is the name of the variant and nothing of what it carries.
        assert_eq!(
            container_name(ContainerError::Malformed("stts")),
            "Malformed"
        );
        assert_eq!(container_name(ContainerError::Io(IoError::Read)), "Read");
        assert_eq!(scene_error_name(SceneError::Font), "Font");
        assert_eq!(scene_error_name(SceneError::Layout), "Layout");
        assert_eq!(scene_error_name(SceneError::TimeMap), "TimeMap");
    }
}
