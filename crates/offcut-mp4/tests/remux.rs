#![allow(
    clippy::unwrap_used,
    clippy::expect_used,
    clippy::panic,
    clippy::indexing_slicing
)]
//! `remux_range` for H.264 (v6.3implementation §11.3, D-512, D-549, P227).
//! Each part file opens with `Demuxer::open`, probes, and passes
//! `validate_probe` as the source's clip with the part's duration; its first
//! video sample is a sync sample; every frame the source shows inside
//! `covers` is in the part once, in order, byte for byte, at its source time
//! less `starts_at`, and the part shows nothing else there. Cases:
//! `ok_bframes.mp4` (`-bf 2`, `ctts`, an edit list), `ok_rotated_90.mov`
//! (rotation and display size kept), `speech_60s_markers.mp4` (F-9: a part
//! starting between keyframes starts on the sync sample before it, so each
//! marker frame is the source's at its time), the source's start and end,
//! the `stsd` byte for byte (with any `colr` in it), no `udta`, the audio
//! over the range, batches of at most `COPY_BATCH`, and a reader that serves
//! one read at a time as `source_api.rs`' does.

use std::path::PathBuf;

use offcut_mp4::IoError;
use offcut_mp4::boxes::{self, BoxHeader};
use offcut_mp4::demux::Demuxer;
use offcut_mp4::mux::{MemSink, MuxSink};
use offcut_mp4::probe::probe;
use offcut_mp4::reader::{MemReader, RandomAccess};
use offcut_mp4::remux::{COPY_BATCH, PartFileInfo, RemuxError, remux_range};
use offcut_mp4::validate::validate_probe;
use offcut_types::{Bytes, DurMs, SourceMs, SourceSpan};

const STALE: &str = "the generated fixtures are missing: run `pnpm fixtures`";

fn fixture(name: &str) -> Vec<u8> {
    let dir = std::env::var_os("OFFCUT_FIXTURES_DIR")
        .map(PathBuf::from)
        .unwrap_or_else(|| PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("../../fixtures/.gen"));
    std::fs::read(dir.join(name)).expect(STALE)
}

fn span(start: u32, end: u32) -> SourceSpan {
    SourceSpan {
        start: SourceMs::new(start),
        end: SourceMs::new(end),
    }
}

/// A reader that serves one read at a time, as `source_api.rs`' `ReaderAccess`
/// does, and remembers the largest it was asked for.
struct OneAtATime {
    file: MemReader,
    largest: usize,
    reads: u32,
}

impl RandomAccess for OneAtATime {
    fn len(&self) -> Bytes {
        self.file.len()
    }

    fn read_at(&mut self, offset: Bytes, buf: &mut [u8]) -> Result<(), IoError> {
        self.reads += 1;
        self.largest = self.largest.max(buf.len());
        self.file.read_at(offset, buf)
    }
}

/// A sink that remembers its largest write.
struct Watched {
    sink: MemSink,
    largest: usize,
}

impl MuxSink for Watched {
    fn write_at(&mut self, offset: Bytes, data: &[u8]) -> Result<(), IoError> {
        self.largest = self.largest.max(data.len());
        self.sink.write_at(offset, data)
    }
}

/// The part file of `span` widened by `handle`, through a one-read reader.
fn remux(source: &[u8], s: SourceSpan, handle: u32) -> (PartFileInfo, Vec<u8>) {
    let mut reader = OneAtATime {
        file: MemReader(source.to_vec()),
        largest: 0,
        reads: 0,
    };
    let mut out = Watched {
        sink: MemSink(Vec::new()),
        largest: 0,
    };
    let info = remux_range(&mut reader, s, DurMs::new(handle), &mut out).unwrap();
    assert!(reader.reads > 0);
    assert!(
        out.largest <= COPY_BATCH,
        "a write of {} bytes",
        out.largest
    );
    assert_eq!(out.sink.0.len() as u64, info.bytes.get());
    (info, out.sink.0)
}

/// Every video frame of `file`: (pts µs, the sample's bytes, sync), in decode order.
fn frames(file: &[u8], source: bool) -> Vec<(i64, Vec<u8>, bool)> {
    let reader = MemReader(file.to_vec());
    let mut d = if source {
        Demuxer::open_source(reader).unwrap()
    } else {
        Demuxer::open(reader).unwrap()
    };
    let mut out = Vec::new();
    for i in 0..d.video_sample_count() {
        let mut bytes = Vec::new();
        let meta = d.read_video_sample(i, &mut bytes).unwrap();
        out.push((meta.pts.get(), bytes, meta.is_keyframe));
    }
    out
}

