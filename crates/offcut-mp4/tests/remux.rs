#![allow(
    clippy::unwrap_used,
    clippy::expect_used,
    clippy::panic,
    clippy::indexing_slicing
)]
//! `remux_range` (v6.3implementation §11.3, D-512, D-549; P227 H.264, P228
//! HEVC, `AAC_PREROLL` and shared files). Each part file opens with
//! `Demuxer::open`, probes, and gets its source's verdict on both routes (the
//! clip probe, and the high-res route as a clip with the part's duration:
//! founder B5-Q4); its first
//! video sample is a sync sample; every frame the source shows inside
//! `covers` is in the part once, in order, byte for byte, at its source time
//! less `starts_at`, and the part shows nothing else there. Cases:
//! `ok_bframes.mp4` (`-bf 2`, `ctts`, an edit list), `ok_rotated_90.mov`
//! (rotation and display size kept), `speech_60s_markers.mp4` (F-9: a part
//! starting between keyframes starts on the sync sample before it, so each
//! marker frame is the source's at its time), the source's start and end,
//! `rej_hevc.mov` (`hvcC` and codec string kept), two parts of one short
//! planned into one file (`plan_part_files`, `SourceMedia::from_files`), the
//! `stsd` byte for byte (with any `colr` in it), no `udta`, the source's AAC
//! samples over the range plus `AAC_PREROLL`, batches of at most
//! `COPY_BATCH`, and a reader that serves one read at a time as
//! `source_api.rs`' does.

use std::path::PathBuf;

use offcut_mp4::IoError;
use offcut_mp4::boxes::{self, BoxHeader};
use offcut_mp4::demux::Demuxer;
use offcut_mp4::mux::{MemSink, MuxSink};
use offcut_mp4::probe::{probe, video_detail};
use offcut_mp4::reader::{MemReader, RandomAccess};
use offcut_mp4::remux::{AAC_PREROLL, COPY_BATCH, PartFileInfo, RemuxError, remux_range};
use offcut_mp4::route::route_probe;
use offcut_mp4::validate::validate_probe;
use offcut_types::limits::PART_COPY_HANDLE;
use offcut_types::{
    Assembly, Bytes, ClipInfo, DurMs, Entry, OpfsPath, Part, PartFile, PartRole, RejectReason,
    Route, RouteFlags, RouteReject, SourceMedia, SourceMs, SourceSpan, plan_part_files,
};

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

/// Every audio sample of `file`: (pts µs, duration µs, the sample's bytes).
fn audio(file: &[u8], source: bool) -> Vec<(i64, i64, Vec<u8>)> {
    let reader = MemReader(file.to_vec());
    let mut d = if source {
        Demuxer::open_source(reader).unwrap()
    } else {
        Demuxer::open(reader).unwrap()
    };
    let mut out = Vec::new();
    for i in 0..d.audio_sample_count() {
        let mut bytes = Vec::new();
        let meta = d.read_audio_sample(i, &mut bytes).unwrap();
        out.push((meta.pts.get(), meta.duration.get(), bytes));
    }
    out
}

const OFF: RouteFlags = RouteFlags {
    long_video: false,
    high_res: false,
    hdr_ok: false,
};
const HIGH: RouteFlags = RouteFlags {
    long_video: false,
    high_res: true,
    hdr_ok: false,
};

/// A file's verdict on the clip probe (V5's route), its clip on the high-res
/// route, both with the browser decoding it, and its HEVC codec string.
fn verdicts(file: &[u8], source: bool) -> (Option<RouteReject>, ClipInfo, Option<String>) {
    let reader = MemReader(file.to_vec());
    let mut d = if source {
        Demuxer::open_source(reader).unwrap()
    } else {
        Demuxer::open(reader).unwrap()
    };
    let p = probe(&d, Bytes::new(file.len() as u64));
    let detail = video_detail(&mut d);
    let off = route_probe(&p, &detail, true, Entry::Clip, OFF).err();
    let Ok(Route::Clip(clip)) = route_probe(&p, &detail, true, Entry::Clip, HIGH) else {
        panic!("not a clip on the high-res route");
    };
    (off, clip, detail.hevc_codec_string)
}

