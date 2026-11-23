//! V6.3 (§12.3, D-514, P230): a short's part file, demuxed for the video
//! decoder. The session demuxes the file of the short's first part; every
//! other part file gets one of these, opened once when the session opens,
//! and `video-source.ts` feeds a decoder from whichever file
//! `source-position.ts` names. The calls are the session's four (D-30), so
//! one `DemuxerHandle` type serves both. A part file is a copy made by
//! `remux_range`, which the demuxer reads as it reads a clip (TS §44.8).

use js_sys::{Object, Reflect, Uint8Array};
use offcut_mp4::decoder_config::video_decoder_config;
use offcut_mp4::demux::Demuxer;
use offcut_types::{Bytes, ErrorCode, TimeMs};
use wasm_bindgen::JsValue;
use wasm_bindgen::prelude::wasm_bindgen;
use web_sys::FileSystemSyncAccessHandle;

use crate::failure;
use crate::session::{JsRandomAccess, container_error_name};

/// One part file, open for its video samples. `free()` gives its memory
/// back; the file's handle is the caller's to close.
#[wasm_bindgen]
pub struct PartDemuxer {
    demuxer: Demuxer<JsRandomAccess>,
    /// The bytes of the last sample read, kept so that each read does not allocate.
    sample: Vec<u8>,
    /// V6.3 (P233a): the decoder configuration, `avcC` or `hvcC`, read once.
    video_config: Option<Vec<u8>>,
}

/// Opens the part file behind `source`. A part file that does not open is a
/// failure (`E_DECODE_VIDEO`, or `E_STORAGE_IO` when it cannot be read): it
/// was written by the app, and a short whose file is broken cannot play.
#[wasm_bindgen]
pub fn open_part_demuxer(source: FileSystemSyncAccessHandle) -> Result<PartDemuxer, JsValue> {
    let size = source
        .get_size()
        .map_err(|_| failure(ErrorCode::StorageIo, "Read"))?;
    let reader = JsRandomAccess::of(source, Bytes::new(size as u64));
    let mut demuxer = Demuxer::open(reader).map_err(|error| {
        let code = if matches!(error, offcut_mp4::ContainerError::Io(_)) {
            ErrorCode::StorageIo
        } else {
            ErrorCode::DecodeVideo
        };
        failure(code, container_error_name(error))
    })?;
    let video_config = video_decoder_config(&mut demuxer);
    Ok(PartDemuxer {
        demuxer,
        sample: Vec::new(),
        video_config,
    })
}

#[wasm_bindgen]
impl PartDemuxer {
    /// The decoder configuration: the raw `avcC`, or an HEVC part's `hvcC`
    /// (V6.3, P233a).
    pub fn video_description(&self) -> Option<Vec<u8>> {
        self.video_config.clone()
    }

    /// Whether the part's video says it is full-range (v2implementation D-70).
    pub fn video_full_range(&self) -> bool {
        self.demuxer
            .video_decoder_description()
            .and_then(offcut_mp4::sps::full_range)
            == Some(true)
    }

    pub fn video_sample_count(&self) -> u32 {
        self.demuxer.video_sample_count()
    }

    /// `{ data: Uint8Array, ptsUs: number, durationUs: number, isKeyframe: boolean }`,
    /// on the part file's own timeline.
    pub fn read_video_sample(&mut self, index: u32) -> Result<JsValue, JsValue> {
        let meta = self
            .demuxer
            .read_video_sample(index, &mut self.sample)
            .map_err(|error| failure(ErrorCode::DecodeVideo, container_error_name(error)))?;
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

    /// The number of the last keyframe at or before `t_ms` of the part file's time.
    pub fn keyframe_at_or_before(&self, t_ms: u32) -> u32 {
        self.demuxer.keyframe_at_or_before(TimeMs::new(t_ms))
    }
}