/// The checks every part file passes (see the module's doc).
fn check(source: &[u8], s: SourceSpan, handle: u32, info: &PartFileInfo, part: &[u8]) {
    // It opens, probes and passes the clip probe, as the source does, with
    // the part's duration; rotation, size and codecs are the source's.
    let src_clip = {
        let d = Demuxer::open_source(MemReader(source.to_vec())).unwrap();
        validate_probe(&probe(&d, Bytes::new(source.len() as u64)), true).unwrap()
    };
    let d = Demuxer::open(MemReader(part.to_vec())).unwrap();
    let p = probe(&d, Bytes::new(part.len() as u64));
    let clip = validate_probe(&p, true).unwrap();
    let length = info.covers.end.get() - info.covers.start.get();
    assert!(
        clip.duration.get().abs_diff(length) <= 1,
        "{} vs {length}",
        clip.duration.get()
    );
    assert_eq!(
        (
            clip.display_width,
            clip.display_height,
            clip.rotation,
            clip.orientation
        ),
        (
            src_clip.display_width,
            src_clip.display_height,
            src_clip.rotation,
            src_clip.orientation
        )
    );
    assert_eq!(
        (
            &clip.video_codec_string,
            &clip.audio_codec_string,
            clip.audio_sample_rate
        ),
        (
            &src_clip.video_codec_string,
            &src_clip.audio_codec_string,
            src_clip.audio_sample_rate
        )
    );
    assert_eq!(info.starts_at, info.covers.start);
    // It covers the range asked for, clamped to the source.
    let lo = s.start.get().saturating_sub(handle);
    let hi = (s.end.get() + handle).min(src_clip.duration.get());
    assert!(
        info.covers.start.get() <= lo && info.covers.end.get() >= hi,
        "{info:?}"
    );

    let src = frames(source, true);
    let out = frames(part, false);
    assert!(out[0].2, "the first video sample is a sync sample");
    // The part's time 0 is the source's first copied frame, a sync sample.
    let (start_us, _, sync) = src
        .iter()
        .find(|(pts, _, _)| *pts / 1_000 == i64::from(info.covers.start.get()))
        .unwrap();
    assert!(*sync);
    let end_us = i64::from(info.covers.end.get()) * 1_000;
    let mut shown: Vec<(i64, &[u8])> = out
        .iter()
        .filter(|(pts, _, _)| *pts >= 0 && pts + start_us < end_us)
        .map(|(pts, bytes, _)| (*pts, bytes.as_slice()))
        .collect();
    shown.sort_by_key(|(pts, _)| *pts);
    let mut want: Vec<(i64, &[u8])> = src
        .iter()
        .filter(|(pts, _, _)| pts >= start_us && *pts < end_us)
        .map(|(pts, bytes, _)| (pts - start_us, bytes.as_slice()))
        .collect();
    want.sort_by_key(|(pts, _)| *pts);
    assert_eq!(shown.len(), want.len(), "every frame once");
    for ((got, got_bytes), (wanted, wanted_bytes)) in shown.iter().zip(&want) {
        assert!(
            got.abs_diff(*wanted) <= 1,
            "a frame at {got} µs, wanted {wanted}"
        );
        assert!(
            got_bytes == wanted_bytes,
            "the frame at {wanted} µs is another"
        );
    }
    // The audio sounds over the part: its first frame is sounding at 0 (a
    // frame may start before 0, as the source's own first one does) and its
    // last ends within one frame of the part's end.
    let mut d = Demuxer::open(MemReader(part.to_vec())).unwrap();
    let count = d.audio_sample_count();
    let mut bytes = Vec::new();
    let first = d.read_audio_sample(0, &mut bytes).unwrap();
    let last = d.read_audio_sample(count - 1, &mut bytes).unwrap();
    assert!(
        first.pts.get() <= 0 && first.pts.get() + first.duration.get() > 0,
        "{first:?}"
    );
    let end = last.pts.get() + last.duration.get();
    let gap = (end - i64::from(length) * 1_000).abs();
    assert!(
        gap <= last.duration.get(),
        "audio ends at {end} µs, the part at {length} ms"
    );
    // The sample descriptions are the source's, byte for byte, and there is
    // no metadata.
    assert_eq!(stsds(part), stsds(source));
    assert!(!kinds(part).contains(b"udta"));
}

/// The kinds of every box under `moov`, two levels down.
fn kinds(file: &[u8]) -> Vec<[u8; 4]> {
    let mut r = MemReader(file.to_vec());
    let moov = top(&mut r, b"moov");
    let mut out = Vec::new();
    for child in boxes::children(&mut r, &moov).unwrap() {
        out.push(child.kind);
        if &child.kind == b"trak" {
            out.extend(
                boxes::children(&mut r, &child)
                    .unwrap()
                    .iter()
                    .map(|h| h.kind),
            );
        }
    }
    out
}

fn top(r: &mut MemReader, kind: &[u8; 4]) -> BoxHeader {
    let len = r.len();
    let mut at = Bytes::new(0);
    loop {
        let h = boxes::read_header(r, at, len).unwrap();
        if &h.kind == kind {
            return h;
        }
        at = h.end;
    }
}

