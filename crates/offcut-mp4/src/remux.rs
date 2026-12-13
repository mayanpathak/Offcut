//! [ONLY] V6.3 (TS §44.8, v6.3implementation §11.3, D-512, D-549): a range
//! of a source copied into a small MP4 without re-encoding, `moov` first,
//! which this crate's demuxer and probe read as a clip.
//!
//! Video: from the sync sample at or before `span.start − handle`, in decode
//! order, to the last sample shown at or before `span.end + handle`; every
//! sample a B-frame of the range depends on lies between, so the copy
//! decodes. A frame decoded after the first sync sample but shown before it
//! (an open GOP's leading picture, as HEVC's RASL after a CRA) is left out:
//! it needs the GOP before, and no later frame depends on it (P228). Its tables are rebuilt in the source's timescale (`ctts` when
//! samples are shown out of decode order), and its edit list starts it at
//! the first sync sample's composition time. Audio: the AAC samples over the
//! copied range plus `AAC_PREROLL` before it (P228), with an edit list that
//! lines it up with the video, so the pre-roll samples sit before the part's
//! time 0 and a decoder primes on them. Each track's `stsd` is the source's,
//! byte for byte, and the video `tkhd` keeps the source's matrix, so codec
//! configuration (`avcC` or `hvcC`), rotation and colour carry over (D-512).
//! Samples are copied in batches of at most `COPY_BATCH` bytes through the
//! source's reader, never the whole part in memory (D-549).
//!
//! V6.4 (v6.4implementation D-566, P245): Opus audio is copied the same way
//! (`copies_audio`); every other codec is still `RemuxError::Codec`.

use offcut_types::{Bytes, DurMs, SourceMs, SourceSpan};

use crate::demux::{Demuxer, SampleMeta};
use crate::mux::MuxSink;
use crate::mux_boxes::{ftyp, mdat_header};
use crate::probe::probe;
use crate::reader::RandomAccess;
use crate::remux_boxes::{TrackOut, moov};
use crate::sample_table::Sample;

/// The most bytes held in memory while samples are copied (§11.3).
pub const COPY_BATCH: usize = 8 * 1024 * 1024;

/// The audio copied before a part's first frame, so the first AAC frame that
/// sounds at the part's time 0 decodes in full (TS §44.8). The same value as
/// the client's `AAC_PREROLL_MS` (`audio-region.ts`), which starts a decode
/// that far before a region; a test holds the two equal.
pub const AAC_PREROLL: DurMs = DurMs::new(100);

/// What a part file holds: the source range every frame of it covers, the
/// source time of its first presented frame (its time 0), and its size.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct PartFileInfo {
    pub covers: SourceSpan,
    pub starts_at: SourceMs,
    pub bytes: Bytes,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum RemuxError {
    /// The source could not be read or parsed, or its tables are too long.
    Read,
    /// A codec this version does not copy (H.264 or HEVC video, AAC audio).
    Codec,
    /// The video track has no sync sample.
    NoSyncSample,
    /// The sink refused a write.
    Write,
}

/// The audio samples copied, `first..=last` in decode order.
struct Chosen {
    first: usize,
    last: usize,
}

/// The video samples copied, in decode order: from the sync sample `first`
/// to `last`, less `first`'s leading pictures (P228).
struct ChosenVideo {
    copied: Vec<usize>,
}

impl ChosenVideo {
    fn first(&self) -> usize {
        self.copied.first().copied().unwrap_or(0)
    }

    fn last(&self) -> usize {
        self.copied.last().copied().unwrap_or(0)
    }
}

