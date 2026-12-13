//! V6.6b (QT28; Night 2, issue 4; the founder's decision C and Q1): a range
//! of an AV1 or VP9 source written as an H.264 part file, the twin of
//! `remux_range` (a child module of `remux`, so it reads the same helpers and
//! `remux_range` is not changed).
//!
//! The page decodes the source's samples `convert_plan` names and encodes
//! each frame to H.264 (WebCodecs); `convert_range` writes the part: the
//! video range, the covered times, the audio (copied byte for byte, its
//! `stsd` included, from `AAC_PREROLL` before the range, with its edit list)
//! and the layout (`ftyp`, `moov`, `mdat`) are those `remux_range` gives the
//! same span; the video track's `stsd` is a new `avc1` around the encoder's
//! `avcC` at the source's coded size, its samples the encoded frames, its
//! sync samples the encoder's key frames. A source whose frames are shown
//! out of decode order is not converted: AV1 and VP9 in MP4 never are, and
//! an H.264 encoder that WebCodecs drives makes no B-frames, so every
//! encoded frame keeps its source frame's times. The page converts a whole
//! clip as one span (0 to its duration, no handle) and a long source's
//! shorts span by span, as it copies them today.

use offcut_types::{Bytes, DurMs, SourceMs, SourceSpan};

use super::{
    AAC_PREROLL, ChosenVideo, Copier, IDENTITY, PartFileInfo, RemuxError, choose_audio,
    choose_video, copies_audio, covered_until, metas, video_track,
};
use crate::demux::{Demuxer, SampleMeta};
use crate::mux::MuxSink;
use crate::mux_boxes::{ftyp, mdat_header, stsd_video};
use crate::probe::probe;
use crate::reader::RandomAccess;
use crate::remux_boxes::{TrackOut, moov};

/// One source frame a conversion decodes, in decode order: its sample's
/// number in the video track, and its time on the source (µs).
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct PlannedFrame {
    pub sample: u32,
    pub pts_us: i64,
    pub duration_us: i64,
    pub key: bool,
}

/// One frame the encoder gave, in the order of the plan.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct EncodedFrame {
    pub data: Vec<u8>,
    pub key: bool,
}

/// The encoder's output for a plan: its `avcC` and a frame for each one
/// planned.
#[derive(Clone, Debug, Default, PartialEq, Eq)]
pub struct Encoded {
    pub avcc: Vec<u8>,
    pub frames: Vec<EncodedFrame>,
}

/// The video samples a span of an AV1 or VP9 source covers, and its frames'
/// times; `Codec` for any other video, or audio `remux_range` does not copy.
struct Range {
    vmeta: Vec<SampleMeta>,
    chosen: ChosenVideo,
}

fn range<R: RandomAccess>(
    demux: &Demuxer<R>,
    span: SourceSpan,
    handle: DurMs,
) -> Result<Range, RemuxError> {
    let video = demux.video().ok_or(RemuxError::Read)?;
    if !matches!(&video.entry.fourcc, b"av01" | b"vp09") {
        return Err(RemuxError::Codec);
    }
    let audio = demux.audio().ok_or(RemuxError::Codec)?;
    if !copies_audio(&audio.entry) {
        return Err(RemuxError::Codec);
    }
    // Shown in decode order, or not converted.
    if video.table.samples.iter().any(|s| s.pts != s.dts) {
        return Err(RemuxError::Codec);
    }
    let vmeta = metas(demux, video.table.samples.len(), Demuxer::video_sample_meta)?;
    let lo = i64::from(span.start.get().saturating_sub(handle.get())) * 1_000;
    let hi = i64::from(span.end.get().saturating_add(handle.get())) * 1_000;
    let chosen = choose_video(&vmeta, lo, hi)?;
    Ok(Range { vmeta, chosen })
}

/// The source frames a conversion of `span`, widened by `handle` each side,
/// decodes, in decode order: the samples `remux_range` would copy.
pub fn convert_plan(
    src: &mut dyn RandomAccess,
    span: SourceSpan,
    handle: DurMs,
) -> Result<Vec<PlannedFrame>, RemuxError> {
    let demux = Demuxer::open_source(src).map_err(|_| RemuxError::Read)?;
    let Range { vmeta, chosen } = range(&demux, span, handle)?;
    chosen
        .copied
        .iter()
        .map(|&i| {
            let m = vmeta.get(i).ok_or(RemuxError::Read)?;
            Ok(PlannedFrame {
                sample: u32::try_from(i).map_err(|_| RemuxError::Read)?,
                pts_us: m.pts.get(),
                duration_us: m.duration.get(),
                key: m.is_keyframe,
            })
        })
        .collect()
}