/// Each `vide` and `soun` track's `stsd` box, as bytes, by handler.
fn stsds(file: &[u8]) -> Vec<([u8; 4], Vec<u8>)> {
    let mut r = MemReader(file.to_vec());
    let moov = top(&mut r, b"moov");
    let mut out = Vec::new();
    for trak in boxes::children(&mut r, &moov).unwrap() {
        if &trak.kind != b"trak" {
            continue;
        }
        let hdlr = boxes::descend(&mut r, &trak, &[*b"mdia", *b"hdlr"])
            .unwrap()
            .unwrap();
        let handler = boxes::read_hdlr(&mut r, &hdlr).unwrap();
        let path = [*b"mdia", *b"minf", *b"stbl", *b"stsd"];
        let stsd = boxes::descend(&mut r, &trak, &path).unwrap().unwrap();
        let mut bytes = vec![0u8; (stsd.end.get() - stsd.start.get()) as usize];
        r.read_at(stsd.start, &mut bytes).unwrap();
        out.push((handler, bytes));
    }
    out.sort();
    out
}

#[test]
fn a_range_of_b_frames_is_every_frame_once_in_order_at_its_time() {
    let source = fixture("ok_bframes.mp4");
    for (s, handle, start) in [
        (span(1_200, 1_500), 0, 1_000),
        (span(300, 600), 0, 0),
        (span(1_100, 1_400), 150, 0),
    ] {
        let (info, part) = remux(&source, s, handle);
        check(&source, s, handle, &info, &part);
        assert_eq!(info.covers.start.get(), start, "{s:?}");
        assert!(part.len() < source.len());
    }
}

#[test]
fn a_rotated_source_keeps_its_rotation_and_display_size() {
    let source = fixture("ok_rotated_90.mov");
    let s = span(1_100, 1_900);
    let (info, part) = remux(&source, s, 0);
    check(&source, s, 0, &info, &part);
    let d = Demuxer::open(MemReader(part)).unwrap();
    let clip = validate_probe(&probe(&d, Bytes::new(1)), true).unwrap();
    // `check` held it equal to the source's; it is a rotation, not none.
    assert_ne!(clip.rotation, offcut_types::Rotation::R0);
}

#[test]
fn a_part_between_keyframes_starts_on_the_sync_sample_before_it() {
    // Keyframes every 4 s. 9.0-10.0 s with 0.5 s handles starts at 8 s; with
    // `PART_COPY_HANDLE` (1 s) 5-6 s starts exactly at the keyframe at 4 s.
    let source = fixture("speech/speech_60s_markers.mp4");
    for (s, handle, start) in [
        (span(9_000, 10_000), 500, 8_000),
        (span(5_000, 6_000), 1_000, 4_000),
    ] {
        let (info, part) = remux(&source, s, handle);
        check(&source, s, handle, &info, &part);
        assert_eq!(info.covers.start.get(), start);
    }
}

#[test]
fn the_sources_start_and_end_are_covered_to_the_sources_own_duration() {
    let source = fixture("speech/speech_60s_markers.mp4");
    // From 0 (the handle cannot go before it).
    let s = span(0, 1_500);
    let (info, part) = remux(&source, s, 1_000);
    check(&source, s, 1_000, &info, &part);
    assert_eq!(info.covers.start.get(), 0);
    // To the end: covers ends at the source's duration (founder B4-Q10), so
    // `SourceMedia::from_files`' `covers.end ≥ min(end + handle, duration)` holds.
    let s = span(58_500, 60_000);
    let (info, part) = remux(&source, s, 1_000);
    check(&source, s, 1_000, &info, &part);
    let d = Demuxer::open_source(MemReader(source.clone())).unwrap();
    let duration = probe(&d, Bytes::new(source.len() as u64)).duration.get();
    assert_eq!(info.covers.end.get(), duration);
}

#[test]
fn a_source_whose_codecs_are_not_copied_is_refused() {
    let mut out = MemSink(Vec::new());
    for (name, why) in [
        ("rej_mp3_audio.mp4", RemuxError::Codec),
        ("rej_no_audio.mp4", RemuxError::Codec),
        ("rej_truncated.mp4", RemuxError::Read),
    ] {
        let mut reader = MemReader(fixture(name));
        let got = remux_range(&mut reader, span(0, 500), DurMs::new(0), &mut out);
        assert_eq!(got, Err(why), "{name}");
    }
}

#[test]
fn a_sink_that_fails_is_a_write_error() {
    struct Full;
    impl MuxSink for Full {
        fn write_at(&mut self, _: Bytes, _: &[u8]) -> Result<(), IoError> {
            Err(IoError::Write)
        }
    }
    let mut reader = MemReader(fixture("ok_bframes.mp4"));
    let got = remux_range(&mut reader, span(0, 500), DurMs::new(0), &mut Full);
    assert_eq!(got, Err(RemuxError::Write));
}