/// `span` of `src`, widened by `handle` each side, copied into `out` (§11.3).
pub fn remux_range(
    src: &mut dyn RandomAccess,
    span: SourceSpan,
    handle: DurMs,
    out: &mut dyn MuxSink,
) -> Result<PartFileInfo, RemuxError> {
    let file_len = src.len();
    let mut demux = Demuxer::open_source(src).map_err(|_| RemuxError::Read)?;
    let video = demux.video().ok_or(RemuxError::Read)?;
    if !matches!(&video.entry.fourcc, b"avc1" | b"avc3" | b"hvc1" | b"hev1") {
        return Err(RemuxError::Codec);
    }
    let audio = demux.audio().ok_or(RemuxError::Codec)?;
    if !copies_audio(&audio.entry) {
        return Err(RemuxError::Codec);
    }
    let (video_raw, audio_raw) = (video.table.samples.clone(), audio.table.samples.clone());
    let (video_stsd, audio_stsd) = (video.stsd, audio.stsd);
    let (video_scale, audio_scale) = (video.table.timescale, audio.table.timescale);
    let tkhd = video.tkhd;
    let source_ms = probe(&demux, file_len).duration.get();

    let vmeta = metas(&demux, video_raw.len(), Demuxer::video_sample_meta)?;
    let ameta = metas(&demux, audio_raw.len(), Demuxer::audio_sample_meta)?;

    // The video range (§11.3), and the source time every frame of it covers.
    let lo = i64::from(span.start.get().saturating_sub(handle.get())) * 1_000;
    let hi = i64::from(span.end.get().saturating_add(handle.get())) * 1_000;
    let v = choose_video(&vmeta, lo, hi)?;
    let start_us = vmeta.get(v.first()).map_or(0, |m| m.pts.get());
    let reaches_end = v.last() + 1 == vmeta.len();
    let end_us = covered_until(&vmeta, &v);
    let covers_start = u32::try_from(start_us.max(0) / 1_000).unwrap_or(u32::MAX);
    // As read (P227, founder B4-Q10): a copy that reaches the source's last
    // frame covers it to the source's own duration, as `probe` gives it, so
    // `SourceMedia::from_files` finds the end of every part covered.
    let covers_end = if reaches_end {
        source_ms.max(covers_start)
    } else {
        u32::try_from(end_us.max(0) / 1_000).unwrap_or(u32::MAX)
    };
    let shown = covers_end.saturating_sub(covers_start);

    // The audio over the same range, from `AAC_PREROLL` before it (P228).
    let preroll_us = i64::from(AAC_PREROLL.get()) * 1_000;
    let a = choose_audio(&ameta, start_us - preroll_us, i64::from(covers_end) * 1_000);

    let video_out = video_track(
        &video_raw,
        &v,
        demux.box_bytes(&video_stsd),
        tkhd,
        video_scale,
        shown,
    )?;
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
    let mut video_out = video_out;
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
    for &i in &v.copied {
        let index = u32::try_from(i).map_err(|_| RemuxError::Read)?;
        demux
            .read_video_sample(index, &mut copier.sample)
            .map_err(|_| RemuxError::Read)?;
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

// V6.6b (QT28): an AV1 or VP9 range written as H.264, from these helpers.
#[path = "convert_part.rs"]
pub mod convert_part;

const IDENTITY: [i32; 9] = [0x1_0000, 0, 0, 0, 0x1_0000, 0, 0, 0, 0x4000_0000];

/// The audio a part copies: AAC (`mp4a`, object type 0x40) and, from V6.4,
/// Opus with a `dOps` V6.4 decodes (D-561, D-566). Opus is copied as AAC
/// is: the `stsd` verbatim (with `dOps`, no byte rewritten), the samples
/// from `AAC_PREROLL` before the part (at least Opus's 80 ms, D-565), and
/// an edit list that places them; TE-33 (P243) found no pre-skip change
/// needed, since the decoder is given no description and trims nothing.
fn copies_audio(entry: &crate::boxes::SampleEntry) -> bool {
    let aac = &entry.fourcc == b"mp4a" && entry.object_type == Some(0x40);
    let opus = &entry.fourcc == b"Opus" && entry.opus.is_some_and(|c| c.is_supported());
    aac || opus
}

/// Every sample's times on the source's clip timeline, as the demuxer gives
/// them; `Read` when a track was left unresolved.
fn metas<R: RandomAccess>(
    demux: &Demuxer<R>,
    count: usize,
    meta: fn(&Demuxer<R>, u32) -> Option<SampleMeta>,
) -> Result<Vec<SampleMeta>, RemuxError> {
    (0..count)
        .map(|i| u32::try_from(i).ok().and_then(|i| meta(demux, i)))
        .collect::<Option<Vec<_>>>()
        .ok_or(RemuxError::Read)
}

/// The video samples to copy: from the last sync sample shown at or before
/// `lo` (the first sync sample when none is), in decode order, to the last
/// sample shown at or before `hi`, less the frames shown before that sync
/// sample (its leading pictures; they are outside the copy's range).
fn choose_video(meta: &[SampleMeta], lo: i64, hi: i64) -> Result<ChosenVideo, RemuxError> {
    let first = meta
        .iter()
        .rposition(|m| m.is_keyframe && m.pts.get() <= lo)
        .or_else(|| meta.iter().position(|m| m.is_keyframe))
        .ok_or(RemuxError::NoSyncSample)?;
    let sync_pts = meta.get(first).map_or(0, |m| m.pts.get());
    let last = meta
        .get(first..)
        .unwrap_or_default()
        .iter()
        .rposition(|m| m.pts.get() <= hi)
        .map_or(first, |i| first + i);
    let copied = (first..=last)
        .filter(|&i| i == first || meta.get(i).is_some_and(|m| m.pts.get() >= sync_pts))
        .collect();
    Ok(ChosenVideo { copied })
}

/// Until when every frame shown from the first copied one is in the copy:
/// the earliest frame decoded after the copy, which is the first the source
/// shows that the copy lacks; with none (the copy reaches the source's last
/// frame), the end of the latest one copied. As read (P239, Entry 120): on a
/// variable-rate source with B-frames a copied frame's own duration can end
/// before the next frame is shown (the reference recording: 16,992 ms where
/// the next frame shows at 17,000.3), while the source still shows that frame
/// until then; P227's "whichever is sooner" left the copy short of the range
/// asked for, and `SourceMedia::from_files` refused the short.
fn covered_until(meta: &[SampleMeta], v: &ChosenVideo) -> i64 {
    let copied_end = v
        .copied
        .iter()
        .filter_map(|&i| meta.get(i))
        .map(|m| m.pts.get() + m.duration.get())
        .max()
        .unwrap_or(0);
    let next_shown = meta
        .get(v.last() + 1..)
        .unwrap_or_default()
        .iter()
        .map(|m| m.pts.get())
        .min();
    next_shown.unwrap_or(copied_end)
}

/// The audio samples that sound between `from` and `until` (µs).
fn choose_audio(meta: &[SampleMeta], from: i64, until: i64) -> Option<Chosen> {
    let sounds = |m: &SampleMeta| m.pts.get() + m.duration.get() > from && m.pts.get() < until;
    let first = meta.iter().position(sounds)?;
    let last = meta.iter().rposition(sounds)?;
    Some(Chosen { first, last })
}

/// The video track of the copy: decode times from 0, composition offsets
/// never negative, and an edit that starts at the first sync sample.
fn video_track(
    raw: &[Sample],
    v: &ChosenVideo,
    stsd: Result<Vec<u8>, crate::ContainerError>,
    tkhd: crate::boxes::Tkhd,
    timescale: u32,
    shown: u32,
) -> Result<TrackOut, RemuxError> {
    let copied: Vec<Sample> = v
        .copied
        .iter()
        .map(|&i| raw.get(i).copied())
        .collect::<Option<_>>()
        .ok_or(RemuxError::Read)?;
    let offset = |s: &Sample| s.pts - s.dts;
    let least = copied.iter().map(offset).min().unwrap_or(0).min(0);
    let offsets: Vec<u32> = copied
        .iter()
        .map(|s| u32::try_from(offset(s) - least).unwrap_or(u32::MAX))
        .collect();
    let in_order = offsets.iter().all(|o| *o == 0);
    let sync: Vec<u32> = (1u32..)
        .zip(&copied)
        .filter(|(_, s)| s.keyframe)
        .map(|(n, _)| n)
        .collect();
    let all_sync = sync.len() == copied.len();
    let media_time = copied.first().map_or(0, |s| offset(s) - least);
    // Each sample lasts until the next copied one is decoded (the last as in
    // the source), so a left-out leading picture moves no presentation time.
    let durations = copied
        .iter()
        .zip(copied.iter().skip(1).map(Some).chain([None]))
        .map(|(s, next)| match next {
            Some(n) => u32::try_from(n.dts - s.dts).unwrap_or(u32::MAX),
            None => s.duration,
        })
        .collect();
    let size = |fixed: u32| u16::try_from(fixed >> 16).unwrap_or(u16::MAX);
    Ok(TrackOut {
        handler: *b"vide",
        stsd: stsd.map_err(|_| RemuxError::Read)?,
        matrix: tkhd.matrix,
        size: Some((size(tkhd.width), size(tkhd.height))),
        timescale,
        durations,
        offsets: (!in_order).then_some(offsets),
        sync: (!all_sync).then_some(sync),
        sizes: copied.iter().map(|s| s.size).collect(),
        chunk: 0,
        media_time: u32::try_from(media_time).unwrap_or(u32::MAX),
        shown,
    })
}

/// Samples gathered into batches of at most `COPY_BATCH` bytes, each written
/// at the next offset of the sink.
struct Copier<'a> {
    out: &'a mut dyn MuxSink,
    at: u64,
    batch: Vec<u8>,
    /// The sample just read; the demuxer clears it before each read.
    sample: Vec<u8>,
}

impl Copier<'_> {
    fn push(&mut self) -> Result<(), RemuxError> {
        if !self.batch.is_empty() && self.batch.len() + self.sample.len() > COPY_BATCH {
            self.flush()?;
        }
        self.batch.extend_from_slice(&self.sample);
        Ok(())
    }

    fn flush(&mut self) -> Result<(), RemuxError> {
        if self.batch.is_empty() {
            return Ok(());
        }
        self.out
            .write_at(Bytes::new(self.at), &self.batch)
            .map_err(|_| RemuxError::Write)?;
        self.at += self.batch.len() as u64;
        self.batch.clear();
        Ok(())
    }
}

