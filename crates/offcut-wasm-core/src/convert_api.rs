//! V6.6b (QT29; Night 2, issue 4): the exports a page with `finished_look`
//! converts an AV1 or VP9 file with (`offcut_mp4::convert_codec`,
//! `offcut_mp4::remux::convert_part`). A child of `source_api`, so the file
//! is read through the same `JsByteReader` and a part is written through the
//! same sink, and every export of before is unchanged:
//!
//! - `convertible_video(reader)`: `{ kind, codec, description, width,
//!   height }` (the coded size) for an AV1 or VP9 track the browser can be
//!   asked to decode; `null` otherwise.
//! - `convert_plan(reader, span, handle_ms)`: the source frames to decode,
//!   in decode order, `[{ sample, pts_us, duration_us, key }]`.
//! - `ConvertedVideo`: the encoder's output, a frame at a time, kept in the
//!   module's memory (a clip is at most 90 s, a part a short's span).
//! - `convert_range(reader, span, handle_ms, video, sink)`: the part, as
//!   `remux_range` answers it.

use offcut_mp4::convert_codec::convertible;
use offcut_mp4::remux::convert_part::{self, Encoded, EncodedFrame};
use offcut_types::VideoCodec;

use super::{
    Demuxer, DurMs, ErrorCode, Function, JsByteReader, JsCast, JsMuxSink, JsValue, PartFileValue,
    Reflect, Serialize, SourceSpan, access, open_failure, probe, remux_failure, to_js,
    wasm_bindgen,
};

/// What `convertible_video` answers.
#[derive(Serialize)]
struct ConvertibleValue {
    kind: VideoCodec,
    codec: String,
    description: Option<Vec<u8>>,
    width: u32,
    height: u32,
}

/// The AV1 or VP9 track of the file behind `reader` as a decoder is asked
/// about it; `null` for any other track. Throws as `source_info` does for a
/// file that does not open.
#[wasm_bindgen]
pub fn convertible_video(reader: JsByteReader) -> Result<JsValue, JsValue> {
    let source = access(reader)?;
    let size = source.len;
    let mut demuxer = Demuxer::open_source(source).map_err(open_failure)?;
    let coded = probe(&demuxer, size)
        .video
        .map_or((0, 0), |v| (v.coded_width.get(), v.coded_height.get()));
    match convertible(&mut demuxer) {
        Some(found) => to_js(&ConvertibleValue {
            kind: found.kind,
            codec: found.codec,
            description: found.description,
            width: coded.0,
            height: coded.1,
        }),
        None => Ok(JsValue::NULL),
    }
}

#[derive(Serialize)]
struct PlannedValue {
    sample: u32,
    pts_us: f64,
    duration_us: f64,
    key: bool,
}

fn span_of(span: JsValue) -> Result<SourceSpan, JsValue> {
    serde_wasm_bindgen::from_value(span).map_err(|_| crate::failure(ErrorCode::Internal, "Span"))
}

/// The source frames a conversion of `span`, widened by `handle_ms`, decodes.
#[wasm_bindgen]
pub fn convert_plan(
    reader: JsByteReader,
    span: JsValue,
    handle_ms: u32,
) -> Result<JsValue, JsValue> {
    let span = span_of(span)?;
    let mut source = access(reader)?;
    let plan = convert_part::convert_plan(&mut source, span, DurMs::new(handle_ms))
        .map_err(remux_failure)?;
    let values: Vec<PlannedValue> = plan
        .into_iter()
        .map(|f| PlannedValue {
            sample: f.sample,
            pts_us: f.pts_us as f64,
            duration_us: f.duration_us as f64,
            key: f.key,
        })
        .collect();
    to_js(&values)
}

/// The encoder's output for a plan, a frame at a time.
#[wasm_bindgen]
pub struct ConvertedVideo {
    encoded: Encoded,
}

#[wasm_bindgen]
impl ConvertedVideo {
    /// `avcc`: the encoder's `decoderConfig.description`.
    #[wasm_bindgen(constructor)]
    pub fn new(avcc: Vec<u8>) -> ConvertedVideo {
        ConvertedVideo {
            encoded: Encoded {
                avcc,
                frames: Vec::new(),
            },
        }
    }

    /// The next frame, in the plan's order.
    pub fn push(&mut self, data: Vec<u8>, key: bool) {
        self.encoded.frames.push(EncodedFrame { data, key });
    }

    pub fn frames(&self) -> u32 {
        u32::try_from(self.encoded.frames.len()).unwrap_or(u32::MAX)
    }
}

/// `span` of the source behind `reader`, widened by `handle_ms`, written into
/// `sink` (an object with `writeAt(offset, data)`) with `video` as its video.
/// Answers `{ covers, starts_at, bytes }`, as `remux_range` does.
#[wasm_bindgen]
pub fn convert_range(
    reader: JsByteReader,
    span: JsValue,
    handle_ms: u32,
    video: &ConvertedVideo,
    sink: JsValue,
) -> Result<JsValue, JsValue> {
    let span = span_of(span)?;
    let write_at = Reflect::get(&sink, &JsValue::from_str("writeAt"))
        .ok()
        .and_then(|value| value.dyn_into::<Function>().ok())
        .ok_or_else(|| crate::failure(ErrorCode::Internal, "Sink"))?;
    let mut source = access(reader)?;
    let mut out = JsMuxSink { sink, write_at };
    let info = convert_part::convert_range(
        &mut source,
        span,
        DurMs::new(handle_ms),
        &video.encoded,
        &mut out,
    )
    .map_err(remux_failure)?;
    to_js(&PartFileValue::from(info))
}
