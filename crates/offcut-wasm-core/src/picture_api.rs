//! V6.11 (P570, D-1172): the bake worker's way to `picture_part`: a file of
//! pictures only, written through an object with `writeAt(offset, data)`
//! while it is encoded, and whether a recording says it is full range. Bytes
//! in, bytes out: no file is opened here. The sink is this file's own; the
//! one in `source_api.rs` is private to it and stays as it is.

use js_sys::{Function, Reflect, Uint8Array};
use offcut_mp4::mux::MuxSink;
use offcut_mp4::picture_part::{PictureMatrix, PicturePart, PictureSpec, PictureTime};
use offcut_mp4::{IoError, MuxError};
use offcut_types::{Bytes, ErrorCode, Micros, Px};
use serde::Serialize;
use wasm_bindgen::prelude::wasm_bindgen;
use wasm_bindgen::{JsCast, JsValue};

use crate::{failure, to_js};

/// The object a file is written through.
struct PictureSink {
    sink: JsValue,
    write_at: Function,
}

impl MuxSink for PictureSink {
    /// A throw of `writeAt` is a write that failed; the caller keeps what it threw.
    fn write_at(&mut self, offset: Bytes, data: &[u8]) -> Result<(), IoError> {
        let offset = JsValue::from_f64(offset.get() as f64);
        let data = Uint8Array::from(data);
        self.write_at
            .call2(&self.sink, &offset, &data)
            .map(|_| ())
            .map_err(|_| IoError::Write)
    }
}

/// What `finish` answers.
#[derive(Serialize)]
struct FinishedValue {
    frames: u32,
    duration_us: f64,
    bytes: Bytes,
}

fn refused(error: MuxError) -> JsValue {
    let detail = match error {
        MuxError::Io(_) => "Write",
        MuxError::BadConfig(_) => "BadConfig",
        MuxError::OutOfOrder => "OutOfOrder",
        MuxError::MoovOverflow => "MoovOverflow",
    };
    failure(ErrorCode::Mux, detail)
}

/// A file of pictures being written. After `finish` it is spent; `free` may
/// be called at any time, and leaves a file no reader opens.
#[wasm_bindgen]
pub struct PictureWriter {
    part: Option<PicturePart<PictureSink>>,
}

#[wasm_bindgen]
impl PictureWriter {
    /// `avcc`: the encoder's `decoderConfig.description`. `bt601`: the
    /// pictures were turned into YUV by BT.601, not BT.709.
    #[wasm_bindgen(constructor)]
    pub fn new(
        sink: JsValue,
        width: u32,
        height: u32,
        avcc: Vec<u8>,
        bt601: bool,
        full_range: bool,
    ) -> Result<PictureWriter, JsValue> {
        let write_at = Reflect::get(&sink, &JsValue::from_str("writeAt"))
            .ok()
            .and_then(|value| value.dyn_into::<Function>().ok())
            .ok_or_else(|| failure(ErrorCode::Internal, "Sink"))?;
        let spec = PictureSpec {
            width: Px::new(width),
            height: Px::new(height),
            avcc,
            matrix: if bt601 {
                PictureMatrix::Bt601
            } else {
                PictureMatrix::Bt709
            },
            full_range,
        };
        let part = PicturePart::new(PictureSink { sink, write_at }, &spec).map_err(refused)?;
        Ok(PictureWriter { part: Some(part) })
    }

    /// The next sample, in the order they are decoded; the times are whole
    /// microseconds.
    pub fn add(
        &mut self,
        data: &[u8],
        pts_us: f64,
        dts_us: f64,
        duration_us: f64,
        key: bool,
    ) -> Result<(), JsValue> {
        let time = PictureTime {
            pts: Micros::new(pts_us as i64),
            dts: Micros::new(dts_us as i64),
            duration: Micros::new(duration_us as i64),
            key,
        };
        self.part
            .as_mut()
            .ok_or_else(|| failure(ErrorCode::Internal, "Spent"))?
            .add(data, time)
            .map_err(refused)
    }

    /// Writes the head: from here on the file can be read. Answers
    /// `{ frames, duration_us, bytes }`.
    pub fn finish(&mut self) -> Result<JsValue, JsValue> {
        let part = self
            .part
            .take()
            .ok_or_else(|| failure(ErrorCode::Internal, "Spent"))?;
        let file = part.finish().map_err(refused)?;
        to_js(&FinishedValue {
            frames: file.frames,
            duration_us: file.duration.get() as f64,
            bytes: file.bytes,
        })
    }
}

/// Whether an H.264 recording says it is full range, from its `avcC`;
/// `undefined` when it does not say.
#[wasm_bindgen]
pub fn avcc_full_range(avcc: &[u8]) -> Option<bool> {
    offcut_mp4::sps::full_range(avcc)
}
