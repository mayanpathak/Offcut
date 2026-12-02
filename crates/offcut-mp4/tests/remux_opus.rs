#![allow(
    clippy::unwrap_used,
    clippy::expect_used,
    clippy::panic,
    clippy::indexing_slicing
)]
//! `remux_range` on Opus sources (v6.4implementation D-565, D-566): a part of
//! ffmpeg's own Opus MP4 and of yt-dlp's structure starts on a sync sample,
//! holds every audio sample of its range plus the pre-roll (`AAC_PREROLL`,
//! at least Opus's 80 ms), byte for byte, its edit list places the source's
//! audio at the source's times less the part's start, its `stsd` (with
//! `dOps`) is the source's byte for byte, and it passes the clip probe as the
//! source does (refused with `opus_audio` off, a clip with it on). An Opus
//! track whose `dOps` is not one V6.4 decodes is still `RemuxError::Codec`.

use std::path::PathBuf;

use offcut_mp4::boxes;
use offcut_mp4::demux::Demuxer;
use offcut_mp4::mux::MemSink;
use offcut_mp4::probe::{probe, video_detail};
use offcut_mp4::reader::{MemReader, RandomAccess};
use offcut_mp4::remux::{AAC_PREROLL, PartFileInfo, RemuxError, remux_range};
use offcut_mp4::route::{AudioAccept, DecodeAnswers, route_probe_with};
use offcut_types::limits::PART_COPY_HANDLE;
use offcut_types::{
    Bytes, ClipInfo, DurMs, Entry, RejectReason, Route, RouteFlags, RouteReject, SourceMs,
    SourceSpan,
};
use sha2::{Digest, Sha256};

const STALE: &str = "the generated fixtures are stale or missing: run `pnpm fixtures`";
/// RFC 7845 §4.6: what an Opus decoder needs before a point to converge.
const OPUS_PREROLL_MS: u32 = 80;

fn root() -> PathBuf {
    PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("../..")
}

/// A generated fixture's bytes, after checking that `fixtures/.gen/` was built
/// from this checkout's `manifest-v64.json`.
fn fixture(name: &str) -> Vec<u8> {
    let dir = std::env::var_os("OFFCUT_FIXTURES_DIR")
        .map(PathBuf::from)
        .unwrap_or_else(|| root().join("fixtures/.gen"));
    let stamp = std::fs::read_to_string(dir.join("STAMP")).expect(STALE);
    let manifest = std::fs::read(root().join("fixtures/manifest-v64.json")).expect(STALE);
    let sha: String = Sha256::digest(&manifest)
        .iter()
        .map(|b| format!("{b:02x}"))
        .collect();
    assert!(
        stamp.contains(&format!("\"v64_manifest_sha256\": \"{sha}\"")),
        "{STALE}"
    );
    std::fs::read(dir.join(name)).expect(STALE)
}

fn span(start: u32, end: u32) -> SourceSpan {
    SourceSpan {
        start: SourceMs::new(start),
        end: SourceMs::new(end),
    }
}

fn remux(
    source: &[u8],
    s: SourceSpan,
    handle: DurMs,
) -> Result<(PartFileInfo, Vec<u8>), RemuxError> {
    let mut reader = MemReader(source.to_vec());
    let mut out = MemSink(Vec::new());
    let info = remux_range(&mut reader, s, handle, &mut out)?;
    assert_eq!(out.0.len() as u64, info.bytes.get());
    Ok((info, out.0))
}

fn open(file: &[u8], source: bool) -> Demuxer<MemReader> {
    let reader = MemReader(file.to_vec());
    if source {
        Demuxer::open_source(reader).unwrap()
    } else {
        Demuxer::open(reader).unwrap()
    }
}

/// Every video frame: (pts µs, sync), in decode order.
fn frames(file: &[u8], source: bool) -> Vec<(i64, bool)> {
    let mut d = open(file, source);
    let mut bytes = Vec::new();
    (0..d.video_sample_count())
        .map(|i| {
            let meta = d.read_video_sample(i, &mut bytes).unwrap();
            (meta.pts.get(), meta.is_keyframe)
        })
        .collect()
}