#[cfg(test)]
mod tests {
    use offcut_types::Micros;

    use super::*;

    fn frame(pts: i64, duration: i64, is_keyframe: bool) -> SampleMeta {
        SampleMeta {
            pts: Micros::new(pts),
            dts: Micros::new(pts),
            duration: Micros::new(duration),
            is_keyframe,
        }
    }

    /// P239: the reference recording's case. In decode order a keyframe, a
    /// P-frame, a B-frame shown before it whose own duration ends 8 ms short
    /// of the next frame, then the next P-frame. A copy of the first three
    /// covers until that next frame is shown, not until the B-frame's end.
    #[test]
    fn a_copy_covers_until_the_next_frame_shown_not_its_last_duration() {
        let meta = [
            frame(16_303_800, 32_133, true),
            frame(16_975_000, 17_000, false),
            frame(16_959_800, 32_100, false),
            frame(17_000_300, 32_000, false),
        ];
        let v = choose_video(&meta, 16_303_800, 17_000_000).unwrap();
        assert_eq!(v.copied, vec![0, 1, 2]);
        assert_eq!(covered_until(&meta, &v), 17_000_300);
    }

    /// A copy that reaches the last frame covers to its end, as before.
    #[test]
    fn a_copy_to_the_last_frame_covers_its_end() {
        let meta = [frame(0, 33_333, true), frame(33_333, 33_333, false)];
        let v = choose_video(&meta, 0, 100_000).unwrap();
        assert_eq!(covered_until(&meta, &v), 66_666);
    }
}