/// The checks every part file passes (see the module's doc).
fn check(source: &[u8], s: SourceSpan, handle: u32, info: &PartFileInfo, part: &[u8]) {
    // It opens and probes as the source does (founder B5-Q4): the same
    // verdict on the clip probe (a clip, or the same refusal, as HEVC's), and
    // a clip on the high-res route with the part's duration; rotation, size
    // and codecs are the source's.
    let (src_off, src_clip, src_hevc) = verdicts(source, true);
    let (off, clip, hevc) = verdicts(part, false);
    assert_eq!(off, src_off);
    assert_eq!(hevc, src_hevc);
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
    // The audio (P228; founder B5-Q3 changed P227's first-frame check): the
    // source's AAC samples from the one sounding `AAC_PREROLL` before the
    // part's time 0 (the source's first when none is) to the last sounding
    // before its end, byte for byte, at their source times less the part's
    // start (within one audio tick). So the pre-roll sits before 0, and the
    // audio ends within one frame of the part's end.
    let src_audio = audio(source, true);
    let part_audio = audio(part, false);
    let preroll_us = i64::from(AAC_PREROLL.get()) * 1_000;
    let from = start_us - preroll_us;
    let want: Vec<&(i64, i64, Vec<u8>)> = src_audio
        .iter()
        .filter(|(pts, duration, _)| pts + duration > from && *pts < end_us)
        .collect();
    assert_eq!(part_audio.len(), want.len(), "every audio frame once");
    let tick = 1_000_000 / i64::from(src_clip.audio_sample_rate.get()) + 1;
    for ((got, _, got_bytes), (wanted, _, wanted_bytes)) in part_audio.iter().zip(&want) {
        let wanted = wanted - start_us;
        assert!(
            (got - wanted).abs() <= tick,
            "audio at {got} µs, wanted {wanted}"
        );
        assert!(
            got_bytes == wanted_bytes,
            "the audio at {wanted} µs is another"
        );
    }
    let (first, frame, _) = &part_audio[0];
    let clamped = std::ptr::eq(want[0], &src_audio[0]);
    assert!(
        clamped || (*first <= -preroll_us + tick && *first > -preroll_us - frame - tick),
        "the first audio frame at {first} µs"
    );
    let (last, last_frame, _) = &part_audio[part_audio.len() - 1];
    let end = last + last_frame;
    let gap = (end - i64::from(length) * 1_000).abs();
    assert!(
        gap <= *last_frame,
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

#[test]
fn an_hevc_range_keeps_its_hvcc_and_its_codec_string() {
    // Keyframes at 0 and 1 s. `check` holds the `stsd` (its `hvcC`) byte for
    // byte, the clip probe's verdict (`Hevc`) and the codec string equal to
    // the source's (founder B5-Q4).
    let source = fixture("rej_hevc.mov");
    for (s, handle, start) in [(span(1_200, 1_600), 0, 1_000), (span(300, 700), 100, 0)] {
        let (info, part) = remux(&source, s, handle);
        check(&source, s, handle, &info, &part);
        assert_eq!(info.covers.start.get(), start, "{s:?}");
        let (off, clip, hevc) = verdicts(&part, false);
        assert_eq!(off, Some(RouteReject::Clip(RejectReason::Hevc)));
        assert_eq!(clip.video_codec_string, "hvc1.1.6.L93.90");
        assert_eq!(hevc.as_deref(), Some("hvc1.1.6.L93.90"));
    }
    // The keyframe at 1 s is an open GOP's (a CRA): the two frames decoded
    // after it are shown before it (0.933 and 0.967 s) and need the GOP
    // before. The part leaves them out, so its frame at 0 is the keyframe and
    // its second frame in decode order is shown after it.
    let (_, part) = remux(&source, span(1_200, 1_600), 0);
    let part_frames = frames(&part, false);
    let source_frames = frames(&source, true);
    let at_1s = source_frames
        .iter()
        .position(|(pts, _, sync)| *sync && *pts == 1_000_000)
        .unwrap();
    assert!(
        source_frames[at_1s + 1].0 < 1_000_000,
        "the fixture's CRA has leading pictures"
    );
    assert_eq!(part_frames[0].0, 0);
    assert!(part_frames[1].0 > 0, "a leading picture was copied");
}

#[test]
fn the_audio_starts_one_preroll_before_the_part() {
    // 5-6 s with a 1 s handle starts at the keyframe at 4 s: its first audio
    // frame is the one sounding at 3.9 s, so the part's audio starts within
    // one frame before -100 ms and ends within one frame of the part's end:
    // the range's length plus the pre-roll, each end within one AAC frame.
    let source = fixture("speech/speech_60s_markers.mp4");
    let (info, part) = remux(&source, span(5_000, 6_000), 1_000);
    check(&source, span(5_000, 6_000), 1_000, &info, &part);
    let audio = audio(&part, false);
    let (first, frame, _) = &audio[0];
    assert!(
        *first <= -100_000 && first + frame > -100_000,
        "the first audio frame at {first} µs"
    );
    let (last, last_frame, _) = &audio[audio.len() - 1];
    let length = i64::from(info.covers.end.get() - info.covers.start.get()) * 1_000;
    let end = last + last_frame;
    assert!(
        (end - length).abs() <= *last_frame,
        "the audio ends at {end} µs, the part at {length} µs"
    );
}

#[test]
fn the_preroll_is_the_clients() {
    // The client's decode starts `AAC_PREROLL_MS` before a region; the copy
    // keeps that much before a part, so a part's first frame decodes in full.
    let path = PathBuf::from(env!("CARGO_MANIFEST_DIR"))
        .join("../../web/src/workers/media/audio-region.ts");
    let text = std::fs::read_to_string(path).unwrap();
    let line = format!("export const AAC_PREROLL_MS = {};", AAC_PREROLL.get());
    assert!(text.contains(&line), "audio-region.ts lacks `{line}`");
}

#[test]
fn two_parts_close_in_the_source_share_one_file() {
    // Three parts in play order, not source order: two close (their handled
    // ranges overlap), one far. `plan_part_files` gives two spans; each is
    // copied with no further handle (it is already widened), and
    // `SourceMedia::from_files` takes the two files for the short.
    let source = fixture("speech/speech_60s_markers.mp4");
    let duration = {
        let d = Demuxer::open_source(MemReader(source.clone())).unwrap();
        probe(&d, Bytes::new(source.len() as u64)).duration
    };
    let part = |start, end| Part {
        src: span(start, end),
        role: PartRole::Body,
    };
    let assembly = Assembly::from_parts(
        vec![
            part(30_000, 32_000),
            part(10_000, 12_000),
            part(12_500, 14_000),
        ],
        duration,
    )
    .unwrap();
    let spans = plan_part_files(&assembly, PART_COPY_HANDLE);
    assert_eq!(spans, [span(9_000, 15_000), span(29_000, 33_000)]);
    let files: Vec<PartFile> = (0u32..)
        .zip(&spans)
        .map(|(n, s)| {
            let (info, bytes) = remux(&source, *s, 0);
            check(&source, *s, 0, &info, &bytes);
            PartFile {
                covers: info.covers,
                starts_at: info.starts_at,
                path: OpfsPath::new(&format!("clips/c1/parts/{n}.mp4")).unwrap(),
            }
        })
        .collect();
    let media = SourceMedia::from_files(files, &assembly, PART_COPY_HANDLE).unwrap();
    assert_eq!(media.files().count(), 2);
    let file_of = |ms| media.file_at(SourceMs::new(ms)).0.path.as_str().to_owned();
    assert_eq!(file_of(10_000), "clips/c1/parts/0.mp4");
    assert_eq!(file_of(14_000), "clips/c1/parts/0.mp4");
    assert_eq!(file_of(30_000), "clips/c1/parts/1.mp4");
    // The first file starts on the keyframe at 8 s, so 10 s is 2 s into it.
    let (first, into) = media.file_at(SourceMs::new(10_000));
    assert_eq!((first.starts_at.get(), into.get()), (8_000, 2_000));
}