/// Every audio sample: (pts µs, duration µs, bytes).
fn audio(file: &[u8], source: bool) -> Vec<(i64, i64, Vec<u8>)> {
    let mut d = open(file, source);
    (0..d.audio_sample_count())
        .map(|i| {
            let mut bytes = Vec::new();
            let meta = d.read_audio_sample(i, &mut bytes).unwrap();
            (meta.pts.get(), meta.duration.get(), bytes)
        })
        .collect()
}

/// The `soun` track's `stsd` box, as bytes.
fn audio_stsd(file: &[u8]) -> Vec<u8> {
    let mut r = MemReader(file.to_vec());
    let len = r.len();
    let mut at = Bytes::new(0);
    let moov = loop {
        let h = boxes::read_header(&mut r, at, len).unwrap();
        if &h.kind == b"moov" {
            break h;
        }
        at = h.end;
    };
    for trak in boxes::children(&mut r, &moov).unwrap() {
        if &trak.kind != b"trak" {
            continue;
        }
        let hdlr = boxes::descend(&mut r, &trak, &[*b"mdia", *b"hdlr"])
            .unwrap()
            .unwrap();
        if &boxes::read_hdlr(&mut r, &hdlr).unwrap() != b"soun" {
            continue;
        }
        let path = [*b"mdia", *b"minf", *b"stbl", *b"stsd"];
        let stsd = boxes::descend(&mut r, &trak, &path).unwrap().unwrap();
        let mut bytes = vec![0u8; (stsd.end.get() - stsd.start.get()) as usize];
        r.read_at(stsd.start, &mut bytes).unwrap();
        return bytes;
    }
    panic!("no soun track");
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

/// The file's verdict on the clip probe with `opus_audio` off, and its clip with it on and the browser decoding it.
fn verdicts(file: &[u8], source: bool) -> (Result<Route, RouteReject>, ClipInfo) {
    let mut d = open(file, source);
    let p = probe(&d, Bytes::new(file.len() as u64));
    let detail = video_detail(&mut d);
    let answers = DecodeAnswers {
        video: true,
        opus: true,
    };
    let off = route_probe_with(
        &p,
        &detail,
        answers,
        Entry::Clip,
        OFF,
        AudioAccept { opus: true },
    );
    let on = route_probe_with(
        &p,
        &detail,
        answers,
        Entry::Clip,
        HIGH,
        AudioAccept { opus: true },
    );
    let Ok(Route::Clip(clip)) = on else {
        panic!("not a clip with opus_audio on: {on:?}");
    };
    (off, clip)
}

/// Every check a part of an Opus source passes.
fn check(source: &[u8], s: SourceSpan, handle: DurMs, info: &PartFileInfo, part: &[u8]) {
    // The clip probe, as the source: refused with `high_res` off (rule 1), a clip with Opus open.
    let (src_off, src_clip) = verdicts(source, true);
    let (off, clip) = verdicts(part, false);
    assert_eq!(off, Err(RouteReject::Clip(RejectReason::AudioCodec)));
    assert_eq!(off, src_off);
    assert_eq!(
        (
            &clip.audio_codec_string,
            clip.audio_sample_rate,
            clip.audio_channels
        ),
        (
            &src_clip.audio_codec_string,
            src_clip.audio_sample_rate,
            src_clip.audio_channels
        )
    );
    assert_eq!(clip.audio_codec_string, "opus");
    let length = info.covers.end.get() - info.covers.start.get();
    assert!(
        clip.duration.get().abs_diff(length) <= 1,
        "{} vs {length}",
        clip.duration.get()
    );
    let lo = s.start.get().saturating_sub(handle.get());
    let hi = (s.end.get() + handle.get()).min(src_clip.duration.get());
    assert!(
        info.covers.start.get() <= lo && info.covers.end.get() >= hi,
        "{info:?}"
    );

    // It starts on a sync sample, the source's frame at its start.
    let out = frames(part, false);
    assert!(out[0].1, "the first video sample is a sync sample");
    let src = frames(source, true);
    let (start_us, sync) = *src
        .iter()
        .find(|(pts, _)| *pts / 1_000 == i64::from(info.covers.start.get()))
        .unwrap();
    assert!(sync);

    // Every Opus sample sounding from `AAC_PREROLL` before its start to its
    // end, byte for byte, at its source time less the start, within a tick.
    let preroll_us = i64::from(AAC_PREROLL.get()) * 1_000;
    let end_us = i64::from(info.covers.end.get()) * 1_000;
    let src_audio = audio(source, true);
    let part_audio = audio(part, false);
    let want: Vec<&(i64, i64, Vec<u8>)> = src_audio
        .iter()
        .filter(|(pts, d, _)| pts + d > start_us - preroll_us && *pts < end_us)
        .collect();
    assert_eq!(part_audio.len(), want.len(), "every audio sample once");
    let tick = 1_000_000 / 48_000 + 1;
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
    // The pre-roll sits before 0 and covers Opus's 80 ms (D-565), unless the
    // part starts at the source's own first sample.
    let (first, frame, _) = &part_audio[0];
    let clamped = std::ptr::eq(want[0], &src_audio[0]);
    let opus_us = i64::from(OPUS_PREROLL_MS) * 1_000;
    assert!(
        clamped || (*first <= -opus_us && *first > -preroll_us - frame - tick),
        "the first audio sample at {first} µs"
    );
    // The sample sounding at the part's time 0 is the source's at its start.
    let at_zero = part_audio
        .iter()
        .position(|(pts, d, _)| *pts <= 0 && pts + d > 0)
        .unwrap();
    let src_at_start = src_audio
        .iter()
        .position(|(pts, d, _)| *pts <= start_us && pts + d > start_us)
        .unwrap();
    assert!(
        part_audio[at_zero].2 == src_audio[src_at_start].2,
        "the sample at 0"
    );
    // The audio ends within a frame of the part's end.
    let (last, last_frame, _) = &part_audio[part_audio.len() - 1];
    assert!(((last + last_frame) - i64::from(length) * 1_000).abs() <= *last_frame);
    // The `stsd` (with `dOps`) is the source's, byte for byte: no pre-skip rewritten (D-566, TE-33).
    assert_eq!(audio_stsd(part), audio_stsd(source));
}

#[test]
fn the_preroll_covers_opus_convergence() {
    assert!(AAC_PREROLL.get() >= OPUS_PREROLL_MS);
}

#[test]
fn a_part_of_ffmpegs_opus_mp4_holds_its_range_and_the_preroll() {
    let source = fixture("speech/speech_60s_opus.mp4");
    for (s, handle) in [
        (span(20_000, 40_000), DurMs::new(0)),
        (span(31_234, 37_890), PART_COPY_HANDLE),
    ] {
        let (info, part) = remux(&source, s, handle).unwrap();
        check(&source, s, handle, &info, &part);
    }
}

#[test]
fn a_part_of_yt_dlps_structure_holds_its_range_and_the_preroll() {
    let source = fixture("speech/speech_60s_opus_webm_remux.mp4");
    for (s, handle) in [
        (span(20_000, 40_000), DurMs::new(0)),
        (span(12_345, 18_000), PART_COPY_HANDLE),
    ] {
        let (info, part) = remux(&source, s, handle).unwrap();
        check(&source, s, handle, &info, &part);
    }
}

#[test]
fn a_part_at_the_sources_start_keeps_its_first_sample_and_its_end() {
    for name in [
        "speech/speech_60s_opus.mp4",
        "speech/speech_60s_opus_webm_remux.mp4",
    ] {
        let source = fixture(name);
        let duration = verdicts(&source, true).1.duration.get();
        for s in [span(0, 8_000), span(duration - 6_000, duration)] {
            let (info, part) = remux(&source, s, PART_COPY_HANDLE).unwrap();
            check(&source, s, PART_COPY_HANDLE, &info, &part);
        }
    }
}

#[test]
fn an_opus_track_v64_does_not_decode_is_still_refused() {
    // Six channels, mapping family 1 (D-561): read, refused.
    let source = fixture("rej_opus_surround.mp4");
    assert_eq!(
        remux(&source, span(1_000, 3_000), DurMs::new(0)).err(),
        Some(RemuxError::Codec)
    );
}