/// `span` of `src`, widened by `handle`, written into `out` with `encoded`
/// as its video: a part file as `remux_range` lays it out. `Read` when the
/// frames are not one for each planned frame; `NoSyncSample` when the first
/// is not a key frame.
pub fn convert_range(
    src: &mut dyn RandomAccess,
    span: SourceSpan,
    handle: DurMs,
    encoded: &Encoded,
    out: &mut dyn MuxSink,
) -> Result<PartFileInfo, RemuxError> {
    let file_len = src.len();
    let mut demux = Demuxer::open_source(src).map_err(|_| RemuxError::Read)?;
    let Range { vmeta, chosen: v } = range(&demux, span, handle)?;
    if encoded.frames.len() != v.copied.len() {
        return Err(RemuxError::Read);
    }
    if !encoded.frames.first().is_some_and(|f| f.key) {
        return Err(RemuxError::NoSyncSample);
    }
    let (video, audio) = (
        demux.video().ok_or(RemuxError::Read)?,
        demux.audio().ok_or(RemuxError::Read)?,
    );
    let (video_raw, audio_raw) = (video.table.samples.clone(), audio.table.samples.clone());
    let (video_scale, audio_scale) = (video.table.timescale, audio.table.timescale);
    let (width, height, tkhd) = (video.entry.width, video.entry.height, video.tkhd);
    let audio_stsd = audio.stsd;
    let source_ms = probe(&demux, file_len).duration.get();
    let ameta = metas(&demux, audio_raw.len(), Demuxer::audio_sample_meta)?;

    // The covered times, as `remux_range` gives them.
    let start_us = vmeta.get(v.first()).map_or(0, |m| m.pts.get());
    let reaches_end = v.last() + 1 == vmeta.len();
    let covers_start = u32::try_from(start_us.max(0) / 1_000).unwrap_or(u32::MAX);
    let covers_end = if reaches_end {
        source_ms.max(covers_start)
    } else {
        u32::try_from(covered_until(&vmeta, &v).max(0) / 1_000).unwrap_or(u32::MAX)
    };
    let shown = covers_end.saturating_sub(covers_start);
    let preroll_us = i64::from(AAC_PREROLL.get()) * 1_000;
    let a = choose_audio(&ameta, start_us - preroll_us, i64::from(covers_end) * 1_000);

    // The video: the source's times and matrix, the encoder's bytes.
    let stsd = stsd_video(width, height, &encoded.avcc);
    let mut video_out = video_track(&video_raw, &v, Ok(stsd), tkhd, video_scale, shown)?;
    video_out.sizes = encoded
        .frames
        .iter()
        .map(|f| u32::try_from(f.data.len()).map_err(|_| RemuxError::Read))
        .collect::<Result<_, _>>()?;
    let sync: Vec<u32> = (1u32..)
        .zip(&encoded.frames)
        .filter(|(_, f)| f.key)
        .map(|(n, _)| n)
        .collect();
    video_out.sync = (sync.len() != encoded.frames.len()).then_some(sync);

    let mut audio_out = TrackOut {
        handler: *b"soun",
        stsd: demux.box_bytes(&audio_stsd).map_err(|_| RemuxError::Read)?,
        matrix: IDENTITY,
        size: None,
        timescale: audio_scale,
        durations: Vec::new(),
        offsets: None,
        sync: None,
        sizes: Vec::new(),
        chunk: 0,
        media_time: 0,
        shown,
    };
    if let Some(a) = &a {
        let copied = audio_raw.get(a.first..=a.last).ok_or(RemuxError::Read)?;
        audio_out.durations = copied.iter().map(|s| s.duration).collect();
        audio_out.sizes = copied.iter().map(|s| s.size).collect();
        let first = ameta.get(a.first).map_or(0, |m| m.pts.get());
        let skip = (start_us - first).max(0);
        let ticks = i128::from(skip) * i128::from(audio_scale) / 1_000_000;
        audio_out.media_time = u32::try_from(ticks).unwrap_or(u32::MAX);
    }

    // The layout: ftyp, moov, mdat (video samples, then audio samples).
    let head = ftyp();
    let video_bytes: u64 = video_out.sizes.iter().map(|s| u64::from(*s)).sum();
    let audio_bytes: u64 = audio_out.sizes.iter().map(|s| u64::from(*s)).sum();
    let moov_len = moov(&[&video_out, &audio_out], shown).len() as u64;
    let data = head.len() as u64 + moov_len + 16;
    video_out.chunk = data;
    audio_out.chunk = data + video_bytes;
    let moov_box = moov(&[&video_out, &audio_out], shown);
    let total = data + video_bytes + audio_bytes;

    let mut at = 0u64;
    for piece in [
        &head[..],
        &moov_box[..],
        &mdat_header(16 + video_bytes + audio_bytes)[..],
    ] {
        out.write_at(Bytes::new(at), piece)
            .map_err(|_| RemuxError::Write)?;
        at += piece.len() as u64;
    }
    let mut copier = Copier {
        out,
        at,
        batch: Vec::new(),
        sample: Vec::new(),
    };
    for frame in &encoded.frames {
        copier.sample.clear();
        copier.sample.extend_from_slice(&frame.data);
        copier.push()?;
    }
    if let Some(a) = &a {
        for i in a.first..=a.last {
            let index = u32::try_from(i).map_err(|_| RemuxError::Read)?;
            demux
                .read_audio_sample(index, &mut copier.sample)
                .map_err(|_| RemuxError::Read)?;
            copier.push()?;
        }
    }
    copier.flush()?;

    Ok(PartFileInfo {
        covers: SourceSpan {
            start: SourceMs::new(covers_start),
            end: SourceMs::new(covers_end),
        },
        starts_at: SourceMs::new(covers_start),
        bytes: Bytes::new(total),
    })
}
